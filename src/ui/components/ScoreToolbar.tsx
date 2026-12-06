import { useRef } from 'react';
import { SUPPORTED_SCORE_EXTENSIONS } from '../../application/useScoreSession.ts';
import type { ScoreMappingMode } from '../../domain/score/scorePercussionMapper.ts';
import type { ScoreLayoutMode } from '../../infrastructure/score/alphaTabAdapter.ts';
import type { ScoreTrackSummary } from '../../infrastructure/score/alphaTabExtractor.ts';

interface ScoreToolbarProps {
  readonly hasScore: boolean;
  readonly fileName: string | null;
  readonly tracks: readonly ScoreTrackSummary[];
  readonly selectedTrackIndex: number;
  readonly layoutMode: ScoreLayoutMode;
  readonly zoomScale: number;
  readonly mappingMode: ScoreMappingMode;
  readonly isInspectorOpen: boolean;
  readonly onSelectFile: (file: File) => void;
  readonly onLoadSample: () => void;
  readonly onSelectTrack: (trackIndex: number) => void;
  readonly onChangeLayoutMode: (mode: ScoreLayoutMode) => void;
  readonly onChangeZoomScale: (scale: number) => void;
  readonly onChangeMappingMode: (mode: ScoreMappingMode) => void;
  readonly onToggleInspector: () => void;
}

export function ScoreToolbar({
  hasScore,
  fileName,
  tracks,
  selectedTrackIndex,
  layoutMode,
  zoomScale,
  mappingMode,
  isInspectorOpen,
  onSelectFile,
  onLoadSample,
  onSelectTrack,
  onChangeLayoutMode,
  onChangeZoomScale,
  onChangeMappingMode,
  onToggleInspector,
}: ScoreToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const acceptExtensions = SUPPORTED_SCORE_EXTENSIONS.join(',');

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
      <input
        ref={fileInputRef}
        type="file"
        accept={acceptExtensions}
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            onSelectFile(file);
          }
          event.target.value = '';
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="cursor-pointer rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 active:scale-[0.99]"
          >
            Abrir partitura
          </button>

          <button
            type="button"
            onClick={onLoadSample}
            className="cursor-pointer rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-100 transition hover:border-sky-500/50 hover:bg-slate-700"
          >
            Carregar exemplo
          </button>

          {fileName ? (
            <span className="rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-1.5 font-mono text-xs text-slate-300">
              {fileName}
            </span>
          ) : null}
        </div>

        {hasScore ? (
          <div className="flex flex-wrap items-center gap-2.5">
            {tracks.length > 0 ? (
              <div className="flex items-center gap-1.5">
                <label htmlFor="score-track-select" className="text-xs text-slate-400">
                  Faixa:
                </label>
                <select
                  id="score-track-select"
                  value={selectedTrackIndex}
                  onChange={(event) => onSelectTrack(Number(event.target.value))}
                  className="max-w-52 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-500"
                >
                  {tracks.map((track) => (
                    <option key={track.index} value={track.index}>
                      {track.name} {track.isPercussion ? '(Bateria)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => onChangeLayoutMode('page')}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition ${
                  layoutMode === 'page'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Página
              </button>
              <button
                type="button"
                onClick={() => onChangeLayoutMode('horizontal')}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition ${
                  layoutMode === 'horizontal'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Horizontal
              </button>
            </div>

            <div className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-1.5 py-1 text-xs">
              <button
                type="button"
                aria-label="Diminuir zoom"
                onClick={() => onChangeZoomScale(zoomScale - 0.1)}
                className="cursor-pointer rounded px-1.5 font-mono text-slate-300 hover:bg-slate-800"
              >
                -
              </button>
              <span className="w-11 text-center font-mono text-slate-200">
                {Math.round(zoomScale * 100)}%
              </span>
              <button
                type="button"
                aria-label="Aumentar zoom"
                onClick={() => onChangeZoomScale(zoomScale + 0.1)}
                className="cursor-pointer rounded px-1.5 font-mono text-slate-300 hover:bg-slate-800"
              >
                +
              </button>
            </div>

            <div className="flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => onChangeMappingMode('grouped')}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition ${
                  mappingMode === 'grouped'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Agrupado
              </button>
              <button
                type="button"
                onClick={() => onChangeMappingMode('strict')}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition ${
                  mappingMode === 'strict'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Estrito
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleInspector}
              className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                isInspectorOpen
                  ? 'border-sky-500/50 bg-sky-500/15 text-sky-200'
                  : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
            >
              {isInspectorOpen ? 'Ocultar Timeline' : 'Inspetor da Timeline'}
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
