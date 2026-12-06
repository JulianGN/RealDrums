import { z } from 'zod';
import { DRUM_PIECES, type DrumPiece } from '../drum/drumPiece.ts';
import { ScorePercussionMapper, type ScoreMappingMode } from './scorePercussionMapper.ts';
import { TempoChangeSchema, TempoMap, type TempoChange } from './tempoMap.ts';

export const RawScoreMeasureSchema = z.object({
  measureIndex: z.number().int().min(0),
  timeSignatureNumerator: z.number().int().positive(),
  timeSignatureDenominator: z.number().int().positive(),
  startTick: z.number().finite().min(0),
  durationTicks: z.number().finite().positive(),
  tempoChanges: z.array(TempoChangeSchema),
});

export type RawScoreMeasure = z.infer<typeof RawScoreMeasureSchema>;

export const RawScoreNoteSchema = z.object({
  measureIndex: z.number().int().min(0),
  beatIndex: z.number().int().min(0),
  voiceIndex: z.number().int().min(0),
  tick: z.number().finite().min(0),
  durationTicks: z.number().finite().min(0),
  rawMidiNote: z.number().int().min(0).max(127),
  sourceNoteId: z.number().int().optional(),
  articulationName: z.string().min(1).optional(),
  isGhost: z.boolean(),
  isAccent: z.boolean(),
});

export type RawScoreNote = z.infer<typeof RawScoreNoteSchema>;

export const RawScoreDataSchema = z.object({
  title: z.string(),
  artist: z.string(),
  trackIndex: z.number().int().min(0),
  trackName: z.string(),
  ppq: z.number().finite().positive(),
  initialBpm: z.number().finite().positive(),
  measures: z.array(RawScoreMeasureSchema),
  notes: z.array(RawScoreNoteSchema),
});

export type RawScoreData = z.infer<typeof RawScoreDataSchema>;

export interface ScoreMeasure {
  readonly measureIndex: number;
  readonly measureNumber: number;
  readonly timeSignatureNumerator: number;
  readonly timeSignatureDenominator: number;
  readonly startTick: number;
  readonly durationTicks: number;
  readonly startTimeMs: number;
  readonly durationMs: number;
  readonly tempoBpm: number;
  readonly tempoChanges: readonly TempoChange[];
}

export interface ExpectedDrumNote {
  readonly id: string;
  readonly measureIndex: number;
  readonly beatIndex: number;
  readonly voiceIndex: number;
  readonly tick: number;
  readonly beatPositionInMeasure: number;
  readonly targetTimeMs: number;
  readonly durationMs: number;
  readonly piece: DrumPiece;
  readonly rawMidiNote: number;
  readonly sourceNoteId?: number;
  readonly articulationName?: string;
  readonly isGhost: boolean;
  readonly isAccent: boolean;
  readonly chordGroupId: string;
}

export interface SimultaneousNoteGroup {
  readonly chordGroupId: string;
  readonly measureIndex: number;
  readonly tick: number;
  readonly targetTimeMs: number;
  readonly notes: readonly ExpectedDrumNote[];
}

export interface UnmappedScoreNote {
  readonly measureIndex: number;
  readonly tick: number;
  readonly targetTimeMs: number;
  readonly rawMidiNote: number;
  readonly articulationName?: string;
}

const PIECE_ORDER_INDEX = DRUM_PIECES.reduce(
  (acc, piece, index) => {
    acc[piece] = index;
    return acc;
  },
  {} as Record<DrumPiece, number>,
);

/** Linha do tempo normalizada com compassos, andamentos e eventos esperados de bateria. */
export class ScoreTimeline {
  readonly title: string;
  readonly artist: string;
  readonly trackIndex: number;
  readonly trackName: string;
  readonly mappingMode: ScoreMappingMode;
  readonly tempoMap: TempoMap;
  readonly measures: readonly ScoreMeasure[];
  readonly notes: readonly ExpectedDrumNote[];
  readonly chordGroups: readonly SimultaneousNoteGroup[];
  readonly unmappedNotes: readonly UnmappedScoreNote[];

