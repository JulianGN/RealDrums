import { useCallback, useEffect, useRef, useState } from 'react';
import type { DrumHit } from '../domain/drum/drumHit.ts';
import type { ScoreTimeline } from '../domain/score/scoreTimeline.ts';
import {
  DEFAULT_CAPTURE_WINDOW_MS,
  DEFAULT_PERFECT_WINDOW_MS,
  DEFAULT_TOLERANCE_WINDOW_MS,
  TimingEvaluator,
  type NoteEvaluation,
  type TimingSessionSummary,
} from '../domain/timing/timingEvaluator.ts';
import { ClockBridge } from '../infrastructure/audio/clockBridge.ts';
import { MasterClock } from '../infrastructure/audio/masterClock.ts';
import { MetronomeEngine } from '../infrastructure/audio/metronomeEngine.ts';
import {
  computeCursorGeometry,
  type CursorGeometry,
  type ScoreVisualLayout,
} from '../infrastructure/score/scoreVisualLayout.ts';

export type PracticePlaybackState = 'stopped' | 'counting_in' | 'playing' | 'paused';

export interface CountInProgress {
  readonly currentBeat: number;
  readonly totalBeats: number;
  readonly remainingSeconds: number;
}

export const DEFAULT_COUNT_IN_BARS = 1;

export interface CursorFrameState {
  readonly scoreTimeMs: number;
  readonly cursor: CursorGeometry | null;
}

export type CursorFrameListener = (frame: CursorFrameState) => void;

const EMPTY_SUMMARY: TimingSessionSummary = {
  totalNotes: 0,
  evaluatedCount: 0,
  perfectCount: 0,
  earlyWithinCount: 0,
  lateWithinCount: 0,
  outOfToleranceCount: 0,
  missCount: 0,
  extraHitCount: 0,
  accuracyPercent: 0,
  averageDeltaMs: null,
  lastHitDeltaMs: null,
  lastHitStatus: null,
};

const EMPTY_EVALUATIONS: ReadonlyMap<string, NoteEvaluation> = new Map();

function findMeasureIndexAtTime(timeline: ScoreTimeline, scoreTimeMs: number): number {
  let result = 0;
  for (const measure of timeline.measures) {
    if (measure.startTimeMs <= scoreTimeMs + 1) {
      result = measure.measureIndex;
    } else {
      break;
    }
  }
  return result;
}

interface UsePracticeSessionParams {
  readonly timeline: ScoreTimeline | null;
  readonly visualLayout: ScoreVisualLayout | null;
  readonly subscribeToHits: (listener: (hit: DrumHit) => void) => () => void;
}

export interface UsePracticeSessionResult {
  readonly playbackState: PracticePlaybackState;
  readonly countInBars: number;
  readonly countInProgress: CountInProgress | null;
  readonly playbackRate: number;
  readonly effectiveBpm: number;
  readonly offsetMs: number;
  readonly metronomeMuted: boolean;
  readonly metronomeVolume: number;
  readonly perfectWindowMs: number;
  readonly toleranceWindowMs: number;
  readonly currentMeasureIndex: number;
  readonly currentTimeMs: number;
  readonly summary: TimingSessionSummary;
  readonly evaluations: ReadonlyMap<string, NoteEvaluation>;
  readonly evaluationVersion: number;
  readonly play: () => Promise<void>;
  readonly pause: () => void;
  readonly stop: () => void;
  readonly seekToMeasure: (measureIndex: number) => void;
  readonly setCountInBars: (bars: number) => void;
  readonly setPlaybackRate: (rate: number) => void;
  readonly setManualBpm: (bpm: number) => void;
  readonly setOffsetMs: (offsetMs: number) => void;
  readonly setMetronomeMuted: (muted: boolean) => void;
  readonly setMetronomeVolume: (volume: number) => void;
  readonly setToleranceWindows: (perfectMs: number, toleranceMs: number) => void;
  readonly subscribeToCursorFrame: (listener: CursorFrameListener) => () => void;
}

