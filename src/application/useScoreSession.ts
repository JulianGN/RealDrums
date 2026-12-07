import { model } from '@coderline/alphatab';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  linearTickToSynthTick,
  synthTickToLinearTick,
  type BackingTrackBarMapping,
} from '../domain/score/backingTrackAlignment.ts';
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
import type {
  BackingTrackChannelState,
  BackingTrackController,
  SoundFontLoadStatus,
} from './backingTrackTypes.ts';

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
  readonly mixerTracks: readonly BackingTrackChannelState[];
  readonly soundFontStatus: SoundFontLoadStatus;
  readonly soundFontProgress: number;
  readonly isPlayerReady: boolean;
  readonly hasNonPercussionTracks: boolean;
  readonly backingTrackController: BackingTrackController;
  readonly loadFile: (file: File) => Promise<void>;
  readonly loadSampleScore: () => void;
  readonly selectTrack: (trackIndex: number) => void;
  readonly setLayoutMode: (mode: ScoreLayoutMode) => void;
  readonly setZoomScale: (scale: number) => void;
  readonly setMappingMode: (mode: ScoreMappingMode) => void;
  readonly setTrackMuted: (trackIndex: number, muted: boolean) => void;
  readonly setTrackSolo: (trackIndex: number, solo: boolean) => void;
  readonly setTrackVolume: (trackIndex: number, volume: number) => void;
}