  private readonly measureByIndex: Map<number, ScoreMeasure>;
  private readonly notesByMeasure: Map<number, ExpectedDrumNote[]>;

  private constructor(params: {
    title: string;
    artist: string;
    trackIndex: number;
    trackName: string;
    mappingMode: ScoreMappingMode;
    tempoMap: TempoMap;
    measures: readonly ScoreMeasure[];
    notes: readonly ExpectedDrumNote[];
    chordGroups: readonly SimultaneousNoteGroup[];
    unmappedNotes: readonly UnmappedScoreNote[];
  }) {
    this.title = params.title;
    this.artist = params.artist;
    this.trackIndex = params.trackIndex;
    this.trackName = params.trackName;
    this.mappingMode = params.mappingMode;
    this.tempoMap = params.tempoMap;
    this.measures = params.measures;
    this.notes = params.notes;
    this.chordGroups = params.chordGroups;
    this.unmappedNotes = params.unmappedNotes;

    this.measureByIndex = new Map<number, ScoreMeasure>();
    for (const measure of params.measures) {
      this.measureByIndex.set(measure.measureIndex, measure);
    }

    this.notesByMeasure = new Map<number, ExpectedDrumNote[]>();
    for (const note of params.notes) {
      const list = this.notesByMeasure.get(note.measureIndex) ?? [];
      list.push(note);
      this.notesByMeasure.set(note.measureIndex, list);
    }
  }

