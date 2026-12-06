import { FolderOpen, Music2 } from 'lucide-react';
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
      className={`relative bg-white transition ${
        isDragging ? 'ring-1 ring-cyan-500/50 bg-cyan-50/15' : ''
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
        <div className="border-l-2 border-rose-500 px-3 py-2 text-xs text-rose-800">
          {errorMessage}
        </div>
      ) : null}

      {status === 'empty' ? (
        <div className="flex flex-col items-center justify-center px-6 py-24 text-center">
          <div className="max-w-md space-y-3">
            <h2 className="text-lg font-semibold text-neutral-900">
              Importe uma partitura de bateria para começar
            </h2>
            <p className="text-sm text-neutral-500">
              Arraste um arquivo Guitar Pro (.gp, .gp3 a .gp5, .gpx) ou MusicXML (.musicxml, .mxl)
              para esta área, ou carregue o groove de exemplo.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-cyan-600 bg-white px-4 py-2 text-sm font-semibold text-cyan-700 transition hover:bg-cyan-50/50"
              >
                <FolderOpen className="h-4 w-4" />
                <span>Abrir partitura</span>
              </button>
              <button
                type="button"
                onClick={onLoadSample}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 px-2 py-2 text-sm font-medium text-cyan-700 transition hover:text-cyan-900"
              >
                <Music2 className="h-4 w-4" />
                <span>Carregar exemplo</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {status === 'loading' || isRendering ? (
        <div className="px-2 py-2 text-xs font-medium text-cyan-700">
          <span>Renderizando partitura...</span>
        </div>
      ) : null}

      <div className={status === 'empty' ? 'invisible h-0 overflow-hidden' : 'block'}>
        <div
          className={`bg-white py-3 text-neutral-900 sm:py-5 ${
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

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 bg-white py-2 text-[11px] text-neutral-500">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-600" />
              No tempo
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              Leve desvio
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-600" />
              Fora / Miss
            </span>
          </div>
          <span>
            Clique no compasso para posicionar · Espaço (Tocar/Pausar) · B/V (Bumbo) · F/J (Caixa) ·
            D (Chimbal) · E (HH Aberto) · U (Crash)
          </span>
        </div>
      </div>
    </section>
  );
}
