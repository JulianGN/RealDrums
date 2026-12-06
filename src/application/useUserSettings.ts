import { useCallback, useEffect, useMemo, useState } from 'react';
import { DEFAULT_GM_PAD_MAP, PadMapping } from '../domain/drum/padMapping.ts';
import {
  UserSettingsSchema,
  createDefaultUserSettings,
  type UserSettings,
} from '../domain/settings/userSettings.ts';
import { SettingsRepository } from '../infrastructure/storage/settingsRepository.ts';

export interface UseUserSettingsResult {
  readonly settings: UserSettings;
  readonly padMapping: PadMapping;
  readonly recoveredNotice: boolean;
  readonly updateSettings: (
    updater: Partial<UserSettings> | ((prev: UserSettings) => UserSettings),
  ) => void;
  readonly updatePadMapping: (nextMapping: PadMapping) => void;
  readonly resetPadMappingToGm: () => void;
  readonly resetAllSettings: () => void;
  readonly exportProfileJson: () => string;
  readonly importProfileJson: (
    jsonText: string,
  ) => { readonly ok: true } | { readonly ok: false; readonly error: string };
  readonly dismissRecoveredNotice: () => void;
}

/** Gerencia preferências de treino, mapa de pads e persistência validada com Zod. */
export function useUserSettings(): UseUserSettingsResult {
  const [repo] = useState(() => new SettingsRepository());
  const [initialLoad] = useState(() => repo.load());
  const [settings, setSettings] = useState<UserSettings>(initialLoad.settings);
  const [recoveredNotice, setRecoveredNotice] = useState<boolean>(initialLoad.recovered);

  useEffect(() => {
    repo.save(settings);
  }, [repo, settings]);

  const padMapping = useMemo(() => PadMapping.create(settings.padMapping), [settings.padMapping]);

  const updateSettings = useCallback(
    (updater: Partial<UserSettings> | ((prev: UserSettings) => UserSettings)) => {
      setSettings((prev) => {
        const candidate = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
        const parsed = UserSettingsSchema.safeParse(candidate);
        return parsed.success ? parsed.data : prev;
      });
    },
    [],
  );

  const updatePadMapping = useCallback((nextMapping: PadMapping) => {
    setSettings((prev) => ({
      ...prev,
      padMapping: nextMapping.toConfig(),
    }));
  }, []);

  const resetPadMappingToGm = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      padMapping: DEFAULT_GM_PAD_MAP.toConfig(),
    }));
  }, []);

  const resetAllSettings = useCallback(() => {
    const defaults = repo.reset() ?? createDefaultUserSettings();
    setSettings(defaults);
    setRecoveredNotice(false);
  }, [repo]);

  const exportProfileJson = useCallback(() => {
    return repo.exportProfileJson(settings);
  }, [repo, settings]);

  const importProfileJson = useCallback(
    (jsonText: string): { readonly ok: true } | { readonly ok: false; readonly error: string } => {
      const result = repo.importProfileJson(jsonText);
      if (!result.ok) {
        return result;
      }
      setSettings(result.settings);
      setRecoveredNotice(false);
      return { ok: true };
    },
    [repo],
  );

  const dismissRecoveredNotice = useCallback(() => {
    setRecoveredNotice(false);
  }, []);

  return {
    settings,
    padMapping,
    recoveredNotice,
    updateSettings,
    updatePadMapping,
    resetPadMappingToGm,
    resetAllSettings,
    exportProfileJson,
    importProfileJson,
    dismissRecoveredNotice,
  };
}
