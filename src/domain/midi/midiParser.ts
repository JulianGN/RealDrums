export type ParsedMidiMessage =
  | {
      readonly type: 'note_on';
      readonly channel: number;
      readonly note: number;
      readonly velocity: number;
    }
  | {
      readonly type: 'note_off';
      readonly channel: number;
      readonly note: number;
      readonly velocity: number;
    }
  | {
      readonly type: 'control_change';
      readonly channel: number;
      readonly controller: number;
      readonly value: number;
    }
  | {
      readonly type: 'other';
      readonly status: number;
    };

/** Decodifica mensagens MIDI brutas em eventos tipados de nota e controle. */
export function parseMidiMessage(data: Uint8Array | readonly number[]): ParsedMidiMessage | null {
  if (data.length === 0) {
    return null;
  }

  const status = data[0];
  if (status === undefined) {
    return null;
  }

  const command = status & 0xf0;
  const channel = status & 0x0f;

  if (command === 0x90) {
    const rawNote = data[1];
    const rawVelocity = data[2];
    if (rawNote === undefined || rawVelocity === undefined) {
      return null;
    }

    const note = rawNote & 0x7f;
    const velocity = rawVelocity & 0x7f;

    if (velocity === 0) {
      return { type: 'note_off', channel, note, velocity: 0 };
    }

    return { type: 'note_on', channel, note, velocity };
  }

  if (command === 0x80) {
    const rawNote = data[1];
    const rawVelocity = data[2];
    if (rawNote === undefined || rawVelocity === undefined) {
      return null;
    }

    return {
      type: 'note_off',
      channel,
      note: rawNote & 0x7f,
      velocity: rawVelocity & 0x7f,
    };
  }

  if (command === 0xb0) {
    const rawController = data[1];
    const rawValue = data[2];
    if (rawController === undefined || rawValue === undefined) {
      return null;
    }

    return {
      type: 'control_change',
      channel,
      controller: rawController & 0x7f,
      value: rawValue & 0x7f,
    };
  }

  return { type: 'other', status };
}
