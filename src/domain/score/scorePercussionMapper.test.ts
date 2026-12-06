import { describe, expect, it } from 'vitest';
import { ScorePercussionMapper } from './scorePercussionMapper.ts';

describe('ScorePercussionMapper', () => {
  it('colapsa variações de caixa e ride no modo grouped', () => {
    const mapper = new ScorePercussionMapper(undefined, 'grouped');

    expect(mapper.resolveMidiNote(36)).toBe('kick');
    expect(mapper.resolveMidiNote(38)).toBe('snare');
    expect(mapper.resolveMidiNote(37)).toBe('snare');
    expect(mapper.resolveMidiNote(91)).toBe('snare');
    expect(mapper.resolveMidiNote(51)).toBe('ride');
    expect(mapper.resolveMidiNote(53)).toBe('ride');
    expect(mapper.resolveMidiNote(93)).toBe('ride');
  });

  it('preserva peças distintas no modo strict', () => {
    const mapper = new ScorePercussionMapper(undefined, 'strict');

    expect(mapper.resolveMidiNote(37)).toBe('snare_rim');
    expect(mapper.resolveMidiNote(91)).toBe('snare_rim');
    expect(mapper.resolveMidiNote(53)).toBe('ride_bell');
    expect(mapper.resolveMidiNote(93)).toBe('ride_bell');
    expect(mapper.resolveMidiNote(42)).toBe('hihat_closed');
    expect(mapper.resolveMidiNote(46)).toBe('hihat_open');
  });

  it('retorna null para notas não mapeadas ou fora da faixa 0..127', () => {
    const mapper = new ScorePercussionMapper();

    expect(mapper.resolveMidiNote(120)).toBeNull();
    expect(mapper.resolveMidiNote(-1)).toBeNull();
    expect(mapper.resolveMidiNote(128)).toBeNull();
  });
});
