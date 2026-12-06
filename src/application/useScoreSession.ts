import { model } from '@coderline/alphatab';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  ScorePercussionMapper,
  type ScoreMappingMode,
} from '../domain/score/scorePercussionMapper.ts';
import { ScoreTimeline } from '../domain/score/scoreTimeline.ts';
import { AlphaTabAdapter, type ScoreLayoutMode } from '../infrastructure/score/alphaTabAdapter.ts';
import {
  extractRawScoreFromAlphaTab,
  extractTrackSummaries,
  findDefaultDrumTrackIndex,
  type ScoreTrackSummary,
} from '../infrastructure/score/alphaTabExtractor.ts';
import {
  SAMPLE_DRUM_FILE_NAME,
  getSampleDrumScoreBytes,
} from '../infrastructure/score/sampleDrumScore.ts';
import {
  buildScoreVisualLayout,
  type ScoreVisualLayout,
} from '../infrastructure/score/scoreVisualLayout.ts';

export const SUPPORTED_SCORE_EXTENSIONS = [
  '.gp',
  '.gp3',
  '.gp4',
  '.gp5',
  '.gpx',
  '.gp7',
  '.musicxml',
  '.xml',
  '.mxl',
] as const;

export type ScoreLoadStatus = 'empty' | 'loading' | 'ready' | 'error';

const MIN_ZOOM_SCALE = 0.7;
const MAX_ZOOM_SCALE = 1.5;

/** Verifica se o nome do arquivo possui uma extensão suportada pelo alphaTab. */
export function isSupportedScoreFileName(fileName: string): boolean {
  const normalized = fileName.trim().toLowerCase();
  return SUPPORTED_SCORE_EXTENSIONS.some((ext) => normalized.endsWith(ext));
}

function buildTimeline(
  score: model.Score,
  trackIndex: number,
  mode: ScoreMappingMode,
): ScoreTimeline {
  const raw = extractRawScoreFromAlphaTab(score, trackIndex);
  return ScoreTimeline.fromRawScore(raw, new ScorePercussionMapper(undefined, mode));
}

export interface UseScoreSessionOptions {
  readonly layoutMode?: ScoreLayoutMode;
  readonly mappingMode?: ScoreMappingMode;
  readonly onChangeLayoutMode?: (mode: ScoreLayoutMode) => void;
  readonly onChangeMappingMode?: (mode: ScoreMappingMode) => void;
}

export interface UseScoreSessionResult {
  readonly containerRef: RefObject<HTMLDivElement | null>;
  readonly status: ScoreLoadStatus;
  readonly fileName: string | null;
  readonly errorMessage: string | null;
  readonly tracks: readonly ScoreTrackSummary[];
  readonly selectedTrackIndex: number;
  readonly layoutMode: ScoreLayoutMode;
  readonly zoomScale: number;
  readonly mappingMode: ScoreMappingMode;
  readonly timeline: ScoreTimeline | null;
  readonly visualLayout: ScoreVisualLayout | null;
  readonly isRendering: boolean;
  readonly loadFile: (file: File) => Promise<void>;
  readonly loadSampleScore: () => void;
  readonly selectTrack: (trackIndex: number) => void;
  readonly setLayoutMode: (mode: ScoreLayoutMode) => void;
  readonly setZoomScale: (scale: number) => void;
  readonly setMappingMode: (mode: ScoreMappingMode) => void;
}

