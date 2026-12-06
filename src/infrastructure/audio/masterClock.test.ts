import { describe, expect, it } from 'vitest';
import { ClockBridge } from './clockBridge.ts';
import { MasterClock } from './masterClock.ts';

function createClockHarness() {
  let audioTime = 1.0;
  let perfTime = 1000;

  const audioContext = {
    get currentTime() {
      return audioTime;
    },
    getOutputTimestamp: () => ({
      contextTime: audioTime,
      performanceTime: perfTime,
    }),
  };

  const bridge = new ClockBridge(audioContext, () => perfTime);
  const clock = new MasterClock(audioContext, bridge);

  return {
    clock,
    advanceBySec(sec: number) {
      audioTime += sec;
      perfTime += sec * 1000;
    },
    getPerfTime() {
      return perfTime;
    },
  };
}

describe('MasterClock', () => {
  it('controla play, pause, seek e stop sem deriva', () => {
    const harness = createClockHarness();

    expect(harness.clock.getState()).toBe('stopped');
    expect(harness.clock.getCurrentScoreTimeMs()).toBe(0);

    harness.clock.play();
    harness.advanceBySec(1.25);
    expect(harness.clock.getCurrentScoreTimeMs()).toBeCloseTo(1250, 3);

    harness.clock.pause();
    harness.advanceBySec(2.0);
    expect(harness.clock.getCurrentScoreTimeMs()).toBeCloseTo(1250, 3);

    harness.clock.seekToScoreMs(3000);
    expect(harness.clock.getCurrentScoreTimeMs()).toBe(3000);

    harness.clock.play();
    harness.advanceBySec(0.5);
    expect(harness.clock.getCurrentScoreTimeMs()).toBeCloseTo(3500, 3);

    harness.clock.stop();
    expect(harness.clock.getState()).toBe('stopped');
    expect(harness.clock.getCurrentScoreTimeMs()).toBe(0);
  });

  it('altera velocidade durante a reprodução sem salto temporal', () => {
    const harness = createClockHarness();
    harness.clock.play();
    harness.advanceBySec(1.0); // score em 1000 ms
    expect(harness.clock.getCurrentScoreTimeMs()).toBeCloseTo(1000, 3);

    harness.clock.setPlaybackRate(0.5);
    expect(harness.clock.getCurrentScoreTimeMs()).toBeCloseTo(1000, 3);

    harness.advanceBySec(2.0); // +2s reais a 50% = +1000 ms na partitura
    expect(harness.clock.getCurrentScoreTimeMs()).toBeCloseTo(2000, 3);
  });

  it('aplica offsetMs ao converter timestamps MIDI para o tempo da partitura', () => {
    const harness = createClockHarness();
    harness.clock.setOffsetMs(-20);
    harness.clock.setPlaybackRate(1.0);
    harness.clock.play();
    harness.advanceBySec(0.5); // 500 ms

    const scoreMs = harness.clock.performanceMsToScoreTimeMs(harness.getPerfTime());
    expect(scoreMs).toBeCloseTo(480, 3);
  });
});
