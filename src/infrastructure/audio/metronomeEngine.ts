import type { ScoreTimeline } from '../../domain/score/scoreTimeline.ts';
import type { MasterClock } from './masterClock.ts';

interface MetronomeBeat {
  readonly scoreTimeMs: number;
  readonly isDownbeat: boolean;
  readonly measureIndex: number;
  readonly beatNumber: number;
}

const SCHEDULER_INTERVAL_MS = 25;
const LOOKAHEAD_SEC = 0.12;
const CLICK_DURATION_SEC = 0.035;
const DOWNBEAT_FREQ_HZ = 1200;
const SUBBEAT_FREQ_HZ = 820;

function buildMetronomeBeats(timeline: ScoreTimeline): MetronomeBeat[] {
  const beats: MetronomeBeat[] = [];
  const ppq = timeline.tempoMap.getPpq();

  for (const measure of timeline.measures) {
    const beatTicks = ppq * (4 / measure.timeSignatureDenominator);
    const beatCount = Math.max(1, measure.timeSignatureNumerator);

    for (let beatIdx = 0; beatIdx < beatCount; beatIdx += 1) {
      const tick = measure.startTick + beatIdx * beatTicks;
      if (tick >= measure.startTick + measure.durationTicks) {
        break;
      }

      beats.push({
        scoreTimeMs: timeline.tempoMap.tickToMs(tick),
        isDownbeat: beatIdx === 0,
        measureIndex: measure.measureIndex,
        beatNumber: beatIdx + 1,
      });
    }
  }

  return beats;
}

/** Agendador Web Audio de cliques do metrônomo sincronizado ao MasterClock. */
export class MetronomeEngine {
  private readonly audioContext: AudioContext;
  private readonly masterClock: MasterClock;

  private beats: readonly MetronomeBeat[] = [];
  private nextBeatIndex = 0;
  private intervalId: number | null = null;
  private muted = false;
  private volume = 0.7;
  private readonly scheduledOscillators = new Set<OscillatorNode>();

  constructor(audioContext: AudioContext, masterClock: MasterClock) {
    this.audioContext = audioContext;
    this.masterClock = masterClock;
  }

  /** Carrega os pulsos métricos da partitura ativa para agendamento antecipado. */
  setTimeline(timeline: ScoreTimeline | null): void {
    this.beats = timeline ? buildMetronomeBeats(timeline) : [];
    this.resync();
  }

  /** Silencia ou ativa a saída sonora do metrônomo. */
  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  /** Ajusta o volume entre 0 e 1. */
  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
  }

  /** Alinha o ponteiro interno ao primeiro pulso a partir do tempo atual do MasterClock. */
  resync(resetScheduled = false): void {
    if (resetScheduled) {
      this.cancelScheduledClicks();
    }

    const currentScoreMs = this.masterClock.getCurrentScoreTimeMs();
    const toleranceMs = 15;

    let idx = 0;
    while (idx < this.beats.length) {
      const beat = this.beats[idx];
      if (!beat || beat.scoreTimeMs >= currentScoreMs - toleranceMs) {
        break;
      }
      idx += 1;
    }

    this.nextBeatIndex = idx;

    if (this.intervalId !== null) {
      this.scheduleAhead();
    }
  }

  /** Inicia o loop de agendamento antecipado (lookahead scheduler). */
  start(): void {
    if (this.intervalId !== null) {
      return;
    }

    this.resync();
    this.scheduleAhead();
    this.intervalId = window.setInterval(() => {
      this.scheduleAhead();
    }, SCHEDULER_INTERVAL_MS);
  }

  /** Interrompe o loop de agendamento e cancela cliques futuros pendentes. */
  stop(): void {
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.cancelScheduledClicks();
  }

  /** Agenda um clique avulso (ex.: contagem inicial) no instante exato do AudioContext. */
  scheduleExternalClick(audioTimeSec: number, isDownbeat: boolean, ignoreMute = true): void {
    this.scheduleClick(audioTimeSec, isDownbeat, ignoreMute);
  }

  /** Cancela cliques já agendados que ainda não tocaram. */
  cancelScheduledClicks(): void {
    for (const osc of this.scheduledOscillators) {
      try {
        osc.stop();
      } catch {
        // Oscilador já encerrado
      }
    }
    this.scheduledOscillators.clear();
  }

  /** Libera o temporizador do metrônomo. */
  dispose(): void {
    this.stop();
  }

  private scheduleAhead(): void {
    if (this.masterClock.getState() !== 'playing') {
      return;
    }

    const horizonAudioSec = this.audioContext.currentTime + LOOKAHEAD_SEC;

    while (this.nextBeatIndex < this.beats.length) {
      const beat = this.beats[this.nextBeatIndex];
      if (!beat) {
        break;
      }

      const audioTimeSec = this.masterClock.scoreTimeMsToAudioSec(beat.scoreTimeMs);
      if (audioTimeSec === null || audioTimeSec > horizonAudioSec) {
        break;
      }

      if (audioTimeSec >= this.audioContext.currentTime - 0.04) {
        this.scheduleClick(Math.max(this.audioContext.currentTime, audioTimeSec), beat.isDownbeat);
      }

      this.nextBeatIndex += 1;
    }
  }

  private scheduleClick(audioTimeSec: number, isDownbeat: boolean, ignoreMute = false): void {
    if ((!ignoreMute && this.muted) || (this.volume <= 0 && !ignoreMute)) {
      return;
    }

    const effectiveVolume = this.volume > 0 ? this.volume : 0.6;
    const osc = this.audioContext.createOscillator();
    const gain = this.audioContext.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isDownbeat ? DOWNBEAT_FREQ_HZ : SUBBEAT_FREQ_HZ, audioTimeSec);

    const peakGain = Math.max(0.001, (isDownbeat ? 0.45 : 0.28) * effectiveVolume);
    gain.gain.setValueAtTime(0.0001, audioTimeSec);
    gain.gain.exponentialRampToValueAtTime(peakGain, audioTimeSec + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioTimeSec + CLICK_DURATION_SEC);

    osc.connect(gain);
    gain.connect(this.audioContext.destination);

    this.scheduledOscillators.add(osc);
    osc.onended = () => {
      this.scheduledOscillators.delete(osc);
    };

    osc.start(audioTimeSec);
    osc.stop(audioTimeSec + CLICK_DURATION_SEC + 0.005);
  }
}