/** Coordena MasterClock, MetronomeEngine, TimingEvaluator e cursor de 60fps. */
export function usePracticeSession({
  timeline,
  visualLayout,
  subscribeToHits,
}: UsePracticeSessionParams): UsePracticeSessionResult {
  const [playbackState, setPlaybackState] = useState<PracticePlaybackState>('stopped');
  const [countInBars, setCountInBarsState] = useState<number>(DEFAULT_COUNT_IN_BARS);
  const [countInProgress, setCountInProgress] = useState<CountInProgress | null>(null);
  const [playbackRate, setPlaybackRateState] = useState<number>(1.0);
  const [offsetMs, setOffsetMsState] = useState<number>(0);
  const [metronomeMuted, setMetronomeMutedState] = useState<boolean>(false);
  const [metronomeVolume, setMetronomeVolumeState] = useState<number>(0.7);
  const [perfectWindowMs, setPerfectWindowMs] = useState<number>(DEFAULT_PERFECT_WINDOW_MS);
  const [toleranceWindowMs, setToleranceWindowMs] = useState<number>(DEFAULT_TOLERANCE_WINDOW_MS);
  const [currentMeasureIndex, setCurrentMeasureIndex] = useState<number>(0);
  const [currentTimeMs, setCurrentTimeMs] = useState<number>(0);
  const [summary, setSummary] = useState<TimingSessionSummary>(EMPTY_SUMMARY);
  const [evaluations, setEvaluations] =
    useState<ReadonlyMap<string, NoteEvaluation>>(EMPTY_EVALUATIONS);
  const [evaluationVersion, setEvaluationVersion] = useState<number>(0);

  const audioContextRef = useRef<AudioContext | null>(null);
  const masterClockRef = useRef<MasterClock | null>(null);
  const metronomeRef = useRef<MetronomeEngine | null>(null);
  const evaluatorRef = useRef<TimingEvaluator | null>(null);
  const timelineRef = useRef<ScoreTimeline | null>(null);
  const visualLayoutRef = useRef<ScoreVisualLayout | null>(null);
  const playbackStateRef = useRef<PracticePlaybackState>('stopped');
  const countInBarsRef = useRef<number>(DEFAULT_COUNT_IN_BARS);
  const playbackRateRef = useRef<number>(1.0);
  const offsetMsRef = useRef<number>(0);
  const metronomeMutedRef = useRef<boolean>(false);
  const metronomeVolumeRef = useRef<number>(0.7);
  const toleranceRef = useRef({
    perfectWindowMs: DEFAULT_PERFECT_WINDOW_MS,
    toleranceWindowMs: DEFAULT_TOLERANCE_WINDOW_MS,
    captureWindowMs: DEFAULT_CAPTURE_WINDOW_MS,
  });

  const cursorListenersRef = useRef<Set<CursorFrameListener>>(new Set());
  const rafIdRef = useRef<number | null>(null);
  const lastUiTimeBucketRef = useRef<number>(-1);
  const lastUiMeasureRef = useRef<number>(-1);

  timelineRef.current = timeline;
  visualLayoutRef.current = visualLayout;

  const emitCursorFrame = useCallback((scoreTimeMs: number) => {
    const activeTimeline = timelineRef.current;
    const activeLayout = visualLayoutRef.current;
    let cursor: CursorGeometry | null = null;

    if (activeTimeline && activeLayout) {
      const clampedMs = Math.min(Math.max(0, scoreTimeMs), activeTimeline.getTotalDurationMs());
      const tick = activeTimeline.tempoMap.msToTick(clampedMs);
      cursor = computeCursorGeometry(activeLayout, tick);
    }

    const frame: CursorFrameState = { scoreTimeMs, cursor };
    for (const listener of cursorListenersRef.current) {
      listener(frame);
    }
  }, []);

  const stopRafLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const ensureAudioEngine = useCallback(async () => {
    if (!audioContextRef.current) {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      const bridge = new ClockBridge(ctx);
      const clock = new MasterClock(ctx, bridge);
      const metronome = new MetronomeEngine(ctx, clock);

      clock.setPlaybackRate(playbackRateRef.current);
      clock.setOffsetMs(offsetMsRef.current);
      metronome.setMuted(metronomeMutedRef.current);
      metronome.setVolume(metronomeVolumeRef.current);
      metronome.setTimeline(timelineRef.current);

      audioContextRef.current = ctx;
      masterClockRef.current = clock;
      metronomeRef.current = metronome;
    }

    if (audioContextRef.current.state === 'suspended') {
      await audioContextRef.current.resume();
    }
  }, []);

  const syncSummaryFromEvaluator = useCallback(() => {
    const evaluator = evaluatorRef.current;
    if (!evaluator) {
      setSummary(EMPTY_SUMMARY);
      setEvaluations(EMPTY_EVALUATIONS);
      return;
    }
    setSummary(evaluator.getSummary());
    setEvaluations(new Map(evaluator.getAllEvaluations()));
    setEvaluationVersion((prev) => prev + 1);
  }, []);

  useEffect(() => {
    stopRafLoop();
    metronomeRef.current?.stop();
    masterClockRef.current?.stop(0);
    playbackStateRef.current = 'stopped';
    setPlaybackState('stopped');
    setCountInProgress(null);
    setCurrentMeasureIndex(0);
    setCurrentTimeMs(0);
    lastUiMeasureRef.current = 0;
    lastUiTimeBucketRef.current = 0;

    if (!timeline) {
      evaluatorRef.current = null;
      metronomeRef.current?.setTimeline(null);
      setSummary(EMPTY_SUMMARY);
      setEvaluations(EMPTY_EVALUATIONS);
      setEvaluationVersion((prev) => prev + 1);
      emitCursorFrame(0);
      return;
    }

    const evaluator = new TimingEvaluator(timeline, toleranceRef.current);
    evaluatorRef.current = evaluator;
    metronomeRef.current?.setTimeline(timeline);
    setSummary(evaluator.getSummary());
    setEvaluations(new Map(evaluator.getAllEvaluations()));
    setEvaluationVersion((prev) => prev + 1);
    emitCursorFrame(0);
  }, [timeline, emitCursorFrame, stopRafLoop]);

  useEffect(() => {
    emitCursorFrame(masterClockRef.current?.getCurrentScoreTimeMs() ?? 0);
  }, [visualLayout, emitCursorFrame]);

  useEffect(() => {
    return subscribeToHits((hit) => {
      if (playbackStateRef.current !== 'playing') {
        return;
      }
      const clock = masterClockRef.current;
      const evaluator = evaluatorRef.current;
      if (!clock || !evaluator) {
        return;
      }

      const hitScoreTimeMs = clock.performanceMsToScoreTimeMs(hit.timestampMs);
      evaluator.evaluateHit(hit, hitScoreTimeMs, playbackRateRef.current);
      syncSummaryFromEvaluator();
    });
  }, [subscribeToHits, syncSummaryFromEvaluator]);

  const startRafLoop = useCallback(() => {
    stopRafLoop();

    const tickFrame = () => {
      if (playbackStateRef.current !== 'playing') {
        return;
      }

      const clock = masterClockRef.current;
      const activeTimeline = timelineRef.current;
      const evaluator = evaluatorRef.current;
      if (!clock || !activeTimeline) {
        return;
      }

      const scoreTimeMs = clock.getCurrentScoreTimeMs();
      emitCursorFrame(scoreTimeMs);

      if (evaluator) {
        const missed = evaluator.advanceTime(scoreTimeMs, playbackRateRef.current);
        if (missed.length > 0) {
          syncSummaryFromEvaluator();
        }
      }

      const measureIndex = findMeasureIndexAtTime(activeTimeline, scoreTimeMs);
      if (measureIndex !== lastUiMeasureRef.current) {
        lastUiMeasureRef.current = measureIndex;
        setCurrentMeasureIndex(measureIndex);
      }

      const bucket = Math.floor(scoreTimeMs / 100);
      if (bucket !== lastUiTimeBucketRef.current) {
        lastUiTimeBucketRef.current = bucket;
        setCurrentTimeMs(scoreTimeMs);
      }

      const endThresholdMs =
        activeTimeline.getTotalDurationMs() +
        toleranceRef.current.captureWindowMs * playbackRateRef.current;

      if (scoreTimeMs >= endThresholdMs) {
        clock.stop(0);
        metronomeRef.current?.stop();
        playbackStateRef.current = 'stopped';
        setPlaybackState('stopped');
        setCurrentMeasureIndex(0);
        setCurrentTimeMs(0);
        emitCursorFrame(0);
        return;
      }

      rafIdRef.current = window.requestAnimationFrame(tickFrame);
    };

    rafIdRef.current = window.requestAnimationFrame(tickFrame);
  }, [emitCursorFrame, stopRafLoop, syncSummaryFromEvaluator]);

  const play = useCallback(async () => {
    const activeTimeline = timelineRef.current;
    if (!activeTimeline) {
      return;
    }

    if (playbackStateRef.current === 'playing' || playbackStateRef.current === 'counting_in') {
      return;
    }

    await ensureAudioEngine();
    const audioContext = audioContextRef.current;
    const clock = masterClockRef.current;
    const metronome = metronomeRef.current;
    const evaluator = evaluatorRef.current;
    if (!audioContext || !clock || !metronome) {
      return;
    }

    if (playbackStateRef.current === 'stopped' && evaluator) {
      evaluator.reset();
      syncSummaryFromEvaluator();
    }

    const bars = countInBarsRef.current;
    if (bars <= 0) {
      clock.play();
      metronome.start();
      playbackStateRef.current = 'playing';
      setCountInProgress(null);
      setPlaybackState('playing');
      startRafLoop();
      return;
    }

    const currentScoreMs = clock.getCurrentScoreTimeMs();
    const measureIndex = findMeasureIndexAtTime(activeTimeline, currentScoreMs);
    const measure = activeTimeline.getMeasure(measureIndex) ?? activeTimeline.measures[0];
    const numerator = measure?.timeSignatureNumerator ?? 4;
    const denominator = measure?.timeSignatureDenominator ?? 4;
    const measureBpm = measure?.tempoBpm ?? activeTimeline.getInitialBpm();

    const totalBeats = bars * numerator;
    const beatDurationSec = (60 / (measureBpm * playbackRateRef.current)) * (4 / denominator);
    const startAudioSec = audioContext.currentTime + 0.06;
    const targetPlayAudioSec = startAudioSec + totalBeats * beatDurationSec;

    metronome.cancelScheduledClicks();
    for (let beatIndex = 0; beatIndex < totalBeats; beatIndex += 1) {
      const clickTimeSec = startAudioSec + beatIndex * beatDurationSec;
      metronome.scheduleExternalClick(clickTimeSec, beatIndex % numerator === 0, true);
    }

    playbackStateRef.current = 'counting_in';
    setPlaybackState('counting_in');
    setCountInProgress({
      currentBeat: 1,
      totalBeats,
      remainingSeconds: Math.max(0, targetPlayAudioSec - audioContext.currentTime),
    });

    stopRafLoop();
    const tickCountIn = () => {
      if (playbackStateRef.current !== 'counting_in') {
        return;
      }

      const nowAudioSec = audioContext.currentTime;
      if (nowAudioSec >= targetPlayAudioSec - 0.008) {
        clock.play(targetPlayAudioSec);
        metronome.start();
        playbackStateRef.current = 'playing';
        setCountInProgress(null);
        setPlaybackState('playing');
        startRafLoop();
        return;
      }

      const elapsedSinceStart = Math.max(0, nowAudioSec - startAudioSec);
      const currentBeat = Math.min(totalBeats, Math.floor(elapsedSinceStart / beatDurationSec) + 1);
      const remainingSeconds = Math.max(0, targetPlayAudioSec - nowAudioSec);

      setCountInProgress((prev) => {
        const roundedSec = Number(remainingSeconds.toFixed(1));
        if (
          prev &&
          prev.currentBeat === currentBeat &&
          prev.totalBeats === totalBeats &&
          prev.remainingSeconds === roundedSec
        ) {
          return prev;
        }
        return {
          currentBeat,
          totalBeats,
          remainingSeconds: roundedSec,
        };
      });

      rafIdRef.current = window.requestAnimationFrame(tickCountIn);
    };

    rafIdRef.current = window.requestAnimationFrame(tickCountIn);
  }, [ensureAudioEngine, startRafLoop, stopRafLoop, syncSummaryFromEvaluator]);

  const pause = useCallback(() => {
    const clock = masterClockRef.current;
    if (playbackStateRef.current === 'counting_in') {
      stopRafLoop();
      metronomeRef.current?.stop();
      playbackStateRef.current = 'paused';
      setCountInProgress(null);
      setPlaybackState('paused');
      return;
    }

    if (!clock || playbackStateRef.current !== 'playing') {
      return;
    }

    stopRafLoop();
    clock.pause();
    metronomeRef.current?.stop();
    playbackStateRef.current = 'paused';
    setPlaybackState('paused');

    const pausedMs = clock.getCurrentScoreTimeMs();
    setCurrentTimeMs(pausedMs);
    emitCursorFrame(pausedMs);
  }, [emitCursorFrame, stopRafLoop]);

  const stop = useCallback(() => {
    stopRafLoop();
    masterClockRef.current?.stop(0);
    metronomeRef.current?.stop();
    evaluatorRef.current?.reset();

    playbackStateRef.current = 'stopped';
    setCountInProgress(null);
    setPlaybackState('stopped');
    setCurrentMeasureIndex(0);
    setCurrentTimeMs(0);
    lastUiMeasureRef.current = 0;
    lastUiTimeBucketRef.current = 0;
    syncSummaryFromEvaluator();
    emitCursorFrame(0);
  }, [emitCursorFrame, stopRafLoop, syncSummaryFromEvaluator]);

  const seekToMeasure = useCallback(
    (measureIndex: number) => {
      const activeTimeline = timelineRef.current;
      if (!activeTimeline) {
        return;
      }

      const measure = activeTimeline.getMeasure(measureIndex);
      if (!measure) {
        return;
      }

      masterClockRef.current?.seekToScoreMs(measure.startTimeMs);
      metronomeRef.current?.resync();
      evaluatorRef.current?.resetFromScoreTime(measure.startTimeMs);
      syncSummaryFromEvaluator();

      lastUiMeasureRef.current = measure.measureIndex;
      lastUiTimeBucketRef.current = Math.floor(measure.startTimeMs / 100);
      setCurrentMeasureIndex(measure.measureIndex);
      setCurrentTimeMs(measure.startTimeMs);
      emitCursorFrame(measure.startTimeMs);
    },
    [emitCursorFrame, syncSummaryFromEvaluator],
  );

  const setCountInBars = useCallback((bars: number) => {
    const clamped = Math.min(4, Math.max(0, Math.round(bars)));
    countInBarsRef.current = clamped;
    setCountInBarsState(clamped);
  }, []);

  const setPlaybackRate = useCallback((rate: number) => {
    const clamped = Number(Math.min(1.5, Math.max(0.4, rate)).toFixed(2));
    playbackRateRef.current = clamped;
    setPlaybackRateState(clamped);
    masterClockRef.current?.setPlaybackRate(clamped);
    metronomeRef.current?.resync();
  }, []);

  const setManualBpm = useCallback(
    (bpm: number) => {
      const activeTimeline = timelineRef.current;
      if (!activeTimeline || !Number.isFinite(bpm) || bpm <= 0) {
        return;
      }
      const baseBpm = activeTimeline.getInitialBpm();
      setPlaybackRate(bpm / baseBpm);
    },
    [setPlaybackRate],
  );

  const setOffsetMs = useCallback((nextOffsetMs: number) => {
    const clamped = Math.round(Math.min(250, Math.max(-250, nextOffsetMs)));
    offsetMsRef.current = clamped;
    setOffsetMsState(clamped);
    masterClockRef.current?.setOffsetMs(clamped);
  }, []);

  const setMetronomeMuted = useCallback((muted: boolean) => {
    metronomeMutedRef.current = muted;
    setMetronomeMutedState(muted);
    metronomeRef.current?.setMuted(muted);
  }, []);

  const setMetronomeVolume = useCallback((volume: number) => {
    const clamped = Math.min(1, Math.max(0, volume));
    metronomeVolumeRef.current = clamped;
    setMetronomeVolumeState(clamped);
    metronomeRef.current?.setVolume(clamped);
  }, []);

  const setToleranceWindows = useCallback((perfectMs: number, toleranceMs: number) => {
    const nextPerfect = Math.min(120, Math.max(10, Math.round(perfectMs)));
    const nextTolerance = Math.min(
      DEFAULT_CAPTURE_WINDOW_MS,
      Math.max(nextPerfect, Math.round(toleranceMs)),
    );
    const nextConfig = {
      perfectWindowMs: nextPerfect,
      toleranceWindowMs: nextTolerance,
      captureWindowMs: Math.max(DEFAULT_CAPTURE_WINDOW_MS, nextTolerance + 40),
    };

    toleranceRef.current = nextConfig;
    setPerfectWindowMs(nextPerfect);
    setToleranceWindowMs(nextTolerance);
    evaluatorRef.current?.setToleranceConfig(nextConfig);
  }, []);

  const subscribeToCursorFrame = useCallback((listener: CursorFrameListener) => {
    cursorListenersRef.current.add(listener);
    return () => {
      cursorListenersRef.current.delete(listener);
    };
  }, []);

  useEffect(() => {
    return () => {
      stopRafLoop();
      metronomeRef.current?.dispose();
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        void audioContextRef.current.close();
      }
    };
  }, [stopRafLoop]);

  const baseBpm = timeline?.getInitialBpm() ?? 120;
  const effectiveBpm = Math.round(baseBpm * playbackRate);

  return {
    playbackState,
    countInBars,
    countInProgress,
    playbackRate,
    effectiveBpm,
    offsetMs,
    metronomeMuted,
    metronomeVolume,
    perfectWindowMs,
    toleranceWindowMs,
    currentMeasureIndex,
    currentTimeMs,
    summary,
    evaluations,
    evaluationVersion,
    play,
    pause,
    stop,
    seekToMeasure,
    setCountInBars,
    setPlaybackRate,
    setManualBpm,
    setOffsetMs,
    setMetronomeMuted,
    setMetronomeVolume,
    setToleranceWindows,
    subscribeToCursorFrame,
  };
}
