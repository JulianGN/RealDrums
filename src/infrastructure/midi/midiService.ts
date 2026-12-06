import { DrumHit } from '../../domain/drum/drumHit.ts';
import type { PadMapping } from '../../domain/drum/padMapping.ts';
import type { RetriggerFilter } from '../../domain/drum/retriggerFilter.ts';
import { parseMidiMessage } from '../../domain/midi/midiParser.ts';
import type {
  DrumInputEvent,
  DrumInputListener,
  MidiDeviceInfo,
  MidiStateSnapshot,
  RawMidiNoteOnEvent,
} from './drumInputPort.ts';
import type {
  WebMidiAccess,
  WebMidiInputPort,
  WebMidiMessageEvent,
  WebMidiNavigator,
} from './webMidiTypes.ts';

const HI_HAT_PEDAL_CC = 4;

/** Gerencia acesso à Web MIDI API, hot-plug de dispositivos e emissão de golpes normalizados. */
export class MidiService {
  private padMapping: PadMapping;
  private readonly retriggerFilter: RetriggerFilter;
  private readonly eventListeners = new Set<DrumInputListener>();
  private readonly stateListeners = new Set<(state: MidiStateSnapshot) => void>();
  private readonly rawNoteOnListeners = new Set<(event: RawMidiNoteOnEvent) => void>();

  private midiAccess: WebMidiAccess | null = null;
  private selectedDeviceId = 'all';
  private hitSequence = 0;

  private state: MidiStateSnapshot = {
    status: 'idle',
    devices: [],
    hiHatPedalCc4: null,
    errorMessage: null,
  };

  constructor(padMapping: PadMapping, retriggerFilter: RetriggerFilter) {
    this.padMapping = padMapping;
    this.retriggerFilter = retriggerFilter;
  }

  /** Retorna o retrato atual da conexão MIDI, dispositivos e pedal de chimbal. */
  getState(): MidiStateSnapshot {
    return this.state;
  }

  /** Define o filtro por dispositivo específico ou `'all'` para escutar todas as entradas. */
  setSelectedDeviceId(deviceId: string): void {
    this.selectedDeviceId = deviceId;
  }

  /** Atualiza dinamicamente o mapa de pads usado para traduzir notas MIDI recebidas. */
  setPadMapping(padMapping: PadMapping): void {
    this.padMapping = padMapping;
  }

  /** Registra ouvinte para notas brutas `Note On` recebidas (usado no Modo Aprendizado). */
  onRawNoteOn(listener: (event: RawMidiNoteOnEvent) => void): () => void {
    this.rawNoteOnListeners.add(listener);
    return () => {
      this.rawNoteOnListeners.delete(listener);
    };
  }

  /** Registra um ouvinte para eventos de golpe, retrigger filtrado e notas não mapeadas. */
  onEvent(listener: DrumInputListener): () => void {
    this.eventListeners.add(listener);
    return () => {
      this.eventListeners.delete(listener);
    };
  }

