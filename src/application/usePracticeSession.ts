import { useCallback, useEffect, useRef, useState } from 'react';
import type { DrumHit } from '../domain/drum/drumHit.ts';
import type { ExpectedDrumNote, ScoreTimeline } from '../domain/score/scoreTimeline.ts';
import type { UserSettings } from '../domain/settings/userSettings.ts';
import {
  DEFAULT_REWIND_POLICY_CONFIG,
  RewindPolicy,
  type RewindDecision,
  type RewindPolicyConfig,
} from '../domain/timing/rewindPolicy.ts';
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
import type { BackingTrackController } from './backingTrackTypes.ts';

export type PracticePlaybackState = 'stopped' | 'counting_in' | 'playing' | 'paused';

export type PlaybackLoopMode = 'none' | 'all' | 'measure' | 'range';

export interface PlaybackLoopState {
  readonly mode: PlaybackLoopMode;
  readonly startMeasureIndex: number;
  readonly endMeasureIndex: number;
}

export interface CountInProgress {
  readonly currentBeat: number;
  readonly totalBeats: number;
  readonly beatInBar: number;
  readonly beatsPerBar: number;
  readonly remainingSeconds: number;
  readonly targetMeasureIndex: number;
}

export interface CursorCountInFrame {
  readonly beatInBar: number;
  readonly beatsPerBar: number;
  readonly currentBeat: number;
  readonly totalBeats: number;
  readonly progress: number;
  readonly beatProgress: number;
  readonly targetMeasureIndex: number;
}

export interface RewindBannerState {
  readonly kind: 'rewind' | 'max_repeats_paused' | 'max_repeats_continued';
  readonly message: string;
}

export const DEFAULT_COUNT_IN_BARS = 1;

export interface CursorFrameState {
  readonly scoreTimeMs: number;
  readonly cursor: CursorGeometry | null;
  readonly countIn: CursorCountInFrame | null;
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
  const measures = timeline.measures;
  if (measures.length === 0) {
    return 0;
  }

  let low = 0;
  let high = measures.length - 1;
  let result = 0;

