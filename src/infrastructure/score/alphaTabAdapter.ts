import { AlphaTabApi, LayoutMode, Settings, model, rendering } from '@coderline/alphatab';

export type ScoreLayoutMode = 'page' | 'horizontal';

function toAlphaTabLayoutMode(mode: ScoreLayoutMode): LayoutMode {
  return mode === 'horizontal' ? LayoutMode.Horizontal : LayoutMode.Page;
}

/** Encapsula o ciclo de vida, renderização e eventos do AlphaTabApi no DOM. */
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
    settings.player.enablePlayer = false;

    this.api = new AlphaTabApi(container, settings);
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
