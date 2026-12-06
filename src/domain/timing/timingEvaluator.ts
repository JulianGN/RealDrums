import { z } from 'zod';
import type { DrumHit } from '../drum/drumHit.ts';
import type { ExpectedDrumNote, ScoreTimeline } from '../score/scoreTimeline.ts';

export const DEFAULT_PERFECT_WINDOW_MS = 35;
export const DEFAULT_TOLERANCE_WINDOW_MS = 80;
export const DEFAULT_CAPTURE_WINDOW_MS = 150;

export const TimingToleranceConfigSchema = z
  .object({
    perfectWindowMs: z.number().finite().positive(),
    toleranceWindowMs: z.number().finite().positive(),
    captureWindowMs: z.number().finite().positive(),
  })
  .superRefine((config, ctx) => {
    if (config.perfectWindowMs > config.toleranceWindowMs) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['perfectWindowMs'],
        message: 'A janela perfeita não pode ser maior que a tolerância.',
      });
    }
    if (config.toleranceWindowMs > config.captureWindowMs) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['toleranceWindowMs'],
        message: 'A tolerância não pode ser maior que a janela de captura.',
      });
    }
  });

export type TimingToleranceConfig = z.infer<typeof TimingToleranceConfigSchema>;

export type NoteEvaluationStatus = 'pending' | 'perfect' | 'early' | 'late' | 'miss';

export interface NoteEvaluation {
  readonly noteId: string;
  readonly status: NoteEvaluationStatus;
  readonly deltaMs: number | null;
  readonly withinTolerance: boolean;
  readonly hitId: string | null;
  readonly evaluatedAtScoreMs: number | null;
}

export type HitEvaluationResult =
  | {
      readonly kind: 'matched';
      readonly note: ExpectedDrumNote;
      readonly evaluation: NoteEvaluation;
    }
  | {
      readonly kind: 'extra';
      readonly hit: DrumHit;
      readonly scoreTimeMs: number;
    };

export interface TimingSessionSummary {
  readonly totalNotes: number;
  readonly evaluatedCount: number;
  readonly perfectCount: number;
  readonly earlyWithinCount: number;
  readonly lateWithinCount: number;
  readonly outOfToleranceCount: number;
  readonly missCount: number;
  readonly extraHitCount: number;
  readonly accuracyPercent: number;
  readonly averageDeltaMs: number | null;
  readonly lastHitDeltaMs: number | null;
  readonly lastHitStatus: NoteEvaluationStatus | 'extra' | null;
}

function createPendingEvaluation(noteId: string): NoteEvaluation {
  return {
    noteId,
    status: 'pending',
    deltaMs: null,
    withinTolerance: false,
    hitId: null,
    evaluatedAtScoreMs: null,
  };
}

/** Avalia golpes reais em comparação 1-para-1 com as notas esperadas da ScoreTimeline. */
export class TimingEvaluator {
  private readonly timeline: ScoreTimeline;
  private config: TimingToleranceConfig;
  private readonly evaluations = new Map<string, NoteEvaluation>();

  private extraHitCount = 0;
  private lastHitDeltaMs: number | null = null;
  private lastHitStatus: NoteEvaluationStatus | 'extra' | null = null;

  constructor(timeline: ScoreTimeline, config?: Partial<TimingToleranceConfig>) {
    this.timeline = timeline;
    this.config = TimingToleranceConfigSchema.parse({
      perfectWindowMs: config?.perfectWindowMs ?? DEFAULT_PERFECT_WINDOW_MS,
      toleranceWindowMs: config?.toleranceWindowMs ?? DEFAULT_TOLERANCE_WINDOW_MS,
      captureWindowMs: config?.captureWindowMs ?? DEFAULT_CAPTURE_WINDOW_MS,
    });

    this.reset();
  }

  /** Retorna a configuração de tolerâncias vigente. */
  getToleranceConfig(): TimingToleranceConfig {
    return this.config;
  }

  /** Atualiza as janelas de tolerância com validação Zod. */
  setToleranceConfig(config: TimingToleranceConfig): void {
    this.config = TimingToleranceConfigSchema.parse(config);
  }

  /** Reinicia todas as notas para `pending` e limpa os contadores da sessão. */
  reset(): void {
    this.evaluations.clear();
    for (const note of this.timeline.notes) {
      this.evaluations.set(note.id, createPendingEvaluation(note.id));
    }
    this.extraHitCount = 0;
    this.lastHitDeltaMs = null;
    this.lastHitStatus = null;
  }

  /** Reseta para `pending` todas as notas a partir de um instante da partitura. */
  resetFromScoreTime(startScoreTimeMs: number): void {
    if (!Number.isFinite(startScoreTimeMs) || startScoreTimeMs < 0) {
      throw new RangeError(`Instante inválido para reset parcial: ${startScoreTimeMs}`);
    }

    for (const note of this.timeline.notes) {
      if (note.targetTimeMs >= startScoreTimeMs) {
        this.evaluations.set(note.id, createPendingEvaluation(note.id));
      }
    }
    this.lastHitDeltaMs = null;
    this.lastHitStatus = null;
  }

