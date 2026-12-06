import { useRef, useState, type RefObject } from 'react';
import type { CountInProgress, CursorFrameListener } from '../../application/usePracticeSession.ts';
import {
  SUPPORTED_SCORE_EXTENSIONS,
  type ScoreLoadStatus,
} from '../../application/useScoreSession.ts';
import type { ScoreTimeline } from '../../domain/score/scoreTimeline.ts';
import type { NoteEvaluation } from '../../domain/timing/timingEvaluator.ts';
import type { ScoreLayoutMode } from '../../infrastructure/score/alphaTabAdapter.ts';
import type { ScoreVisualLayout } from '../../infrastructure/score/scoreVisualLayout.ts';
import { ScoreOverlayRenderer, type LoopMeasureRange } from './ScoreOverlayRenderer.tsx';

interface ScoreViewportProps {
  readonly containerRef: RefObject<HTMLDivElement | null>;
  readonly status: ScoreLoadStatus;
  readonly layoutMode: ScoreLayoutMode;
  readonly isRendering: boolean;
  readonly errorMessage: string | null;
  readonly visualLayout: ScoreVisualLayout | null;
  readonly timeline: ScoreTimeline | null;
  readonly evaluations: ReadonlyMap<string, NoteEvaluation>;
  readonly evaluationVersion: number;
  readonly loopRange: LoopMeasureRange | null;
  readonly countInProgress: CountInProgress | null;
  readonly isPlaying: boolean;
  readonly subscribeToCursorFrame: (listener: CursorFrameListener) => () => void;
  readonly onClickMeasure: (measureIndex: number) => void;
  readonly onDropFile: (file: File) => void;
  readonly onLoadSample: () => void;
}

export function ScoreViewport({
  containerRef,
  status,
  layoutMode,
  isRendering,
  errorMessage,
  visualLayout,
  timeline,
  evaluations,
  evaluationVersion,
  loopRange,
  countInProgress,
  isPlaying,
  subscribeToCursorFrame,
  onClickMeasure,
  onDropFile,
  onLoadSample,
}: ScoreViewportProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  return (
    <section
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => {
        setIsDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setIsDragging(false);
        const file = event.dataTransfer.files[0];
        if (file) {
          onDropFile(file);
        }
      }}
      className={`relative rounded-2xl border transition ${
        isDragging ? 'border-sky-400 bg-sky-500/10' : 'border-slate-800 bg-slate-900/60'
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={SUPPORTED_SCORE_EXTENSIONS.join(',')}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            onDropFile(file);
          }
          event.target.value = '';
        }}
      />

      {errorMessage ? (
        <div className="m-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          {errorMessage}
        </div>
      ) : null}

      {status === 'empty' ? (
        <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
          <div className="max-w-md space-y-3">
            <h2 className="text-lg font-semibold text-white">
              Importe uma partitura de bateria para começar
            </h2>
            <p className="text-sm text-slate-400">
              Arraste um arquivo Guitar Pro (.gp, .gp3 a .gp5, .gpx) ou MusicXML (.musicxml, .mxl)
              para esta área, ou carregue o groove de exemplo.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="cursor-pointer rounded-xl bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-sky-400"
              >
                Selecionar arquivo
              </button>
              <button
                type="button"
                onClick={onLoadSample}
                className="cursor-pointer rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-100 transition hover:bg-slate-700"
              >
                Carregar groove de exemplo
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {status === 'loading' || isRendering ? (
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2 text-xs text-sky-300">
          <span>Renderizando partitura...</span>
        </div>
      ) : null}

      <div className={status === 'empty' ? 'invisible h-0 overflow-hidden' : 'block p-3 sm:p-5'}>
        <div
          className={`rounded-xl bg-white p-3 text-slate-900 shadow-lg sm:p-6 ${
            layoutMode === 'horizontal' ? 'overflow-x-auto' : 'overflow-x-hidden'
          }`}
        >
          <div className={`relative w-full ${status === 'empty' ? 'h-0' : 'min-h-[320px]'}`}>
            <div ref={containerRef} className="w-full" />
            <ScoreOverlayRenderer
              visualLayout={visualLayout}
              timeline={timeline}
              evaluations={evaluations}
              evaluationVersion={evaluationVersion}
              loopRange={loopRange}
              countInProgress={countInProgress}
              subscribeToCursorFrame={subscribeToCursorFrame}
              isPlaying={isPlaying}
              onClickMeasure={onClickMeasure}
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              No tempo
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              Leve desvio
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
              Fora / Miss
            </span>
          </div>
          <span>
            Clique em qualquer compasso para posicionar | Atalhos: Espaço (Tocar/Pausar), B/V
            (Bumbo), F/J (Caixa), D (Chimbal), E (HH Aberto), U (Crash)
          </span>
        </div>
      </div>
    </section>
  );
}