  while (low <= high) {
    const mid = (low + high) >>> 1;
    const measure = measures[mid];
    if (measure && measure.startTimeMs <= scoreTimeMs + 1) {
      result = measure.measureIndex;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return result;
}

interface UsePracticeSessionParams {
  readonly timeline: ScoreTimeline | null;
  readonly visualLayout: ScoreVisualLayout | null;
  readonly subscribeToHits: (listener: (hit: DrumHit) => void) => () => void;
  readonly backingTrack?: BackingTrackController;
  readonly persistedSettings?: UserSettings;
  readonly onPersistSettings?: (
    updater: Partial<UserSettings> | ((prev: UserSettings) => UserSettings),
  ) => void;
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
  readonly backingTrackEnabled: boolean;
  readonly backingTrackVolume: number;
  readonly backingTrackOffsetMs: number;
  readonly perfectWindowMs: number;
  readonly toleranceWindowMs: number;
  readonly rewindConfig: RewindPolicyConfig;
  readonly rewindBanner: RewindBannerState | null;
  readonly playbackLoop: PlaybackLoopState;
  readonly currentMeasureIndex: number;
  readonly currentTimeMs: number;
  readonly summary: TimingSessionSummary;
  readonly evaluations: ReadonlyMap<string, NoteEvaluation>;
  readonly evaluationVersion: number;
  readonly play: () => Promise<void>;
  readonly pause: () => void;
  readonly stop: () => void;
  readonly seekToMeasure: (measureIndex: number) => void;
  readonly setLoopNone: () => void;
  readonly setLoopAll: () => void;
  readonly setLoopMeasure: (measureIndex: number) => void;
  readonly setLoopRange: (startMeasureIndex: number, endMeasureIndex: number) => void;
  readonly setCountInBars: (bars: number) => void;
  readonly setPlaybackRate: (rate: number) => void;
  readonly setManualBpm: (bpm: number) => void;
  readonly setOffsetMs: (offsetMs: number) => void;
  readonly setMetronomeMuted: (muted: boolean) => void;
  readonly setMetronomeVolume: (volume: number) => void;
  readonly setBackingTrackEnabled: (enabled: boolean) => void;
  readonly setBackingTrackVolume: (volume: number) => void;
  readonly setBackingTrackOffsetMs: (offsetMs: number) => void;
  readonly setToleranceWindows: (perfectMs: number, toleranceMs: number) => void;
  readonly toggleRewindEnabled: () => void;
  readonly updateRewindConfig: (partial: Partial<RewindPolicyConfig>) => void;
  readonly dismissRewindBanner: () => void;
  readonly subscribeToCursorFrame: (listener: CursorFrameListener) => () => void;
}

/** Coordena MasterClock, MetronomeEngine, alphaSynth, TimingEvaluator e RewindPolicy. */
export function usePracticeSession({
  timeline,
  visualLayout,
  subscribeToHits,
  backingTrack,
  persistedSettings,
  onPersistSettings,
}: UsePracticeSessionParams): UsePracticeSessionResult {
  const [playbackState, setPlaybackState] = useState<PracticePlaybackState>('stopped');
  const [internalCountInBars, setInternalCountInBars] = useState<number>(
    persistedSettings?.countInBars ?? DEFAULT_COUNT_IN_BARS,
  );
  const [countInProgress, setCountInProgress] = useState<CountInProgress | null>(null);
  const [playbackRate, setPlaybackRateState] = useState<number>(1.0);
  const [internalOffsetMs, setInternalOffsetMs] = useState<number>(
    persistedSettings?.offsetMs ?? 0,
  );
  const [internalMetronomeMuted, setInternalMetronomeMuted] = useState<boolean>(
    persistedSettings?.metronomeMuted ?? false,
  );
  const [internalMetronomeVolume, setInternalMetronomeVolume] = useState<number>(
    persistedSettings?.metronomeVolume ?? 0.7,
  );
  const [internalBackingTrackEnabled, setInternalBackingTrackEnabled] = useState<boolean>(
    persistedSettings?.backingTrackEnabled ?? true,
  );
  const [internalBackingTrackVolume, setInternalBackingTrackVolume] = useState<number>(
    persistedSettings?.backingTrackVolume ?? 0.75,
  );
  const [internalBackingTrackOffsetMs, setInternalBackingTrackOffsetMs] = useState<number>(
    persistedSettings?.backingTrackOffsetMs ?? 0,
  );
  const [internalPerfectWindowMs, setInternalPerfectWindowMs] = useState<number>(
    persistedSettings?.perfectWindowMs ?? DEFAULT_PERFECT_WINDOW_MS,
  );
  const [internalToleranceWindowMs, setInternalToleranceWindowMs] = useState<number>(
    persistedSettings?.toleranceWindowMs ?? DEFAULT_TOLERANCE_WINDOW_MS,
  );
  const [internalRewindConfig, setInternalRewindConfig] = useState<RewindPolicyConfig>(
    persistedSettings?.rewind ?? DEFAULT_REWIND_POLICY_CONFIG,
  );

  const countInBars = persistedSettings?.countInBars ?? internalCountInBars;
  const offsetMs = persistedSettings?.offsetMs ?? internalOffsetMs;
  const metronomeMuted = persistedSettings?.metronomeMuted ?? internalMetronomeMuted;
  const metronomeVolume = persistedSettings?.metronomeVolume ?? internalMetronomeVolume;
  const backingTrackEnabled = persistedSettings?.backingTrackEnabled ?? internalBackingTrackEnabled;
  const backingTrackVolume = persistedSettings?.backingTrackVolume ?? internalBackingTrackVolume;
  const backingTrackOffsetMs =
    persistedSettings?.backingTrackOffsetMs ?? internalBackingTrackOffsetMs;
  const perfectWindowMs = persistedSettings?.perfectWindowMs ?? internalPerfectWindowMs;
  const toleranceWindowMs = persistedSettings?.toleranceWindowMs ?? internalToleranceWindowMs;
  const rewindConfig = persistedSettings?.rewind ?? internalRewindConfig;

  const [rewindBanner, setRewindBanner] = useState<RewindBannerState | null>(null);
  const [playbackLoop, setPlaybackLoop] = useState<PlaybackLoopState>({
    mode: 'none',
    startMeasureIndex: 0,
    endMeasureIndex: 0,
  });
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
  const rewindPolicyRef = useRef<RewindPolicy>(new RewindPolicy(rewindConfig));
  const timelineRef = useRef<ScoreTimeline | null>(null);
  const noteByIdRef = useRef<Map<string, ExpectedDrumNote>>(new Map());
  const visualLayoutRef = useRef<ScoreVisualLayout | null>(null);
  const playbackStateRef = useRef<PracticePlaybackState>('stopped');
  const countInBarsRef = useRef<number>(countInBars);
  const playbackRateRef = useRef<number>(1.0);
  const offsetMsRef = useRef<number>(offsetMs);
  const metronomeMutedRef = useRef<boolean>(metronomeMuted);
  const metronomeVolumeRef = useRef<number>(metronomeVolume);
  const backingTrackRef = useRef<BackingTrackController | undefined>(backingTrack);
  const backingTrackEnabledRef = useRef<boolean>(backingTrackEnabled);
  const backingTrackVolumeRef = useRef<number>(backingTrackVolume);
  const backingTrackOffsetMsRef = useRef<number>(backingTrackOffsetMs);
  const lastBackingDriftResyncRef = useRef<number>(0);
  const playbackLoopRef = useRef<PlaybackLoopState>(playbackLoop);
  const toleranceRef = useRef({
    perfectWindowMs,
    toleranceWindowMs,
    captureWindowMs: Math.max(DEFAULT_CAPTURE_WINDOW_MS, toleranceWindowMs + 40),
  });

  const cursorListenersRef = useRef<Set<CursorFrameListener>>(new Set());
  const rafIdRef = useRef<number | null>(null);
  const startRafLoopRef = useRef<() => void>(() => {});
  const lastUiMeasureRef = useRef<number>(-1);
  const pendingMissFlushRef = useRef<boolean>(false);
  const lastMissFlushAtRef = useRef<number>(0);

  timelineRef.current = timeline;
  visualLayoutRef.current = visualLayout;
  backingTrackRef.current = backingTrack;

  useEffect(() => {
    backingTrackEnabledRef.current = backingTrackEnabled;
  }, [backingTrackEnabled]);

  useEffect(() => {
    backingTrackVolumeRef.current = backingTrackVolume;
    backingTrackRef.current?.setMasterVolume(backingTrackVolume);
  }, [backingTrackVolume]);

  useEffect(() => {
    backingTrackOffsetMsRef.current = backingTrackOffsetMs;
  }, [backingTrackOffsetMs]);

  useEffect(() => {
    playbackLoopRef.current = playbackLoop;
  }, [playbackLoop]);

  useEffect(() => {
    countInBarsRef.current = countInBars;
  }, [countInBars]);

  useEffect(() => {
    offsetMsRef.current = offsetMs;
    masterClockRef.current?.setOffsetMs(offsetMs);
  }, [offsetMs]);

  useEffect(() => {
    metronomeMutedRef.current = metronomeMuted;
    metronomeRef.current?.setMuted(metronomeMuted);
  }, [metronomeMuted]);

  useEffect(() => {
    metronomeVolumeRef.current = metronomeVolume;
    metronomeRef.current?.setVolume(metronomeVolume);
  }, [metronomeVolume]);

  useEffect(() => {
    const nextConfig = {
      perfectWindowMs,
      toleranceWindowMs,
      captureWindowMs: Math.max(DEFAULT_CAPTURE_WINDOW_MS, toleranceWindowMs + 40),
    };
    toleranceRef.current = nextConfig;
    evaluatorRef.current?.setToleranceConfig(nextConfig);
  }, [perfectWindowMs, toleranceWindowMs]);

  useEffect(() => {
    rewindPolicyRef.current.updateConfig(rewindConfig);
    if (!rewindConfig.enabled) {
      rewindPolicyRef.current.reset();
      setRewindBanner(null);
    }
  }, [rewindConfig]);

  const emitCursorFrame = useCallback(
    (scoreTimeMs: number, countIn: CursorCountInFrame | null = null) => {
      const activeTimeline = timelineRef.current;
      const activeLayout = visualLayoutRef.current;
      let cursor: CursorGeometry | null = null;

      if (activeTimeline && activeLayout) {
        const clampedMs = Math.min(Math.max(0, scoreTimeMs), activeTimeline.getTotalDurationMs());
        const tick = activeTimeline.tempoMap.msToTick(clampedMs);
        cursor = computeCursorGeometry(activeLayout, tick);
      }

      const frame: CursorFrameState = { scoreTimeMs, cursor, countIn };
      for (const listener of cursorListenersRef.current) {
        listener(frame);
      }
    },
    [],
  );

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
    pendingMissFlushRef.current = false;
    lastMissFlushAtRef.current = performance.now();
    const evaluator = evaluatorRef.current;
    if (!evaluator) {
      setSummary(EMPTY_SUMMARY);
      setEvaluations(EMPTY_EVALUATIONS);
      return;
    }
    setSummary(evaluator.getSummary());
    setEvaluations(evaluator.getAllEvaluations());
    setEvaluationVersion((prev) => prev + 1);
  }, []);

