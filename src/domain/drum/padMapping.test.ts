import { describe, expect, it } from 'vitest';
import { DEFAULT_GM_PAD_MAP, PadMapping } from './padMapping.ts';

describe('PadMapping', () => {
  it('resolve peças padrão General MIDI sem CC4', () => {
    expect(DEFAULT_GM_PAD_MAP.resolvePiece(36)).toBe('kick');
    expect(DEFAULT_GM_PAD_MAP.resolvePiece(35)).toBe('kick');
    expect(DEFAULT_GM_PAD_MAP.resolvePiece(38)).toBe('snare');
    expect(DEFAULT_GM_PAD_MAP.resolvePiece(40)).toBe('snare');
    expect(DEFAULT_GM_PAD_MAP.resolvePiece(42)).toBe('hihat_closed');
    expect(DEFAULT_GM_PAD_MAP.resolvePiece(46)).toBe('hihat_open');
    expect(DEFAULT_GM_PAD_MAP.resolvePiece(49)).toBe('crash');
    expect(DEFAULT_GM_PAD_MAP.resolvePiece(51)).toBe('ride');
    expect(DEFAULT_GM_PAD_MAP.resolvePiece(53)).toBe('ride_bell');
  });

  it('aplica CC4 na zona de chimbal conforme limiar configurado', () => {
    expect(DEFAULT_GM_PAD_MAP.resolvePiece(46, 120)).toBe('hihat_closed');
    expect(DEFAULT_GM_PAD_MAP.resolvePiece(42, 10)).toBe('hihat_open');
    expect(DEFAULT_GM_PAD_MAP.resolvePiece(42, 64)).toBe('hihat_closed');
    expect(DEFAULT_GM_PAD_MAP.resolvePiece(42, 63)).toBe('hihat_open');
  });

  it('não aplica CC4 em notas fora da zona de chimbal', () => {
    expect(DEFAULT_GM_PAD_MAP.resolvePiece(38, 127)).toBe('snare');
    expect(DEFAULT_GM_PAD_MAP.resolvePiece(36, 0)).toBe('kick');
  });

  it('retorna null para notas não mapeadas ou fora da faixa MIDI', () => {
    expect(DEFAULT_GM_PAD_MAP.resolvePiece(99)).toBeNull();
    expect(DEFAULT_GM_PAD_MAP.resolvePiece(-1)).toBeNull();
    expect(DEFAULT_GM_PAD_MAP.resolvePiece(128)).toBeNull();
  });

  it('retorna notas ordenadas e nota primária preferida por peça', () => {
    expect(DEFAULT_GM_PAD_MAP.getNotesForPiece('kick')).toEqual([35, 36]);
    expect(DEFAULT_GM_PAD_MAP.getPrimaryMidiNote('kick')).toBe(36);
    expect(DEFAULT_GM_PAD_MAP.getPrimaryMidiNote('snare')).toBe(38);
  });

  it('valida chaves MIDI ao criar mapeamento customizado', () => {
    expect(() =>
      PadMapping.create({
        name: 'Inválido',
        noteToPiece: { '200': 'kick' },
        hiHatCcThreshold: 64,
        hiHatZoneNotes: [],
      }),
    ).toThrow();
  });
});
