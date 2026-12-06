import { useRef, useState, type RefObject } from 'react';
import {
  SUPPORTED_SCORE_EXTENSIONS,
  type ScoreLoadStatus,
} from '../../application/useScoreSession.ts';
import type { ScoreLayoutMode } from '../../infrastructure/score/alphaTabAdapter.ts';

interface ScoreViewportProps {
  readonly containerRef: RefObject<HTMLDivElement | null>;
  readonly status: ScoreLoadStatus;
  readonly layoutMode: ScoreLayoutMode;
  readonly isRendering: boolean;
  readonly errorMessage: string | null;
  readonly onDropFile: (file: File) => void;
  readonly onLoadSample: () => void;
}

export function ScoreViewport({
  containerRef,
  status,
  layoutMode,
  isRendering,
  errorMessage,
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

      <div className={`${status === 'empty' ? 'hidden' : 'block'} p-3 sm:p-5`}>
        <div
          className={`rounded-xl bg-white p-3 text-slate-900 shadow-lg sm:p-6 ${
            layoutMode === 'horizontal' ? 'overflow-x-auto' : 'overflow-x-hidden'
          }`}
        >
          <div ref={containerRef} className="min-h-[320px] w-full" />
        </div>
      </div>
    </section>
  );
}