  const syncBackingTrackToScoreMs = useCallback((scoreMs: number) => {
    const controller = backingTrackRef.current;
    const activeTimeline = timelineRef.current;
    if (!controller || !activeTimeline) {
      return;
    }

    const targetMs = Math.max(
      0,
      scoreMs + backingTrackOffsetMsRef.current * playbackRateRef.current,
    );
    const linearTick = activeTimeline.tempoMap.msToTick(targetMs);
    controller.setLinearTickPosition(linearTick);
  }, []);

  const startBackingTrackAt = useCallback(
    (scoreMs: number) => {
      const controller = backingTrackRef.current;
      if (
        !controller ||
        !backingTrackEnabledRef.current ||
        !controller.isReady() ||
        !controller.hasAudibleTrack()
      ) {
        return;
      }

      controller.setPlaybackSpeed(playbackRateRef.current);
      controller.setMasterVolume(backingTrackVolumeRef.current);
      syncBackingTrackToScoreMs(scoreMs);
      controller.play();
    },
    [syncBackingTrackToScoreMs],
  );

  const pause = useCallback(() => {
    const clock = masterClockRef.current;
    if (playbackStateRef.current === 'counting_in') {
      stopRafLoop();
      metronomeRef.current?.stop();
      backingTrackRef.current?.pause();
      playbackStateRef.current = 'paused';
      setCountInProgress(null);
      setPlaybackState('paused');
      emitCursorFrame(clock?.getCurrentScoreTimeMs() ?? 0, null);
      return;
    }

    if (!clock || playbackStateRef.current !== 'playing') {
      return;
    }

    stopRafLoop();
    clock.pause();
    metronomeRef.current?.stop();
    backingTrackRef.current?.pause();
    playbackStateRef.current = 'paused';
    setPlaybackState('paused');

    const pausedMs = clock.getCurrentScoreTimeMs();
    if (pendingMissFlushRef.current) {
      syncSummaryFromEvaluator();
    }
    setCurrentTimeMs(pausedMs);
    emitCursorFrame(pausedMs);
  }, [emitCursorFrame, stopRafLoop, syncSummaryFromEvaluator]);

