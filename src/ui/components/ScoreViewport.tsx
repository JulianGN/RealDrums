import { ArrowRightToLine, Brackets, FolderOpen, Music2, Repeat, Repeat1, X } from 'lucide-react';
import { memo, useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type {
  CountInProgress,
  CursorFrameListener,
  PlaybackLoopMode,
} from '../../application/usePracticeSession.ts';
import {
  SUPPORTED_SCORE_EXTENSIONS,
  type ScoreLoadStatus,
} from '../../application/useScoreSession.ts';
import type { ScoreTimeline } from '../../domain/score/scoreTimeline.ts';
import type { NoteEvaluation } from '../../domain/timing/timingEvaluator.ts';
import type { ScoreLayoutMode } from '../../infrastructure/score/alphaTabAdapter.ts';
import type { ScoreVisualLayout } from '../../infrastructure/score/scoreVisualLayout.ts';
import {
  ScoreOverlayRenderer,
  type LoopMeasureRange,
  type MeasureAnchorRect,
} from './ScoreOverlayRenderer.tsx';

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
  readonly playbackLoopMode: PlaybackLoopMode;
  readonly currentMeasureIndex: number;
  readonly countInProgress: CountInProgress | null;
  readonly isPlaying: boolean;
  readonly subscribeToCursorFrame: (listener: CursorFrameListener) => () => void;
  readonly onClickMeasure: (measureIndex: number) => void;
  readonly onSetLoopMeasure: (measureIndex: number) => void;
  readonly onSetLoopRange: (startMeasureIndex: number, endMeasureIndex: number) => void;
  readonly onSetLoopAll: () => void;
  readonly onClearLoop: () => void;
  readonly onDropFile: (file: File) => void;
  readonly onLoadSample: () => void;
}

interface MeasurePopoverState {
  readonly measureIndex: number;
  readonly anchor: MeasureAnchorRect;
}

