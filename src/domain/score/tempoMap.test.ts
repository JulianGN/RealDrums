import { describe, expect, it } from 'vitest';
import { TempoMap } from './tempoMap.ts';

describe('TempoMap', () => {
  it('converte ticks e milissegundos com BPM constante', () => {
    const tempoMap = TempoMap.create(960, 120);

    expect(tempoMap.tickToMs(0)).toBe(0);
    expect(tempoMap.tickToMs(960)).toBe(500);
    expect(tempoMap.tickToMs(3840)).toBe(2000);

    expect(tempoMap.msToTick(0)).toBe(0);
    expect(tempoMap.msToTick(500)).toBe(960);
    expect(tempoMap.msToTick(2000)).toBe(3840);
  });

  it('integra corretamente múltiplas mudanças de BPM na música', () => {
    // 0..1920 (2 semínimas) a 120 BPM = 1000 ms
    // 1920..3840 (2 semínimas) a 60 BPM = 2000 ms (total 3000 ms)
    const tempoMap = TempoMap.create(960, 120, [
      { tick: 3840, bpm: 240 },
      { tick: 1920, bpm: 60 },
    ]);

    expect(tempoMap.getBpmAtTick(0)).toBe(120);
    expect(tempoMap.getBpmAtTick(1919)).toBe(120);
    expect(tempoMap.getBpmAtTick(1920)).toBe(60);
    expect(tempoMap.getBpmAtTick(3840)).toBe(240);

    expect(tempoMap.tickToMs(1920)).toBe(1000);
    expect(tempoMap.tickToMs(3840)).toBe(3000);
    expect(tempoMap.tickToMs(4800)).toBe(3250);

    expect(tempoMap.msToTick(1000)).toBe(1920);
    expect(tempoMap.msToTick(3000)).toBe(3840);
    expect(tempoMap.msToTick(3250)).toBe(4800);
  });

  it('resolve corretamente fronteiras na busca binária com muitas mudanças de andamento', () => {
    const tempoMap = TempoMap.create(960, 100, [
      { tick: 960, bpm: 120 },
      { tick: 1920, bpm: 150 },
      { tick: 2880, bpm: 80 },
      { tick: 3840, bpm: 200 },
    ]);

    expect(tempoMap.getBpmAtTick(0)).toBe(100);
    expect(tempoMap.getBpmAtTick(959)).toBe(100);
    expect(tempoMap.getBpmAtTick(960)).toBe(120);
    expect(tempoMap.getBpmAtTick(2879)).toBe(150);
    expect(tempoMap.getBpmAtTick(2880)).toBe(80);
    expect(tempoMap.getBpmAtTick(10000)).toBe(200);

    for (const tick of [0, 480, 960, 1440, 1920, 2880, 3840, 4800]) {
      const ms = tempoMap.tickToMs(tick);
      expect(tempoMap.msToTick(ms)).toBeCloseTo(tick, 6);
    }
  });

  it('mantém o último evento quando há mudanças duplicadas no tick 0', () => {
    const tempoMap = TempoMap.create(960, 100, [{ tick: 0, bpm: 150 }]);
    expect(tempoMap.getInitialBpm()).toBe(150);
    expect(tempoMap.tickToMs(960)).toBe(400);
  });

  it('rejeita PPQ, BPM, ticks ou tempos inválidos', () => {
    expect(() => TempoMap.create(0, 120)).toThrow(RangeError);
    expect(() => TempoMap.create(960, -10)).toThrow(RangeError);

    const tempoMap = TempoMap.create(960, 120);
    expect(() => tempoMap.tickToMs(-1)).toThrow(RangeError);
    expect(() => tempoMap.msToTick(-5)).toThrow(RangeError);
    expect(() => tempoMap.getBpmAtTick(-1)).toThrow(RangeError);
  });
});
