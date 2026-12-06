import { describe, expect, it } from 'vitest';
import { ScorePercussionMapper } from './scorePercussionMapper.ts';
import { ScoreTimeline, type RawScoreData } from './scoreTimeline.ts';

describe('ScoreTimeline', () => {
  it('constrói compassos, calcula tempos com mudança de BPM e agrupa notas simultâneas', () => {
    const rawScore: RawScoreData = {
      title: 'Teste Groove',
      artist: 'RealDrums',
      trackIndex: 0,
      trackName: 'Bateria',
      ppq: 960,
      initialBpm: 120,
      measures: [
        {
          measureIndex: 0,
          timeSignatureNumerator: 4,
          timeSignatureDenominator: 4,
          startTick: 0,
          durationTicks: 3840,
          tempoChanges: [],
        },
        {
          measureIndex: 1,
          timeSignatureNumerator: 4,
          timeSignatureDenominator: 4,
          startTick: 3840,
          durationTicks: 3840,
          tempoChanges: [{ tick: 3840, bpm: 60 }],
        },
      ],
      notes: [
        // Compasso 1, pulso 1 (tick 0): chimbal + bumbo simultâneos + duplicata de bumbo ignorada
        {
          measureIndex: 0,
          beatIndex: 0,
          voiceIndex: 0,
          tick: 0,
          durationTicks: 480,
          rawMidiNote: 42,
          isGhost: false,
          isAccent: false,
        },
        {
          measureIndex: 0,
          beatIndex: 0,
          voiceIndex: 1,
          tick: 0,
          durationTicks: 480,
          rawMidiNote: 36,
          isGhost: false,
          isAccent: true,
        },
        {
          measureIndex: 0,
          beatIndex: 0,
          voiceIndex: 1,
          tick: 0,
          durationTicks: 480,
          rawMidiNote: 35,
          isGhost: false,
          isAccent: false,
        },
        // Compasso 1, pulso 2 (tick 960): caixa + nota não mapeada (115)
        {
          measureIndex: 0,
          beatIndex: 1,
          voiceIndex: 0,
          tick: 960,
          durationTicks: 480,
          rawMidiNote: 38,
          isGhost: true,
          isAccent: false,
        },
        {
          measureIndex: 0,
          beatIndex: 1,
          voiceIndex: 0,
          tick: 960,
          durationTicks: 480,
          rawMidiNote: 115,
          articulationName: 'ExtraPerc',
          isGhost: false,
          isAccent: false,
        },
        // Compasso 2, pulso 1 (tick 3840): crash
        {
          measureIndex: 1,
          beatIndex: 0,
          voiceIndex: 0,
          tick: 3840,
          durationTicks: 960,
          rawMidiNote: 49,
          isGhost: false,
          isAccent: true,
        },
      ],
    };

    const timeline = ScoreTimeline.fromRawScore(rawScore, new ScorePercussionMapper());

    expect(timeline.measures).toHaveLength(2);
    expect(timeline.getMeasure(0)?.startTimeMs).toBe(0);
    expect(timeline.getMeasure(0)?.durationMs).toBe(2000);
    expect(timeline.getMeasure(1)?.startTimeMs).toBe(2000);
    expect(timeline.getMeasure(1)?.durationMs).toBe(4000);
    expect(timeline.getMeasure(1)?.tempoBpm).toBe(60);
    expect(timeline.getTotalDurationMs()).toBe(6000);

    // 4 notas válidas (duplicata de bumbo no tick 0 ignorada e nota 115 foi para unmappedNotes)
    expect(timeline.notes).toHaveLength(4);
    expect(timeline.unmappedNotes).toHaveLength(1);
    expect(timeline.unmappedNotes[0]?.rawMidiNote).toBe(115);

    expect(timeline.chordGroups).toHaveLength(3);
    const firstChord = timeline.chordGroups[0];
    expect(firstChord?.notes.map((n) => n.piece)).toEqual(['kick', 'hihat_closed']);
    expect(firstChord?.notes[0]?.chordGroupId).toBe(firstChord?.notes[1]?.chordGroupId);

    const snareNote = timeline.notes.find((n) => n.piece === 'snare');
    expect(snareNote?.beatPositionInMeasure).toBe(2);
    expect(snareNote?.targetTimeMs).toBe(500);
    expect(snareNote?.isGhost).toBe(true);

    expect(timeline.getNotesInMeasure(1)).toHaveLength(1);
    expect(timeline.getNotesInMeasure(1)[0]?.targetTimeMs).toBe(2000);
  });
});
