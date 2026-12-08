import { describe, expect, it } from 'vitest';
import { DrumHit } from '../drum/drumHit.ts';
import { ScorePercussionMapper } from '../score/scorePercussionMapper.ts';
import { ScoreTimeline, type RawScoreData } from '../score/scoreTimeline.ts';
import { TimingEvaluator } from './timingEvaluator.ts';

function buildTestTimeline(): ScoreTimeline {
  const raw: RawScoreData = {
    title: 'Teste Timing',
    artist: 'RealDrums',
    trackIndex: 0,
    trackName: 'Bateria',
    ppq: 960,
    initialBpm: 120, // 1 semínima = 500 ms
    measures: [
      {
        measureIndex: 0,
        timeSignatureNumerator: 4,
        timeSignatureDenominator: 4,
        startTick: 0,
        durationTicks: 3840,
        tempoChanges: [],
      },
    ],
    notes: [
      // Pulso 1 (0 ms): chimbal + bumbo
      {
        measureIndex: 0,
        beatIndex: 0,
        voiceIndex: 0,
        tick: 0,
        durationTicks: 480,
        rawMidiNote: 42,
        isGhost: false,
        isAccent: false,
      },
      {
        measureIndex: 0,
        beatIndex: 0,
        voiceIndex: 1,
        tick: 0,
        durationTicks: 480,
        rawMidiNote: 36,
        isGhost: false,
        isAccent: false,
      },
      // Pulso 2 (500 ms): caixa
      {
        measureIndex: 0,
        beatIndex: 1,
        voiceIndex: 0,
        tick: 960,
        durationTicks: 480,
        rawMidiNote: 38,
        isGhost: false,
        isAccent: false,
      },
      // Pulso 3 (1000 ms): bumbo
      {
        measureIndex: 0,
        beatIndex: 2,
        voiceIndex: 0,
        tick: 1920,
        durationTicks: 480,
        rawMidiNote: 36,
        isGhost: false,
        isAccent: false,
      },
    ],
  };

  return ScoreTimeline.fromRawScore(raw, new ScorePercussionMapper());
}

function makeHit(id: string, piece: 'kick' | 'snare' | 'hihat_closed', timestampMs = 100): DrumHit {
  return DrumHit.create({
    id,
    piece,
    midiNote: piece === 'kick' ? 36 : piece === 'snare' ? 38 : 42,
    velocity: 100,
    timestampMs,
    source: 'midi',
  });
}

