import { z } from 'zod';
import { DrumPieceSchema, type DrumPiece } from './drumPiece.ts';

export const DrumHitSourceSchema = z.enum(['midi', 'keyboard', 'pad-ui']);

export type DrumHitSource = z.infer<typeof DrumHitSourceSchema>;

export const DrumHitPropsSchema = z.object({
  id: z.string().min(1),
  piece: DrumPieceSchema,
  midiNote: z.number().int().min(0).max(127),
  velocity: z.number().int().min(1).max(127),
  timestampMs: z.number().finite().min(0),
  source: DrumHitSourceSchema,
  deviceId: z.string().min(1).optional(),
  deviceName: z.string().min(1).optional(),
});

export type DrumHitProps = z.infer<typeof DrumHitPropsSchema>;

/** Representa um golpe normalizado e validado disparado via MIDI ou simulador. */
export class DrumHit {
  readonly id: string;
  readonly piece: DrumPiece;
  readonly midiNote: number;
  readonly velocity: number;
  readonly timestampMs: number;
  readonly source: DrumHitSource;
  readonly deviceId: string | undefined;
  readonly deviceName: string | undefined;

  private constructor(props: DrumHitProps) {
    this.id = props.id;
    this.piece = props.piece;
    this.midiNote = props.midiNote;
    this.velocity = props.velocity;
    this.timestampMs = props.timestampMs;
    this.source = props.source;
    this.deviceId = props.deviceId;
    this.deviceName = props.deviceName;
  }

  /** Cria e valida um novo DrumHit garantindo invariantes de nota, velocity e tempo. */
  static create(props: DrumHitProps): DrumHit {
    const parsed = DrumHitPropsSchema.parse(props);
    return new DrumHit(parsed);
  }

  /** Retorna a intensidade normalizada entre 0 e 1. */
  normalizedVelocity(): number {
    return this.velocity / 127;
  }
}
