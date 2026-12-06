import { describe, expect, it } from 'vitest';
import { ScorePercussionMapper } from '../score/scorePercussionMapper.ts';
import { ScoreTimeline, type RawScoreData } from '../score/scoreTimeline.ts';
import { RewindPolicy } from './rewindPolicy.ts';

function buildMultiMeasureTimeline(measureCount = 6): ScoreTimeline {
  const measures = Array.from({ length: measureCount }, (_, measureIndex) => ({
    measureIndex,
    timeSignatureNumerator: 4,
    timeSignatureDenominator: 4,
    startTick: measureIndex * 3840,
    durationTicks: 3840,
    tempoChanges: [],
  }));

  const raw: RawScoreData = {
    title: 'Teste Rewind',
    artist: 'RealDrums',
    trackIndex: 0,
    trackName: 'Bateria',
    ppq: 960,
    initialBpm: 120,
    measures,
    notes: measures.map((measure, index) => ({
      measureIndex: measure.measureIndex,
      beatIndex: 0,
      voiceIndex: 0,
      tick: measure.startTick + 960,
      durationTicks: 480,
      rawMidiNote: index % 2 === 0 ? 36 : 38,
      isGhost: false,
      isAccent: false,
    })),
  };

  return ScoreTimeline.fromRawScore(raw, new ScorePercussionMapper());
}

