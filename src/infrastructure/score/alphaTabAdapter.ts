import {
  AlphaTabApi,
  LayoutMode,
  PlayerMode,
  ScrollMode,
  Settings,
  model,
  rendering,
} from '@coderline/alphatab';
import type { BackingTrackBarMapping } from '../../domain/score/backingTrackAlignment.ts';
import type { ScoreTimeline } from '../../domain/score/scoreTimeline.ts';

export type ScoreLayoutMode = 'page' | 'horizontal';

export interface PlayerPositionSnapshot {
  readonly currentTime: number;
  readonly endTime: number;
  readonly currentTick: number;
  readonly isSeek: boolean;
}

function toAlphaTabLayoutMode(mode: ScoreLayoutMode): LayoutMode {
  return mode === 'horizontal' ? LayoutMode.Horizontal : LayoutMode.Page;
}

/**
 * Garante cabeças de nota padrão em articulações de percussão importadas sem `<notehead>`
 * explícito (comum em MusicXML), evitando notas renderizadas com largura zero.
 */
export function ensurePercussionNoteHeads(track: {
  readonly percussionArticulations: ReadonlyArray<{
    noteHeadDefault: model.MusicFontSymbol;
    noteHeadHalf: model.MusicFontSymbol;
    noteHeadWhole: model.MusicFontSymbol;
  }>;
}): void {
  for (const articulation of track.percussionArticulations) {
    if (articulation.noteHeadDefault < 0) {
      articulation.noteHeadDefault = model.MusicFontSymbol.NoteheadBlack;
    }
    if (articulation.noteHeadHalf < 0) {
      articulation.noteHeadHalf = model.MusicFontSymbol.NoteheadHalf;
    }
    if (articulation.noteHeadWhole < 0) {
      articulation.noteHeadWhole = model.MusicFontSymbol.NoteheadWhole;
    }
  }
}

/** Encapsula o ciclo de vida, renderização e sintetizador alphaSynth do AlphaTabApi no DOM. */
export class AlphaTabAdapter {
  private readonly api: AlphaTabApi;

  constructor(
    container: HTMLElement,
    initialOptions?: { layoutMode?: ScoreLayoutMode; scale?: number },
  ) {
    const settings = new Settings();
    settings.core.fontDirectory = `${import.meta.env.BASE_URL}font/`;
    settings.core.useWorkers = true;
    settings.core.enableLazyLoading = false;
    settings.core.includeNoteBounds = true;
    settings.display.layoutMode = toAlphaTabLayoutMode(initialOptions?.layoutMode ?? 'page');
    settings.display.scale = initialOptions?.scale ?? 1.0;

    settings.player.playerMode = PlayerMode.EnabledSynthesizer;
    settings.player.soundFont = `${import.meta.env.BASE_URL}soundfont/sonivox.sf3`;
    settings.player.enableCursor = false;
    settings.player.enableAnimatedBeatCursor = false;
    settings.player.enableElementHighlighting = false;
    settings.player.enableSeekToClick = false;
    settings.player.enablePlaybackRangeSelection = false;
    settings.player.scrollMode = ScrollMode.Off;

    this.api = new AlphaTabApi(container, settings);
    this.api.metronomeVolume = 0;
    this.api.countInVolume = 0;
  }

  /** Carrega os bytes de um arquivo .gp ou .musicxml/.mxl no renderizador. */
  loadBytes(bytes: Uint8Array): void {
    this.api.load(bytes);
  }

  /** Renderiza exclusivamente a faixa selecionada da partitura carregada. */
  renderTrack(score: model.Score, trackIndex: number): void {
    const track = score.tracks[trackIndex];
    if (!track) {
      return;
    }
    ensurePercussionNoteHeads(track);
    this.api.renderTracks([track]);
  }

  /** Atualiza modo de exibição e/ou escala e solicita nova renderização. */
  updateDisplay(options: { layoutMode?: ScoreLayoutMode; scale?: number }): void {
    if (options.layoutMode !== undefined) {
      this.api.settings.display.layoutMode = toAlphaTabLayoutMode(options.layoutMode);
    }
    if (options.scale !== undefined) {
      this.api.settings.display.scale = options.scale;
    }
    this.api.updateSettings();
    this.api.render();
  }

  /** Retorna se o player já possui SoundFont e MIDI carregados para reprodução. */
  isReadyForPlayback(): boolean {
    return this.api.isReadyForPlayback;
  }

  /** Ativa o contexto de áudio do alphaSynth dentro de um gesto do usuário. */
  activateAudio(): void {
    this.api.player?.output.activate();
  }

  /** Inicia ou retoma a reprodução do sintetizador. */
  play(): boolean {
    return this.api.play();
  }

  /** Pausa a reprodução do sintetizador mantendo a posição atual. */
  pause(): void {
    this.api.pause();
  }

