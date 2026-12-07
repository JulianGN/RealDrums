import { describe, expect, it } from 'vitest';
import type { ExpectedDrumNote } from '../../domain/score/scoreTimeline.ts';
import type { ScoreVisualLayout } from '../../infrastructure/score/scoreVisualLayout.ts';
import { buildNoteHoverIndex, findHoveredNoteAtPoint } from './noteHoverLookup.ts';

function createMockTimeline(): { readonly notes: readonly ExpectedDrumNote[] } {
  return {
    notes: [
      {
        id: 'n-hihat',
        measureIndex: 0,
        beatIndex: 0,
        voiceIndex: 0,
        tick: 0,
        beatPositionInMeasure: 0,
        targetTimeMs: 0,
        durationMs: 250,
        piece: 'hihat_closed',
        rawMidiNote: 42,
        sourceNoteId: 10,
        isGhost: false,
        isAccent: false,
        chordGroupId: '0:0',
      },
      {
        id: 'n-snare',
        measureIndex: 0,
        beatIndex: 0,
        voiceIndex: 0,
        tick: 0,
        beatPositionInMeasure: 0,
        targetTimeMs: 0,
        durationMs: 250,
        piece: 'snare',
        rawMidiNote: 38,
        sourceNoteId: 11,
        isGhost: true,
        isAccent: false,
        chordGroupId: '0:0',
      },
      {
        id: 'n-without-source',
        measureIndex: 0,
        beatIndex: 1,
        voiceIndex: 0,
        tick: 480,
        beatPositionInMeasure: 0.5,
        targetTimeMs: 250,
        durationMs: 250,
        piece: 'kick',
        rawMidiNote: 36,
        isGhost: false,
        isAccent: true,
        chordGroupId: '0:480',
      },
    ],
  };
}

function createMockVisualLayout(): ScoreVisualLayout {
  return {
    width: 600,
    height: 160,
    noteBoundsBySourceId: new Map([
      [10, { x: 100, y: 30, w: 8, h: 8 }],
      [11, { x: 100, y: 42, w: 8, h: 8 }],
    ]),
    beatAnchors: [],
    measureBoxes: [],
  };
}

describe('noteHoverLookup', () => {
  it('retorna índice vazio quando layout ou timeline são nulos', () => {
    expect(buildNoteHoverIndex(null, createMockTimeline()).size).toBe(0);
    expect(buildNoteHoverIndex(createMockVisualLayout(), null).size).toBe(0);
  });

  it('indexa notas por compasso com metadados da peça e ignora notas sem sourceNoteId', () => {
    const index = buildNoteHoverIndex(createMockVisualLayout(), createMockTimeline());
    const measure0 = index.get(0);

    expect(measure0).toHaveLength(2);
    expect(measure0?.[0]).toMatchObject({
      noteId: 'n-hihat',
      label: 'Chimbal Fechado',
      defaultKeyLabel: 'D',
      isGhost: false,
      isAccent: false,
    });
    expect(measure0?.[1]).toMatchObject({
      noteId: 'n-snare',
      label: 'Caixa',
      defaultKeyLabel: 'F / J',
      isGhost: true,
      isAccent: false,
    });
  });

  it('encontra a nota mais próxima do ponteiro e retorna null fora da área de hit', () => {
    const index = buildNoteHoverIndex(createMockVisualLayout(), createMockTimeline());

    // Centro do chimbal: (104, 34); centro da caixa: (104, 46)
    const hitHihat = findHoveredNoteAtPoint(index, 0, 104, 35);
    expect(hitHihat?.noteId).toBe('n-hihat');

    const hitSnare = findHoveredNoteAtPoint(index, 0, 104, 45);
    expect(hitSnare?.noteId).toBe('n-snare');

    expect(findHoveredNoteAtPoint(index, 0, 200, 35)).toBeNull();
    expect(findHoveredNoteAtPoint(index, 1, 104, 35)).toBeNull();
  });
});
