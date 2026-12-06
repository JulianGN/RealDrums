import {
  ExportedDrumProfileSchema,
  UserSettingsSchema,
  createDefaultUserSettings,
  parseUserSettingsOrDefault,
  type UserSettings,
} from '../../domain/settings/userSettings.ts';

export const SETTINGS_STORAGE_KEY = 'realdrums:settings:v1';

export interface KeyValueStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getBrowserLocalStorage(): KeyValueStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

/** Persiste e valida configurações de pads, calibração e treino em localStorage. */
export class SettingsRepository {
  private readonly storage: KeyValueStorageLike | null;

  constructor(storage?: KeyValueStorageLike | null) {
    this.storage = storage === undefined ? getBrowserLocalStorage() : storage;
  }

  /** Carrega preferências salvas ou restaura o padrão caso haja dados corrompidos. */
  load(): { readonly settings: UserSettings; readonly recovered: boolean } {
    if (!this.storage) {
      return { settings: createDefaultUserSettings(), recovered: false };
    }

    let rawText: string | null = null;
    try {
      rawText = this.storage.getItem(SETTINGS_STORAGE_KEY);
    } catch {
      return { settings: createDefaultUserSettings(), recovered: false };
    }

    if (rawText === null || rawText.trim() === '') {
      return { settings: createDefaultUserSettings(), recovered: false };
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      const defaults = createDefaultUserSettings();
      this.save(defaults);
      return { settings: defaults, recovered: true };
    }

    const result = parseUserSettingsOrDefault(parsedJson);
    if (result.recoveredFromInvalidData) {
      this.save(result.settings);
    }

    return {
      settings: result.settings,
      recovered: result.recoveredFromInvalidData,
    };
  }

  /** Valida com Zod e salva as preferências no armazenamento local. */
  save(settings: UserSettings): void {
    const validated = UserSettingsSchema.parse(settings);
    if (!this.storage) {
      return;
    }

    try {
      this.storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(validated));
    } catch {
      // Ignora erro de cota ou modo privado sem quebrar a sessão
    }
  }

  /** Remove o estado salvo e retorna uma nova cópia das configurações padrão. */
  reset(): UserSettings {
    if (this.storage) {
      try {
        this.storage.removeItem(SETTINGS_STORAGE_KEY);
      } catch {
        // Ignora erro de armazenamento
      }
    }
    return createDefaultUserSettings();
  }

  /** Serializa o perfil completo para exportação em arquivo JSON. */
  exportProfileJson(settings: UserSettings): string {
    const validated = UserSettingsSchema.parse(settings);
    const payload = ExportedDrumProfileSchema.parse({
      app: 'RealDrums',
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: validated,
    });
    return JSON.stringify(payload, null, 2);
  }

  /** Faz parsing e validação estrita de um arquivo JSON de perfil importado. */
  importProfileJson(
    jsonText: string,
  ):
    | { readonly ok: true; readonly settings: UserSettings }
    | { readonly ok: false; readonly error: string } {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(jsonText);
    } catch {
      return {
        ok: false,
        error: 'Arquivo JSON inválido. Verifique a formatação do perfil selecionado.',
      };
    }

    const envelopeResult = ExportedDrumProfileSchema.safeParse(parsedJson);
    if (envelopeResult.success) {
      return {
        ok: true,
        settings: envelopeResult.data.settings,
      };
    }

    const directResult = UserSettingsSchema.safeParse(parsedJson);
    if (directResult.success) {
      return {
        ok: true,
        settings: directResult.data,
      };
    }

    return {
      ok: false,
      error: 'O arquivo JSON não corresponde a um perfil válido do RealDrums.',
    };
  }
}
