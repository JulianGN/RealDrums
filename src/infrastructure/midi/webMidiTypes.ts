export interface WebMidiMessageEvent {
  readonly data: Uint8Array | null;
  readonly timeStamp: number;
}

export interface WebMidiInputPort {
  readonly id: string;
  readonly name?: string | null;
  readonly manufacturer?: string | null;
  readonly state: 'connected' | 'disconnected';
  onmidimessage: ((event: WebMidiMessageEvent) => void) | null;
}

export interface WebMidiConnectionEvent {
  readonly port?: {
    readonly type?: string;
  } | null;
}

export interface WebMidiAccess {
  readonly inputs: {
    values(): IterableIterator<WebMidiInputPort>;
  };
  onstatechange: ((event: WebMidiConnectionEvent) => void) | null;
}

export interface WebMidiNavigator {
  requestMIDIAccess?: (options?: { sysex?: boolean }) => Promise<WebMidiAccess>;
}
