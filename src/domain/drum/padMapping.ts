import { z } from 'zod';
import { DrumPieceSchema, type DrumPiece } from './drumPiece.ts';

export const MidiNoteSchema = z.number().int().min(0).max(127);

export const PadMappingConfigSchema = z
  .object({
    name: z.string().min(1),
    noteToPiece: z.record(z.string().regex(/^\d+$/), DrumPieceSchema),
    hiHatCcThreshold: z.number().int().min(0).max(127),
    hiHatZoneNotes: z.array(MidiNoteSchema),
  })
  .superRefine((config, ctx) => {
    for (const key of Object.keys(config.noteToPiece)) {
      const note = Number(key);
      if (!Number.isInteger(note) || note < 0 || note > 127) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['noteToPiece', key],
          message: `Nota MIDI fora do intervalo permitido (0..127): ${key}`,
        });
      }
    }
  });

export type PadMappingConfig = z.infer<typeof PadMappingConfigSchema>;

const PREFERRED_GM_NOTE_BY_PIECE: Record<DrumPiece, number> = {
  kick: 36,
  snare: 38,
  snare_rim: 37,
  hihat_closed: 42,
  hihat_open: 46,
  hihat_pedal: 44,
  tom_high: 48,
  tom_mid: 45,
  tom_low: 41,
  crash: 49,
  ride: 51,
  ride_bell: 53,
};

/** Traduz códigos MIDI físicos e estado de pedal CC4 para peças canônicas de bateria. */
export class PadMapping {
  readonly name: string;
  private readonly noteToPieceMap: Map<number, DrumPiece>;
  private readonly hiHatZoneNoteSet: Set<number>;
  readonly hiHatCcThreshold: number;

  private constructor(config: PadMappingConfig) {
    this.name = config.name;
    this.hiHatCcThreshold = config.hiHatCcThreshold;
    this.hiHatZoneNoteSet = new Set(config.hiHatZoneNotes);
    this.noteToPieceMap = new Map<number, DrumPiece>();

    for (const [noteKey, piece] of Object.entries(config.noteToPiece)) {
      this.noteToPieceMap.set(Number(noteKey), piece);
    }
  }

  /** Valida a configuração com Zod e constrói uma instância de PadMapping. */
  static create(config: PadMappingConfig): PadMapping {
    const parsed = PadMappingConfigSchema.parse(config);
    return new PadMapping(parsed);
  }

  /** Resolve a peça correspondente a uma nota MIDI e ao valor opcional do pedal CC4. */
  resolvePiece(midiNote: number, hiHatPedalCc4: number | null = null): DrumPiece | null {
    if (!Number.isInteger(midiNote) || midiNote < 0 || midiNote > 127) {
      return null;
    }

    if (hiHatPedalCc4 !== null && this.hiHatZoneNoteSet.has(midiNote)) {
      return hiHatPedalCc4 >= this.hiHatCcThreshold ? 'hihat_closed' : 'hihat_open';
    }

    return this.noteToPieceMap.get(midiNote) ?? null;
  }

  /** Lista em ordem crescente todas as notas MIDI mapeadas para uma peça. */
  getNotesForPiece(piece: DrumPiece): readonly number[] {
    const notes: number[] = [];
    for (const [note, mappedPiece] of this.noteToPieceMap.entries()) {
      if (mappedPiece === piece) {
        notes.push(note);
      }
    }
    return notes.sort((a, b) => a - b);
  }

  /** Retorna a nota MIDI principal para simular ou exibir referência da peça. */
  getPrimaryMidiNote(piece: DrumPiece): number | null {
    const notes = this.getNotesForPiece(piece);
    if (notes.length === 0) {
      return null;
    }

    const preferred = PREFERRED_GM_NOTE_BY_PIECE[piece];
    if (notes.includes(preferred)) {
      return preferred;
    }

    return notes[0] ?? null;
  }

  /** Retorna em ordem crescente as notas MIDI da zona controlada pelo pedal CC4. */
  getHiHatZoneNotes(): readonly number[] {
    return Array.from(this.hiHatZoneNoteSet).sort((a, b) => a - b);
  }

