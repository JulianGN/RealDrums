import { describe, expect, it } from 'vitest';
import { DrumHit } from './drumHit.ts';

describe('DrumHit', () => {
  it('cria um golpe válido e calcula velocity normalizada', () => {
    const hit = DrumHit.create({
      id: 'hit-1',
      piece: 'snare',
      midiNote: 38,
      velocity: 127,
      timestampMs: 1234.5,
      source: 'midi',
      deviceId: 'dev-1',
      deviceName: 'TD-17',
    });

    expect(hit.piece).toBe('snare');
    expect(hit.normalizedVelocity()).toBe(1);
    expect(hit.deviceName).toBe('TD-17');
  });

  it('rejeita velocity zero, negativa ou acima de 127', () => {
    expect(() =>
      DrumHit.create({
        id: 'hit-invalid-vel-0',
        piece: 'kick',
        midiNote: 36,
        velocity: 0,
        timestampMs: 100,
        source: 'keyboard',
      }),
    ).toThrow();

    expect(() =>
      DrumHit.create({
        id: 'hit-invalid-vel-128',
        piece: 'kick',
        midiNote: 36,
        velocity: 128,
        timestampMs: 100,
        source: 'keyboard',
      }),
    ).toThrow();
  });

  it('rejeita timestamp negativo ou nota MIDI fora de 0..127', () => {
    expect(() =>
      DrumHit.create({
        id: 'hit-invalid-time',
        piece: 'kick',
        midiNote: 36,
        velocity: 100,
        timestampMs: -1,
        source: 'pad-ui',
      }),
    ).toThrow();

    expect(() =>
      DrumHit.create({
        id: 'hit-invalid-note',
        piece: 'kick',
        midiNote: 130,
        velocity: 100,
        timestampMs: 10,
        source: 'pad-ui',
      }),
    ).toThrow();
  });
});
