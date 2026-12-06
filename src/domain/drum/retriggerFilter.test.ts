import { describe, expect, it } from 'vitest';
import { RetriggerFilter } from './retriggerFilter.ts';

describe('RetriggerFilter', () => {
  it('suprime golpes na mesma peça dentro da janela configurada', () => {
    const filter = new RetriggerFilter(25);

    expect(filter.shouldAccept('snare', 100)).toBe(true);
    expect(filter.shouldAccept('snare', 110)).toBe(false);
    expect(filter.shouldAccept('snare', 124.9)).toBe(false);
    expect(filter.shouldAccept('snare', 125)).toBe(true);
  });

  it('permite golpes simultâneos em peças diferentes', () => {
    const filter = new RetriggerFilter(30);

    expect(filter.shouldAccept('kick', 100)).toBe(true);
    expect(filter.shouldAccept('hihat_closed', 100)).toBe(true);
    expect(filter.shouldAccept('snare', 102)).toBe(true);
  });

  it('desativa filtragem quando a janela é 0 ms', () => {
    const filter = new RetriggerFilter(0);

    expect(filter.shouldAccept('kick', 50)).toBe(true);
    expect(filter.shouldAccept('kick', 50)).toBe(true);
  });

  it('limpa histórico ao chamar reset()', () => {
    const filter = new RetriggerFilter(40);

    expect(filter.shouldAccept('crash', 100)).toBe(true);
    expect(filter.shouldAccept('crash', 110)).toBe(false);

    filter.reset();
    expect(filter.shouldAccept('crash', 110)).toBe(true);
  });

  it('rejeita janelas ou timestamps inválidos', () => {
    expect(() => new RetriggerFilter(-5)).toThrow(RangeError);

    const filter = new RetriggerFilter(25);
    expect(() => filter.setWindowMs(Number.NaN)).toThrow(RangeError);
    expect(() => filter.shouldAccept('kick', -1)).toThrow(RangeError);
  });
});
