import { useState } from 'react';
import type {
  CountInProgress,
  PracticePlaybackState,
} from '../../application/usePracticeSession.ts';
import type { TimingSessionSummary } from '../../domain/timing/timingEvaluator.ts';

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
  readonly perfectWindowMs: number;
  readonly toleranceWindowMs: number;
  readonly summary: TimingSessionSummary;
  readonly onPlay: () => void;
  readonly onPause: () => void;
  readonly onStop: () => void;
  readonly onChangeCountInBars: (bars: number) => void;
  readonly onChangePlaybackRate: (rate: number) => void;
  readonly onChangeManualBpm: (bpm: number) => void;
  readonly onChangeOffsetMs: (offsetMs: number) => void;
  readonly onToggleMetronomeMute: (muted: boolean) => void;
  readonly onChangeMetronomeVolume: (volume: number) => void;
  readonly onChangeTolerance: (perfectMs: number, toleranceMs: number) => void;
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
    return { text: 'Aguardando golpe', toneClass: 'text-slate-400' };
  }

  if (status === 'extra') {
    return { text: 'Golpe extra', toneClass: 'text-slate-300' };
  }

  if (delta === null) {
    return { text: 'Sem tempo', toneClass: 'text-slate-400' };
  }

  const signed = `${delta >= 0 ? '+' : ''}${delta.toFixed(0)} ms`;
  if (status === 'perfect') {
    return { text: `${signed} Perfeito`, toneClass: 'text-emerald-300' };
  }
  if (status === 'early') {
    return { text: `${signed} Adiantado`, toneClass: 'text-amber-300' };
  }
  return { text: `${signed} Atrasado`, toneClass: 'text-amber-300' };
}