  /** Avalia um golpe recebido na peça correspondente dentro da janela de captura. */
  evaluateHit(hit: DrumHit, hitScoreTimeMs: number, playbackRate = 1): HitEvaluationResult {
    if (!Number.isFinite(hitScoreTimeMs)) {
      throw new RangeError(`Tempo do golpe inválido: ${hitScoreTimeMs}`);
    }
    if (!Number.isFinite(playbackRate) || playbackRate <= 0) {
      throw new RangeError(`Velocidade inválida na avaliação: ${playbackRate}`);
    }

    let bestNote: ExpectedDrumNote | null = null;
    let bestDeltaRealMs = 0;
    let bestAbsDelta = Number.POSITIVE_INFINITY;

    for (const note of this.timeline.notes) {
      if (note.piece !== hit.piece) {
        continue;
      }

      const existing = this.evaluations.get(note.id);
      if (!existing || existing.status !== 'pending') {
        continue;
      }

      const deltaRealMs = (hitScoreTimeMs - note.targetTimeMs) / playbackRate;
      const absDelta = Math.abs(deltaRealMs);

      if (absDelta <= this.config.captureWindowMs && absDelta < bestAbsDelta) {
        bestAbsDelta = absDelta;
        bestDeltaRealMs = deltaRealMs;
        bestNote = note;
      }
    }

    if (!bestNote) {
      this.extraHitCount += 1;
      this.lastHitDeltaMs = null;
      this.lastHitStatus = 'extra';
      return {
        kind: 'extra',
        hit,
        scoreTimeMs: hitScoreTimeMs,
      };
    }

    const roundedDeltaMs = Number(bestDeltaRealMs.toFixed(1));
    let status: NoteEvaluationStatus;
    let withinTolerance: boolean;

    if (bestAbsDelta <= this.config.perfectWindowMs) {
      status = 'perfect';
      withinTolerance = true;
    } else if (bestAbsDelta <= this.config.toleranceWindowMs) {
      status = bestDeltaRealMs < 0 ? 'early' : 'late';
      withinTolerance = true;
    } else {
      status = bestDeltaRealMs < 0 ? 'early' : 'late';
      withinTolerance = false;
    }

    const evaluation: NoteEvaluation = {
      noteId: bestNote.id,
      status,
      deltaMs: roundedDeltaMs,
      withinTolerance,
      hitId: hit.id,
      evaluatedAtScoreMs: hitScoreTimeMs,
    };

    this.evaluations.set(bestNote.id, evaluation);
    this.lastHitDeltaMs = roundedDeltaMs;
    this.lastHitStatus = status;

    return {
      kind: 'matched',
      note: bestNote,
      evaluation,
    };
  }

  /** Marca como `miss` todas as notas pendentes cuja janela de captura já expirou. */
  advanceTime(currentScoreTimeMs: number, playbackRate = 1): NoteEvaluation[] {
    if (!Number.isFinite(currentScoreTimeMs)) {
      throw new RangeError(`Tempo atual inválido: ${currentScoreTimeMs}`);
    }
    if (!Number.isFinite(playbackRate) || playbackRate <= 0) {
      throw new RangeError(`Velocidade inválida ao avançar tempo: ${playbackRate}`);
    }

    const newlyMissed: NoteEvaluation[] = [];

    for (const note of this.timeline.notes) {
      const existing = this.evaluations.get(note.id);
      if (!existing || existing.status !== 'pending') {
        continue;
      }

      const elapsedRealMs = (currentScoreTimeMs - note.targetTimeMs) / playbackRate;
      if (elapsedRealMs > this.config.captureWindowMs) {
        const missedEvaluation: NoteEvaluation = {
          noteId: note.id,
          status: 'miss',
          deltaMs: null,
          withinTolerance: false,
          hitId: null,
          evaluatedAtScoreMs: currentScoreTimeMs,
        };
        this.evaluations.set(note.id, missedEvaluation);
        newlyMissed.push(missedEvaluation);
      }
    }

    return newlyMissed;
  }

  /** Retorna a avaliação atual de uma nota específica pelo id. */
  getEvaluation(noteId: string): NoteEvaluation {
    return this.evaluations.get(noteId) ?? createPendingEvaluation(noteId);
  }

  /** Retorna um mapa somente leitura com todas as avaliações atuais. */
  getAllEvaluations(): ReadonlyMap<string, NoteEvaluation> {
    return this.evaluations;
  }

  /** Calcula os indicadores agregados da sessão atual de leitura. */
  getSummary(): TimingSessionSummary {
    let evaluatedCount = 0;
    let perfectCount = 0;
    let earlyWithinCount = 0;
    let lateWithinCount = 0;
    let outOfToleranceCount = 0;
    let missCount = 0;
    let withinCount = 0;
    let deltaSum = 0;
    let deltaCount = 0;

    for (const evaluation of this.evaluations.values()) {
      if (evaluation.status === 'pending') {
        continue;
      }

      evaluatedCount += 1;

      if (evaluation.status === 'miss') {
        missCount += 1;
        continue;
      }

      if (evaluation.deltaMs !== null) {
        deltaSum += evaluation.deltaMs;
        deltaCount += 1;
      }

      if (evaluation.withinTolerance) {
        withinCount += 1;
      } else {
        outOfToleranceCount += 1;
      }

      if (evaluation.status === 'perfect') {
        perfectCount += 1;
      } else if (evaluation.status === 'early' && evaluation.withinTolerance) {
        earlyWithinCount += 1;
      } else if (evaluation.status === 'late' && evaluation.withinTolerance) {
        lateWithinCount += 1;
      }
    }

    const accuracyPercent =
      evaluatedCount > 0 ? Number(((withinCount / evaluatedCount) * 100).toFixed(1)) : 0;
    const averageDeltaMs = deltaCount > 0 ? Number((deltaSum / deltaCount).toFixed(1)) : null;

    return {
      totalNotes: this.timeline.notes.length,
      evaluatedCount,
      perfectCount,
      earlyWithinCount,
      lateWithinCount,
      outOfToleranceCount,
      missCount,
      extraHitCount: this.extraHitCount,
      accuracyPercent,
      averageDeltaMs,
      lastHitDeltaMs: this.lastHitDeltaMs,
      lastHitStatus: this.lastHitStatus,
    };
  }
}