/** Gerencia o carregamento, renderização via alphaTab e extração da ScoreTimeline. */
export function useScoreSession(options?: UseScoreSessionOptions): UseScoreSessionResult {
  const [internalLayoutMode, setInternalLayoutMode] = useState<ScoreLayoutMode>('page');
  const [internalMappingMode, setInternalMappingMode] = useState<ScoreMappingMode>('grouped');

  const layoutMode = options?.layoutMode ?? internalLayoutMode;
  const mappingMode = options?.mappingMode ?? internalMappingMode;
  const onChangeLayoutMode = options?.onChangeLayoutMode;
  const onChangeMappingMode = options?.onChangeMappingMode;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const adapterRef = useRef<AlphaTabAdapter | null>(null);
  const scoreRef = useRef<model.Score | null>(null);
  const selectedTrackIndexRef = useRef<number>(0);
  const initialLayoutModeRef = useRef<ScoreLayoutMode>(layoutMode);
  const mappingModeRef = useRef<ScoreMappingMode>(mappingMode);
  const appliedLayoutModeRef = useRef<ScoreLayoutMode>(layoutMode);
  const appliedMappingModeRef = useRef<ScoreMappingMode>(mappingMode);

  const [status, setStatus] = useState<ScoreLoadStatus>('empty');
  const [fileName, setFileName] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [tracks, setTracks] = useState<readonly ScoreTrackSummary[]>([]);
  const [selectedTrackIndex, setSelectedTrackIndex] = useState<number>(0);
  const [zoomScale, setZoomScaleState] = useState<number>(1.0);
  const [timeline, setTimeline] = useState<ScoreTimeline | null>(null);
  const [visualLayout, setVisualLayout] = useState<ScoreVisualLayout | null>(null);
  const [isRendering, setIsRendering] = useState<boolean>(false);

  mappingModeRef.current = mappingMode;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const adapter = new AlphaTabAdapter(container, {
      layoutMode: initialLayoutModeRef.current,
      scale: 1.0,
    });
    adapterRef.current = adapter;

    const unsubLoaded = adapter.onScoreLoaded((score) => {
      scoreRef.current = score;
      const trackSummaries = extractTrackSummaries(score);
      const defaultTrackIndex = findDefaultDrumTrackIndex(trackSummaries);

      selectedTrackIndexRef.current = defaultTrackIndex;
      setTracks(trackSummaries);
      setSelectedTrackIndex(defaultTrackIndex);
      setErrorMessage(null);
      setStatus('ready');
      setIsRendering(true);

      try {
        const nextTimeline = buildTimeline(score, defaultTrackIndex, mappingModeRef.current);
        setTimeline(nextTimeline);
      } catch (error) {
        setErrorMessage(
          error instanceof Error
            ? `Partitura renderizada, mas houve erro ao extrair eventos: ${error.message}`
            : 'Falha ao extrair eventos de bateria da partitura.',
        );
      }

      if (trackSummaries.length > 1) {
        adapter.renderTrack(score, defaultTrackIndex);
      }
    });

    const syncVisualLayout = () => {
      const nextLayout = buildScoreVisualLayout(adapter.getBoundsLookup());
      if (nextLayout) {
        setVisualLayout(nextLayout);
      }
    };

    const unsubRendered = adapter.onRenderFinished(() => {
      setIsRendering(false);
      syncVisualLayout();
    });

    const unsubPostRendered = adapter.onPostRenderFinished(() => {
      syncVisualLayout();
    });

    const unsubError = adapter.onError((error) => {
      setIsRendering(false);
      setStatus('error');
      setErrorMessage(
        error.message || 'Não foi possível ler ou renderizar o arquivo de partitura selecionado.',
      );
    });

    return () => {
      unsubError();
      unsubPostRendered();
      unsubRendered();
      unsubLoaded();
      adapter.destroy();
      adapterRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (appliedLayoutModeRef.current === layoutMode) {
      return;
    }
    appliedLayoutModeRef.current = layoutMode;
    if (!scoreRef.current) {
      return;
    }
    setIsRendering(true);
    adapterRef.current?.updateDisplay({ layoutMode });
  }, [layoutMode]);

  useEffect(() => {
    if (appliedMappingModeRef.current === mappingMode) {
      return;
    }
    appliedMappingModeRef.current = mappingMode;
    const score = scoreRef.current;
    if (!score) {
      return;
    }
    try {
      const nextTimeline = buildTimeline(score, selectedTrackIndexRef.current, mappingMode);
      setTimeline(nextTimeline);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Erro ao recalcular mapeamento de peças.',
      );
    }
  }, [mappingMode]);

  const loadFile = useCallback(async (file: File) => {
    if (!isSupportedScoreFileName(file.name)) {
      setStatus('error');
      setErrorMessage(
        `Formato não suportado para "${file.name}". Use arquivos .gp, .gp3 a .gp5, .gpx, .musicxml ou .mxl.`,
      );
      return;
    }

    const adapter = adapterRef.current;
    if (!adapter) {
      return;
    }

    setFileName(file.name);
    setStatus('loading');
    setIsRendering(true);
    setErrorMessage(null);

    try {
      const buffer = await file.arrayBuffer();
      adapter.loadBytes(new Uint8Array(buffer));
    } catch (error) {
      setIsRendering(false);
      setStatus('error');
      setErrorMessage(
        error instanceof Error ? error.message : 'Falha ao ler o arquivo selecionado.',
      );
    }
  }, []);

  const loadSampleScore = useCallback(() => {
    const adapter = adapterRef.current;
    if (!adapter) {
      return;
    }

    setFileName(SAMPLE_DRUM_FILE_NAME);
    setStatus('loading');
    setIsRendering(true);
    setErrorMessage(null);
    window.requestAnimationFrame(() => {
      adapterRef.current?.loadBytes(getSampleDrumScoreBytes());
    });
  }, []);

  const selectTrack = useCallback((trackIndex: number) => {
    const score = scoreRef.current;
    const adapter = adapterRef.current;
    if (!score || !adapter || trackIndex < 0 || trackIndex >= score.tracks.length) {
      return;
    }

    selectedTrackIndexRef.current = trackIndex;
    setSelectedTrackIndex(trackIndex);
    setIsRendering(true);
    setErrorMessage(null);

    try {
      const nextTimeline = buildTimeline(score, trackIndex, mappingModeRef.current);
      setTimeline(nextTimeline);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Erro ao extrair eventos da faixa selecionada.',
      );
    }

    adapter.renderTrack(score, trackIndex);
  }, []);

  const setLayoutMode = useCallback(
    (mode: ScoreLayoutMode) => {
      if (onChangeLayoutMode) {
        onChangeLayoutMode(mode);
      } else {
        setInternalLayoutMode(mode);
      }
    },
    [onChangeLayoutMode],
  );

  const setZoomScale = useCallback((scale: number) => {
    const clamped = Number(Math.min(MAX_ZOOM_SCALE, Math.max(MIN_ZOOM_SCALE, scale)).toFixed(2));
    setZoomScaleState(clamped);
    if (!scoreRef.current) {
      return;
    }
    setIsRendering(true);
    adapterRef.current?.updateDisplay({ scale: clamped });
  }, []);

  const setMappingMode = useCallback(
    (mode: ScoreMappingMode) => {
      if (onChangeMappingMode) {
        onChangeMappingMode(mode);
      } else {
        setInternalMappingMode(mode);
      }
    },
    [onChangeMappingMode],
  );

  return {
    containerRef,
    status,
    fileName,
    errorMessage,
    tracks,
    selectedTrackIndex,
    layoutMode,
    zoomScale,
    mappingMode,
    timeline,
    visualLayout,
    isRendering,
    loadFile,
    loadSampleScore,
    selectTrack,
    setLayoutMode,
    setZoomScale,
    setMappingMode,
  };
}