export function TransportBar({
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
  perfectWindowMs,
  toleranceWindowMs,
  summary,
  onPlay,
  onPause,
  onStop,
  onChangeCountInBars,
  onChangePlaybackRate,
  onChangeManualBpm,
  onChangeOffsetMs,
  onToggleMetronomeMute,
  onChangeMetronomeVolume,
  onChangeTolerance,
}: TransportBarProps) {
  const [showCalibration, setShowCalibration] = useState(false);

  const isPlaying = playbackState === 'playing';
  const isCountingIn = playbackState === 'counting_in';
  const speedPercent = Math.round(playbackRate * 100);
  const lastHitBadge = formatLastHitLabel(summary);

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={disabled}
            onClick={isPlaying || isCountingIn ? onPause : onPlay}
            title="Atalho: Barra de espaço"
            className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
              isPlaying
                ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                : isCountingIn
                  ? 'bg-sky-400 text-slate-950 hover:bg-sky-300'
                  : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
            }`}
          >
            {isPlaying
              ? 'Pausar (Espaço)'
              : isCountingIn
                ? 'Cancelar contagem (Espaço)'
                : playbackState === 'paused'
                  ? 'Retomar (Espaço)'
                  : 'Tocar (Espaço)'}
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={onStop}
            className="cursor-pointer rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-100 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Parar
          </button>

          <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-1.5 font-mono text-xs text-slate-200">
            Comp. {totalMeasures > 0 ? currentMeasureIndex + 1 : 0}/{totalMeasures} |{' '}
            {formatClockMs(currentTimeMs)} / {formatClockMs(totalDurationMs)}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-xs">
            <label htmlFor="count-in-select" className="text-slate-400">
              Contagem
            </label>
            <select
              id="count-in-select"
              disabled={disabled || isPlaying || isCountingIn}
              value={countInBars}
              onChange={(event) => onChangeCountInBars(Number(event.target.value))}
              className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-xs text-slate-100 outline-none focus:border-sky-500 disabled:opacity-50"
            >
              <option value={0}>0 (Imediato)</option>
              <option value={1}>1 compasso</option>
              <option value={2}>2 compassos</option>
              <option value={3}>3 compassos</option>
              <option value={4}>4 compassos</option>
            </select>
          </div>
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-xs">
            <span className="text-slate-400">Vel.</span>
            {[0.5, 0.75, 1.0].map((preset) => (
              <button
                key={preset}
                type="button"
                disabled={disabled}
                onClick={() => onChangePlaybackRate(preset)}
                className={`cursor-pointer rounded px-1.5 py-0.5 font-mono text-[11px] transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  Math.abs(playbackRate - preset) < 0.01
                    ? 'bg-sky-500/25 text-sky-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {Math.round(preset * 100)}%
              </button>
            ))}
            <input
              aria-label="Velocidade percentual"
              type="range"
              disabled={disabled}
              min={40}
              max={120}
              step={5}
              value={speedPercent}
              onChange={(event) => onChangePlaybackRate(Number(event.target.value) / 100)}
              className="w-20 accent-sky-400"
            />
            <span className="w-10 text-right font-mono text-slate-200">{speedPercent}%</span>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-xs">
            <label htmlFor="manual-bpm-input" className="text-slate-400">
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
              className="w-14 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-right font-mono text-slate-100 outline-none focus:border-sky-500 disabled:opacity-40"
            />
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 text-xs">
            <button
              type="button"
              onClick={() => onToggleMetronomeMute(!metronomeMuted)}
              className={`cursor-pointer rounded px-2 py-0.5 font-medium transition ${
                metronomeMuted ? 'bg-slate-800 text-slate-400' : 'bg-sky-500/20 text-sky-200'
              }`}
            >
              {metronomeMuted ? 'Metrônomo Mudo' : 'Metrônomo Ativo'}
            </button>
            <input
              aria-label="Volume do metrônomo"
              type="range"
              min={0}
              max={100}
              value={Math.round(metronomeVolume * 100)}
              onChange={(event) => onChangeMetronomeVolume(Number(event.target.value) / 100)}
              className="w-16 accent-sky-400"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowCalibration((prev) => !prev)}
            className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              showCalibration
                ? 'border-sky-500/50 bg-sky-500/15 text-sky-200'
                : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            Calibração
          </button>
        </div>
      </div>

      {isCountingIn && countInProgress ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3.5 py-2.5 text-xs text-sky-100">
          <span className="font-semibold">
            Prepare-se na bateria: tempo {countInProgress.currentBeat} de{' '}
            {countInProgress.totalBeats}
          </span>
          <span className="font-mono font-bold text-sky-300">
            Iniciando em {countInProgress.remainingSeconds.toFixed(1)} s
          </span>
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1">
            <span className="text-slate-400">Precisão: </span>
            <span className="font-mono font-bold text-white">{summary.accuracyPercent}%</span>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1">
            <span className="text-slate-400">Perfeito: </span>
            <span className="font-mono font-semibold text-emerald-300">{summary.perfectCount}</span>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1">
            <span className="text-slate-400">Leve desvio: </span>
            <span className="font-mono font-semibold text-amber-300">
              {summary.earlyWithinCount + summary.lateWithinCount}
            </span>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1">
            <span className="text-slate-400">Fora / Miss: </span>
            <span className="font-mono font-semibold text-rose-300">
              {summary.outOfToleranceCount + summary.missCount}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 font-mono">
          {summary.averageDeltaMs !== null ? (
            <span className="text-slate-400">
              Média: {summary.averageDeltaMs >= 0 ? '+' : ''}
              {summary.averageDeltaMs.toFixed(1)} ms
            </span>
          ) : null}
          <span className={`font-semibold ${lastHitBadge.toneClass}`}>{lastHitBadge.text}</span>
        </div>
      </div>

      {showCalibration ? (
        <div className="mt-3 grid gap-3 border-t border-slate-800/80 pt-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="mb-1 flex items-center justify-between text-xs">
              <label htmlFor="offset-ms-slider" className="text-slate-300">
                Offset de hardware
              </label>
              <span className="font-mono text-sky-300">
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
              className="w-full accent-sky-400"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Compensa atraso de USB MIDI ou saída de áudio.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="mb-1 flex items-center justify-between text-xs">
              <label htmlFor="perfect-ms-slider" className="text-slate-300">
                Faixa Perfeita
              </label>
              <span className="font-mono text-emerald-300">+/- {perfectWindowMs} ms</span>
            </div>
            <input
              id="perfect-ms-slider"
              type="range"
              min={15}
              max={80}
              step={5}
              value={perfectWindowMs}
              onChange={(event) => onChangeTolerance(Number(event.target.value), toleranceWindowMs)}
              className="w-full accent-emerald-400"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Margem considerada exatamente no tempo.
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="mb-1 flex items-center justify-between text-xs">
              <label htmlFor="tolerance-ms-slider" className="text-slate-300">
                Tolerância Aceita
              </label>
              <span className="font-mono text-amber-300">+/- {toleranceWindowMs} ms</span>
            </div>
            <input
              id="tolerance-ms-slider"
              type="range"
              min={30}
              max={140}
              step={5}
              value={toleranceWindowMs}
              onChange={(event) => onChangeTolerance(perfectWindowMs, Number(event.target.value))}
              className="w-full accent-amber-400"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Limite antes de marcar erro fora de tolerância.
            </p>
          </div>
        </div>
      ) : null}
    </section>
  );
}
