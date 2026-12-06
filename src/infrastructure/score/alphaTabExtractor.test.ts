import { importer } from '@coderline/alphatab';
import { describe, expect, it } from 'vitest';
import { ScorePercussionMapper } from '../../domain/score/scorePercussionMapper.ts';
import { ScoreTimeline } from '../../domain/score/scoreTimeline.ts';
import {
  extractRawScoreFromAlphaTab,
  extractTrackSummaries,
  findDefaultDrumTrackIndex,
} from './alphaTabExtractor.ts';
import { getSampleDrumScoreBytes } from './sampleDrumScore.ts';

describe('alphaTabExtractor', () => {
  it('carrega o MusicXML de exemplo e extrai a ScoreTimeline completa da bateria', () => {
    const score = importer.ScoreLoader.loadScoreFromBytes(getSampleDrumScoreBytes());
    const tracks = extractTrackSummaries(score);
    const defaultIndex = findDefaultDrumTrackIndex(tracks);

    expect(tracks.length).toBeGreaterThan(0);
    expect(tracks[defaultIndex]?.isPercussion).toBe(true);

    const raw = extractRawScoreFromAlphaTab(score, defaultIndex);
    const timeline = ScoreTimeline.fromRawScore(
      raw,
      new ScorePercussionMapper(undefined, 'strict'),
    );

    expect(timeline.measures).toHaveLength(4);
    expect(timeline.getInitialBpm()).toBe(100);
    expect(timeline.unmappedNotes).toHaveLength(0);
    expect(timeline.notes.length).toBeGreaterThan(20);

    const extractedPieces = new Set(timeline.notes.map((note) => note.piece));
    expect(extractedPieces.has('kick')).toBe(true);
    expect(extractedPieces.has('snare')).toBe(true);
    expect(extractedPieces.has('hihat_closed')).toBe(true);
    expect(extractedPieces.has('hihat_open')).toBe(true);
    expect(extractedPieces.has('tom_high')).toBe(true);
    expect(extractedPieces.has('tom_mid')).toBe(true);
    expect(extractedPieces.has('tom_low')).toBe(true);
    expect(extractedPieces.has('crash')).toBe(true);

    // Verifica ordem temporal monotônica não decrescente
    for (let index = 1; index < timeline.notes.length; index += 1) {
      const prev = timeline.notes[index - 1];
      const curr = timeline.notes[index];
      if (prev && curr) {
        expect(curr.targetTimeMs).toBeGreaterThanOrEqual(prev.targetTimeMs);
      }
    }
  });
});
