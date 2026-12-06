import { describe, expect, it } from 'vitest';
import { ClockBridge } from './clockBridge.ts';

describe('ClockBridge', () => {
  it('usa getOutputTimestamp quando disponível para alinhar performance.now() e AudioContext', () => {
    const bridge = new ClockBridge(
      {
        currentTime: 10.5,
        getOutputTimestamp: () => ({
          contextTime: 10.45,
          performanceTime: 5000,
        }),
      },
      () => 5050,
    );

    expect(bridge.performanceMsToAudioSec(5150)).toBeCloseTo(10.6, 6);
    expect(bridge.audioSecToPerformanceMs(10.6)).toBeCloseTo(5150, 6);
  });

  it('usa âncora de fallback calibrada quando getOutputTimestamp retorna zeros ou não existe', () => {
    let audioTime = 2.0;
    let perfTime = 1000;

    const bridge = new ClockBridge(
      {
        get currentTime() {
          return audioTime;
        },
        getOutputTimestamp: () => ({ contextTime: 0, performanceTime: 0 }),
      },
      () => perfTime,
    );

    expect(bridge.performanceMsToAudioSec(1250)).toBeCloseTo(2.25, 6);
    expect(bridge.audioSecToPerformanceMs(2.25)).toBeCloseTo(1250, 6);

    audioTime = 5.0;
    perfTime = 4100;
    bridge.recalibrate();
    expect(bridge.performanceMsToAudioSec(4300)).toBeCloseTo(5.2, 6);
  });
});
