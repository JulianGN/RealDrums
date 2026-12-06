import { useState } from 'react';
import type {
  CountInProgress,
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
  readonly rewindConfig: RewindPolicyConfig;
  readonly rewindBanner: RewindBannerState | null;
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
  readonly onToggleRewindEnabled: () => void;
  readonly onUpdateRewindConfig: (partial: Partial<RewindPolicyConfig>) => void;
  readonly onDismissRewindBanner: () => void;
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
  rewindConfig,
  rewindBanner,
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
  onToggleRewindEnabled,
  onUpdateRewindConfig,
  onDismissRewindBanner,
}: TransportBarProps) {
  const [showCalibration, setShowCalibration] = useState(false);
  const [showRewindSettings, setShowRewindSettings] = useState(false);

  const isPlaying = playbackState === 'playing';
  const isCountingIn = playbackState === 'counting_in';
  const speedPercent = Math.round(playbackRate * 100);
  const lastHitBadge = formatLastHitLabel(summary);
  const measureIndices = Array.from({ length: Math.max(1, totalMeasures) }, (_, index) => index);

  const rewindButtonLabel = !rewindConfig.enabled
    ? 'Retorno Auto: Off'
    : rewindConfig.mode === 'measure'
      ? 'Retorno Auto: Compasso'
      : 'Retorno Auto: Trecho';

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

        <div className="flex flex-wrap items-center gap-2.5">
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

          <div className="flex items-center overflow-hidden rounded-xl border border-slate-700 bg-slate-800 text-xs">
            <button
              type="button"
              onClick={onToggleRewindEnabled}
              className={`cursor-pointer px-3 py-1.5 font-semibold transition ${
                rewindConfig.enabled
                  ? 'bg-indigo-500/30 text-indigo-100 hover:bg-indigo-500/40'
                  : 'text-slate-300 hover:bg-slate-700'
              }`}
            >
              {rewindButtonLabel}
            </button>
            <button
              type="button"
              onClick={() => setShowRewindSettings((prev) => !prev)}
              className={`cursor-pointer border-l border-slate-700 px-2.5 py-1.5 font-medium transition ${
                showRewindSettings
                  ? 'bg-indigo-500/20 text-indigo-200'
                  : 'text-slate-400 hover:bg-slate-700 hover:text-slate-200'
              }`}
            >
              Config.
            </button>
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

      {rewindBanner ? (
        <div
          className={`mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-xs ${
            rewindBanner.kind === 'max_repeats_paused'
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-100'
              : 'border-indigo-500/40 bg-indigo-500/15 text-indigo-100'
          }`}
        >
          <span className="font-medium">{rewindBanner.message}</span>
          <button
            type="button"
            onClick={onDismissRewindBanner}
            className="cursor-pointer rounded px-2 py-0.5 text-[11px] font-semibold hover:bg-white/10"
          >
            Fechar
          </button>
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

      {showRewindSettings ? (
        <div className="mt-3 grid gap-3 border-t border-slate-800/80 pt-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
            <div className="mb-2 font-medium text-slate-300">Modo de retorno</div>
            <div className="flex flex-col gap-2">
              <select
                aria-label="Modo de retorno"
                value={rewindConfig.mode}
                onChange={(event) =>
                  onUpdateRewindConfig({ mode: event.target.value as RewindMode })
                }
                className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-100 outline-none focus:border-indigo-500"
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
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-100 outline-none focus:border-indigo-500"
                >
                  <option value="lookback">Recuar N compassos</option>
                  <option value="loop_ab">Trecho A/B fixo</option>
                </select>
              ) : null}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
            <div className="mb-2 font-medium text-slate-300">
              {rewindConfig.mode === 'measure'
                ? 'Regra do compasso'
                : rewindConfig.passageStrategy === 'lookback'
                  ? 'Compassos a recuar'
                  : 'Intervalo A/B'}
            </div>

            {rewindConfig.mode === 'measure' ? (
              <p className="text-[11px] leading-relaxed text-slate-400">
                Volta ao início do compasso do erro (ou ao anterior se o erro ocorrer nos primeiros{' '}
                {rewindConfig.earlyMeasureGraceMs} ms).
              </p>
            ) : rewindConfig.passageStrategy === 'lookback' ? (
              <select
                aria-label="Quantidade de compassos a recuar"
                value={rewindConfig.lookbackMeasures}
                onChange={(event) =>
                  onUpdateRewindConfig({ lookbackMeasures: Number(event.target.value) })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-100 outline-none focus:border-indigo-500"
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
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-100 outline-none focus:border-indigo-500"
                >
                  {measureIndices.map((idx) => (
                    <option key={`a-${idx}`} value={idx}>
                      A: Comp. {idx + 1}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Compasso final B"
                  value={rewindConfig.loopEndMeasureIndex}
                  onChange={(event) =>
                    onUpdateRewindConfig({ loopEndMeasureIndex: Number(event.target.value) })
                  }
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-100 outline-none focus:border-indigo-500"
                >
                  {measureIndices
                    .filter((idx) => idx >= rewindConfig.loopStartMeasureIndex)
                    .map((idx) => (
                      <option key={`b-${idx}`} value={idx}>
                        B: Comp. {idx + 1}
                      </option>
                    ))}
                </select>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
            <div className="mb-2 font-medium text-slate-300">Gatilhos e contagem</div>
            <div className="flex flex-col gap-2">
              <label className="flex cursor-pointer items-center gap-2 text-slate-200">
                <input
                  type="checkbox"
                  checked={rewindConfig.triggerOnOutOfTolerance}
                  onChange={(event) =>
                    onUpdateRewindConfig({ triggerOnOutOfTolerance: event.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-indigo-400"
                />
                <span>Erro fora da tolerância</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-slate-200">
                <input
                  type="checkbox"
                  checked={rewindConfig.triggerOnMiss}
                  onChange={(event) =>
                    onUpdateRewindConfig({ triggerOnMiss: event.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-indigo-400"
                />
                <span>Nota perdida (Miss)</span>
              </label>

              <select
                aria-label="Erros tolerados por compasso"
                value={rewindConfig.allowedErrorsPerMeasure}
                onChange={(event) =>
                  onUpdateRewindConfig({ allowedErrorsPerMeasure: Number(event.target.value) })
                }
                className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100 outline-none focus:border-indigo-500"
              >
                <option value={0}>Tolerar: 0 erros/comp. (1º volta)</option>
                <option value={1}>Tolerar: 1 erro por compasso</option>
                <option value={2}>Tolerar: 2 erros por compasso</option>
                <option value={3}>Tolerar: 3 erros por compasso</option>
                <option value={4}>Tolerar: 4 erros por compasso</option>
                <option value={5}>Tolerar: 5 erros por compasso</option>
              </select>

              <select
                aria-label="Contagem após retorno"
                value={rewindConfig.countInBars}
                onChange={(event) =>
                  onUpdateRewindConfig({ countInBars: Number(event.target.value) })
                }
                className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100 outline-none focus:border-indigo-500"
              >
                <option value={0}>Retomar imediato (0)</option>
                <option value={1}>Count-in: 1 compasso</option>
                <option value={2}>Count-in: 2 compassos</option>
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
            <div className="mb-2 font-medium text-slate-300">Anti-travamento</div>
            <div className="flex flex-col gap-2">
              <select
                aria-label="Limite de repetições consecutivas"
                value={rewindConfig.maxConsecutiveRepeats}
                onChange={(event) =>
                  onUpdateRewindConfig({ maxConsecutiveRepeats: Number(event.target.value) })
                }
                className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-100 outline-none focus:border-indigo-500"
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
                className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-slate-100 outline-none focus:border-indigo-500 disabled:opacity-40"
              >
                <option value="pause">Ao atingir limite: Pausar</option>
                <option value="continue">Ao atingir limite: Avançar</option>
              </select>
            </div>
          </div>
        </div>
      ) : null}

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
