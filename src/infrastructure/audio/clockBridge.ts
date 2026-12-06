export interface AudioOutputTimestampLike {
  readonly contextTime?: number;
  readonly performanceTime?: number;
}

export interface AudioClockContextLike {
  readonly currentTime: number;
  getOutputTimestamp?: () => AudioOutputTimestampLike;
}

/**
 * Converte timestamps entre o relógio de alta resolução do DOM (`performance.now()`)
 * e o relógio de hardware do `AudioContext.currentTime`, evitando deriva temporal.
 */
export class ClockBridge {
  private readonly audioContext: AudioClockContextLike;
  private readonly nowFn: () => number;

  private anchorAudioSec = 0;
  private anchorPerfMs = 0;

  constructor(audioContext: AudioClockContextLike, nowFn: () => number = () => performance.now()) {
    this.audioContext = audioContext;
    this.nowFn = nowFn;
    this.recalibrate();
  }

  /** Atualiza a âncora de fallback caso o navegador não exponha getOutputTimestamp válido. */
  recalibrate(): void {
    this.anchorAudioSec = this.audioContext.currentTime;
    this.anchorPerfMs = this.nowFn();
  }

  /** Converte um timestamp `performance.now()` (em ms) para segundos do `AudioContext`. */
  performanceMsToAudioSec(performanceMs: number): number {
    const output = this.audioContext.getOutputTimestamp?.();
    if (
      output &&
      output.contextTime !== undefined &&
      output.performanceTime !== undefined &&
      Number.isFinite(output.contextTime) &&
      Number.isFinite(output.performanceTime) &&
      output.contextTime > 0 &&
      output.performanceTime > 0
    ) {
      return output.contextTime + (performanceMs - output.performanceTime) / 1000;
    }

    return this.anchorAudioSec + (performanceMs - this.anchorPerfMs) / 1000;
  }

  /** Converte um instante em segundos do `AudioContext` para timestamp `performance.now()`. */
  audioSecToPerformanceMs(audioSec: number): number {
    const output = this.audioContext.getOutputTimestamp?.();
    if (
      output &&
      output.contextTime !== undefined &&
      output.performanceTime !== undefined &&
      Number.isFinite(output.contextTime) &&
      Number.isFinite(output.performanceTime) &&
      output.contextTime > 0 &&
      output.performanceTime > 0
    ) {
      return output.performanceTime + (audioSec - output.contextTime) * 1000;
    }

    return this.anchorPerfMs + (audioSec - this.anchorAudioSec) * 1000;
  }
}
