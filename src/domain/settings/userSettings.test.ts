import { describe, expect, it } from 'vitest';
import {
  UserSettingsSchema,
  createDefaultUserSettings,
  parseUserSettingsOrDefault,
} from './userSettings.ts';

describe('UserSettings', () => {
  it('cria configurações padrão válidas pelo schema Zod', () => {
    const defaults = createDefaultUserSettings();
    const parsed = UserSettingsSchema.parse(defaults);

    expect(parsed.version).toBe(1);
    expect(parsed.padMapping.name).toBe('General MIDI Padrão');
    expect(parsed.perfectWindowMs).toBeLessThanOrEqual(parsed.toleranceWindowMs);
  });

  it('rejeita perfectWindowMs maior que toleranceWindowMs', () => {
    const defaults = createDefaultUserSettings();
    const invalid = {
      ...defaults,
      perfectWindowMs: 100,
      toleranceWindowMs: 60,
    };

    expect(UserSettingsSchema.safeParse(invalid).success).toBe(false);
  });

  it('recupera com fallback seguro quando dados são inválidos, sem marcar null como erro', () => {
    const empty = parseUserSettingsOrDefault(null);
    expect(empty.recoveredFromInvalidData).toBe(false);
    expect(empty.settings.version).toBe(1);

    const corrupted = parseUserSettingsOrDefault({ version: 1, offsetMs: 9999 });
    expect(corrupted.recoveredFromInvalidData).toBe(true);
    expect(corrupted.settings).toEqual(createDefaultUserSettings());
  });

  it('preenche defaults de backing track para perfis antigos salvos', () => {
    const legacy: Record<string, unknown> = {
      ...createDefaultUserSettings(),
    };
    Reflect.deleteProperty(legacy, 'backingTrackEnabled');
    Reflect.deleteProperty(legacy, 'backingTrackVolume');
    Reflect.deleteProperty(legacy, 'backingTrackOffsetMs');

    const parsed = parseUserSettingsOrDefault(legacy);
    expect(parsed.recoveredFromInvalidData).toBe(false);
    expect(parsed.settings.backingTrackEnabled).toBe(true);
    expect(parsed.settings.backingTrackVolume).toBe(0.75);
    expect(parsed.settings.backingTrackOffsetMs).toBe(0);
  });
});
