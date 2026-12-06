import { z } from 'zod';
import type { ScoreTimeline } from '../score/scoreTimeline.ts';

export const RewindModeSchema = z.enum(['measure', 'passage']);
export type RewindMode = z.infer<typeof RewindModeSchema>;

export const PassageStrategySchema = z.enum(['lookback', 'loop_ab']);
export type PassageStrategy = z.infer<typeof PassageStrategySchema>;

export const MaxRepeatsActionSchema = z.enum(['pause', 'continue']);
export type MaxRepeatsAction = z.infer<typeof MaxRepeatsActionSchema>;

export const RewindErrorReasonSchema = z.enum(['out_of_tolerance', 'miss']);
export type RewindErrorReason = z.infer<typeof RewindErrorReasonSchema>;

export const RewindPolicyConfigSchema = z
  .object({
    enabled: z.boolean(),
    mode: RewindModeSchema,
    passageStrategy: PassageStrategySchema,
    lookbackMeasures: z.number().int().min(1).max(16),
    loopStartMeasureIndex: z.number().int().min(0),
    loopEndMeasureIndex: z.number().int().min(0),
    triggerOnOutOfTolerance: z.boolean(),
    triggerOnMiss: z.boolean(),
    earlyMeasureGraceMs: z.number().finite().min(0).max(2000),
    cooldownMs: z.number().finite().min(0).max(5000),
    allowedErrorsPerMeasure: z.number().int().min(0).max(20),
    maxConsecutiveRepeats: z.number().int().min(0).max(20),
    onMaxRepeatsAction: MaxRepeatsActionSchema,
    countInBars: z.number().int().min(0).max(4),
  })
  .superRefine((config, ctx) => {
    if (config.loopEndMeasureIndex < config.loopStartMeasureIndex) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['loopEndMeasureIndex'],
        message: 'O compasso final do trecho A/B não pode ser anterior ao inicial.',
      });
    }
  });

export type RewindPolicyConfig = z.infer<typeof RewindPolicyConfigSchema>;

export const DEFAULT_REWIND_POLICY_CONFIG: RewindPolicyConfig = {
  enabled: false,
  mode: 'measure',
  passageStrategy: 'lookback',
  lookbackMeasures: 2,
  loopStartMeasureIndex: 0,
  loopEndMeasureIndex: 0,
  triggerOnOutOfTolerance: true,
  triggerOnMiss: true,
  earlyMeasureGraceMs: 350,
  cooldownMs: 600,
  allowedErrorsPerMeasure: 1,
  maxConsecutiveRepeats: 3,
  onMaxRepeatsAction: 'pause',
  countInBars: 1,
};

export type RewindDecision =
  | {
      readonly action: 'none';
      readonly reason: 'disabled' | 'trigger_disabled' | 'cooldown' | 'empty_score';
    }
  | {
      readonly action: 'none';
      readonly reason: 'within_measure_error_budget';
      readonly measureIndex: number;
      readonly errorsInMeasure: number;
      readonly allowedErrorsPerMeasure: number;
    }
  | {
      readonly action: 'rewind';
      readonly targetMeasureIndex: number;
      readonly targetScoreTimeMs: number;
      readonly countInBars: number;
      readonly repeatNumber: number;
      readonly maxRepeats: number;
      readonly errorReason: RewindErrorReason;
    }
  | {
      readonly action: 'pause_max_repeats';
      readonly targetMeasureIndex: number;
      readonly repeatCount: number;
      readonly errorReason: RewindErrorReason;
    }
  | {
      readonly action: 'skip_max_repeats';
      readonly targetMeasureIndex: number;
      readonly repeatCount: number;
      readonly errorReason: RewindErrorReason;
    };

export interface EvaluateRewindErrorParams {
  readonly timeline: ScoreTimeline;
  readonly errorMeasureIndex: number;
  readonly errorScoreTimeMs: number;
  readonly nowRealMs: number;
  readonly reason: RewindErrorReason;
}

/**
 * Máquina de estados que decide quando e para qual ponto retornar automaticamente
 * após um erro rítmico, com proteção contra travamentos (cooldown e limite de repetições).
 */
export class RewindPolicy {
  private config: RewindPolicyConfig;
  private lastRewindRealMs: number | null = null;
  private lastTargetMeasureIndex: number | null = null;
  private lastErrorMeasureIndex: number | null = null;
  private consecutiveRepeats = 0;
  private readonly errorsByMeasure = new Map<number, number>();

  constructor(config?: Partial<RewindPolicyConfig>) {
    this.config = RewindPolicyConfigSchema.parse({
      ...DEFAULT_REWIND_POLICY_CONFIG,
      ...config,
    });
  }

  /** Retorna a configuração atual da política de retorno automático. */
  getConfig(): RewindPolicyConfig {
    return this.config;
  }

  /** Atualiza e valida parcialmente a configuração da política. */
  updateConfig(partial: Partial<RewindPolicyConfig>): RewindPolicyConfig {
    this.config = RewindPolicyConfigSchema.parse({
      ...this.config,
      ...partial,
    });
    return this.config;
  }

  /** Retorna o número atual de repetições consecutivas no trecho atual. */
  getConsecutiveRepeats(): number {
    return this.consecutiveRepeats;
  }

  /** Zera todo o histórico de cooldown, erros por compasso e repetições consecutivas. */
  reset(): void {
    this.lastRewindRealMs = null;
    this.lastTargetMeasureIndex = null;
    this.lastErrorMeasureIndex = null;
    this.consecutiveRepeats = 0;
    this.errorsByMeasure.clear();
  }

