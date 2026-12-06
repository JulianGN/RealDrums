import { describe, expect, it } from 'vitest';
import { parseMidiMessage } from './midiParser.ts';

describe('parseMidiMessage', () => {
  it('interpreta Note On com velocity positiva e extrai canal', () => {
    const result = parseMidiMessage(new Uint8Array([0x99, 36, 112]));
    expect(result).toEqual({
      type: 'note_on',
      channel: 9,
      note: 36,
      velocity: 112,
    });
  });

  it('converte Note On com velocity 0 para note_off', () => {
    const result = parseMidiMessage(new Uint8Array([0x90, 38, 0]));
    expect(result).toEqual({
      type: 'note_off',
      channel: 0,
      note: 38,
      velocity: 0,
    });
  });

  it('interpreta Note Off padrão (0x80)', () => {
    const result = parseMidiMessage([0x89, 42, 64]);
    expect(result).toEqual({
      type: 'note_off',
      channel: 9,
      note: 42,
      velocity: 64,
    });
  });

  it('interpreta Control Change (CC4 do pedal de chimbal)', () => {
    const result = parseMidiMessage([0xb9, 4, 127]);
    expect(result).toEqual({
      type: 'control_change',
      channel: 9,
      controller: 4,
      value: 127,
    });
  });

  it('retorna null para mensagens vazias ou incompletas', () => {
    expect(parseMidiMessage([])).toBeNull();
    expect(parseMidiMessage([0x90, 36])).toBeNull();
    expect(parseMidiMessage([0xb0, 4])).toBeNull();
  });

  it('retorna tipo other para mensagens não tratadas como clock ou program change', () => {
    expect(parseMidiMessage([0xf8])).toEqual({
      type: 'other',
      status: 0xf8,
    });
  });
});
