import {
  AudioLines,
  Brackets,
  Headphones,
  ListMusic,
  Minimize2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  Settings2,
  SlidersHorizontal,
  Square,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BackingTrackChannelState,
  SoundFontLoadStatus,
} from '../../application/backingTrackTypes.ts';
import type {
  CountInProgress,
  CursorFrameListener,
  PlaybackLoopState,
  PracticePlaybackState,
  RewindBannerState,
} from '../../application/usePracticeSession.ts';
import type {
  MaxRepeatsAction,
  PassageStrategy,
  RewindMode,
  RewindPolicyConfig,
} from '../../domain/timing/rewindPolicy.ts';
import type { TimingSessionSummary } from '../../domain/timing/timingEvaluator.ts';
import { normalizeLoopMeasureRange } from '../../infrastructure/score/scoreVisualLayout.ts';

interface TransportBarProps {
  readonly disabled: boolean;
  readonly playbackState: PracticePlaybackState;
  readonly countInBars: number;
  readonly countInProgress: CountInProgress | null;
  readonly totalMeasures: number;
  readonly currentMeasureIndex: number;
  readonly currentTimeMs: number;
  readonly totalDurationMs: number;
  readonly playbackRate: number;
  readonly effectiveBpm: number;
  readonly offsetMs: number;
  readonly metronomeMuted: boolean;
  readonly metronomeVolume: number;
  readonly backingTrackEnabled: boolean;
  readonly backingTrackVolume: number;
  readonly backingTrackOffsetMs: number;
  readonly mixerTracks: readonly BackingTrackChannelState[];
  readonly soundFontStatus: SoundFontLoadStatus;
  readonly soundFontProgress: number;
  readonly hasNonPercussionTracks: boolean;
  readonly perfectWindowMs: number;
  readonly toleranceWindowMs: number;
  readonly rewindConfig: RewindPolicyConfig;
  readonly rewindBanner: RewindBannerState | null;
  readonly playbackLoop: PlaybackLoopState;
  readonly summary: TimingSessionSummary;
  readonly subscribeToCursorFrame: (listener: CursorFrameListener) => () => void;
  readonly compactMode?: boolean;
  readonly onExitReadingMode?: () => void;
  readonly onPlay: () => void;
  readonly onPause: () => void;
  readonly onStop: () => void;
  readonly onChangeCountInBars: (bars: number) => void;
  readonly onChangePlaybackRate: (rate: number) => void;
  readonly onChangeManualBpm: (bpm: number) => void;
  readonly onChangeOffsetMs: (offsetMs: number) => void;
  readonly onToggleMetronomeMute: (muted: boolean) => void;
  readonly onChangeMetronomeVolume: (volume: number) => void;
  readonly onToggleBackingTrack: (enabled: boolean) => void;
  readonly onChangeBackingTrackVolume: (volume: number) => void;
  readonly onChangeBackingTrackOffsetMs: (offsetMs: number) => void;
  readonly onToggleTrackMute: (trackIndex: number, muted: boolean) => void;
  readonly onToggleTrackSolo: (trackIndex: number, solo: boolean) => void;
  readonly onChangeTrackVolume: (trackIndex: number, volume: number) => void;
  readonly onChangeTolerance: (perfectMs: number, toleranceMs: number) => void;
  readonly onToggleRewindEnabled: () => void;
  readonly onUpdateRewindConfig: (partial: Partial<RewindPolicyConfig>) => void;
  readonly onDismissRewindBanner: () => void;
  readonly onToggleQuickLoop: () => void;
  readonly onSetLoopNone: () => void;
  readonly onSetLoopAll: () => void;
  readonly onSetLoopRange: (startMeasureIndex: number, endMeasureIndex: number) => void;
}