describe('TimingEvaluator', () => {
  it('classifica golpes perfect, early/late dentro da tolerância e fora de tolerância', () => {
    const evaluator = new TimingEvaluator(buildTestTimeline(), {
      perfectWindowMs: 35,
      toleranceWindowMs: 80,
      captureWindowMs: 150,
    });

    const kickRes = evaluator.evaluateHit(makeHit('h1', 'kick'), 12);
    expect(kickRes.kind).toBe('matched');
    if (kickRes.kind === 'matched') {
      expect(kickRes.evaluation.status).toBe('perfect');
      expect(kickRes.evaluation.withinTolerance).toBe(true);
      expect(kickRes.evaluation.deltaMs).toBe(12);
    }

    const hhRes = evaluator.evaluateHit(makeHit('h2', 'hihat_closed'), 55);
    expect(hhRes.kind).toBe('matched');
    if (hhRes.kind === 'matched') {
      expect(hhRes.evaluation.status).toBe('late');
      expect(hhRes.evaluation.withinTolerance).toBe(true);
      expect(hhRes.evaluation.deltaMs).toBe(55);
    }

    const snareRes = evaluator.evaluateHit(makeHit('h3', 'snare'), 390); // -110 ms
    expect(snareRes.kind).toBe('matched');
    if (snareRes.kind === 'matched') {
      expect(snareRes.evaluation.status).toBe('early');
      expect(snareRes.evaluation.withinTolerance).toBe(false);
      expect(snareRes.evaluation.deltaMs).toBe(-110);
    }
  });

  it('consome nota 1-para-1 e trata golpes extras fora da janela', () => {
    const evaluator = new TimingEvaluator(buildTestTimeline());

    const first = evaluator.evaluateHit(makeHit('h1', 'snare'), 505);
    expect(first.kind).toBe('matched');

    const extra = evaluator.evaluateHit(makeHit('h2', 'snare'), 520);
    expect(extra.kind).toBe('extra');

    const summary = evaluator.getSummary();
    expect(summary.extraHitCount).toBe(1);
    expect(summary.perfectCount).toBe(1);
  });

  it('escala o delta em tempo real conforme playbackRate', () => {
    const evaluator = new TimingEvaluator(buildTestTimeline(), {
      perfectWindowMs: 35,
      toleranceWindowMs: 80,
      captureWindowMs: 150,
    });

    // A 50% de velocidade, 25 ms no tempo da partitura equivalem a 50 ms reais
    const res = evaluator.evaluateHit(makeHit('h1', 'snare'), 525, 0.5);
    expect(res.kind).toBe('matched');
    if (res.kind === 'matched') {
      expect(res.evaluation.deltaMs).toBe(50);
      expect(res.evaluation.status).toBe('late');
      expect(res.evaluation.withinTolerance).toBe(true);
    }
  });

  it('marca notas expiradas como miss e permite reset parcial a partir de um tempo', () => {
    const evaluator = new TimingEvaluator(buildTestTimeline());

    evaluator.evaluateHit(makeHit('h1', 'kick'), 0);
    const missed = evaluator.advanceTime(700); // expira chimbal (0ms) e caixa (500ms)
    expect(missed).toHaveLength(2);
    expect(evaluator.getSummary().missCount).toBe(2);

    // Reset parcial a partir de 500 ms mantém o bumbo de 0 ms e reseta caixa e bumbo 2
    evaluator.resetFromScoreTime(500);
    const summaryAfterPartialReset = evaluator.getSummary();
    expect(summaryAfterPartialReset.perfectCount).toBe(1);
    expect(summaryAfterPartialReset.missCount).toBe(1);
  });

  it('mantém contadores incrementais consistentes após hits, misses, reset parcial e reset total', () => {
    const evaluator = new TimingEvaluator(buildTestTimeline(), {
      perfectWindowMs: 35,
      toleranceWindowMs: 80,
      captureWindowMs: 150,
    });

    // Pulso 1 (0 ms): kick perfeito (+10ms), hihat expirado -> miss
    evaluator.evaluateHit(makeHit('h1', 'kick'), 10);
    const missedAt300 = evaluator.advanceTime(300);
    expect(missedAt300).toHaveLength(1);
    expect(evaluator.getSummary()).toMatchObject({
      totalNotes: 4,
      evaluatedCount: 2,
      perfectCount: 1,
      missCount: 1,
      accuracyPercent: 50,
      averageDeltaMs: 10,
    });

    // Pulso 2 (500 ms): snare adiantada dentro da tolerância (-50ms)
    evaluator.evaluateHit(makeHit('h2', 'snare'), 450);
    expect(evaluator.getSummary()).toMatchObject({
      evaluatedCount: 3,
      perfectCount: 1,
      earlyWithinCount: 1,
      missCount: 1,
      accuracyPercent: 66.7,
      averageDeltaMs: -20,
    });

    // Pulso 3 (1000 ms): kick fora da tolerância (+120ms)
    evaluator.evaluateHit(makeHit('h3', 'kick'), 1120);
    expect(evaluator.getSummary()).toMatchObject({
      evaluatedCount: 4,
      perfectCount: 1,
      earlyWithinCount: 1,
      outOfToleranceCount: 1,
      missCount: 1,
      accuracyPercent: 50,
      averageDeltaMs: 26.7,
    });

    // Reset parcial a partir de 500 ms preserva kick (0ms) e miss de hihat (0ms), limpando snare e kick 2
    evaluator.resetFromScoreTime(500);
    expect(evaluator.getSummary()).toMatchObject({
      evaluatedCount: 2,
      perfectCount: 1,
      earlyWithinCount: 0,
      outOfToleranceCount: 0,
      missCount: 1,
      accuracyPercent: 50,
      averageDeltaMs: 10,
    });

    // Após reset parcial, advanceTime deve voltar a marcar snare (500ms) e kick 2 (1000ms) como miss
    const missedAgain = evaluator.advanceTime(1300);
    expect(missedAgain).toHaveLength(2);
    expect(evaluator.getSummary()).toMatchObject({
      evaluatedCount: 4,
      perfectCount: 1,
      missCount: 3,
      accuracyPercent: 25,
      averageDeltaMs: 10,
    });

    // Reset total zera tudo
    evaluator.reset();
    expect(evaluator.getSummary()).toMatchObject({
      totalNotes: 4,
      evaluatedCount: 0,
      perfectCount: 0,
      earlyWithinCount: 0,
      lateWithinCount: 0,
      outOfToleranceCount: 0,
      missCount: 0,
      extraHitCount: 0,
      accuracyPercent: 0,
      averageDeltaMs: null,
    });
  });
});
