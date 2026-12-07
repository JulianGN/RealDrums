import { describe, expect, it } from 'vitest';
import {
  linearTickToSynthTick,
  synthTickToLinearTick,
  type BackingTrackBarMapping,
} from './backingTrackAlignment.ts';

describe('backingTrackAlignment', () => {
  const sampleMappings: readonly BackingTrackBarMapping[] = [
    {
      measureIndex: 0,
      linearStartTick: 0,
      linearEndTick: 3840,
      synthStartTick: 0,
      synthEndTick: 3840,
    },
    {
      measureIndex: 1,
      linearStartTick: 3840,
      linearEndTick: 7680,
      synthStartTick: 3840,
      synthEndTick: 7680,
    },
    {
      measureIndex: 2,
      linearStartTick: 7680,
      linearEndTick: 11520,
      synthStartTick: 11520,
      synthEndTick: 15360,
    },
  ];

  it('mapeia ticks lineares para ticks do synth com interpolacao proporcional', () => {
    expect(linearTickToSynthTick(0, sampleMappings)).toBe(0);
    expect(linearTickToSynthTick(1920, sampleMappings)).toBe(1920);
    // Compasso 3 no linear (7680..11520) aponta para 11520..15360 no synth
    expect(linearTickToSynthTick(9600, sampleMappings)).toBe(13440);
    expect(linearTickToSynthTick(20000, sampleMappings)).toBe(15360);
  });

  it('mapeia ticks do synth de volta para ticks lineares', () => {
    expect(synthTickToLinearTick(13440, sampleMappings)).toBe(9600);
    expect(synthTickToLinearTick(0, sampleMappings)).toBe(0);
  });

  it('preserva o tick quando a lista de mapeamentos esta vazia', () => {
    expect(linearTickToSynthTick(4800, [])).toBe(4800);
    expect(synthTickToLinearTick(4800, [])).toBe(4800);
  });
});
