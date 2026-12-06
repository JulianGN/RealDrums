import { z } from 'zod';
import type { DrumPiece } from '../drum/drumPiece.ts';
import { DEFAULT_GM_PAD_MAP, type PadMapping } from '../drum/padMapping.ts';

export const SCORE_MAPPING_MODES = ['grouped', 'strict'] as const;

export const ScoreMappingModeSchema = z.enum(SCORE_MAPPING_MODES);

export type ScoreMappingMode = z.infer<typeof ScoreMappingModeSchema>;

const SUPPLEMENTARY_SCORE_MIDI_MAP: Readonly<Record<number, DrumPiece>> = {
  // Extensões comuns em partituras Guitar Pro e MusicXML
  56: 'ride_bell',
  91: 'snare_rim',
  92: 'hihat_open',
  93: 'ride_bell',
};

/** Traduz notas MIDI extraídas da partitura para peças canônicas de bateria. */
export class ScorePercussionMapper {
  private readonly padMapping: PadMapping;
  private readonly mode: ScoreMappingMode;

  constructor(padMapping: PadMapping = DEFAULT_GM_PAD_MAP, mode: ScoreMappingMode = 'grouped') {
    this.padMapping = padMapping;
    this.mode = ScoreMappingModeSchema.parse(mode);
  }

  /** Retorna o modo de normalização ativo (`grouped` ou `strict`). */
  getMode(): ScoreMappingMode {
    return this.mode;
  }

  /** Resolve uma nota MIDI bruta da partitura para uma DrumPiece ou null se não mapeada. */
  resolveMidiNote(rawMidiNote: number): DrumPiece | null {
    if (!Number.isInteger(rawMidiNote) || rawMidiNote < 0 || rawMidiNote > 127) {
      return null;
    }

    const resolved =
      this.padMapping.resolvePiece(rawMidiNote, null) ??
      SUPPLEMENTARY_SCORE_MIDI_MAP[rawMidiNote] ??
      null;

    if (!resolved) {
      return null;
    }

    if (this.mode === 'grouped') {
      if (resolved === 'snare_rim') {
        return 'snare';
      }
      if (resolved === 'ride_bell') {
        return 'ride';
      }
    }

    return resolved;
  }
}