  const beginPlaybackAt = useCallback(
    async (targetScoreMs: number, bars: number) => {
      const activeTimeline = timelineRef.current;
      if (!activeTimeline) {
        return;
      }

      backingTrackRef.current?.activateAudio();
      await ensureAudioEngine();
      const audioContext = audioContextRef.current;
      const clock = masterClockRef.current;
      const metronome = metronomeRef.current;
      if (!audioContext || !clock || !metronome) {
        return;
      }

      const clampedTargetMs = Math.max(0, targetScoreMs);

      if (bars <= 0) {
        clock.stop(clampedTargetMs);
        clock.play();
        metronome.start();
        startBackingTrackAt(clampedTargetMs);
        playbackStateRef.current = 'playing';
        setCountInProgress(null);
        setPlaybackState('playing');
        startRafLoopRef.current();
        return;
      }

      backingTrackRef.current?.pause();
      if (
        backingTrackEnabledRef.current &&
        backingTrackRef.current?.isReady() &&
        backingTrackRef.current.hasAudibleTrack()
      ) {
        syncBackingTrackToScoreMs(clampedTargetMs);
      }

      clock.stop(clampedTargetMs);
      const measureIndex = findMeasureIndexAtTime(activeTimeline, clampedTargetMs);
      const measure = activeTimeline.getMeasure(measureIndex) ?? activeTimeline.measures[0];
      const numerator = measure?.timeSignatureNumerator ?? 4;
      const denominator = measure?.timeSignatureDenominator ?? 4;
      const measureBpm = measure?.tempoBpm ?? activeTimeline.getInitialBpm();

      const totalBeats = bars * numerator;
      const beatDurationSec = (60 / (measureBpm * playbackRateRef.current)) * (4 / denominator);
      const totalCountInDurationSec = Math.max(0.001, totalBeats * beatDurationSec);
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
        beatInBar: 1,
        beatsPerBar: numerator,
        remainingSeconds: Math.max(0, targetPlayAudioSec - audioContext.currentTime),
        targetMeasureIndex: measureIndex,
      });

