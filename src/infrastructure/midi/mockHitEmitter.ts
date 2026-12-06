import { DrumHit } from '../../domain/drum/drumHit.ts';
import { DRUM_PIECE_CATALOG, type DrumPiece } from '../../domain/drum/drumPiece.ts';
import type { PadMapping } from '../../domain/drum/padMapping.ts';
import type { RetriggerFilter } from '../../domain/drum/retriggerFilter.ts';
import type { DrumInputEvent, DrumInputListener } from './drumInputPort.ts';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  if (target.isContentEditable) {
    return true;
  }

  const tagName = target.tagName;
  return tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT';
}

/** Emite golpes simulados via teclado ou pads de UI usando o mesmo fluxo do MidiService. */
export class MockHitEmitter {
  private padMapping: PadMapping;
  private readonly retriggerFilter: RetriggerFilter;
  private readonly listeners = new Set<DrumInputListener>();
  private readonly pieceByKeyCode = new Map<string, DrumPiece>();

  private keyboardEnabled = true;
  private defaultVelocity = 104;
  private hitSequence = 0;

  constructor(padMapping: PadMapping, retriggerFilter: RetriggerFilter) {
    this.padMapping = padMapping;
    this.retriggerFilter = retriggerFilter;

    for (const item of DRUM_PIECE_CATALOG) {
      for (const code of item.defaultKeyCodes) {
        this.pieceByKeyCode.set(code, item.piece);
      }
    }
  }

  /** Registra um ouvinte para os eventos disparados pelo simulador. */
  onEvent(listener: DrumInputListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Habilita ou desabilita a captura de atalhos de teclado. */
  setKeyboardEnabled(enabled: boolean): void {
    this.keyboardEnabled = enabled;
  }

  /** Atualiza dinamicamente o mapeamento usado para obter a nota MIDI simulada. */
  setPadMapping(padMapping: PadMapping): void {
    this.padMapping = padMapping;
  }

  /** Define a velocity padrão (1..127) usada nos disparos pelo teclado. */
  setDefaultVelocity(velocity: number): void {
    const clamped = Math.min(127, Math.max(1, Math.round(velocity)));
    this.defaultVelocity = clamped;
  }

  /** Dispara manualmente um golpe simulado para uma peça específica. */
  triggerPad(
    piece: DrumPiece,
    velocity = this.defaultVelocity,
    source: 'keyboard' | 'pad-ui' = 'pad-ui',
  ): void {
    const timestampMs = performance.now();
    const midiNote = this.padMapping.getPrimaryMidiNote(piece) ?? 0;
    const normalizedVelocity = Math.min(127, Math.max(1, Math.round(velocity)));

    if (!this.retriggerFilter.shouldAccept(piece, timestampMs)) {
      this.emit({
        kind: 'retrigger_filtered',
        piece,
        midiNote,
        velocity: normalizedVelocity,
        timestampMs,
        source,
      });
      return;
    }

    this.hitSequence += 1;
    const hit = DrumHit.create({
      id: `mock-${this.hitSequence}`,
      piece,
      midiNote,
      velocity: normalizedVelocity,
      timestampMs,
      source,
    });

    this.emit({ kind: 'hit', hit });
  }

  /** Vincula o listener de teclado ao alvo (window) e retorna função de limpeza. */
  attachKeyboard(target: Window = window): () => void {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!this.keyboardEnabled || event.repeat) {
        return;
      }

      if (event.ctrlKey || event.altKey || event.metaKey) {
        return;
      }

      if (isEditableElement(event.target)) {
        return;
      }

      const piece = this.pieceByKeyCode.get(event.code);
      if (!piece) {
        return;
      }

      if (event.code === 'Space') {
        event.preventDefault();
      }

      this.triggerPad(piece, this.defaultVelocity, 'keyboard');
    };

    target.addEventListener('keydown', onKeyDown);
    return () => {
      target.removeEventListener('keydown', onKeyDown);
    };
  }

  private emit(event: DrumInputEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }
}
