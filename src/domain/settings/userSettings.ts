import { z } from 'zod';
import { DEFAULT_GM_PAD_MAP, PadMappingConfigSchema } from '../drum/padMapping.ts';
import { ScoreMappingModeSchema } from '../score/scorePercussionMapper.ts';
import { DEFAULT_REWIND_POLICY_CONFIG, RewindPolicyConfigSchema } from '../timing/rewindPolicy.ts';
import {
  DEFAULT_PERFECT_WINDOW_MS,
  DEFAULT_TOLERANCE_WINDOW_MS,
} from '../timing/timingEvaluator.ts';

export const ScoreLayoutModeSchema = z.enum(['page', 'horizontal']);
export type PersistedScoreLayoutMode = z.infer<typeof ScoreLayoutModeSchema>;

export const UserSettingsSchema = z
  .object({
    version: z.literal(1),
    padMapping: PadMappingConfigSchema,
    retriggerWindowMs: z.number().int().min(0).max(80),
    offsetMs: z.number().int().min(-250).max(250),
    perfectWindowMs: z.number().int().min(10).max(120),
    toleranceWindowMs: z.number().int().min(20).max(150),
    countInBars: z.number().int().min(0).max(4),
    metronomeMuted: z.boolean(),
    metronomeVolume: z.number().finite().min(0).max(1),
    scoreLayoutMode: ScoreLayoutModeSchema,
    scoreMappingMode: ScoreMappingModeSchema,
    backingTrackEnabled: z.boolean().default(true),
    backingTrackVolume: z.number().finite().min(0).max(1).default(0.75),
    backingTrackOffsetMs: z.number().int().min(-200).max(200).default(0),
    rewind: RewindPolicyConfigSchema,
  })
  .superRefine((settings, ctx) => {
    if (settings.perfectWindowMs > settings.toleranceWindowMs) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['perfectWindowMs'],
        message: 'A faixa perfeita não pode ultrapassar a tolerância aceita.',
      });
    }
  });

export type UserSettings = z.infer<typeof UserSettingsSchema>;

export const ExportedDrumProfileSchema = z.object({
  app: z.literal('RealDrums'),
  version: z.literal(1),
  exportedAt: z.string().min(1),
  settings: UserSettingsSchema,
});

export type ExportedDrumProfile = z.infer<typeof ExportedDrumProfileSchema>;

/** Gera as preferências padrão completas para primeira execução ou restauração. */
export function createDefaultUserSettings(): UserSettings {
  return {
    version: 1,
    padMapping: DEFAULT_GM_PAD_MAP.toConfig(),
    retriggerWindowMs: 25,
    offsetMs: 0,
    perfectWindowMs: DEFAULT_PERFECT_WINDOW_MS,
    toleranceWindowMs: DEFAULT_TOLERANCE_WINDOW_MS,
    countInBars: 1,
    metronomeMuted: false,
    metronomeVolume: 0.7,
    scoreLayoutMode: 'page',
    scoreMappingMode: 'grouped',
    backingTrackEnabled: true,
    backingTrackVolume: 0.75,
    backingTrackOffsetMs: 0,
    rewind: { ...DEFAULT_REWIND_POLICY_CONFIG },
  };
}

/** Valida um objeto desconhecido como UserSettings, aplicando fallback seguro se inválido. */
export function parseUserSettingsOrDefault(raw: unknown): {
  readonly settings: UserSettings;
  readonly recoveredFromInvalidData: boolean;
} {
  if (raw === null || raw === undefined) {
    return {
      settings: createDefaultUserSettings(),
      recoveredFromInvalidData: false,
    };
  }

  const parsed = UserSettingsSchema.safeParse(raw);
  if (parsed.success) {
    return {
      settings: parsed.data,
      recoveredFromInvalidData: false,
    };
  }

  return {
    settings: createDefaultUserSettings(),
    recoveredFromInvalidData: true,
  };
}