export const ScoreViewport = memo(function ScoreViewport({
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
  playbackLoopMode,
  currentMeasureIndex,
  countInProgress,
  isPlaying,
  subscribeToCursorFrame,
  onClickMeasure,
  onSetLoopMeasure,
  onSetLoopRange,
  onSetLoopAll,
  onClearLoop,
  onDropFile,
  onLoadSample,
}: ScoreViewportProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [measurePopover, setMeasurePopover] = useState<MeasurePopoverState | null>(null);
  const [rangeStartDraft, setRangeStartDraft] = useState<number | null>(null);

  const handleOpenMeasurePopover = useCallback(
    (measureIndex: number, anchor: MeasureAnchorRect) => {
      setMeasurePopover({ measureIndex, anchor });
    },
    [],
  );

  const handleSelectLoopRange = useCallback(
    (startMeasureIndex: number, endMeasureIndex: number) => {
      onSetLoopRange(startMeasureIndex, endMeasureIndex);
      setRangeStartDraft(null);
      setMeasurePopover(null);
    },
    [onSetLoopRange],
  );

  useEffect(() => {
    if (isPlaying) {
      setMeasurePopover(null);
    }
  }, [isPlaying]);

  useEffect(() => {
    if (!measurePopover) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (popoverRef.current && event.target instanceof Node) {
        if (!popoverRef.current.contains(event.target)) {
          setMeasurePopover(null);
        }
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMeasurePopover(null);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [measurePopover]);

  const popoverLeft = measurePopover
    ? Math.max(
        8,
        Math.min(measurePopover.anchor.x, Math.max(8, (visualLayout?.width ?? 600) - 224)),
      )
    : 0;
  const popoverTop = measurePopover
    ? Math.max(8, measurePopover.anchor.y + measurePopover.anchor.h + 4)
    : 0;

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
          ref={scrollContainerRef}
          className={`bg-white py-3 text-neutral-900 sm:py-5 ${
            layoutMode === 'horizontal' ? 'overflow-x-auto' : 'overflow-x-hidden'
          }`}
        >
          <div className={`relative w-full ${status === 'empty' ? 'h-0' : 'min-h-[320px]'}`}>
            <div ref={containerRef} className="w-full [contain:layout_style]" />
            <ScoreOverlayRenderer
              visualLayout={visualLayout}
              timeline={timeline}
              evaluations={evaluations}
              evaluationVersion={evaluationVersion}
              loopRange={loopRange}
              draftRangeStartMeasure={rangeStartDraft}
              currentMeasureIndex={currentMeasureIndex}
              countInProgress={countInProgress}
              subscribeToCursorFrame={subscribeToCursorFrame}
              isPlaying={isPlaying}
              layoutMode={layoutMode}
              scrollContainerRef={scrollContainerRef}
              onClickMeasure={handleOpenMeasurePopover}
              onSelectLoopRange={handleSelectLoopRange}
            />

            {measurePopover ? (
              <div
                ref={popoverRef}
                role="dialog"
                aria-label={`Opções do compasso ${measurePopover.measureIndex + 1}`}
                style={{ left: popoverLeft, top: popoverTop }}
                className="absolute z-20 w-54 rounded-md border border-neutral-200 bg-white p-1.5 text-xs shadow-lg"
              >
                <div className="flex items-center justify-between border-b border-neutral-100 px-2 py-1">
                  <span className="font-semibold text-neutral-900">
                    Compasso {measurePopover.measureIndex + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMeasurePopover(null)}
                    aria-label="Fechar menu do compasso"
                    className="cursor-pointer p-0.5 text-neutral-400 hover:text-neutral-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="mt-1 flex flex-col">
                  <button
                    type="button"
                    onClick={() => {
                      onClickMeasure(measurePopover.measureIndex);
                      setMeasurePopover(null);
                    }}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left font-medium text-cyan-700 transition hover:bg-cyan-50/60"
                  >
                    <ArrowRightToLine className="h-3.5 w-3.5" />
                    <span>Ir para este compasso</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onSetLoopMeasure(measurePopover.measureIndex);
                      setRangeStartDraft(null);
                      setMeasurePopover(null);
                    }}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left font-medium text-cyan-700 transition hover:bg-cyan-50/60"
                  >
                    <Repeat1 className="h-3.5 w-3.5" />
                    <span>Loop neste compasso</span>
                  </button>

                  {rangeStartDraft === null || rangeStartDraft === measurePopover.measureIndex ? (
                    <button
                      type="button"
                      onClick={() => {
                        setRangeStartDraft(measurePopover.measureIndex);
                        setMeasurePopover(null);
                      }}
                      className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left font-medium text-cyan-700 transition hover:bg-cyan-50/60"
                    >
                      <Brackets className="h-3.5 w-3.5" />
                      <span>Marcar início do trecho (A)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onSetLoopRange(rangeStartDraft, measurePopover.measureIndex);
                        setRangeStartDraft(null);
                        setMeasurePopover(null);
                      }}
                      className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left font-semibold text-cyan-700 transition hover:bg-cyan-50/60"
                    >
                      <Brackets className="h-3.5 w-3.5" />
                      <span>
                        Loop trecho ({Math.min(rangeStartDraft, measurePopover.measureIndex) + 1} a{' '}
                        {Math.max(rangeStartDraft, measurePopover.measureIndex) + 1})
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      onSetLoopAll();
                      setRangeStartDraft(null);
                      setMeasurePopover(null);
                    }}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-left font-medium text-cyan-700 transition hover:bg-cyan-50/60"
                  >
                    <Repeat className="h-3.5 w-3.5" />
                    <span>Loop na partitura toda</span>
                  </button>

                  {playbackLoopMode !== 'none' ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClearLoop();
                        setRangeStartDraft(null);
                        setMeasurePopover(null);
                      }}
                      className="mt-0.5 flex cursor-pointer items-center gap-2 border-t border-neutral-100 px-2 py-1.5 text-left font-medium text-rose-700 transition hover:bg-rose-50/60"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Desativar loop</span>
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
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
            {rangeStartDraft !== null ? (
              <span className="inline-flex items-center gap-2 font-medium text-cyan-700">
                <span>
                  Início (A) marcado no Compasso {rangeStartDraft + 1}: clique no compasso final (B)
                </span>
                <button
                  type="button"
                  onClick={() => setRangeStartDraft(null)}
                  className="cursor-pointer rounded border border-cyan-600/30 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-700 hover:bg-cyan-50"
                >
                  Cancelar
                </button>
              </span>
            ) : null}
          </div>
          <span>
            Arraste sobre os compassos para criar loop · Shift+clique estende o trecho · Clique para
            opções · Espaço (Tocar/Pausar) · B/V (Bumbo) · F/J (Caixa) · D (Chimbal) · E (HH Aberto)
            · U (Crash)
          </span>
        </div>
      </div>
    </section>
  );
});