  /** Para a reprodução do sintetizador e volta ao início. */
  stop(): void {
    this.api.stop();
  }

  /** Posiciona o sintetizador no tick MIDI especificado. */
  setTickPosition(tick: number): void {
    this.api.tickPosition = Math.max(0, Math.round(tick));
  }

  /** Ajusta a velocidade de reprodução do sintetizador. */
  setPlaybackSpeed(speed: number): void {
    this.api.playbackSpeed = speed;
  }

  /** Ajusta o volume mestre do sintetizador (0.0 a 1.0). */
  setMasterVolume(volume: number): void {
    this.api.masterVolume = Math.min(1, Math.max(0, volume));
  }

  /** Define mute para uma faixa específica da partitura. */
  changeTrackMute(track: model.Track, mute: boolean): void {
    this.api.changeTrackMute([track], mute);
  }

  /** Define solo para uma faixa específica da partitura. */
  changeTrackSolo(track: model.Track, solo: boolean): void {
    this.api.changeTrackSolo([track], solo);
  }

  /** Define volume relativo para uma faixa específica (0.0 a 1.0). */
  changeTrackVolume(track: model.Track, volume: number): void {
    this.api.changeTrackVolume([track], Math.min(1, Math.max(0, volume)));
  }

  /**
   * Constrói o mapa entre ticks lineares da ScoreTimeline e ticks MIDI do alphaSynth.
   */
  getBackingTrackBarMappings(
    score: model.Score,
    timeline: ScoreTimeline,
  ): BackingTrackBarMapping[] {
    const tickCache = this.api.tickCache;

    return timeline.measures.map((measure) => {
      const linearStartTick = measure.startTick;
      const linearEndTick = measure.startTick + measure.durationTicks;
      const masterBar = score.masterBars[measure.measureIndex];

      if (tickCache && masterBar) {
        const lookup = tickCache.getMasterBar(masterBar);
        if (lookup && lookup.end > lookup.start) {
          return {
            measureIndex: measure.measureIndex,
            linearStartTick,
            linearEndTick,
            synthStartTick: lookup.start,
            synthEndTick: lookup.end,
          };
        }
      }

      return {
        measureIndex: measure.measureIndex,
        linearStartTick,
        linearEndTick,
        synthStartTick: linearStartTick,
        synthEndTick: linearEndTick,
      };
    });
  }

  /** Registra ouvinte chamado quando o alphaTab conclui o parsing do Score. */
  onScoreLoaded(listener: (score: model.Score) => void): () => void {
    return this.api.scoreLoaded.on(listener);
  }

  /** Registra ouvinte chamado quando a renderização visual termina. */
  onRenderFinished(listener: () => void): () => void {
    return this.api.renderFinished.on(() => {
      listener();
    });
  }

  /** Registra ouvinte chamado após o término completo de renderização e boundsLookup. */
  onPostRenderFinished(listener: () => void): () => void {
    return this.api.postRenderFinished.on(() => {
      listener();
    });
  }

  /** Registra ouvinte de progresso do carregamento do SoundFont. */
  onSoundFontLoad(listener: (loaded: number, total: number) => void): () => void {
    return this.api.soundFontLoad.on((args) => {
      listener(args.loaded, args.total);
    });
  }

  /** Registra ouvinte chamado quando o SoundFont termina de carregar. */
  onSoundFontLoaded(listener: () => void): () => void {
    return this.api.soundFontLoaded.on(() => {
      listener();
    });
  }

  /** Registra ouvinte chamado quando o player está pronto para reproduzir. */
  onPlayerReady(listener: () => void): () => void {
    return this.api.playerReady.on(() => {
      listener();
    });
  }

  /** Registra ouvinte chamado quando o MIDI da partitura foi gerado para o sintetizador. */
  onMidiLoaded(listener: () => void): () => void {
    return this.api.midiLoaded.on(() => {
      listener();
    });
  }

  /** Registra ouvinte para atualização de posição do sintetizador. */
  onPlayerPositionChanged(listener: (snapshot: PlayerPositionSnapshot) => void): () => void {
    return this.api.playerPositionChanged.on((args) => {
      listener({
        currentTime: args.currentTime,
        endTime: args.endTime,
        currentTick: args.currentTick,
        isSeek: args.isSeek,
      });
    });
  }

  /** Retorna o lookup de coordenadas visuais das barras, tempos e cabeças de nota. */
  getBoundsLookup(): rendering.BoundsLookup | null {
    return this.api.boundsLookup;
  }

  /** Registra ouvinte para erros de parsing ou renderização do alphaTab. */
  onError(listener: (error: Error) => void): () => void {
    return this.api.error.on(listener);
  }

  /** Libera os recursos e Web Workers do AlphaTabApi. */
  destroy(): void {
    this.api.destroy();
  }
}