describe('RewindPolicy', () => {
  it('permanece desativada por padrão', () => {
    const policy = new RewindPolicy();
    const timeline = buildMultiMeasureTimeline();

    const decision = policy.evaluateError({
      timeline,
      errorMeasureIndex: 2,
      errorScoreTimeMs: 4500,
      nowRealMs: 1000,
      reason: 'miss',
    });

    expect(decision).toEqual({ action: 'none', reason: 'disabled' });
  });

  it('aceita erros isolados dentro da tolerância por compasso antes de voltar', () => {
    const timeline = buildMultiMeasureTimeline();
    const policy = new RewindPolicy({
      enabled: true,
      mode: 'measure',
      cooldownMs: 0,
      // Padrão: allowedErrorsPerMeasure = 1
    });

    // 1º erro no compasso 1: tolerado
    const firstInM1 = policy.evaluateError({
      timeline,
      errorMeasureIndex: 1,
      errorScoreTimeMs: 2800,
      nowRealMs: 1000,
      reason: 'miss',
    });
    expect(firstInM1).toEqual({
      action: 'none',
      reason: 'within_measure_error_budget',
      measureIndex: 1,
      errorsInMeasure: 1,
      allowedErrorsPerMeasure: 1,
    });

    // Avança para o compasso 2 com 1 erro isolado: também tolerado
    policy.notifyProgress(2);
    const firstInM2 = policy.evaluateError({
      timeline,
      errorMeasureIndex: 2,
      errorScoreTimeMs: 4800,
      nowRealMs: 2000,
      reason: 'out_of_tolerance',
    });
    expect(firstInM2.action).toBe('none');

    // 2º erro no mesmo compasso 2: ultrapassa o orçamento e dispara retorno
    const secondInM2 = policy.evaluateError({
      timeline,
      errorMeasureIndex: 2,
      errorScoreTimeMs: 5200,
      nowRealMs: 2500,
      reason: 'miss',
    });
    expect(secondInM2.action).toBe('rewind');
    if (secondInM2.action === 'rewind') {
      expect(secondInM2.targetMeasureIndex).toBe(2);
    }

    // Após o retorno, o orçamento do compasso 2 foi limpo e aceita novamente 1 erro
    const afterRewind = policy.evaluateError({
      timeline,
      errorMeasureIndex: 2,
      errorScoreTimeMs: 4800,
      nowRealMs: 4000,
      reason: 'miss',
    });
    expect(afterRewind).toEqual({
      action: 'none',
      reason: 'within_measure_error_budget',
      measureIndex: 2,
      errorsInMeasure: 1,
      allowedErrorsPerMeasure: 1,
    });
  });

  it('no modo measure volta para o compasso atual ou anterior se o erro for muito cedo', () => {
    const timeline = buildMultiMeasureTimeline();
    const policy = new RewindPolicy({
      enabled: true,
      mode: 'measure',
      earlyMeasureGraceMs: 350,
      cooldownMs: 0,
      allowedErrorsPerMeasure: 0,
    });

    const sameMeasure = policy.evaluateError({
      timeline,
      errorMeasureIndex: 2,
      errorScoreTimeMs: 4900,
      nowRealMs: 1000,
      reason: 'out_of_tolerance',
    });
    expect(sameMeasure.action).toBe('rewind');
    if (sameMeasure.action === 'rewind') {
      expect(sameMeasure.targetMeasureIndex).toBe(2);
      expect(sameMeasure.targetScoreTimeMs).toBe(4000);
    }

    const earlyInMeasure = policy.evaluateError({
      timeline,
      errorMeasureIndex: 2,
      errorScoreTimeMs: 4100,
      nowRealMs: 2000,
      reason: 'out_of_tolerance',
    });
    expect(earlyInMeasure.action).toBe('rewind');
    if (earlyInMeasure.action === 'rewind') {
      expect(earlyInMeasure.targetMeasureIndex).toBe(1);
      expect(earlyInMeasure.targetScoreTimeMs).toBe(2000);
    }

    const firstMeasure = policy.evaluateError({
      timeline,
      errorMeasureIndex: 0,
      errorScoreTimeMs: 50,
      nowRealMs: 3000,
      reason: 'out_of_tolerance',
    });
    expect(firstMeasure.action).toBe('rewind');
    if (firstMeasure.action === 'rewind') {
      expect(firstMeasure.targetMeasureIndex).toBe(0);
    }
  });

  it('suporta modo passage com recuo lookback e loop A/B', () => {
    const timeline = buildMultiMeasureTimeline();

    const lookbackPolicy = new RewindPolicy({
      enabled: true,
      mode: 'passage',
      passageStrategy: 'lookback',
      lookbackMeasures: 2,
      cooldownMs: 0,
      allowedErrorsPerMeasure: 0,
    });

    const d1 = lookbackPolicy.evaluateError({
      timeline,
      errorMeasureIndex: 4,
      errorScoreTimeMs: 8500,
      nowRealMs: 1000,
      reason: 'miss',
    });
    expect(d1.action).toBe('rewind');
    if (d1.action === 'rewind') {
      expect(d1.targetMeasureIndex).toBe(2);
      expect(d1.targetScoreTimeMs).toBe(4000);
    }

    const dClamp = lookbackPolicy.evaluateError({
      timeline,
      errorMeasureIndex: 1,
      errorScoreTimeMs: 2500,
      nowRealMs: 2000,
      reason: 'miss',
    });
    expect(dClamp.action).toBe('rewind');
    if (dClamp.action === 'rewind') {
      expect(dClamp.targetMeasureIndex).toBe(0);
    }

    const loopPolicy = new RewindPolicy({
      enabled: true,
      mode: 'passage',
      passageStrategy: 'loop_ab',
      loopStartMeasureIndex: 1,
      loopEndMeasureIndex: 3,
      cooldownMs: 0,
      allowedErrorsPerMeasure: 0,
    });

    const dLoop = loopPolicy.evaluateError({
      timeline,
      errorMeasureIndex: 3,
      errorScoreTimeMs: 6500,
      nowRealMs: 1000,
      reason: 'out_of_tolerance',
    });
    expect(dLoop.action).toBe('rewind');
    if (dLoop.action === 'rewind') {
      expect(dLoop.targetMeasureIndex).toBe(1);
      expect(dLoop.targetScoreTimeMs).toBe(2000);
    }
  });

  it('respeita filtros individuais de gatilho e cooldown anti-travamento', () => {
    const timeline = buildMultiMeasureTimeline();
    const policy = new RewindPolicy({
      enabled: true,
      triggerOnMiss: false,
      triggerOnOutOfTolerance: true,
      cooldownMs: 500,
      allowedErrorsPerMeasure: 0,
    });

    const missIgnored = policy.evaluateError({
      timeline,
      errorMeasureIndex: 2,
      errorScoreTimeMs: 4500,
      nowRealMs: 1000,
      reason: 'miss',
    });
    expect(missIgnored).toEqual({ action: 'none', reason: 'trigger_disabled' });

    const firstRewind = policy.evaluateError({
      timeline,
      errorMeasureIndex: 2,
      errorScoreTimeMs: 4500,
      nowRealMs: 1000,
      reason: 'out_of_tolerance',
    });
    expect(firstRewind.action).toBe('rewind');

    const cooldownBlocked = policy.evaluateError({
      timeline,
      errorMeasureIndex: 2,
      errorScoreTimeMs: 4600,
      nowRealMs: 1300,
      reason: 'out_of_tolerance',
    });
    expect(cooldownBlocked).toEqual({ action: 'none', reason: 'cooldown' });

    const afterCooldown = policy.evaluateError({
      timeline,
      errorMeasureIndex: 2,
      errorScoreTimeMs: 4600,
      nowRealMs: 1600,
      reason: 'out_of_tolerance',
    });
    expect(afterCooldown.action).toBe('rewind');
  });

  it('aplica limite de repetições consecutivas e zera contador ao avançar', () => {
    const timeline = buildMultiMeasureTimeline();
    const policy = new RewindPolicy({
      enabled: true,
      mode: 'measure',
      cooldownMs: 0,
      allowedErrorsPerMeasure: 0,
      maxConsecutiveRepeats: 2,
      onMaxRepeatsAction: 'pause',
    });

    const r1 = policy.evaluateError({
      timeline,
      errorMeasureIndex: 2,
      errorScoreTimeMs: 4500,
      nowRealMs: 1000,
      reason: 'miss',
    });
    expect(r1.action).toBe('rewind');
    expect(policy.getConsecutiveRepeats()).toBe(1);

    policy.notifyProgress(3);
    expect(policy.getConsecutiveRepeats()).toBe(0);

    expect(
      policy.evaluateError({
        timeline,
        errorMeasureIndex: 3,
        errorScoreTimeMs: 6500,
        nowRealMs: 2000,
        reason: 'miss',
      }).action,
    ).toBe('rewind');
    expect(
      policy.evaluateError({
        timeline,
        errorMeasureIndex: 3,
        errorScoreTimeMs: 6500,
        nowRealMs: 3000,
        reason: 'miss',
      }).action,
    ).toBe('rewind');

    const limitDecision = policy.evaluateError({
      timeline,
      errorMeasureIndex: 3,
      errorScoreTimeMs: 6500,
      nowRealMs: 4000,
      reason: 'miss',
    });
    expect(limitDecision).toEqual({
      action: 'pause_max_repeats',
      targetMeasureIndex: 3,
      repeatCount: 2,
      errorReason: 'miss',
    });
    expect(policy.getConsecutiveRepeats()).toBe(0);

    policy.updateConfig({ onMaxRepeatsAction: 'continue', maxConsecutiveRepeats: 1 });
    expect(
      policy.evaluateError({
        timeline,
        errorMeasureIndex: 3,
        errorScoreTimeMs: 6500,
        nowRealMs: 5000,
        reason: 'miss',
      }).action,
    ).toBe('rewind');

    const skipDecision = policy.evaluateError({
      timeline,
      errorMeasureIndex: 3,
      errorScoreTimeMs: 6500,
      nowRealMs: 6000,
      reason: 'miss',
    });
    expect(skipDecision).toEqual({
      action: 'skip_max_repeats',
      targetMeasureIndex: 3,
      repeatCount: 1,
      errorReason: 'miss',
    });
  });

  it('valida intervalo A/B inválido na configuração', () => {
    expect(
      () =>
        new RewindPolicy({
          loopStartMeasureIndex: 4,
          loopEndMeasureIndex: 2,
        }),
    ).toThrow();
  });
});