/** Gerencia carregamento, renderização, timeline e player multipista via alphaTab. */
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
  const timelineRef = useRef<ScoreTimeline | null>(null);
  const selectedTrackIndexRef = useRef<number>(0);
  const initialLayoutModeRef = useRef<ScoreLayoutMode>(layoutMode);
  const mappingModeRef = useRef<ScoreMappingMode>(mappingMode);
  const appliedLayoutModeRef = useRef<ScoreLayoutMode>(layoutMode);
  const appliedMappingModeRef = useRef<ScoreMappingMode>(mappingMode);
  const mixerTracksRef = useRef<readonly BackingTrackChannelState[]>([]);
  const barMappingsRef = useRef<readonly BackingTrackBarMapping[]>([]);
  const positionListenersRef = useRef<Set<(linearTick: number, isSeek: boolean) => void>>(
    new Set(),
  );

  const [status, setStatus] = useState<ScoreLoadStatus>('empty');
  const [fileName, setFileName] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [tracks, setTracks] = useState<readonly ScoreTrackSummary[]>([]);
  const [selectedTrackIndex, setSelectedTrackIndex] = useState<number>(0);
  const [zoomScale, setZoomScaleState] = useState<number>(1.0);
  const [timeline, setTimeline] = useState<ScoreTimeline | null>(null);
  const [visualLayout, setVisualLayout] = useState<ScoreVisualLayout | null>(null);
  const [isRendering, setIsRendering] = useState<boolean>(false);

  const [mixerTracks, setMixerTracks] = useState<readonly BackingTrackChannelState[]>([]);
  const [soundFontStatus, setSoundFontStatus] = useState<SoundFontLoadStatus>('idle');
  const [soundFontProgress, setSoundFontProgress] = useState<number>(0);
  const [isPlayerReady, setIsPlayerReady] = useState<boolean>(false);

  mappingModeRef.current = mappingMode;

  const applyAllMixerChannelsToAdapter = useCallback(
    (channels: readonly BackingTrackChannelState[]) => {
      const adapter = adapterRef.current;
      const score = scoreRef.current;
      if (!adapter || !score) {
        return;
      }

      for (const channel of channels) {
        const track = score.tracks[channel.trackIndex];
        if (!track) {
          continue;
        }
        adapter.changeTrackMute(track, channel.muted);
        adapter.changeTrackSolo(track, channel.solo);
        adapter.changeTrackVolume(track, channel.volume);
      }
    },
    [],
  );

  const refreshBarMappings = useCallback(() => {
    const adapter = adapterRef.current;
    const score = scoreRef.current;
    const activeTimeline = timelineRef.current;
    if (!adapter || !score || !activeTimeline) {
      barMappingsRef.current = [];
      return;
    }
    barMappingsRef.current = adapter.getBackingTrackBarMappings(score, activeTimeline);
  }, []);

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

      const initialChannels: BackingTrackChannelState[] = trackSummaries.map((summary) => ({
        trackIndex: summary.index,
        name: summary.name,
        isPercussion: summary.isPercussion,
        muted: summary.isPercussion,
        solo: false,
        volume: 1.0,
      }));
      mixerTracksRef.current = initialChannels;
      setMixerTracks(initialChannels);
      setIsPlayerReady(adapter.isReadyForPlayback());

      selectedTrackIndexRef.current = defaultTrackIndex;
      setTracks(trackSummaries);
      setSelectedTrackIndex(defaultTrackIndex);
      setErrorMessage(null);
      setStatus('ready');
      setIsRendering(true);

      try {
        const nextTimeline = buildTimeline(score, defaultTrackIndex, mappingModeRef.current);
        timelineRef.current = nextTimeline;
        setTimeline(nextTimeline);
        barMappingsRef.current = adapter.getBackingTrackBarMappings(score, nextTimeline);
      } catch (error) {
        timelineRef.current = null;
        barMappingsRef.current = [];
        setErrorMessage(
          error instanceof Error
            ? `Partitura renderizada, mas houve erro ao extrair eventos: ${error.message}`
            : 'Falha ao extrair eventos de bateria da partitura.',
        );
      }

      applyAllMixerChannelsToAdapter(initialChannels);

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

    const unsubSfLoad = adapter.onSoundFontLoad((loaded, total) => {
      setSoundFontStatus('loading');
      if (total > 0) {
        setSoundFontProgress(Math.min(100, Math.round((loaded / total) * 100)));
      }
    });

    const unsubSfLoaded = adapter.onSoundFontLoaded(() => {
      setSoundFontStatus('ready');
      setSoundFontProgress(100);
      setIsPlayerReady(adapter.isReadyForPlayback());
    });

    const unsubMidiLoaded = adapter.onMidiLoaded(() => {
      refreshBarMappings();
      applyAllMixerChannelsToAdapter(mixerTracksRef.current);
      setIsPlayerReady(adapter.isReadyForPlayback());
    });

    const unsubPlayerReady = adapter.onPlayerReady(() => {
      setIsPlayerReady(adapter.isReadyForPlayback());
      applyAllMixerChannelsToAdapter(mixerTracksRef.current);
    });

    const unsubPosChanged = adapter.onPlayerPositionChanged((snapshot) => {
      const linearTick = synthTickToLinearTick(snapshot.currentTick, barMappingsRef.current);
      for (const listener of positionListenersRef.current) {
        listener(linearTick, snapshot.isSeek);
      }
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
      unsubPosChanged();
      unsubPlayerReady();
      unsubMidiLoaded();
      unsubSfLoaded();
      unsubSfLoad();
      unsubPostRendered();
      unsubRendered();
      unsubLoaded();
      adapter.destroy();
      adapterRef.current = null;
    };
  }, [applyAllMixerChannelsToAdapter, refreshBarMappings]);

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
      timelineRef.current = nextTimeline;
      setTimeline(nextTimeline);
      refreshBarMappings();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Erro ao recalcular mapeamento de peças.',
      );
    }
  }, [mappingMode, refreshBarMappings]);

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

  const selectTrack = useCallback(
    (trackIndex: number) => {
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
        timelineRef.current = nextTimeline;
        setTimeline(nextTimeline);
        refreshBarMappings();
      } catch (error) {
        setErrorMessage(
          error instanceof Error ? error.message : 'Erro ao extrair eventos da faixa selecionada.',
        );
      }

      adapter.renderTrack(score, trackIndex);
    },
    [refreshBarMappings],
  );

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

  const setTrackMuted = useCallback((trackIndex: number, muted: boolean) => {
    const nextChannels = mixerTracksRef.current.map((ch) =>
      ch.trackIndex === trackIndex ? { ...ch, muted } : ch,
    );
    mixerTracksRef.current = nextChannels;
    setMixerTracks(nextChannels);

    const track = scoreRef.current?.tracks[trackIndex];
    if (track) {
      adapterRef.current?.changeTrackMute(track, muted);
    }
  }, []);

  const setTrackSolo = useCallback((trackIndex: number, solo: boolean) => {
    const nextChannels = mixerTracksRef.current.map((ch) =>
      ch.trackIndex === trackIndex ? { ...ch, solo } : ch,
    );
    mixerTracksRef.current = nextChannels;
    setMixerTracks(nextChannels);

    const track = scoreRef.current?.tracks[trackIndex];
    if (track) {
      adapterRef.current?.changeTrackSolo(track, solo);
    }
  }, []);

  const setTrackVolume = useCallback((trackIndex: number, volume: number) => {
    const clamped = Math.min(1, Math.max(0, volume));
    const nextChannels = mixerTracksRef.current.map((ch) =>
      ch.trackIndex === trackIndex ? { ...ch, volume: clamped } : ch,
    );
    mixerTracksRef.current = nextChannels;
    setMixerTracks(nextChannels);

    const track = scoreRef.current?.tracks[trackIndex];
    if (track) {
      adapterRef.current?.changeTrackVolume(track, clamped);
    }
  }, []);

  const backingTrackController = useMemo<BackingTrackController>(
    () => ({
      isReady: () => adapterRef.current?.isReadyForPlayback() ?? false,
      hasAudibleTrack: () => mixerTracksRef.current.some((ch) => !ch.muted),
      activateAudio: () => {
        adapterRef.current?.activateAudio();
      },
      play: () => adapterRef.current?.play() ?? false,
      pause: () => {
        adapterRef.current?.pause();
      },
      stop: () => {
        adapterRef.current?.stop();
      },
      setLinearTickPosition: (linearTick: number) => {
        const synthTick = linearTickToSynthTick(linearTick, barMappingsRef.current);
        adapterRef.current?.setTickPosition(synthTick);
      },
      setPlaybackSpeed: (rate: number) => {
        adapterRef.current?.setPlaybackSpeed(rate);
      },
      setMasterVolume: (volume: number) => {
        adapterRef.current?.setMasterVolume(volume);
      },
      getBarMappings: () => barMappingsRef.current,
      subscribeToPositionChanged: (listener) => {
        positionListenersRef.current.add(listener);
        return () => {
          positionListenersRef.current.delete(listener);
        };
      },
    }),
    [],
  );

  const hasNonPercussionTracks = mixerTracks.some((ch) => !ch.isPercussion);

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
    mixerTracks,
    soundFontStatus,
    soundFontProgress,
    isPlayerReady,
    hasNonPercussionTracks,
    backingTrackController,
    loadFile,
    loadSampleScore,
    selectTrack,
    setLayoutMode,
    setZoomScale,
    setMappingMode,
    setTrackMuted,
    setTrackSolo,
    setTrackVolume,
  };
}
