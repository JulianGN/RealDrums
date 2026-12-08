import { z } from 'zod';

export const TempoChangeSchema = z.object({
  tick: z.number().finite().min(0),
  bpm: z.number().finite().positive(),
});

export type TempoChange = z.infer<typeof TempoChangeSchema>;

interface TempoSegment {
  readonly startTick: number;
  readonly startMs: number;
  readonly bpm: number;
}

/** Converte posições entre ticks MIDI e milissegundos considerando mudanças de andamento. */
export class TempoMap {
  private readonly ppq: number;
  private readonly events: readonly TempoChange[];
  private readonly segments: readonly TempoSegment[];

  private constructor(ppq: number, events: readonly TempoChange[]) {
    this.ppq = ppq;
    this.events = events;
    this.segments = TempoMap.buildSegments(ppq, events);
  }

  /** Cria e valida um mapa de tempo a partir de PPQ, BPM inicial e alterações ordenadas. */
  static create(ppq: number, initialBpm: number, changes: readonly TempoChange[] = []): TempoMap {
    if (!Number.isFinite(ppq) || ppq <= 0) {
      throw new RangeError(`PPQ inválido no TempoMap: ${ppq}`);
    }
    if (!Number.isFinite(initialBpm) || initialBpm <= 0) {
      throw new RangeError(`BPM inicial inválido no TempoMap: ${initialBpm}`);
    }

    const validatedChanges = changes.map((change) => TempoChangeSchema.parse(change));
    const bpmByTick = new Map<number, number>();
    bpmByTick.set(0, initialBpm);

    for (const change of validatedChanges) {
      bpmByTick.set(change.tick, change.bpm);
    }

    const normalizedEvents: TempoChange[] = Array.from(bpmByTick.entries())
      .sort(([tickA], [tickB]) => tickA - tickB)
      .map(([tick, bpm]) => ({ tick, bpm }));

    return new TempoMap(ppq, normalizedEvents);
  }

  private static buildSegments(ppq: number, events: readonly TempoChange[]): TempoSegment[] {
    const segments: TempoSegment[] = [];
    let currentMs = 0;

    for (let index = 0; index < events.length; index += 1) {
      const event = events[index];
      if (!event) {
        continue;
      }

      if (index > 0) {
        const prevEvent = events[index - 1];
        if (prevEvent) {
          const deltaTicks = event.tick - prevEvent.tick;
          currentMs += (deltaTicks * 60_000) / (ppq * prevEvent.bpm);
        }
      }

      segments.push({
        startTick: event.tick,
        startMs: currentMs,
        bpm: event.bpm,
      });
    }

    return segments;
  }

  /** Retorna a resolução em ticks por semínima (PPQ). */
  getPpq(): number {
    return this.ppq;
  }

  /** Retorna a lista normalizada de eventos de andamento. */
  getEvents(): readonly TempoChange[] {
    return this.events;
  }

  /** Retorna o BPM vigente no tick 0. */
  getInitialBpm(): number {
    return this.events[0]?.bpm ?? 120;
  }

  private findSegmentByTick(tick: number): TempoSegment | undefined {
    if (this.segments.length <= 1) {
      return this.segments[0];
    }

    let low = 0;
    let high = this.segments.length - 1;
    let result = this.segments[0];

    while (low <= high) {
      const mid = (low + high) >>> 1;
      const segment = this.segments[mid];
      if (segment && segment.startTick <= tick) {
        result = segment;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    return result;
  }

  private findSegmentByMs(ms: number): TempoSegment | undefined {
    if (this.segments.length <= 1) {
      return this.segments[0];
    }

    let low = 0;
    let high = this.segments.length - 1;
    let result = this.segments[0];

    while (low <= high) {
      const mid = (low + high) >>> 1;
      const segment = this.segments[mid];
      if (segment && segment.startMs <= ms) {
        result = segment;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    return result;
  }

  /** Retorna o BPM ativo em um determinado tick da partitura. */
  getBpmAtTick(tick: number): number {
    if (!Number.isFinite(tick) || tick < 0) {
      throw new RangeError(`Tick inválido para consulta de BPM: ${tick}`);
    }

    return this.findSegmentByTick(tick)?.bpm ?? this.getInitialBpm();
  }

  /** Converte um instante em ticks para milissegundos acumulados. */
  tickToMs(tick: number): number {
    if (!Number.isFinite(tick) || tick < 0) {
      throw new RangeError(`Tick inválido para conversão em ms: ${tick}`);
    }

    const activeSegment = this.findSegmentByTick(tick);
    if (!activeSegment) {
      return 0;
    }

    const deltaTicks = tick - activeSegment.startTick;
    return activeSegment.startMs + (deltaTicks * 60_000) / (this.ppq * activeSegment.bpm);
  }

  /** Converte um instante em milissegundos para ticks da partitura. */
  msToTick(ms: number): number {
    if (!Number.isFinite(ms) || ms < 0) {
      throw new RangeError(`Tempo em ms inválido para conversão em tick: ${ms}`);
    }

    const activeSegment = this.findSegmentByMs(ms);
    if (!activeSegment) {
      return 0;
    }

    const deltaMs = ms - activeSegment.startMs;
    return activeSegment.startTick + (deltaMs * activeSegment.bpm * this.ppq) / 60_000;
  }
}
