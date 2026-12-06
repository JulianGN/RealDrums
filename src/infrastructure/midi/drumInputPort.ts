import type { DrumHit, DrumHitSource } from '../../domain/drum/drumHit.ts';
import type { DrumPiece } from '../../domain/drum/drumPiece.ts';

export type MidiConnectionStatus =
  'idle' | 'connecting' | 'connected' | 'denied' | 'unsupported' | 'error';

export interface MidiDeviceInfo {
  readonly id: string;
  readonly name: string;
  readonly manufacturer: string;
  readonly state: 'connected' | 'disconnected';
}

export type DrumInputEvent =
  | {
      readonly kind: 'hit';
      readonly hit: DrumHit;
    }
  | {
      readonly kind: 'retrigger_filtered';
      readonly piece: DrumPiece;
      readonly midiNote: number;
      readonly velocity: number;
      readonly timestampMs: number;
      readonly source: DrumHitSource;
      readonly deviceName?: string;
    }
  | {
      readonly kind: 'unmapped_note';
      readonly midiNote: number;
      readonly channel: number;
      readonly velocity: number;
      readonly timestampMs: number;
      readonly deviceId?: string;
      readonly deviceName?: string;
    };

export type DrumInputListener = (event: DrumInputEvent) => void;

export interface MidiStateSnapshot {
  readonly status: MidiConnectionStatus;
  readonly devices: readonly MidiDeviceInfo[];
  readonly hiHatPedalCc4: number | null;
  readonly errorMessage: string | null;
}

export interface RawMidiNoteOnEvent {
  readonly midiNote: number;
  readonly channel: number;
  readonly velocity: number;
  readonly timestampMs: number;
  readonly deviceId: string;
  readonly deviceName: string;
}