  /** Serializa a configuração atual do mapeamento para persistência ou exportação. */
  toConfig(): PadMappingConfig {
    const noteToPiece: Record<string, DrumPiece> = {};
    const sortedNotes = Array.from(this.noteToPieceMap.keys()).sort((a, b) => a - b);
    for (const note of sortedNotes) {
      const piece = this.noteToPieceMap.get(note);
      if (piece) {
        noteToPiece[String(note)] = piece;
      }
    }

    return {
      name: this.name,
      noteToPiece,
      hiHatCcThreshold: this.hiHatCcThreshold,
      hiHatZoneNotes: this.getHiHatZoneNotes() as number[],
    };
  }

  /** Retorna uma nova instância com a nota MIDI vinculada à peça informada. */
  withNoteAssigned(midiNote: number, piece: DrumPiece): PadMapping {
    const validNote = MidiNoteSchema.parse(midiNote);
    const validPiece = DrumPieceSchema.parse(piece);
    const nextConfig = this.toConfig();

    const nextNoteToPiece: Record<string, DrumPiece> = {
      ...nextConfig.noteToPiece,
      [String(validNote)]: validPiece,
    };

    const nextZoneSet = new Set(nextConfig.hiHatZoneNotes);
    if (validPiece === 'hihat_closed' || validPiece === 'hihat_open') {
      nextZoneSet.add(validNote);
    } else {
      nextZoneSet.delete(validNote);
    }

    return PadMapping.create({
      name: nextConfig.name,
      noteToPiece: nextNoteToPiece,
      hiHatCcThreshold: nextConfig.hiHatCcThreshold,
      hiHatZoneNotes: Array.from(nextZoneSet).sort((a, b) => a - b),
    });
  }

  /** Retorna uma nova instância sem o vínculo da nota MIDI informada. */
  withoutNote(midiNote: number): PadMapping {
    const validNote = MidiNoteSchema.parse(midiNote);
    const nextConfig = this.toConfig();
    const nextNoteToPiece: Record<string, DrumPiece> = {};

    for (const [key, mappedPiece] of Object.entries(nextConfig.noteToPiece)) {
      if (Number(key) !== validNote) {
        nextNoteToPiece[key] = mappedPiece;
      }
    }

    return PadMapping.create({
      name: nextConfig.name,
      noteToPiece: nextNoteToPiece,
      hiHatCcThreshold: nextConfig.hiHatCcThreshold,
      hiHatZoneNotes: nextConfig.hiHatZoneNotes.filter((note) => note !== validNote),
    });
  }

  /** Retorna uma nova instância com o limiar CC4 atualizado (0..127). */
  withHiHatCcThreshold(threshold: number): PadMapping {
    const validThreshold = MidiNoteSchema.parse(Math.round(threshold));
    const current = this.toConfig();
    return PadMapping.create({
      ...current,
      hiHatCcThreshold: validThreshold,
    });
  }

  /** Retorna uma nova instância com o nome do perfil atualizado. */
  withName(name: string): PadMapping {
    const trimmed = name.trim();
    const current = this.toConfig();
    return PadMapping.create({
      ...current,
      name: trimmed,
    });
  }
}

/** Cria o mapa padrão General MIDI (GM) para kits de bateria eletrônica. */
export function createDefaultGmPadMap(): PadMapping {
  return PadMapping.create({
    name: 'General MIDI Padrão',
    noteToPiece: {
      '22': 'hihat_closed',
      '26': 'hihat_open',
      '35': 'kick',
      '36': 'kick',
      '37': 'snare_rim',
      '38': 'snare',
      '40': 'snare',
      '41': 'tom_low',
      '42': 'hihat_closed',
      '43': 'tom_low',
      '44': 'hihat_pedal',
      '45': 'tom_mid',
      '46': 'hihat_open',
      '47': 'tom_mid',
      '48': 'tom_high',
      '49': 'crash',
      '50': 'tom_high',
      '51': 'ride',
      '52': 'crash',
      '53': 'ride_bell',
      '55': 'crash',
      '57': 'crash',
      '59': 'ride',
    },
    hiHatCcThreshold: 64,
    hiHatZoneNotes: [22, 26, 42, 46],
  });
}

export const DEFAULT_GM_PAD_MAP = createDefaultGmPadMap();
