import { importer, model, rendering, Settings } from '@coderline/alphatab';
import { describe, expect, it } from 'vitest';
import { ensurePercussionNoteHeads } from './alphaTabAdapter.ts';
import { SAMPLE_DRUM_MUSICXML } from './sampleDrumScore.ts';

describe('ensurePercussionNoteHeads', () => {
  it('preenche cabeças de nota padrão quando a articulação vem sem glifo (-1)', () => {
    const track = {
      percussionArticulations: [
        {
          noteHeadDefault: -1 as model.MusicFontSymbol,
          noteHeadHalf: -1 as model.MusicFontSymbol,
          noteHeadWhole: -1 as model.MusicFontSymbol,
        },
      ],
    };

    ensurePercussionNoteHeads(track);

    expect(track.percussionArticulations[0]).toEqual({
      noteHeadDefault: model.MusicFontSymbol.NoteheadBlack,
      noteHeadHalf: model.MusicFontSymbol.NoteheadHalf,
      noteHeadWhole: model.MusicFontSymbol.NoteheadWhole,
    });
  });

  it('renderiza todas as cabeças de nota do exemplo com largura maior que zero', () => {
    const bytes = new TextEncoder().encode(SAMPLE_DRUM_MUSICXML);
    const score = importer.ScoreLoader.loadScoreFromBytes(bytes);
    const settings = new Settings();
    settings.core.engine = 'svg';
    settings.core.useWorkers = false;
    settings.core.includeNoteBounds = true;

    const renderer = new rendering.ScoreRenderer(settings);
    renderer.width = 1000;
    renderer.renderScore(score, [0]);

    const firstBar = renderer.boundsLookup?.staffSystems?.[0]?.bars?.[0]?.bars?.[0];
    expect(firstBar).toBeDefined();
    for (const beat of firstBar?.beats ?? []) {
      for (const noteBounds of beat.notes ?? []) {
        expect(noteBounds.noteHeadBounds.w).toBeGreaterThan(0);
      }
    }
  });

  it('preserva cabeças de nota já definidas na articulação', () => {
    const customTrack = {
      percussionArticulations: [
        {
          noteHeadDefault: model.MusicFontSymbol.NoteheadXBlack,
          noteHeadHalf: model.MusicFontSymbol.NoteheadCircleX,
          noteHeadWhole: model.MusicFontSymbol.NoteheadDiamondWhite,
        },
      ],
    };

    ensurePercussionNoteHeads(customTrack);

    expect(customTrack.percussionArticulations[0]).toEqual({
      noteHeadDefault: model.MusicFontSymbol.NoteheadXBlack,
      noteHeadHalf: model.MusicFontSymbol.NoteheadCircleX,
      noteHeadWhole: model.MusicFontSymbol.NoteheadDiamondWhite,
    });
  });
});
