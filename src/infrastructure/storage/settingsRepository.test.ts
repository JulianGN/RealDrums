import { describe, expect, it } from 'vitest';
import { createDefaultUserSettings } from '../../domain/settings/userSettings.ts';
import {
  SETTINGS_STORAGE_KEY,
  SettingsRepository,
  type KeyValueStorageLike,
} from './settingsRepository.ts';

function createMemoryStorage(): KeyValueStorageLike & { readonly map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

describe('SettingsRepository', () => {
  it('salva e recarrega preferências válidas preservando mapeamentos customizados', () => {
    const storage = createMemoryStorage();
    const repo = new SettingsRepository(storage);

    const custom = createDefaultUserSettings();
    const updated = {
      ...custom,
      offsetMs: -18,
      retriggerWindowMs: 35,
      padMapping: {
        ...custom.padMapping,
        name: 'Alesis Nitro Mesh',
        noteToPiece: {
          ...custom.padMapping.noteToPiece,
          '60': 'snare_rim' as const,
        },
      },
    };

    repo.save(updated);

    const reloaded = repo.load();
    expect(reloaded.recovered).toBe(false);
    expect(reloaded.settings.offsetMs).toBe(-18);
    expect(reloaded.settings.retriggerWindowMs).toBe(35);
    expect(reloaded.settings.padMapping.name).toBe('Alesis Nitro Mesh');
    expect(reloaded.settings.padMapping.noteToPiece['60']).toBe('snare_rim');
  });

  it('recupera automaticamente quando localStorage contém JSON quebrado ou inválido', () => {
    const storage = createMemoryStorage();
    storage.setItem(SETTINGS_STORAGE_KEY, '{json-quebrado');

    const repo = new SettingsRepository(storage);
    const loaded = repo.load();

    expect(loaded.recovered).toBe(true);
    expect(loaded.settings).toEqual(createDefaultUserSettings());
  });

  it('exporta e importa perfis JSON validando contra o schema Zod', () => {
    const storage = createMemoryStorage();
    const repo = new SettingsRepository(storage);

    const custom = {
      ...createDefaultUserSettings(),
      countInBars: 2,
      offsetMs: 14,
    };

    const json = repo.exportProfileJson(custom);
    const imported = repo.importProfileJson(json);

    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.settings.countInBars).toBe(2);
      expect(imported.settings.offsetMs).toBe(14);
    }

    const invalidJson = repo.importProfileJson('{"app": "Outro", "version": 99}');
    expect(invalidJson.ok).toBe(false);
  });

  it('limpa o storage ao chamar reset()', () => {
    const storage = createMemoryStorage();
    const repo = new SettingsRepository(storage);

    repo.save({ ...createDefaultUserSettings(), offsetMs: 42 });
    expect(storage.map.has(SETTINGS_STORAGE_KEY)).toBe(true);

    const defaults = repo.reset();
    expect(storage.map.has(SETTINGS_STORAGE_KEY)).toBe(false);
    expect(defaults.offsetMs).toBe(0);
  });
});