  /** Constrói a linha do tempo normalizada a partir dos dados brutos da partitura. */
  static fromRawScore(raw: RawScoreData, mapper: ScorePercussionMapper): ScoreTimeline {
    const parsed = RawScoreDataSchema.parse(raw);

    const sortedRawMeasures = [...parsed.measures].sort((a, b) => a.measureIndex - b.measureIndex);

    const allTempoChanges: TempoChange[] = [];
    for (const measure of sortedRawMeasures) {
      for (const change of measure.tempoChanges) {
        allTempoChanges.push(change);
      }
    }

    const tempoMap = TempoMap.create(parsed.ppq, parsed.initialBpm, allTempoChanges);

    const measures: ScoreMeasure[] = sortedRawMeasures.map((rawMeasure) => {
      const startTimeMs = tempoMap.tickToMs(rawMeasure.startTick);
      const endTimeMs = tempoMap.tickToMs(rawMeasure.startTick + rawMeasure.durationTicks);
      return {
        measureIndex: rawMeasure.measureIndex,
        measureNumber: rawMeasure.measureIndex + 1,
        timeSignatureNumerator: rawMeasure.timeSignatureNumerator,
        timeSignatureDenominator: rawMeasure.timeSignatureDenominator,
        startTick: rawMeasure.startTick,
        durationTicks: rawMeasure.durationTicks,
        startTimeMs,
        durationMs: Math.max(0, endTimeMs - startTimeMs),
        tempoBpm: tempoMap.getBpmAtTick(rawMeasure.startTick),
        tempoChanges: rawMeasure.tempoChanges,
      };
    });

    const measureMap = new Map<number, ScoreMeasure>();
    for (const measure of measures) {
      measureMap.set(measure.measureIndex, measure);
    }

    const sortedRawNotes = [...parsed.notes].sort((a, b) => a.tick - b.tick);
    const seenTickPiece = new Set<string>();
    const notes: ExpectedDrumNote[] = [];
    const unmappedNotes: UnmappedScoreNote[] = [];

    let noteSequence = 0;

    for (const rawNote of sortedRawNotes) {
      const targetTimeMs = tempoMap.tickToMs(rawNote.tick);
      const piece = mapper.resolveMidiNote(rawNote.rawMidiNote);

      if (!piece) {
        unmappedNotes.push({
          measureIndex: rawNote.measureIndex,
          tick: rawNote.tick,
          targetTimeMs,
          rawMidiNote: rawNote.rawMidiNote,
          ...(rawNote.articulationName !== undefined
            ? { articulationName: rawNote.articulationName }
            : {}),
        });
        continue;
      }

      const dedupKey = `${rawNote.tick}:${piece}`;
      if (seenTickPiece.has(dedupKey)) {
        continue;
      }
      seenTickPiece.add(dedupKey);

      const endTimeMs = tempoMap.tickToMs(rawNote.tick + rawNote.durationTicks);
      const measure = measureMap.get(rawNote.measureIndex);
      const beatTicks = measure ? parsed.ppq * (4 / measure.timeSignatureDenominator) : parsed.ppq;
      const offsetTicks = measure ? Math.max(0, rawNote.tick - measure.startTick) : 0;
      const beatPositionInMeasure = Number((1 + offsetTicks / beatTicks).toFixed(3));

      noteSequence += 1;
      notes.push({
        id: `note-${noteSequence}`,
        measureIndex: rawNote.measureIndex,
        beatIndex: rawNote.beatIndex,
        voiceIndex: rawNote.voiceIndex,
        tick: rawNote.tick,
        beatPositionInMeasure,
        targetTimeMs,
        durationMs: Math.max(0, endTimeMs - targetTimeMs),
        piece,
        rawMidiNote: rawNote.rawMidiNote,
        ...(rawNote.sourceNoteId !== undefined ? { sourceNoteId: rawNote.sourceNoteId } : {}),
        ...(rawNote.articulationName !== undefined
          ? { articulationName: rawNote.articulationName }
          : {}),
        isGhost: rawNote.isGhost,
        isAccent: rawNote.isAccent,
        chordGroupId: `chord-${rawNote.tick}`,
      });
    }

    notes.sort((a, b) => {
      if (a.tick !== b.tick) {
        return a.tick - b.tick;
      }
      return PIECE_ORDER_INDEX[a.piece] - PIECE_ORDER_INDEX[b.piece];
    });

    const groupsMap = new Map<string, ExpectedDrumNote[]>();
    for (const note of notes) {
      const group = groupsMap.get(note.chordGroupId) ?? [];
      group.push(note);
      groupsMap.set(note.chordGroupId, group);
    }

    const chordGroups: SimultaneousNoteGroup[] = [];
    for (const [chordGroupId, groupNotes] of groupsMap.entries()) {
      const first = groupNotes[0];
      if (!first) {
        continue;
      }
      chordGroups.push({
        chordGroupId,
        measureIndex: first.measureIndex,
        tick: first.tick,
        targetTimeMs: first.targetTimeMs,
        notes: groupNotes,
      });
    }

    return new ScoreTimeline({
      title: parsed.title.trim() || 'Sem título',
      artist: parsed.artist.trim(),
      trackIndex: parsed.trackIndex,
      trackName: parsed.trackName.trim() || `Faixa ${parsed.trackIndex + 1}`,
      mappingMode: mapper.getMode(),
      tempoMap,
      measures,
      notes,
      chordGroups,
      unmappedNotes,
    });
  }

  /** Retorna um compasso pelo índice base zero. */
  getMeasure(measureIndex: number): ScoreMeasure | undefined {
    return this.measureByIndex.get(measureIndex);
  }

  /** Retorna todas as notas esperadas em um compasso específico. */
  getNotesInMeasure(measureIndex: number): readonly ExpectedDrumNote[] {
    return this.notesByMeasure.get(measureIndex) ?? [];
  }

  /** Retorna a duração total da partitura em milissegundos. */
  getTotalDurationMs(): number {
    const lastMeasure = this.measures[this.measures.length - 1];
    if (!lastMeasure) {
      return 0;
    }
    return lastMeasure.startTimeMs + lastMeasure.durationMs;
  }

  /** Retorna o BPM inicial no início da partitura. */
  getInitialBpm(): number {
    return this.tempoMap.getInitialBpm();
  }
}
