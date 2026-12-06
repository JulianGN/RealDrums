import type { DrumPiece } from './drumPiece.ts';

/** Filtra disparos duplos (retrigger/crosstalk) consecutivos em uma mesma peça. */
export class RetriggerFilter {
  private windowMs: number;
  private readonly lastAcceptedByPiece = new Map<DrumPiece, number>();

  constructor(windowMs = 25) {
    RetriggerFilter.assertValidWindow(windowMs);
    this.windowMs = windowMs;
  }

  private static assertValidWindow(windowMs: number): void {
    if (!Number.isFinite(windowMs) || windowMs < 0) {
      throw new RangeError(`Janela anti-retrigger inválida: ${windowMs}`);
    }
  }

  /** Retorna a janela atual de supressão em milissegundos. */
  getWindowMs(): number {
    return this.windowMs;
  }

  /** Atualiza a janela de supressão em milissegundos. */
  setWindowMs(windowMs: number): void {
    RetriggerFilter.assertValidWindow(windowMs);
    this.windowMs = windowMs;
  }

  /** Limpa o histórico de timestamps aceitos por peça. */
  reset(): void {
    this.lastAcceptedByPiece.clear();
  }

  /** Decide se um golpe na peça e instante informados deve ser aceito. */
  shouldAccept(piece: DrumPiece, timestampMs: number): boolean {
    if (!Number.isFinite(timestampMs) || timestampMs < 0) {
      throw new RangeError(`Timestamp inválido no filtro anti-retrigger: ${timestampMs}`);
    }

    if (this.windowMs === 0) {
      this.lastAcceptedByPiece.set(piece, timestampMs);
      return true;
    }

    const lastTimestamp = this.lastAcceptedByPiece.get(piece);
    if (lastTimestamp !== undefined) {
      const delta = timestampMs - lastTimestamp;
      if (delta >= 0 && delta < this.windowMs) {
        return false;
      }
    }

    this.lastAcceptedByPiece.set(piece, timestampMs);
    return true;
  }
}