function formatClockMs(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalSeconds = Math.floor(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const tenths = Math.floor((safeMs % 1000) / 100);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths}`;
}

function formatLastHitLabel(summary: TimingSessionSummary): {
  readonly text: string;
  readonly toneClass: string;
} {
  const status = summary.lastHitStatus;
  const delta = summary.lastHitDeltaMs;

  if (!status) {
    return { text: 'Aguardando golpe', toneClass: 'text-neutral-400' };
  }

  if (status === 'extra') {
    return { text: 'Golpe extra', toneClass: 'text-neutral-600' };
  }

  if (delta === null) {
    return { text: 'Sem tempo', toneClass: 'text-neutral-400' };
  }

  const signed = `${delta >= 0 ? '+' : ''}${delta.toFixed(0)} ms`;
  if (status === 'perfect') {
    return { text: `${signed} Perfeito`, toneClass: 'text-emerald-700' };
  }
  if (status === 'early') {
    return { text: `${signed} Adiantado`, toneClass: 'text-amber-700' };
  }
  return { text: `${signed} Atrasado`, toneClass: 'text-amber-700' };
}

const PlaybackClockDisplay = memo(function PlaybackClockDisplay({
  initialTimeMs,
  subscribeToCursorFrame,
}: {
  readonly initialTimeMs: number;
  readonly subscribeToCursorFrame: (listener: CursorFrameListener) => () => void;
}) {
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const lastBucketRef = useRef<number>(Math.floor(Math.max(0, initialTimeMs) / 100));

  useEffect(() => {
    lastBucketRef.current = Math.floor(Math.max(0, initialTimeMs) / 100);
    if (spanRef.current) {
      spanRef.current.textContent = formatClockMs(initialTimeMs);
    }
  }, [initialTimeMs]);

  useEffect(() => {
    return subscribeToCursorFrame((frame) => {
      const safeMs = Math.max(0, frame.scoreTimeMs);
      const bucket = Math.floor(safeMs / 100);
      if (bucket === lastBucketRef.current) {
        return;
      }
      lastBucketRef.current = bucket;
      if (spanRef.current) {
        spanRef.current.textContent = formatClockMs(safeMs);
      }
    });
  }, [subscribeToCursorFrame]);

  return <span ref={spanRef}>{formatClockMs(initialTimeMs)}</span>;
});

export const TransportBar = memo(function TransportBar({
  disabled,
  playbackState,
  countInBars,
  countInProgress,
  totalMeasures,
  currentMeasureIndex,
  currentTimeMs,
  totalDurationMs,
  playbackRate,
  effectiveBpm,
  offsetMs,
  metronomeMuted,
  metronomeVolume,
  backingTrackEnabled,
  backingTrackVolume,
  backingTrackOffsetMs,
  mixerTracks,
  soundFontStatus,
  soundFontProgress,
  hasNonPercussionTracks,
  perfectWindowMs,
  toleranceWindowMs,
  rewindConfig,
  rewindBanner,
  playbackLoop,
  summary,
  subscribeToCursorFrame,
  compactMode = false,
  onExitReadingMode,
  onPlay,
  onPause,
  onStop,
  onChangeCountInBars,
  onChangePlaybackRate,
  onChangeManualBpm,
  onChangeOffsetMs,
  onToggleMetronomeMute,
  onChangeMetronomeVolume,
  onToggleBackingTrack,
  onChangeBackingTrackVolume,
  onChangeBackingTrackOffsetMs,
  onToggleTrackMute,
  onToggleTrackSolo,
  onChangeTrackVolume,
  onChangeTolerance,
  onToggleRewindEnabled,
  onUpdateRewindConfig,
  onDismissRewindBanner,
  onToggleQuickLoop,
  onSetLoopNone,
  onSetLoopAll,
  onSetLoopRange,
}: TransportBarProps) {
  const [showCalibration, setShowCalibration] = useState(false);
  const [showRewindSettings, setShowRewindSettings] = useState(false);
  const [showMixer, setShowMixer] = useState(false);
  const [showLoopSettings, setShowLoopSettings] = useState(false);

  const maxMeasureIndex = Math.max(0, totalMeasures - 1);
  const isRangeLoop = playbackLoop.mode === 'measure' || playbackLoop.mode === 'range';
  const [loopStartDraft, setLoopStartDraft] = useState<number>(
    isRangeLoop ? playbackLoop.startMeasureIndex : Math.min(maxMeasureIndex, currentMeasureIndex),
  );
  const [loopEndDraft, setLoopEndDraft] = useState<number>(
    isRangeLoop ? playbackLoop.endMeasureIndex : Math.min(maxMeasureIndex, currentMeasureIndex),
  );

  useEffect(() => {
    if (playbackLoop.mode === 'measure' || playbackLoop.mode === 'range') {
      setLoopStartDraft(Math.min(maxMeasureIndex, Math.max(0, playbackLoop.startMeasureIndex)));
      setLoopEndDraft(Math.min(maxMeasureIndex, Math.max(0, playbackLoop.endMeasureIndex)));
    } else if (!showLoopSettings) {
      const clampedCurrent = Math.min(maxMeasureIndex, Math.max(0, currentMeasureIndex));
      setLoopStartDraft(clampedCurrent);
      setLoopEndDraft(clampedCurrent);
    }
  }, [
    playbackLoop.mode,
    playbackLoop.startMeasureIndex,
    playbackLoop.endMeasureIndex,
    currentMeasureIndex,
    maxMeasureIndex,
    showLoopSettings,
  ]);

  const applyLoopRange = (nextStart: number, nextEnd: number) => {
    const normalized = normalizeLoopMeasureRange(nextStart, nextEnd, totalMeasures);
    if (!normalized) {
      return;
    }
    setLoopStartDraft(normalized.startMeasureIndex);
    setLoopEndDraft(normalized.endMeasureIndex);
    onSetLoopRange(normalized.startMeasureIndex, normalized.endMeasureIndex);
  };

  const isPlaying = playbackState === 'playing';
  const isCountingIn = playbackState === 'counting_in';
  const speedPercent = Math.round(playbackRate * 100);
  const lastHitBadge = formatLastHitLabel(summary);
  const measureIndices = useMemo(
    () =>
      showRewindSettings
        ? Array.from({ length: Math.max(1, totalMeasures) }, (_, index) => index)
        : [],
    [showRewindSettings, totalMeasures],
  );

  return (
    <section className="border-b border-neutral-100 bg-white py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={disabled}
            onClick={isPlaying || isCountingIn ? onPause : onPlay}
            title="Atalho: Barra de espaço"
            className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-40 ${
              isCountingIn ? 'bg-cyan-700 hover:bg-cyan-800' : 'bg-cyan-600 hover:bg-cyan-700'
            }`}
          >
            {isPlaying ? (
              <Pause className="h-3.5 w-3.5" />
            ) : isCountingIn ? (
              <X className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            <span>
              {isPlaying
                ? 'Pausar'
                : isCountingIn
                  ? 'Cancelar'
                  : playbackState === 'paused'
                    ? 'Retomar'
                    : 'Tocar'}
            </span>
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={onStop}
            title="Parar e voltar ao início"
            aria-label="Parar"
            className="inline-flex min-h-9 cursor-pointer items-center justify-center px-1.5 text-cyan-700 transition hover:text-cyan-900 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Square className="h-3.5 w-3.5" />
          </button>

          <span className="px-1 font-mono text-xs text-neutral-600">
            <strong className="text-neutral-900">
              {totalMeasures > 0 ? currentMeasureIndex + 1 : 0}
            </strong>
            /{totalMeasures}
            <span className="mx-1.5 text-neutral-300">·</span>
            <PlaybackClockDisplay
              initialTimeMs={currentTimeMs}
              subscribeToCursorFrame={subscribeToCursorFrame}
            />{' '}
            / {formatClockMs(totalDurationMs)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          {!compactMode ? (
            <div className="flex items-center gap-1" title="Contagem regressiva inicial">
              <Timer className="h-3.5 w-3.5 text-neutral-400" aria-hidden="true" />
              <select
                id="count-in-select"
                aria-label="Compassos de contagem inicial"
                disabled={disabled || isPlaying || isCountingIn}
                value={countInBars}
                onChange={(event) => onChangeCountInBars(Number(event.target.value))}
                className="border-b border-neutral-200 bg-white py-1 text-xs text-neutral-800 outline-none focus:border-cyan-600 disabled:opacity-50"
              >
                <option value={0}>0 comp.</option>
                <option value={1}>1 comp.</option>
                <option value={2}>2 comp.</option>
                <option value={3}>3 comp.</option>
                <option value={4}>4 comp.</option>
              </select>
            </div>
          ) : null}

          <div className="flex items-center gap-1.5">
            {[0.5, 0.75, 1.0].map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={disabled}
                onClick={() => onChangePlaybackRate(preset)}
                className={`cursor-pointer border-b-2 px-1.5 py-1 font-mono text-[11px] transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  Math.abs(playbackRate - preset) < 0.01
                    ? 'border-cyan-600 font-semibold text-cyan-700'
                    : 'border-transparent text-neutral-500 hover:text-neutral-900'
                }`}
              >
                {Math.round(preset * 100)}%
              </button>
            ))}
            {!compactMode ? (
              <>
                <input
                  aria-label="Velocidade percentual"
                  type="range"
                  disabled={disabled}
                  min={40}
                  max={120}
                  step={5}
                  value={speedPercent}
                  onChange={(event) => onChangePlaybackRate(Number(event.target.value) / 100)}
                  className="w-14 accent-cyan-600"
                />
                <span className="w-8 text-right font-mono text-neutral-700">{speedPercent}%</span>
              </>
            ) : null}
          </div>

          <div className="flex items-center gap-1">
            <label htmlFor="manual-bpm-input" className="text-neutral-400">
              BPM
            </label>
            <input
              id="manual-bpm-input"
              type="number"
              disabled={disabled}
              min={30}
              max={300}
              value={effectiveBpm}
              onChange={(event) => {
                const parsed = Number(event.target.value);
                if (Number.isFinite(parsed) && parsed >= 30 && parsed <= 300) {
                  onChangeManualBpm(parsed);
                }
              }}
              className="w-12 border-b border-neutral-200 bg-white py-0.5 text-right font-mono text-neutral-900 outline-none focus:border-cyan-600 disabled:opacity-40"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleMetronomeMute(!metronomeMuted)}
              title={metronomeMuted ? 'Ativar metrônomo' : 'Silenciar metrônomo'}
              aria-label={metronomeMuted ? 'Ativar metrônomo' : 'Silenciar metrônomo'}
              className={`cursor-pointer p-1 transition ${
                metronomeMuted
                  ? 'text-neutral-400 hover:text-neutral-700'
                  : 'text-cyan-700 hover:text-cyan-900'
              }`}
            >
              {metronomeMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            {!compactMode ? (
              <input
                aria-label="Volume do metrônomo"
                type="range"
                min={0}
                max={100}
                value={Math.round(metronomeVolume * 100)}
                onChange={(event) => onChangeMetronomeVolume(Number(event.target.value) / 100)}
                className="w-12 accent-cyan-600"
              />
            ) : null}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onToggleBackingTrack(!backingTrackEnabled)}
              title={
                backingTrackEnabled
                  ? 'Banda de apoio ativa (clique para silenciar)'
                  : 'Banda de apoio desligada (clique para ativar)'
              }
              aria-label="Alternar banda de apoio"
              className={`inline-flex cursor-pointer items-center gap-1 border-b-2 px-1.5 py-1 font-medium transition ${
                backingTrackEnabled
                  ? 'border-cyan-600 text-cyan-700'
                  : 'border-transparent text-neutral-400 hover:text-neutral-700'
              }`}
            >
              <AudioLines className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {soundFontStatus === 'loading' ? `Banda ${soundFontProgress}%` : 'Banda'}
              </span>
            </button>
            {!compactMode ? (
              <button
                type="button"
                onClick={() => setShowMixer((prev) => !prev)}
                title="Mixer de faixas da banda"
                aria-label="Mixer de faixas da banda"
                className={`cursor-pointer p-1 transition ${
                  showMixer ? 'text-cyan-900' : 'text-cyan-700 hover:text-cyan-900'
                }`}
              >
                <ListMusic className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleQuickLoop}
              title={
                playbackLoop.mode === 'none'
                  ? 'Ativar loop (clique: partitura toda / compasso atual)'
                  : playbackLoop.mode === 'all'
                    ? 'Loop na partitura toda (clique para repetir só o compasso atual)'
                    : playbackLoop.mode === 'measure'
                      ? `Loop no compasso ${playbackLoop.startMeasureIndex + 1} (clique para desligar)`
                      : `Loop no trecho ${playbackLoop.startMeasureIndex + 1}-${playbackLoop.endMeasureIndex + 1} (clique para desligar)`
              }
              aria-label="Alternar loop de reprodução"
              className={`inline-flex cursor-pointer items-center gap-1 border-b-2 px-1.5 py-1 font-medium transition ${
                playbackLoop.mode !== 'none'
                  ? 'border-cyan-600 text-cyan-700'
                  : 'border-transparent text-neutral-400 hover:text-neutral-700'
              }`}
            >
              {playbackLoop.mode === 'measure' ? (
                <Repeat1 className="h-3.5 w-3.5" />
              ) : (
                <Repeat className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {playbackLoop.mode === 'none'
                  ? 'Loop'
                  : playbackLoop.mode === 'all'
                    ? 'Tudo'
                    : playbackLoop.mode === 'measure'
                      ? `Comp. ${playbackLoop.startMeasureIndex + 1}`
                      : `Comp. ${playbackLoop.startMeasureIndex + 1}-${playbackLoop.endMeasureIndex + 1}`}
              </span>
            </button>
            {!compactMode ? (
              <button
                type="button"
                onClick={() => setShowLoopSettings((prev) => !prev)}
                title="Configurar trecho de loop"
                aria-label="Configurar trecho de loop"
                className={`cursor-pointer p-1 transition ${
                  showLoopSettings ? 'text-cyan-900' : 'text-cyan-700 hover:text-cyan-900'
                }`}
              >
                <Brackets className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleRewindEnabled}
              title={
                rewindConfig.enabled
                  ? 'Retorno automático ativo (clique para desativar)'
                  : 'Ativar retorno automático ao errar'
              }
              aria-label="Alternar retorno automático"
              className={`inline-flex cursor-pointer items-center gap-1 border-b-2 px-1.5 py-1 font-medium transition ${
                rewindConfig.enabled
                  ? 'border-cyan-600 text-cyan-700'
                  : 'border-transparent text-neutral-500 hover:text-neutral-800'
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {!rewindConfig.enabled
                  ? 'Retorno'
                  : rewindConfig.mode === 'measure'
                    ? 'Compasso'
                    : 'Trecho'}
              </span>
            </button>
            {!compactMode ? (
              <button
                type="button"
                onClick={() => setShowRewindSettings((prev) => !prev)}
                title="Configurar retorno automático"
                aria-label="Configurar retorno automático"
                className={`cursor-pointer p-1 transition ${
                  showRewindSettings ? 'text-cyan-900' : 'text-cyan-700 hover:text-cyan-900'
                }`}
              >
                <Settings2 className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          {!compactMode ? (
            <button
              type="button"
              onClick={() => setShowCalibration((prev) => !prev)}
              title="Calibração e tolerâncias"
              aria-label="Calibração e tolerâncias"
              className={`cursor-pointer border-b-2 px-1.5 py-1 transition ${
                showCalibration
                  ? 'border-cyan-600 text-cyan-700'
                  : 'border-transparent text-cyan-700 hover:text-cyan-900'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>
          ) : onExitReadingMode ? (
            <button
              type="button"
              onClick={onExitReadingMode}
              title="Sair do modo leitura (Esc)"
              aria-label="Sair do modo leitura"
              className="inline-flex min-h-8 cursor-pointer items-center gap-1 px-1.5 text-xs font-medium text-cyan-700 transition hover:text-cyan-900"
            >
              <Minimize2 className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>

      {isCountingIn && countInProgress ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-l-2 border-cyan-600 px-3 py-1 text-xs text-neutral-800">
          <span className="font-semibold">
            Prepare-se: tempo {countInProgress.currentBeat} de {countInProgress.totalBeats}
          </span>
          <span className="font-mono font-bold text-cyan-700">
            {countInProgress.remainingSeconds.toFixed(1)} s
          </span>
        </div>
      ) : null}

      {rewindBanner ? (
        <div
          className={`mt-2 flex flex-wrap items-center justify-between gap-2 border-l-2 px-3 py-1 text-xs ${
            rewindBanner.kind === 'max_repeats_paused'
              ? 'border-amber-500 text-amber-900'
              : 'border-cyan-600 text-neutral-900'
          }`}
        >
          <span className="font-medium">{rewindBanner.message}</span>
          <button
            type="button"
            onClick={onDismissRewindBanner}
            aria-label="Fechar aviso"
            className="cursor-pointer p-0.5 text-cyan-700 hover:text-cyan-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {!compactMode ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3 pt-1.5 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span>
              <span className="text-neutral-400">Precisão </span>
              <strong className="font-mono text-neutral-900">{summary.accuracyPercent}%</strong>
            </span>
            <span>
              <span className="text-neutral-400">Perfeito </span>
              <strong className="font-mono text-emerald-700">{summary.perfectCount}</strong>
            </span>
            <span>
              <span className="text-neutral-400">Desvio </span>
              <strong className="font-mono text-amber-700">
                {summary.earlyWithinCount + summary.lateWithinCount}
              </strong>
            </span>
            <span>
              <span className="text-neutral-400">Fora/Miss </span>
              <strong className="font-mono text-rose-700">
                {summary.outOfToleranceCount + summary.missCount}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-3 font-mono">
            {summary.averageDeltaMs !== null ? (
              <span className="text-neutral-400">
                Média {summary.averageDeltaMs >= 0 ? '+' : ''}
                {summary.averageDeltaMs.toFixed(1)} ms
              </span>
            ) : null}
            <span className={`font-semibold ${lastHitBadge.toneClass}`}>{lastHitBadge.text}</span>
          </div>
        </div>
      ) : null}

      {!compactMode && showLoopSettings ? (
        <div className="mt-3 flex flex-col gap-3 border-t border-neutral-100 pt-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-neutral-800">Trecho em loop</span>
              <div className="flex items-center gap-1 rounded-md border border-neutral-200 p-0.5">
                <button
                  type="button"
                  onClick={onSetLoopNone}
                  className={`cursor-pointer rounded px-2 py-1 font-medium transition ${
                    playbackLoop.mode === 'none'
                      ? 'bg-neutral-900 text-white'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  Desligado
                </button>
                <button
                  type="button"
                  onClick={onSetLoopAll}
                  className={`cursor-pointer rounded px-2 py-1 font-medium transition ${
                    playbackLoop.mode === 'all'
                      ? 'bg-cyan-600 text-white'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  Partitura toda
                </button>
                <button
                  type="button"
                  onClick={() => applyLoopRange(loopStartDraft, loopEndDraft)}
                  className={`cursor-pointer rounded px-2 py-1 font-medium transition ${
                    playbackLoop.mode === 'measure' || playbackLoop.mode === 'range'
                      ? 'bg-cyan-600 text-white'
                      : 'text-neutral-600 hover:text-neutral-900'
                  }`}
                >
                  Trecho
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="text-neutral-500">Do compasso</span>
                <button
                  type="button"
                  disabled={loopStartDraft <= 0}
                  onClick={() =>
                    applyLoopRange(loopStartDraft - 1, Math.max(loopStartDraft - 1, loopEndDraft))
                  }
                  aria-label="Diminuir compasso inicial do loop"
                  className="h-6 w-6 cursor-pointer rounded border border-neutral-200 font-mono text-neutral-700 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  -
                </button>
                <input
                  aria-label="Compasso inicial do loop"
                  type="number"
                  min={1}
                  max={Math.max(1, totalMeasures)}
                  value={loopStartDraft + 1}
                  onChange={(event) => {
                    const parsed = Number(event.target.value);
                    if (!Number.isFinite(parsed)) {
                      return;
                    }
                    const nextStart = Math.round(parsed) - 1;
                    applyLoopRange(nextStart, Math.max(nextStart, loopEndDraft));
                  }}
                  className="w-12 border-b border-neutral-200 bg-white py-0.5 text-center font-mono text-neutral-900 outline-none focus:border-cyan-600"
                />
                <button
                  type="button"
                  disabled={loopStartDraft >= maxMeasureIndex}
                  onClick={() =>
                    applyLoopRange(loopStartDraft + 1, Math.max(loopStartDraft + 1, loopEndDraft))
                  }
                  aria-label="Aumentar compasso inicial do loop"
                  className="h-6 w-6 cursor-pointer rounded border border-neutral-200 font-mono text-neutral-700 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  +
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-neutral-500">Até o compasso</span>
                <button
                  type="button"
                  disabled={loopEndDraft <= loopStartDraft}
                  onClick={() => applyLoopRange(loopStartDraft, loopEndDraft - 1)}
                  aria-label="Diminuir compasso final do loop"
                  className="h-6 w-6 cursor-pointer rounded border border-neutral-200 font-mono text-neutral-700 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  -
                </button>
                <input
                  aria-label="Compasso final do loop"
                  type="number"
                  min={loopStartDraft + 1}
                  max={Math.max(1, totalMeasures)}
                  value={loopEndDraft + 1}
                  onChange={(event) => {
                    const parsed = Number(event.target.value);
                    if (!Number.isFinite(parsed)) {
                      return;
                    }
                    const nextEnd = Math.round(parsed) - 1;
                    applyLoopRange(loopStartDraft, Math.max(loopStartDraft, nextEnd));
                  }}
                  className="w-12 border-b border-neutral-200 bg-white py-0.5 text-center font-mono text-neutral-900 outline-none focus:border-cyan-600"
                />
                <button
                  type="button"
                  disabled={loopEndDraft >= maxMeasureIndex}
                  onClick={() => applyLoopRange(loopStartDraft, loopEndDraft + 1)}
                  aria-label="Aumentar compasso final do loop"
                  className="h-6 w-6 cursor-pointer rounded border border-neutral-200 font-mono text-neutral-700 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  +
                </button>
              </div>

              <div className="flex items-center gap-1">
                {[1, 2, 4, 8].map((span) => {
                  const targetEnd = Math.min(maxMeasureIndex, loopStartDraft + span - 1);
                  const isSpanActive =
                    (playbackLoop.mode === 'measure' || playbackLoop.mode === 'range') &&
                    playbackLoop.startMeasureIndex === loopStartDraft &&
                    playbackLoop.endMeasureIndex === targetEnd;

                  return (
                    <button
                      key={`loop-span-${span}`}
                      type="button"
                      disabled={totalMeasures < 1}
                      onClick={() => applyLoopRange(loopStartDraft, targetEnd)}
                      className={`cursor-pointer rounded border px-2 py-1 font-mono text-[11px] transition disabled:cursor-not-allowed disabled:opacity-40 ${
                        isSpanActive
                          ? 'border-cyan-600 bg-cyan-50 font-semibold text-cyan-700'
                          : 'border-neutral-200 text-neutral-600 hover:border-neutral-300 hover:text-neutral-900'
                      }`}
                    >
                      {span} comp.
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <p className="text-[11px] text-neutral-500">
            Dica: arraste diretamente sobre os compassos da partitura ou use Shift+clique para
            selecionar vários compassos.
          </p>
        </div>
      ) : null}

      {!compactMode && showRewindSettings ? (
        <div className="mt-3 grid gap-4 border-t border-neutral-100 pt-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="text-xs">
            <div className="mb-1.5 font-semibold text-neutral-800">Modo de retorno</div>
            <div className="flex flex-col gap-2">
              <select
                aria-label="Modo de retorno"
                value={rewindConfig.mode}
                onChange={(event) =>
                  onUpdateRewindConfig({ mode: event.target.value as RewindMode })
                }
                className="border-b border-neutral-200 bg-white py-1 text-neutral-900 outline-none focus:border-cyan-600"
              >
                <option value="measure">Compasso atual</option>
                <option value="passage">Trecho maior</option>
              </select>

              {rewindConfig.mode === 'passage' ? (
                <select
                  aria-label="Estratégia de trecho"
                  value={rewindConfig.passageStrategy}
                  onChange={(event) =>
                    onUpdateRewindConfig({
                      passageStrategy: event.target.value as PassageStrategy,
                    })
                  }
                  className="border-b border-neutral-200 bg-white py-1 text-neutral-900 outline-none focus:border-cyan-600"
                >
                  <option value="lookback">Recuar N compassos</option>
                  <option value="loop_ab">Trecho A/B fixo</option>
                </select>
              ) : null}
            </div>
          </div>

          <div className="text-xs">
            <div className="mb-1.5 font-semibold text-neutral-800">
              {rewindConfig.mode === 'measure'
                ? 'Regra do compasso'
                : rewindConfig.passageStrategy === 'lookback'
                  ? 'Compassos a recuar'
                  : 'Intervalo A/B'}
            </div>

            {rewindConfig.mode === 'measure' ? (
              <p className="text-[11px] leading-relaxed text-neutral-500">
                Volta ao início do compasso do erro (ou ao anterior se nos primeiros{' '}
                {rewindConfig.earlyMeasureGraceMs} ms).
              </p>
            ) : rewindConfig.passageStrategy === 'lookback' ? (
              <select
                aria-label="Quantidade de compassos a recuar"
                value={rewindConfig.lookbackMeasures}
                onChange={(event) =>
                  onUpdateRewindConfig({ lookbackMeasures: Number(event.target.value) })
                }
                className="w-full border-b border-neutral-200 bg-white py-1 text-neutral-900 outline-none focus:border-cyan-600"
              >
                <option value={1}>Recuar 1 compasso</option>
                <option value={2}>Recuar 2 compassos</option>
                <option value={3}>Recuar 3 compassos</option>
                <option value={4}>Recuar 4 compassos</option>
              </select>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Compasso inicial A"
                  value={rewindConfig.loopStartMeasureIndex}
                  onChange={(event) =>
                    onUpdateRewindConfig({ loopStartMeasureIndex: Number(event.target.value) })
                  }
                  className="border-b border-neutral-200 bg-white py-1 text-neutral-900 outline-none focus:border-cyan-600"
                >
                  {measureIndices.map((idx) => (
                    <option key={`a-${idx}`} value={idx}>
                      A: {idx + 1}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Compasso final B"
                  value={rewindConfig.loopEndMeasureIndex}
                  onChange={(event) =>
                    onUpdateRewindConfig({ loopEndMeasureIndex: Number(event.target.value) })
                  }
                  className="border-b border-neutral-200 bg-white py-1 text-neutral-900 outline-none focus:border-cyan-600"
                >
                  {measureIndices
                    .filter((idx) => idx >= rewindConfig.loopStartMeasureIndex)
                    .map((idx) => (
                      <option key={`b-${idx}`} value={idx}>
                        B: {idx + 1}
                      </option>
                    ))}
                </select>
              </div>
            )}
          </div>

          <div className="text-xs">
            <div className="mb-1.5 font-semibold text-neutral-800">Gatilhos e tolerância</div>
            <div className="flex flex-col gap-2">
              <label className="flex cursor-pointer items-center gap-2 text-neutral-700">
                <input
                  type="checkbox"
                  checked={rewindConfig.triggerOnOutOfTolerance}
                  onChange={(event) =>
                    onUpdateRewindConfig({ triggerOnOutOfTolerance: event.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-cyan-600"
                />
                <span>Erro fora da tolerância</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-neutral-700">
                <input
                  type="checkbox"
                  checked={rewindConfig.triggerOnMiss}
                  onChange={(event) =>
                    onUpdateRewindConfig({ triggerOnMiss: event.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-cyan-600"
                />
                <span>Nota perdida (Miss)</span>
              </label>

              <select
                aria-label="Erros tolerados por compasso"
                value={rewindConfig.allowedErrorsPerMeasure}
                onChange={(event) =>
                  onUpdateRewindConfig({ allowedErrorsPerMeasure: Number(event.target.value) })
                }
                className="border-b border-neutral-200 bg-white py-1 text-neutral-900 outline-none focus:border-cyan-600"
              >
                <option value={0}>Tolerar: 0 erros/comp.</option>
                <option value={1}>Tolerar: 1 erro/comp.</option>
                <option value={2}>Tolerar: 2 erros/comp.</option>
                <option value={3}>Tolerar: 3 erros/comp.</option>
                <option value={4}>Tolerar: 4 erros/comp.</option>
                <option value={5}>Tolerar: 5 erros/comp.</option>
              </select>

              <select
                aria-label="Contagem após retorno"
                value={rewindConfig.countInBars}
                onChange={(event) =>
                  onUpdateRewindConfig({ countInBars: Number(event.target.value) })
                }
                className="border-b border-neutral-200 bg-white py-1 text-neutral-900 outline-none focus:border-cyan-600"
              >
                <option value={0}>Retomar imediato</option>
                <option value={1}>Count-in: 1 comp.</option>
                <option value={2}>Count-in: 2 comp.</option>
              </select>
            </div>
          </div>

          <div className="text-xs">
            <div className="mb-1.5 font-semibold text-neutral-800">Anti-travamento</div>
            <div className="flex flex-col gap-2">
              <select
                aria-label="Limite de repetições consecutivas"
                value={rewindConfig.maxConsecutiveRepeats}
                onChange={(event) =>
                  onUpdateRewindConfig({ maxConsecutiveRepeats: Number(event.target.value) })
                }
                className="border-b border-neutral-200 bg-white py-1 text-neutral-900 outline-none focus:border-cyan-600"
              >
                <option value={0}>Repetições: Ilimitadas</option>
                <option value={2}>Máximo: 2 repetições</option>
                <option value={3}>Máximo: 3 repetições</option>
                <option value={5}>Máximo: 5 repetições</option>
              </select>

              <select
                aria-label="Ação ao atingir limite"
                disabled={rewindConfig.maxConsecutiveRepeats === 0}
                value={rewindConfig.onMaxRepeatsAction}
                onChange={(event) =>
                  onUpdateRewindConfig({
                    onMaxRepeatsAction: event.target.value as MaxRepeatsAction,
                  })
                }
                className="border-b border-neutral-200 bg-white py-1 text-neutral-900 outline-none focus:border-cyan-600 disabled:opacity-40"
              >
                <option value="pause">Ao atingir: Pausar</option>
                <option value="continue">Ao atingir: Avançar</option>
              </select>
            </div>
          </div>
        </div>
      ) : null}

      {!compactMode && showCalibration ? (
        <div className="mt-3 grid gap-4 border-t border-neutral-100 pt-3 sm:grid-cols-3">
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <label htmlFor="offset-ms-slider" className="font-medium text-neutral-700">
                Offset de hardware
              </label>
              <span className="font-mono font-semibold text-cyan-700">
                {offsetMs >= 0 ? `+${offsetMs}` : offsetMs} ms
              </span>
            </div>
            <input
              id="offset-ms-slider"
              type="range"
              min={-150}
              max={150}
              step={2}
              value={offsetMs}
              onChange={(event) => onChangeOffsetMs(Number(event.target.value))}
              className="w-full accent-cyan-600"
            />
            {summary.averageDeltaMs !== null && summary.evaluatedCount >= 3 ? (
              <div className="mt-1 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() =>
                    onChangeOffsetMs(Math.round(offsetMs - (summary.averageDeltaMs ?? 0)))
                  }
                  title="Ajusta automaticamente o offset usando o desvio médio dos últimos golpes"
                  className="cursor-pointer text-[11px] font-semibold text-cyan-700 hover:text-cyan-900"
                >
                  Compensar média ({summary.averageDeltaMs >= 0 ? '+' : ''}
                  {summary.averageDeltaMs.toFixed(0)} ms)
                </button>
              </div>
            ) : null}
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <label htmlFor="perfect-ms-slider" className="font-medium text-neutral-700">
                Faixa Perfeita
              </label>
              <span className="font-mono font-semibold text-emerald-700">
                +/- {perfectWindowMs} ms
              </span>
            </div>
            <input
              id="perfect-ms-slider"
              type="range"
              min={15}
              max={80}
              step={5}
              value={perfectWindowMs}
              onChange={(event) => onChangeTolerance(Number(event.target.value), toleranceWindowMs)}
              className="w-full accent-emerald-600"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <label htmlFor="tolerance-ms-slider" className="font-medium text-neutral-700">
                Tolerância Aceita
              </label>
              <span className="font-mono font-semibold text-amber-700">
                +/- {toleranceWindowMs} ms
              </span>
            </div>
            <input
              id="tolerance-ms-slider"
              type="range"
              min={30}
              max={140}
              step={5}
              value={toleranceWindowMs}
              onChange={(event) => onChangeTolerance(perfectWindowMs, Number(event.target.value))}
              className="w-full accent-amber-600"
            />
          </div>
        </div>
      ) : null}

      {!compactMode && showMixer ? (
        <div className="mt-3 border-t border-neutral-100 pt-3">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-neutral-900">Mixer da Banda (alphaSynth)</span>
              {soundFontStatus === 'loading' ? (
                <span className="font-mono text-cyan-700">
                  Carregando SoundFont ({soundFontProgress}%)...
                </span>
              ) : !hasNonPercussionTracks ? (
                <span className="text-neutral-400">
                  Partitura apenas com bateria (mutada por padrão para não conflitar com seu módulo)
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-5">
              <div className="flex items-center gap-2">
                <label htmlFor="backing-volume-slider" className="text-neutral-600">
                  Volume geral
                </label>
                <input
                  id="backing-volume-slider"
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(backingTrackVolume * 100)}
                  onChange={(event) => onChangeBackingTrackVolume(Number(event.target.value) / 100)}
                  className="w-20 accent-cyan-600"
                />
                <span className="w-8 text-right font-mono text-neutral-700">
                  {Math.round(backingTrackVolume * 100)}%
                </span>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="backing-offset-slider" className="text-neutral-600">
                  Atraso da banda
                </label>
                <input
                  id="backing-offset-slider"
                  type="range"
                  min={-200}
                  max={200}
                  step={5}
                  value={backingTrackOffsetMs}
                  onChange={(event) => onChangeBackingTrackOffsetMs(Number(event.target.value))}
                  className="w-20 accent-cyan-600"
                />
                <span className="w-14 text-right font-mono text-cyan-700">
                  {backingTrackOffsetMs >= 0 ? `+${backingTrackOffsetMs}` : backingTrackOffsetMs} ms
                </span>
              </div>
            </div>
          </div>

          {mixerTracks.length > 0 ? (
            <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
              {mixerTracks.map((track) => (
                <div
                  key={track.trackIndex}
                  className="flex items-center justify-between gap-2 border-b border-neutral-100 py-1.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <span className="truncate font-medium text-neutral-900">{track.name}</span>
                    {track.isPercussion ? (
                      <span className="ml-1.5 text-[10px] text-neutral-400">(Bateria)</span>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleTrackMute(track.trackIndex, !track.muted)}
                      title={track.muted ? 'Ativar faixa' : 'Silenciar faixa'}
                      aria-label={track.muted ? `Ativar ${track.name}` : `Silenciar ${track.name}`}
                      className={`cursor-pointer p-1 transition ${
                        track.muted
                          ? 'text-neutral-300 hover:text-neutral-600'
                          : 'text-cyan-700 hover:text-cyan-900'
                      }`}
                    >
                      {track.muted ? (
                        <VolumeX className="h-3.5 w-3.5" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleTrackSolo(track.trackIndex, !track.solo)}
                      title={track.solo ? 'Desativar solo' : 'Solo nesta faixa'}
                      aria-label={
                        track.solo ? `Desativar solo em ${track.name}` : `Solo em ${track.name}`
                      }
                      className={`cursor-pointer p-1 transition ${
                        track.solo ? 'text-cyan-600' : 'text-neutral-300 hover:text-neutral-600'
                      }`}
                    >
                      <Headphones className="h-3.5 w-3.5" />
                    </button>

                    <input
                      aria-label={`Volume de ${track.name}`}
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(track.volume * 100)}
                      onChange={(event) =>
                        onChangeTrackVolume(track.trackIndex, Number(event.target.value) / 100)
                      }
                      className="w-16 accent-cyan-600"
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
});
