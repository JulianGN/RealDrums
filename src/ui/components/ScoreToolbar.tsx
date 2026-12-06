import {
  Columns3,
  Crosshair,
  FileText,
  FolderOpen,
  Layers,
  ListMusic,
  Music2,
  TableProperties,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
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
    <section className="border-b border-neutral-100 bg-white py-2">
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
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Abrir arquivo Guitar Pro ou MusicXML"
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border border-cyan-600 bg-white px-3 py-1.5 text-xs font-semibold text-cyan-700 transition hover:bg-cyan-50/50 active:scale-[0.99]"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Abrir partitura</span>
          </button>

          <button
            type="button"
            onClick={onLoadSample}
            title="Carregar groove de exemplo"
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 px-1 text-xs font-medium text-cyan-700 transition hover:text-cyan-900"
          >
            <Music2 className="h-3.5 w-3.5" />
            <span>Exemplo</span>
          </button>

          {fileName ? (
            <span className="truncate font-mono text-xs text-neutral-500">{fileName}</span>
          ) : null}
        </div>

        {hasScore ? (
          <div className="flex flex-wrap items-center gap-4">
            {tracks.length > 0 ? (
              <div className="flex items-center gap-1.5">
                <ListMusic className="h-3.5 w-3.5 text-neutral-400" aria-hidden="true" />
                <select
                  id="score-track-select"
                  aria-label="Selecionar faixa"
                  value={selectedTrackIndex}
                  onChange={(event) => onSelectTrack(Number(event.target.value))}
                  className="max-w-44 border-b border-neutral-200 bg-white py-1 text-xs text-neutral-800 outline-none focus:border-cyan-600"
                >
                  {tracks.map((track) => (
                    <option key={track.index} value={track.index}>
                      {track.name} {track.isPercussion ? '(Bateria)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div
              className="flex items-center gap-1"
              role="tablist"
              aria-label="Layout da partitura"
            >
              <button
                type="button"
                role="tab"
                aria-selected={layoutMode === 'page'}
                aria-label="Layout em página"
                title="Layout em página"
                onClick={() => onChangeLayoutMode('page')}
                className={`cursor-pointer border-b-2 px-2 py-1.5 transition ${
                  layoutMode === 'page'
                    ? 'border-cyan-600 text-cyan-700'
                    : 'border-transparent text-neutral-400 hover:text-neutral-700'
                }`}
              >
                <FileText className="h-4 w-4" />
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={layoutMode === 'horizontal'}
                aria-label="Layout horizontal"
                title="Layout horizontal"
                onClick={() => onChangeLayoutMode('horizontal')}
                className={`cursor-pointer border-b-2 px-2 py-1.5 transition ${
                  layoutMode === 'horizontal'
                    ? 'border-cyan-600 text-cyan-700'
                    : 'border-transparent text-neutral-400 hover:text-neutral-700'
                }`}
              >
                <Columns3 className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-1 text-xs">
              <button
                type="button"
                aria-label="Diminuir zoom"
                title="Diminuir zoom"
                onClick={() => onChangeZoomScale(zoomScale - 0.1)}
                className="cursor-pointer p-1 text-cyan-700 transition hover:text-cyan-900"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="w-10 text-center font-mono text-neutral-700">
                {Math.round(zoomScale * 100)}%
              </span>
              <button
                type="button"
                aria-label="Aumentar zoom"
                title="Aumentar zoom"
                onClick={() => onChangeZoomScale(zoomScale + 0.1)}
                className="cursor-pointer p-1 text-cyan-700 transition hover:text-cyan-900"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1" role="tablist" aria-label="Modo de mapeamento">
              <button
                type="button"
                role="tab"
                aria-selected={mappingMode === 'grouped'}
                aria-label="Mapeamento agrupado"
                title="Mapeamento agrupado"
                onClick={() => onChangeMappingMode('grouped')}
                className={`cursor-pointer border-b-2 px-2 py-1.5 transition ${
                  mappingMode === 'grouped'
                    ? 'border-cyan-600 text-cyan-700'
                    : 'border-transparent text-neutral-400 hover:text-neutral-700'
                }`}
              >
                <Layers className="h-4 w-4" />
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mappingMode === 'strict'}
                aria-label="Mapeamento estrito"
                title="Mapeamento estrito"
                onClick={() => onChangeMappingMode('strict')}
                className={`cursor-pointer border-b-2 px-2 py-1.5 transition ${
                  mappingMode === 'strict'
                    ? 'border-cyan-600 text-cyan-700'
                    : 'border-transparent text-neutral-400 hover:text-neutral-700'
                }`}
              >
                <Crosshair className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleInspector}
              title={
                isInspectorOpen ? 'Ocultar inspetor da timeline' : 'Abrir inspetor da timeline'
              }
              aria-label={
                isInspectorOpen ? 'Ocultar inspetor da timeline' : 'Abrir inspetor da timeline'
              }
              className={`cursor-pointer border-b-2 px-2 py-1.5 transition ${
                isInspectorOpen
                  ? 'border-cyan-600 text-cyan-700'
                  : 'border-transparent text-cyan-700 hover:text-cyan-900'
              }`}
            >
              <TableProperties className="h-4 w-4" />
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