  /** Registra um ouvinte para alterações de status, lista de dispositivos ou CC4. */
  onStateChange(listener: (state: MidiStateSnapshot) => void): () => void {
    this.stateListeners.add(listener);
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  /** Solicita acesso à Web MIDI API e vincula todas as entradas conectadas. */
  async connect(): Promise<MidiStateSnapshot> {
    const midiNavigator = (typeof navigator !== 'undefined' ? navigator : undefined) as
      WebMidiNavigator | undefined;

    if (!midiNavigator || typeof midiNavigator.requestMIDIAccess !== 'function') {
      this.updateState({
        status: 'unsupported',
        devices: [],
        errorMessage:
          'Este navegador não suporta a Web MIDI API. Utilize Chrome ou Edge no computador, ou Chrome no Android via USB OTG.',
      });
      return this.state;
    }

    this.updateState({ status: 'connecting', errorMessage: null });

    try {
      const access = await midiNavigator.requestMIDIAccess({ sysex: false });
      this.detachAccessHandlers();
      this.midiAccess = access;
      access.onstatechange = () => {
        this.syncInputs();
      };
      this.syncInputs();
      return this.state;
    } catch (error) {
      const isPermissionDenied =
        error instanceof DOMException &&
        (error.name === 'SecurityError' || error.name === 'NotAllowedError');

      this.updateState({
        status: isPermissionDenied ? 'denied' : 'error',
        devices: [],
        errorMessage: isPermissionDenied
          ? 'Permissão MIDI negada pelo navegador ou contexto sem HTTPS/localhost.'
          : error instanceof Error
            ? error.message
            : 'Falha desconhecida ao inicializar Web MIDI.',
      });
      return this.state;
    }
  }

  /** Remove todos os handlers de entradas MIDI e limpa recursos do serviço. */
  dispose(): void {
    this.detachAccessHandlers();
    this.eventListeners.clear();
    this.stateListeners.clear();
    this.rawNoteOnListeners.clear();
  }

  private detachAccessHandlers(): void {
    if (!this.midiAccess) {
      return;
    }

    for (const input of this.midiAccess.inputs.values()) {
      input.onmidimessage = null;
    }

    this.midiAccess.onstatechange = null;
    this.midiAccess = null;
  }

  private syncInputs(): void {
    if (!this.midiAccess) {
      return;
    }

    const devices: MidiDeviceInfo[] = [];

    for (const input of this.midiAccess.inputs.values()) {
      const deviceName = input.name?.trim() || 'Dispositivo MIDI sem nome';
      const manufacturer = input.manufacturer?.trim() || 'Desconhecido';
      const deviceInfo: MidiDeviceInfo = {
        id: input.id,
        name: deviceName,
        manufacturer,
        state: input.state,
      };
      devices.push(deviceInfo);

      if (input.state === 'connected') {
        input.onmidimessage = (event) => {
          this.handleMidiMessage(input, deviceName, event);
        };
      } else {
        input.onmidimessage = null;
      }
    }

    this.updateState({
      status: 'connected',
      devices,
      errorMessage: null,
    });
  }

  private handleMidiMessage(
    input: WebMidiInputPort,
    deviceName: string,
    event: WebMidiMessageEvent,
  ): void {
    if (this.selectedDeviceId !== 'all' && input.id !== this.selectedDeviceId) {
      return;
    }

    if (!event.data) {
      return;
    }

    const parsed = parseMidiMessage(event.data);
    if (!parsed) {
      return;
    }

    if (parsed.type === 'control_change' && parsed.controller === HI_HAT_PEDAL_CC) {
      if (this.state.hiHatPedalCc4 !== parsed.value) {
        this.updateState({ hiHatPedalCc4: parsed.value });
      }
      return;
    }

    if (parsed.type !== 'note_on') {
      return;
    }

    const timestampMs =
      Number.isFinite(event.timeStamp) && event.timeStamp >= 0
        ? event.timeStamp
        : performance.now();

    const rawNoteEvent: RawMidiNoteOnEvent = {
      midiNote: parsed.note,
      channel: parsed.channel,
      velocity: parsed.velocity,
      timestampMs,
      deviceId: input.id,
      deviceName,
    };
    for (const listener of this.rawNoteOnListeners) {
      listener(rawNoteEvent);
    }

    const piece = this.padMapping.resolvePiece(parsed.note, this.state.hiHatPedalCc4);

    if (!piece) {
      this.emitEvent({
        kind: 'unmapped_note',
        midiNote: parsed.note,
        channel: parsed.channel,
        velocity: parsed.velocity,
        timestampMs,
        deviceId: input.id,
        deviceName,
      });
      return;
    }

    if (!this.retriggerFilter.shouldAccept(piece, timestampMs)) {
      this.emitEvent({
        kind: 'retrigger_filtered',
        piece,
        midiNote: parsed.note,
        velocity: parsed.velocity,
        timestampMs,
        source: 'midi',
        deviceName,
      });
      return;
    }

    this.hitSequence += 1;
    const hit = DrumHit.create({
      id: `midi-${this.hitSequence}`,
      piece,
      midiNote: parsed.note,
      velocity: parsed.velocity,
      timestampMs,
      source: 'midi',
      deviceId: input.id,
      deviceName,
    });

    this.emitEvent({ kind: 'hit', hit });
  }

  private emitEvent(event: DrumInputEvent): void {
    for (const listener of this.eventListeners) {
      listener(event);
    }
  }

  private updateState(partial: Partial<MidiStateSnapshot>): void {
    this.state = {
      ...this.state,
      ...partial,
    };

    for (const listener of this.stateListeners) {
      listener(this.state);
    }
  }
}