  /** Limpa erros de compassos já superados e zera repetições ao avançar além do último erro. */
  notifyProgress(currentMeasureIndex: number): void {
    for (const measureIndex of this.errorsByMeasure.keys()) {
      if (measureIndex < currentMeasureIndex) {
        this.errorsByMeasure.delete(measureIndex);
      }
    }

    if (this.lastErrorMeasureIndex !== null && currentMeasureIndex > this.lastErrorMeasureIndex) {
      this.consecutiveRepeats = 0;
      this.lastTargetMeasureIndex = null;
      this.lastErrorMeasureIndex = null;
    }
  }

  /** Avalia se um erro ocorrido deve disparar retorno automático, pausa ou ser ignorado. */
  evaluateError(params: EvaluateRewindErrorParams): RewindDecision {
    if (!this.config.enabled) {
      return { action: 'none', reason: 'disabled' };
    }

    if (params.reason === 'miss' && !this.config.triggerOnMiss) {
      return { action: 'none', reason: 'trigger_disabled' };
    }

    if (params.reason === 'out_of_tolerance' && !this.config.triggerOnOutOfTolerance) {
      return { action: 'none', reason: 'trigger_disabled' };
    }

    const totalMeasures = params.timeline.measures.length;
    if (totalMeasures === 0) {
      return { action: 'none', reason: 'empty_score' };
    }

    if (
      this.lastRewindRealMs !== null &&
      params.nowRealMs - this.lastRewindRealMs < this.config.cooldownMs
    ) {
      return { action: 'none', reason: 'cooldown' };
    }

    const maxMeasureIndex = totalMeasures - 1;
    const clampedErrorMeasureIndex = Math.min(
      maxMeasureIndex,
      Math.max(0, params.errorMeasureIndex),
    );

    const errorsInMeasure = (this.errorsByMeasure.get(clampedErrorMeasureIndex) ?? 0) + 1;
    this.errorsByMeasure.set(clampedErrorMeasureIndex, errorsInMeasure);

    if (errorsInMeasure <= this.config.allowedErrorsPerMeasure) {
      return {
        action: 'none',
        reason: 'within_measure_error_budget',
        measureIndex: clampedErrorMeasureIndex,
        errorsInMeasure,
        allowedErrorsPerMeasure: this.config.allowedErrorsPerMeasure,
      };
    }

    const targetMeasureIndex = this.resolveTargetMeasureIndex(
      params.timeline,
      clampedErrorMeasureIndex,
      params.errorScoreTimeMs,
      maxMeasureIndex,
    );

    const nextRepeats =
      targetMeasureIndex === this.lastTargetMeasureIndex ? this.consecutiveRepeats + 1 : 1;

    if (this.config.maxConsecutiveRepeats > 0 && nextRepeats > this.config.maxConsecutiveRepeats) {
      const completedRepeats = this.consecutiveRepeats;
      this.lastRewindRealMs = params.nowRealMs;
      this.consecutiveRepeats = 0;
      this.lastTargetMeasureIndex = null;
      this.lastErrorMeasureIndex = null;
      this.errorsByMeasure.delete(clampedErrorMeasureIndex);

      if (this.config.onMaxRepeatsAction === 'pause') {
        return {
          action: 'pause_max_repeats',
          targetMeasureIndex,
          repeatCount: completedRepeats,
          errorReason: params.reason,
        };
      }

      return {
        action: 'skip_max_repeats',
        targetMeasureIndex,
        repeatCount: completedRepeats,
        errorReason: params.reason,
      };
    }

    const targetMeasure = params.timeline.getMeasure(targetMeasureIndex);
    if (!targetMeasure) {
      return { action: 'none', reason: 'empty_score' };
    }

    for (const measureIndex of this.errorsByMeasure.keys()) {
      if (measureIndex >= targetMeasureIndex) {
        this.errorsByMeasure.delete(measureIndex);
      }
    }

    this.lastRewindRealMs = params.nowRealMs;
    this.lastTargetMeasureIndex = targetMeasureIndex;
    this.lastErrorMeasureIndex = clampedErrorMeasureIndex;
    this.consecutiveRepeats = nextRepeats;

    return {
      action: 'rewind',
      targetMeasureIndex,
      targetScoreTimeMs: targetMeasure.startTimeMs,
      countInBars: this.config.countInBars,
      repeatNumber: nextRepeats,
      maxRepeats: this.config.maxConsecutiveRepeats,
      errorReason: params.reason,
    };
  }

  private resolveTargetMeasureIndex(
    timeline: ScoreTimeline,
    errorMeasureIndex: number,
    errorScoreTimeMs: number,
    maxMeasureIndex: number,
  ): number {
    if (this.config.mode === 'measure') {
      const measure = timeline.getMeasure(errorMeasureIndex);
      if (measure && errorMeasureIndex > 0) {
        const elapsedInMeasureMs = Math.max(0, errorScoreTimeMs - measure.startTimeMs);
        const graceLimitMs = Math.min(this.config.earlyMeasureGraceMs, measure.durationMs * 0.25);
        if (elapsedInMeasureMs <= graceLimitMs) {
          return errorMeasureIndex - 1;
        }
      }
      return errorMeasureIndex;
    }

    if (this.config.passageStrategy === 'loop_ab') {
      return Math.min(maxMeasureIndex, Math.max(0, this.config.loopStartMeasureIndex));
    }

    return Math.max(0, errorMeasureIndex - this.config.lookbackMeasures);
  }
}
