import type { AudioClockContextLike, ClockBridge } from './clockBridge.ts';

export type ClockPlaybackState = 'stopped' | 'playing' | 'paused';

const MIN_PLAYBACK_RATE = 0.4;
const MAX_PLAYBACK_RATE = 1.5;
const MIN_OFFSET_MS = -250;
const MAX_OFFSET_MS = 250;

/**
 * Relógio mestre baseado no `AudioContext.currentTime` que controla avanço,
 * pausa, seek, fator de velocidade e compensação de latência (`offsetMs`).
 */
export class MasterClock {
  private readonly audioContext: AudioClockContextLike;
  private readonly clockBridge: ClockBridge;

  private state: ClockPlaybackState = 'stopped';
  private anchorAudioSec = 0;
  private anchorScoreMs = 0;
  private pausedScoreMs = 0;
  private playbackRate = 1.0;
  private offsetMs = 0;

  constructor(audioContext: AudioClockContextLike, clockBridge: ClockBridge) {
    this.audioContext = audioContext;
    this.clockBridge = clockBridge;
  }

  /** Retorna o estado atual do transporte (`stopped`, `playing`, `paused`). */
  getState(): ClockPlaybackState {
    return this.state;
  }

  /** Retorna o fator multiplicador de velocidade (ex.: 0.5 = 50%, 1.0 = 100%). */
  getPlaybackRate(): number {
    return this.playbackRate;
  }

  /** Retorna o offset de calibração em milissegundos. */
  getOffsetMs(): number {
    return this.offsetMs;
  }

  /** Inicia ou retoma a contagem a partir da posição atual em pausa. */
  play(startAudioSec?: number): void {
    if (this.state === 'playing') {
      return;
    }

    this.clockBridge.recalibrate();
    this.anchorAudioSec =
      startAudioSec !== undefined && Number.isFinite(startAudioSec)
        ? startAudioSec
        : this.audioContext.currentTime;
    this.anchorScoreMs = this.pausedScoreMs;
    this.state = 'playing';
  }

  /** Pausa a reprodução preservando o instante exato da partitura. */
  pause(): void {
    if (this.state !== 'playing') {
      return;
    }

    this.pausedScoreMs = this.getCurrentScoreTimeMs();
    this.anchorScoreMs = this.pausedScoreMs;
    this.state = 'paused';
  }

  /** Para a reprodução e reposiciona o relógio para o ponto indicado (padrão 0 ms). */
  stop(resetToScoreMs = 0): void {
    const normalized = Math.max(0, resetToScoreMs);
    this.pausedScoreMs = normalized;
    this.anchorScoreMs = normalized;
    this.state = 'stopped';
  }

  /** Move o ponteiro de leitura para qualquer instante da partitura mantendo sincronia. */
  seekToScoreMs(scoreMs: number): void {
    const normalized = Math.max(0, scoreMs);
    if (this.state === 'playing') {
      this.anchorScoreMs = normalized;
      this.anchorAudioSec = this.audioContext.currentTime;
    } else {
      this.pausedScoreMs = normalized;
      this.anchorScoreMs = normalized;
    }
  }

  /** Atualiza a velocidade de leitura sem gerar saltos bruscos durante o playback. */
  setPlaybackRate(rate: number): void {
    const clamped = Number(
      Math.min(MAX_PLAYBACK_RATE, Math.max(MIN_PLAYBACK_RATE, rate)).toFixed(2),
    );

    if (this.state === 'playing') {
      const currentScoreMs = this.getCurrentScoreTimeMs();
      this.anchorScoreMs = currentScoreMs;
      this.anchorAudioSec = this.audioContext.currentTime;
    }

    this.playbackRate = clamped;
  }

  /** Define a compensação de atraso/antecipação do hardware em milissegundos. */
  setOffsetMs(offsetMs: number): void {
    this.offsetMs = Math.round(Math.min(MAX_OFFSET_MS, Math.max(MIN_OFFSET_MS, offsetMs)));
  }

  /** Calcula a posição na partitura correspondente a um instante `audioContext.currentTime`. */
  getScoreTimeMsAtAudioSec(audioSec: number): number {
    if (this.state !== 'playing') {
      return this.pausedScoreMs;
    }

    const elapsedAudioSec = audioSec - this.anchorAudioSec;
    return Math.max(0, this.anchorScoreMs + elapsedAudioSec * 1000 * this.playbackRate);
  }

  /** Retorna a posição atual da partitura em milissegundos (relógio de renderização). */
  getCurrentScoreTimeMs(): number {
    return this.getScoreTimeMsAtAudioSec(this.audioContext.currentTime);
  }

  /**
   * Retorna a posição da partitura que está saindo nos alto-falantes/fones neste instante,
   * compensando a latência de saída de áudio via ClockBridge para alinhar cursor e metrônomo.
   */
  getAudibleScoreTimeMs(nowPerformanceMs = performance.now()): number {
    if (this.state !== 'playing') {
      return this.pausedScoreMs;
    }

    const audioSec = this.clockBridge.performanceMsToAudioSec(nowPerformanceMs);
    return this.getScoreTimeMsAtAudioSec(audioSec);
  }

  /** Converte um timestamp MIDI (`performance.now()`) no tempo correspondente da partitura. */
  performanceMsToScoreTimeMs(performanceMs: number): number {
    const audioSec = this.clockBridge.performanceMsToAudioSec(performanceMs);
    const rawScoreMs = this.getScoreTimeMsAtAudioSec(audioSec);
    return Math.max(0, rawScoreMs + this.offsetMs * this.playbackRate);
  }

  /** Converte um instante futuro da partitura para segundos do `AudioContext`. */
  scoreTimeMsToAudioSec(scoreMs: number): number | null {
    if (this.state !== 'playing') {
      return null;
    }

    return this.anchorAudioSec + (scoreMs - this.anchorScoreMs) / (1000 * this.playbackRate);
  }
}