      emitCursorFrame(clampedTargetMs, {
        beatInBar: 1,
        beatsPerBar: numerator,
        currentBeat: 1,
        totalBeats,
        progress: 0,
        beatProgress: 0,
        targetMeasureIndex: measureIndex,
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
          startBackingTrackAt(clampedTargetMs);
          playbackStateRef.current = 'playing';
          setCountInProgress(null);
          setPlaybackState('playing');
          emitCursorFrame(clampedTargetMs, null);
          startRafLoopRef.current();
          return;
        }

        const elapsedSinceStart = Math.max(0, nowAudioSec - startAudioSec);
        const beatIndexZero = Math.min(
          totalBeats - 1,
          Math.floor(elapsedSinceStart / beatDurationSec),
        );
        const currentBeat = beatIndexZero + 1;
        const beatInBar = (beatIndexZero % numerator) + 1;
        const progress = Math.min(1, elapsedSinceStart / totalCountInDurationSec);
        const beatProgress = Math.min(
          1,
          Math.max(0, (elapsedSinceStart - beatIndexZero * beatDurationSec) / beatDurationSec),
        );
        const remainingSeconds = Math.max(0, targetPlayAudioSec - nowAudioSec);

        emitCursorFrame(clampedTargetMs, {
          beatInBar,
          beatsPerBar: numerator,
          currentBeat,
          totalBeats,
          progress,
          beatProgress,
          targetMeasureIndex: measureIndex,
        });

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
            beatInBar,
            beatsPerBar: numerator,
            remainingSeconds: roundedSec,
            targetMeasureIndex: measureIndex,
          };
        });

        rafIdRef.current = window.requestAnimationFrame(tickCountIn);
      };

      rafIdRef.current = window.requestAnimationFrame(tickCountIn);
    },
    [
      emitCursorFrame,
      ensureAudioEngine,
      startBackingTrackAt,
      stopRafLoop,
      syncBackingTrackToScoreMs,
    ],
  );

  const handleRewindDecision = useCallback(
    (decision: RewindDecision): boolean => {
      if (decision.action === 'none') {
        return false;
      }

      if (decision.action === 'pause_max_repeats') {
        pause();
        setRewindBanner({
          kind: 'max_repeats_paused',
          message: `Limite de ${decision.repeatCount} repetições atingido no Compasso ${decision.targetMeasureIndex + 1}. Pressione Espaço para tentar novamente.`,
        });
        return true;
      }

      if (decision.action === 'skip_max_repeats') {
        setRewindBanner({
          kind: 'max_repeats_continued',
          message: `Limite de ${decision.repeatCount} repetições atingido; seguindo adiante na leitura.`,
        });
        return false;
      }

      stopRafLoop();
      metronomeRef.current?.stop();
      backingTrackRef.current?.pause();
      masterClockRef.current?.stop(decision.targetScoreTimeMs);
      evaluatorRef.current?.resetFromScoreTime(decision.targetScoreTimeMs);
      syncSummaryFromEvaluator();

      lastUiMeasureRef.current = decision.targetMeasureIndex;
      setCurrentMeasureIndex(decision.targetMeasureIndex);
      setCurrentTimeMs(decision.targetScoreTimeMs);
      emitCursorFrame(decision.targetScoreTimeMs);

      const reasonLabel = decision.errorReason === 'miss' ? 'Nota perdida' : 'Fora da tolerância';
      const attemptLabel =
        decision.maxRepeats > 0
          ? `${decision.repeatNumber}/${decision.maxRepeats}`
          : `${decision.repeatNumber}`;

      setRewindBanner({
        kind: 'rewind',
        message: `Retorno automático (${reasonLabel}): voltando ao Compasso ${decision.targetMeasureIndex + 1} (tentativa ${attemptLabel}).`,
      });

      void beginPlaybackAt(decision.targetScoreTimeMs, decision.countInBars);
      return true;
    },
    [beginPlaybackAt, emitCursorFrame, pause, stopRafLoop, syncSummaryFromEvaluator],
  );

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
      const audibleScoreTimeMs = clock.getAudibleScoreTimeMs();
      emitCursorFrame(audibleScoreTimeMs);

      const measureIndex = findMeasureIndexAtTime(activeTimeline, audibleScoreTimeMs);
      if (measureIndex !== lastUiMeasureRef.current) {
        lastUiMeasureRef.current = measureIndex;
        setCurrentMeasureIndex(measureIndex);
        rewindPolicyRef.current.notifyProgress(measureIndex);
      }

      if (evaluator) {
        const missed = evaluator.advanceTime(audibleScoreTimeMs, playbackRateRef.current);
        if (missed.length > 0) {
          const firstMissed = missed[0];
          const missedNote = firstMissed ? noteByIdRef.current.get(firstMissed.noteId) : undefined;
          if (missedNote) {
            const decision = rewindPolicyRef.current.evaluateError({
              timeline: activeTimeline,
              errorMeasureIndex: missedNote.measureIndex,
              errorScoreTimeMs: missedNote.targetTimeMs,
              nowRealMs: performance.now(),
              reason: 'miss',
            });
            if (handleRewindDecision(decision)) {
              return;
            }
          }
          pendingMissFlushRef.current = true;
        }
      }

      if (pendingMissFlushRef.current && performance.now() - lastMissFlushAtRef.current >= 200) {
        syncSummaryFromEvaluator();
      }

      const activeLoop = playbackLoopRef.current;
      const activeRewindConfig = rewindPolicyRef.current.getConfig();
      const maxIndex = Math.max(0, activeTimeline.measures.length - 1);

      let loopStartIdx: number | null = null;
      let loopEndIdx: number | null = null;

      if (activeLoop.mode === 'all') {
        loopStartIdx = 0;
        loopEndIdx = maxIndex;
      } else if (activeLoop.mode === 'measure' || activeLoop.mode === 'range') {
        loopStartIdx = Math.min(maxIndex, Math.max(0, activeLoop.startMeasureIndex));
        loopEndIdx = Math.min(maxIndex, Math.max(loopStartIdx, activeLoop.endMeasureIndex));
      } else if (
        activeRewindConfig.enabled &&
        activeRewindConfig.mode === 'passage' &&
        activeRewindConfig.passageStrategy === 'loop_ab'
      ) {
        loopStartIdx = Math.min(maxIndex, Math.max(0, activeRewindConfig.loopStartMeasureIndex));
        loopEndIdx = Math.min(
          maxIndex,
          Math.max(loopStartIdx, activeRewindConfig.loopEndMeasureIndex),
        );
      }

      if (loopStartIdx !== null && loopEndIdx !== null) {
        const startMeasure = activeTimeline.getMeasure(loopStartIdx);
        const endMeasure = activeTimeline.getMeasure(loopEndIdx);

        if (startMeasure && endMeasure) {
          const loopEndMs = endMeasure.startTimeMs + endMeasure.durationMs;
          if (scoreTimeMs >= loopEndMs) {
            const overshootMs = Math.min(35, Math.max(0, scoreTimeMs - loopEndMs));
            clock.seekToScoreMs(startMeasure.startTimeMs + overshootMs);
            metronomeRef.current?.resync(true);
            if (
              backingTrackEnabledRef.current &&
              backingTrackRef.current?.isReady() &&
              backingTrackRef.current.hasAudibleTrack()
            ) {
              syncBackingTrackToScoreMs(startMeasure.startTimeMs);
            }
            evaluator?.resetFromScoreTime(startMeasure.startTimeMs);
            syncSummaryFromEvaluator();
            rewindPolicyRef.current.reset();

            lastUiMeasureRef.current = startMeasure.measureIndex;
            setCurrentMeasureIndex(startMeasure.measureIndex);
            setCurrentTimeMs(startMeasure.startTimeMs);
            emitCursorFrame(clock.getAudibleScoreTimeMs());

            rafIdRef.current = window.requestAnimationFrame(tickFrame);
            return;
          }
        }
      }

      const endThresholdMs =
        activeTimeline.getTotalDurationMs() +
        toleranceRef.current.captureWindowMs * playbackRateRef.current;

      if (scoreTimeMs >= endThresholdMs) {
        clock.stop(0);
        metronomeRef.current?.stop();
        backingTrackRef.current?.stop();
        rewindPolicyRef.current.reset();
        if (pendingMissFlushRef.current) {
          syncSummaryFromEvaluator();
        }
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
  }, [
    emitCursorFrame,
    handleRewindDecision,
    stopRafLoop,
    syncBackingTrackToScoreMs,
    syncSummaryFromEvaluator,
  ]);

  useEffect(() => {
    startRafLoopRef.current = startRafLoop;
  }, [startRafLoop]);

  useEffect(() => {
    stopRafLoop();
    metronomeRef.current?.stop();
    masterClockRef.current?.stop(0);
    rewindPolicyRef.current.reset();
    playbackStateRef.current = 'stopped';
    setPlaybackState('stopped');
    setCountInProgress(null);
    setRewindBanner(null);
    setPlaybackLoop({ mode: 'none', startMeasureIndex: 0, endMeasureIndex: 0 });
    setCurrentMeasureIndex(0);
    setCurrentTimeMs(0);
    lastUiMeasureRef.current = 0;
    pendingMissFlushRef.current = false;

    if (!timeline) {
      noteByIdRef.current = new Map();
      evaluatorRef.current = null;
      metronomeRef.current?.setTimeline(null);
      setSummary(EMPTY_SUMMARY);
      setEvaluations(EMPTY_EVALUATIONS);
      setEvaluationVersion((prev) => prev + 1);
      emitCursorFrame(0);
      return;
    }

    const noteMap = new Map<string, ExpectedDrumNote>();
    for (const note of timeline.notes) {
      noteMap.set(note.id, note);
    }
    noteByIdRef.current = noteMap;

    const maxMeasureIndex = Math.max(0, timeline.measures.length - 1);
    const currentPolicyConfig = rewindPolicyRef.current.getConfig();
    const clampedStart = Math.min(maxMeasureIndex, currentPolicyConfig.loopStartMeasureIndex);
    const clampedEnd = Math.max(
      clampedStart,
      Math.min(
        maxMeasureIndex,
        currentPolicyConfig.loopEndMeasureIndex === 0 && maxMeasureIndex > 0
          ? 1
          : currentPolicyConfig.loopEndMeasureIndex,
      ),
    );
    if (
      clampedStart !== currentPolicyConfig.loopStartMeasureIndex ||
      clampedEnd !== currentPolicyConfig.loopEndMeasureIndex
    ) {
      const updated = rewindPolicyRef.current.updateConfig({
        loopStartMeasureIndex: clampedStart,
        loopEndMeasureIndex: clampedEnd,
      });
      if (onPersistSettings) {
        onPersistSettings({ rewind: updated });
      } else {
        setInternalRewindConfig(updated);
      }
    }

    const evaluator = new TimingEvaluator(timeline, toleranceRef.current);
    evaluatorRef.current = evaluator;
    metronomeRef.current?.setTimeline(timeline);
    setSummary(evaluator.getSummary());
    setEvaluations(new Map(evaluator.getAllEvaluations()));
    setEvaluationVersion((prev) => prev + 1);
    emitCursorFrame(0);
  }, [timeline, emitCursorFrame, stopRafLoop, onPersistSettings]);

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
      const activeTimeline = timelineRef.current;
      if (!clock || !evaluator || !activeTimeline) {
        return;
      }

      const hitScoreTimeMs = clock.performanceMsToScoreTimeMs(hit.timestampMs);
      const result = evaluator.evaluateHit(hit, hitScoreTimeMs, playbackRateRef.current);
      syncSummaryFromEvaluator();

      if (result.kind === 'matched' && !result.evaluation.withinTolerance) {
        const decision = rewindPolicyRef.current.evaluateError({
          timeline: activeTimeline,
          errorMeasureIndex: result.note.measureIndex,
          errorScoreTimeMs: result.note.targetTimeMs,
          nowRealMs: performance.now(),
          reason: 'out_of_tolerance',
        });
        handleRewindDecision(decision);
      }
    });
  }, [handleRewindDecision, subscribeToHits, syncSummaryFromEvaluator]);

  const play = useCallback(async () => {
    if (playbackStateRef.current === 'playing' || playbackStateRef.current === 'counting_in') {
      return;
    }

    setRewindBanner(null);

    if (playbackStateRef.current === 'stopped' && evaluatorRef.current) {
      evaluatorRef.current.reset();
      rewindPolicyRef.current.reset();
      syncSummaryFromEvaluator();
    }

    let targetScoreMs = masterClockRef.current?.getCurrentScoreTimeMs() ?? 0;
    const activeLoop = playbackLoopRef.current;
    const activeTimeline = timelineRef.current;
    if (activeTimeline && (activeLoop.mode === 'measure' || activeLoop.mode === 'range')) {
      const startMeasure = activeTimeline.getMeasure(activeLoop.startMeasureIndex);
      const endMeasure = activeTimeline.getMeasure(activeLoop.endMeasureIndex);
      if (startMeasure && endMeasure) {
        const endMs = endMeasure.startTimeMs + endMeasure.durationMs;
        if (targetScoreMs < startMeasure.startTimeMs || targetScoreMs >= endMs) {
          targetScoreMs = startMeasure.startTimeMs;
          masterClockRef.current?.seekToScoreMs(targetScoreMs);
          evaluatorRef.current?.resetFromScoreTime(targetScoreMs);
          setCurrentMeasureIndex(startMeasure.measureIndex);
          setCurrentTimeMs(targetScoreMs);
          emitCursorFrame(targetScoreMs);
        }
      }
    }

    await beginPlaybackAt(targetScoreMs, countInBarsRef.current);
  }, [beginPlaybackAt, emitCursorFrame, syncSummaryFromEvaluator]);

  const stop = useCallback(() => {
    stopRafLoop();
    masterClockRef.current?.stop(0);
    metronomeRef.current?.stop();
    backingTrackRef.current?.stop();
    evaluatorRef.current?.reset();
    rewindPolicyRef.current.reset();

    playbackStateRef.current = 'stopped';
    setCountInProgress(null);
    setRewindBanner(null);
    setPlaybackState('stopped');
    setCurrentMeasureIndex(0);
    setCurrentTimeMs(0);
    lastUiMeasureRef.current = 0;
    pendingMissFlushRef.current = false;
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

      if (playbackStateRef.current === 'counting_in') {
        stopRafLoop();
        metronomeRef.current?.stop();
        backingTrackRef.current?.pause();
        playbackStateRef.current = 'paused';
        setCountInProgress(null);
        setPlaybackState('paused');
      }

      masterClockRef.current?.seekToScoreMs(measure.startTimeMs);
      metronomeRef.current?.resync(true);
      if (
        backingTrackEnabledRef.current &&
        backingTrackRef.current?.isReady() &&
        backingTrackRef.current.hasAudibleTrack()
      ) {
        syncBackingTrackToScoreMs(measure.startTimeMs);
      }
      evaluatorRef.current?.resetFromScoreTime(measure.startTimeMs);
      rewindPolicyRef.current.reset();
      syncSummaryFromEvaluator();

      lastUiMeasureRef.current = measure.measureIndex;
      setCurrentMeasureIndex(measure.measureIndex);
      setCurrentTimeMs(measure.startTimeMs);
      emitCursorFrame(measure.startTimeMs);
    },
    [emitCursorFrame, stopRafLoop, syncBackingTrackToScoreMs, syncSummaryFromEvaluator],
  );

  const setCountInBars = useCallback(
    (bars: number) => {
      const clamped = Math.min(4, Math.max(0, Math.round(bars)));
      countInBarsRef.current = clamped;
      if (onPersistSettings) {
        onPersistSettings({ countInBars: clamped });
      } else {
        setInternalCountInBars(clamped);
      }
    },
    [onPersistSettings],
  );

  const setPlaybackRate = useCallback((rate: number) => {
    const clamped = Number(Math.min(1.5, Math.max(0.4, rate)).toFixed(2));
    playbackRateRef.current = clamped;
    setPlaybackRateState(clamped);
    masterClockRef.current?.setPlaybackRate(clamped);
    metronomeRef.current?.resync();
    backingTrackRef.current?.setPlaybackSpeed(clamped);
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

  const setOffsetMs = useCallback(
    (nextOffsetMs: number) => {
      const clamped = Math.round(Math.min(250, Math.max(-250, nextOffsetMs)));
      offsetMsRef.current = clamped;
      masterClockRef.current?.setOffsetMs(clamped);
      if (onPersistSettings) {
        onPersistSettings({ offsetMs: clamped });
      } else {
        setInternalOffsetMs(clamped);
      }
    },
    [onPersistSettings],
  );

  const setMetronomeMuted = useCallback(
    (muted: boolean) => {
      metronomeMutedRef.current = muted;
      metronomeRef.current?.setMuted(muted);
      if (onPersistSettings) {
        onPersistSettings({ metronomeMuted: muted });
      } else {
        setInternalMetronomeMuted(muted);
      }
    },
    [onPersistSettings],
  );

  const setMetronomeVolume = useCallback(
    (volume: number) => {
      const clamped = Number(Math.min(1, Math.max(0, volume)).toFixed(2));
      metronomeVolumeRef.current = clamped;
      metronomeRef.current?.setVolume(clamped);
      if (onPersistSettings) {
        onPersistSettings({ metronomeVolume: clamped });
      } else {
        setInternalMetronomeVolume(clamped);
      }
    },
    [onPersistSettings],
  );

  const setBackingTrackEnabled = useCallback(
    (enabled: boolean) => {
      backingTrackEnabledRef.current = enabled;
      if (enabled) {
        if (playbackStateRef.current === 'playing') {
          startBackingTrackAt(masterClockRef.current?.getCurrentScoreTimeMs() ?? 0);
        }
      } else {
        backingTrackRef.current?.pause();
      }
      if (onPersistSettings) {
        onPersistSettings({ backingTrackEnabled: enabled });
      } else {
        setInternalBackingTrackEnabled(enabled);
      }
    },
    [onPersistSettings, startBackingTrackAt],
  );

  const setBackingTrackVolume = useCallback(
    (volume: number) => {
      const clamped = Number(Math.min(1, Math.max(0, volume)).toFixed(2));
      backingTrackVolumeRef.current = clamped;
      backingTrackRef.current?.setMasterVolume(clamped);
      if (onPersistSettings) {
        onPersistSettings({ backingTrackVolume: clamped });
      } else {
        setInternalBackingTrackVolume(clamped);
      }
    },
    [onPersistSettings],
  );

  const setBackingTrackOffsetMs = useCallback(
    (nextOffsetMs: number) => {
      const clamped = Math.round(Math.min(200, Math.max(-200, nextOffsetMs)));
      backingTrackOffsetMsRef.current = clamped;
      if (playbackStateRef.current === 'playing' && backingTrackEnabledRef.current) {
        syncBackingTrackToScoreMs(masterClockRef.current?.getCurrentScoreTimeMs() ?? 0);
      }
      if (onPersistSettings) {
        onPersistSettings({ backingTrackOffsetMs: clamped });
      } else {
        setInternalBackingTrackOffsetMs(clamped);
      }
    },
    [onPersistSettings, syncBackingTrackToScoreMs],
  );

  useEffect(() => {
    if (!backingTrack) {
      return;
    }

    return backingTrack.subscribeToPositionChanged((synthLinearTick, isSeek) => {
      if (
        isSeek ||
        playbackStateRef.current !== 'playing' ||
        !backingTrackEnabledRef.current ||
        !backingTrack.hasAudibleTrack()
      ) {
        return;
      }

      const activeTimeline = timelineRef.current;
      const clock = masterClockRef.current;
      if (!activeTimeline || !clock) {
        return;
      }

      const synthMs = activeTimeline.tempoMap.tickToMs(synthLinearTick);
      const expectedMs = Math.max(
        0,
        clock.getCurrentScoreTimeMs() + backingTrackOffsetMsRef.current * playbackRateRef.current,
      );

      if (Math.abs(synthMs - expectedMs) > 80) {
        const now = performance.now();
        if (now - lastBackingDriftResyncRef.current >= 500) {
          lastBackingDriftResyncRef.current = now;
          syncBackingTrackToScoreMs(clock.getCurrentScoreTimeMs());
        }
      }
    });
  }, [backingTrack, syncBackingTrackToScoreMs]);

  const setToleranceWindows = useCallback(
    (perfectMs: number, toleranceMs: number) => {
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
      evaluatorRef.current?.setToleranceConfig(nextConfig);
      if (onPersistSettings) {
        onPersistSettings({
          perfectWindowMs: nextPerfect,
          toleranceWindowMs: nextTolerance,
        });
      } else {
        setInternalPerfectWindowMs(nextPerfect);
        setInternalToleranceWindowMs(nextTolerance);
      }
    },
    [onPersistSettings],
  );

  const updateRewindConfig = useCallback(
    (partial: Partial<RewindPolicyConfig>) => {
      const current = rewindPolicyRef.current.getConfig();
      const maxMeasureIndex = Math.max(0, (timelineRef.current?.measures.length ?? 1) - 1);

      const nextStart = Math.min(
        maxMeasureIndex,
        Math.max(0, partial.loopStartMeasureIndex ?? current.loopStartMeasureIndex),
      );
      const requestedEnd = partial.loopEndMeasureIndex ?? current.loopEndMeasureIndex;
      const nextEnd = Math.min(maxMeasureIndex, Math.max(nextStart, requestedEnd));

      const updated = rewindPolicyRef.current.updateConfig({
        ...partial,
        loopStartMeasureIndex: nextStart,
        loopEndMeasureIndex: nextEnd,
      });

      if (onPersistSettings) {
        onPersistSettings({ rewind: updated });
      } else {
        setInternalRewindConfig(updated);
      }
    },
    [onPersistSettings],
  );

  const toggleRewindEnabled = useCallback(() => {
    const current = rewindPolicyRef.current.getConfig();
    const updated = rewindPolicyRef.current.updateConfig({ enabled: !current.enabled });
    if (!updated.enabled) {
      rewindPolicyRef.current.reset();
      setRewindBanner(null);
    }
    if (onPersistSettings) {
      onPersistSettings({ rewind: updated });
    } else {
      setInternalRewindConfig(updated);
    }
  }, [onPersistSettings]);

  const dismissRewindBanner = useCallback(() => {
    setRewindBanner(null);
  }, []);

  const setLoopNone = useCallback(() => {
    const next: PlaybackLoopState = { mode: 'none', startMeasureIndex: 0, endMeasureIndex: 0 };
    playbackLoopRef.current = next;
    setPlaybackLoop(next);
  }, []);

  const setLoopAll = useCallback(() => {
    const maxIndex = Math.max(0, (timelineRef.current?.measures.length ?? 1) - 1);
    const next: PlaybackLoopState = {
      mode: 'all',
      startMeasureIndex: 0,
      endMeasureIndex: maxIndex,
    };
    playbackLoopRef.current = next;
    setPlaybackLoop(next);
  }, []);

  const setLoopMeasure = useCallback(
    (measureIndex: number) => {
      const activeTimeline = timelineRef.current;
      const maxIndex = Math.max(0, (activeTimeline?.measures.length ?? 1) - 1);
      const clamped = Math.min(maxIndex, Math.max(0, measureIndex));
      const next: PlaybackLoopState = {
        mode: 'measure',
        startMeasureIndex: clamped,
        endMeasureIndex: clamped,
      };
      playbackLoopRef.current = next;
      setPlaybackLoop(next);
      seekToMeasure(clamped);
    },
    [seekToMeasure],
  );

  const setLoopRange = useCallback(
    (startMeasureIndex: number, endMeasureIndex: number) => {
      const activeTimeline = timelineRef.current;
      const maxIndex = Math.max(0, (activeTimeline?.measures.length ?? 1) - 1);
      const rawStart = Math.min(maxIndex, Math.max(0, startMeasureIndex));
      const rawEnd = Math.min(maxIndex, Math.max(0, endMeasureIndex));
      const start = Math.min(rawStart, rawEnd);
      const end = Math.max(rawStart, rawEnd);
      const next: PlaybackLoopState = {
        mode: start === end ? 'measure' : 'range',
        startMeasureIndex: start,
        endMeasureIndex: end,
      };
      playbackLoopRef.current = next;
      setPlaybackLoop(next);

      if (playbackStateRef.current === 'playing' && activeTimeline) {
        const startMeasure = activeTimeline.getMeasure(start);
        const endMeasure = activeTimeline.getMeasure(end);
        const currentScoreMs = masterClockRef.current?.getCurrentScoreTimeMs();
        if (
          startMeasure &&
          endMeasure &&
          currentScoreMs !== undefined &&
          currentScoreMs >= startMeasure.startTimeMs &&
          currentScoreMs < endMeasure.startTimeMs + endMeasure.durationMs
        ) {
          return;
        }
      }

      seekToMeasure(start);
    },
    [seekToMeasure],
  );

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
    backingTrackEnabled,
    backingTrackVolume,
    backingTrackOffsetMs,
    perfectWindowMs,
    toleranceWindowMs,
    rewindConfig,
    rewindBanner,
    playbackLoop,
    currentMeasureIndex,
    currentTimeMs,
    summary,
    evaluations,
    evaluationVersion,
    play,
    pause,
    stop,
    seekToMeasure,
    setLoopNone,
    setLoopAll,
    setLoopMeasure,
    setLoopRange,
    setCountInBars,
    setPlaybackRate,
    setManualBpm,
    setOffsetMs,
    setMetronomeMuted,
    setMetronomeVolume,
    setBackingTrackEnabled,
    setBackingTrackVolume,
    setBackingTrackOffsetMs,
    setToleranceWindows,
    toggleRewindEnabled,
    updateRewindConfig,
    dismissRewindBanner,
    subscribeToCursorFrame,
  };
}
