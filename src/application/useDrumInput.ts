import { useCallback, useEffect, useRef, useState } from 'react';
import type { DrumHit, DrumHitSource } from '../domain/drum/drumHit.ts';
import { DRUM_PIECES, type DrumPiece } from '../domain/drum/drumPiece.ts';
import { DEFAULT_GM_PAD_MAP, type PadMapping } from '../domain/drum/padMapping.ts';
import { RetriggerFilter } from '../domain/drum/retriggerFilter.ts';
import type {
  DrumInputEvent,
  MidiStateSnapshot,
  RawMidiNoteOnEvent,
} from '../infrastructure/midi/drumInputPort.ts';
import { MidiService } from '../infrastructure/midi/midiService.ts';
import { MockHitEmitter } from '../infrastructure/midi/mockHitEmitter.ts';

const MAX_FEED_ITEMS = 40;
const PAD_FLASH_DURATION_MS = 140;
const DEFAULT_RETRIGGER_WINDOW_MS = 25;
const DEFAULT_SIMULATED_VELOCITY = 104;

export interface DrumFeedItem {
  readonly uid: string;
  readonly event: DrumInputEvent;
  readonly deltaFromPrevMs: number | null;
}

export interface DrumInputStats {
  readonly totalHits: number;
  readonly filteredCount: number;
  readonly unmappedCount: number;
}

export interface UseDrumInputOptions {
  readonly padMapping?: PadMapping;
  readonly retriggerWindowMs?: number;
  readonly onChangeRetriggerWindowMs?: (windowMs: number) => void;
}

export interface UseDrumInputResult {
  readonly midiState: MidiStateSnapshot;
  readonly selectedDeviceId: string;
  readonly retriggerWindowMs: number;
  readonly keyboardEnabled: boolean;
  readonly simulatedVelocity: number;
  readonly feedItems: readonly DrumFeedItem[];
  readonly activePieces: Partial<Record<DrumPiece, number>>;
  readonly stats: DrumInputStats;
  readonly connectMidi: () => Promise<void>;
  readonly selectDevice: (deviceId: string) => void;
  readonly updateRetriggerWindowMs: (windowMs: number) => void;
  readonly setKeyboardEnabled: (enabled: boolean) => void;
  readonly setSimulatedVelocity: (velocity: number) => void;
  readonly triggerSimulatedHit: (
    piece: DrumPiece,
    source?: Extract<DrumHitSource, 'keyboard' | 'pad-ui'>,
  ) => void;
  readonly clearFeed: () => void;
  readonly subscribeToHits: (listener: (hit: DrumHit) => void) => () => void;
  readonly subscribeToRawMidiNoteOn: (listener: (event: RawMidiNoteOnEvent) => void) => () => void;
}

/** Coordena entrada Web MIDI e simulador em uma interface reativa única para a UI. */
export function useDrumInput(options?: UseDrumInputOptions): UseDrumInputResult {
  const padMapping = options?.padMapping ?? DEFAULT_GM_PAD_MAP;
  const externalRetriggerMs = options?.retriggerWindowMs;
  const onChangeRetriggerWindowMs = options?.onChangeRetriggerWindowMs;

  const [midiState, setMidiState] = useState<MidiStateSnapshot>({
    status: 'idle',
    devices: [],
    hiHatPedalCc4: null,
    errorMessage: null,
  });
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('all');
  const [internalRetriggerWindowMs, setInternalRetriggerWindowMs] = useState<number>(
    externalRetriggerMs ?? DEFAULT_RETRIGGER_WINDOW_MS,
  );
  const [keyboardEnabled, setKeyboardEnabledState] = useState<boolean>(true);
  const [simulatedVelocity, setSimulatedVelocityState] = useState<number>(
    DEFAULT_SIMULATED_VELOCITY,
  );
  const [feedItems, setFeedItems] = useState<readonly DrumFeedItem[]>([]);
  const [activePieces, setActivePieces] = useState<Partial<Record<DrumPiece, number>>>({});
  const [stats, setStats] = useState<DrumInputStats>({
    totalHits: 0,
    filteredCount: 0,
    unmappedCount: 0,
  });

  const effectiveRetriggerWindowMs = externalRetriggerMs ?? internalRetriggerWindowMs;

  const midiServiceRef = useRef<MidiService | null>(null);
  const mockEmitterRef = useRef<MockHitEmitter | null>(null);
  const retriggerFilterRef = useRef<RetriggerFilter | null>(null);
  const initialPadMappingRef = useRef<PadMapping>(padMapping);
  const initialRetriggerMsRef = useRef<number>(effectiveRetriggerWindowMs);
  const lastAcceptedTimestampRef = useRef<number | null>(null);
  const feedSeqRef = useRef<number>(0);
  const flashTimersRef = useRef<Map<DrumPiece, number>>(new Map());
  const hitSubscribersRef = useRef<Set<(hit: DrumHit) => void>>(new Set());
  const rawMidiSubscribersRef = useRef<Set<(event: RawMidiNoteOnEvent) => void>>(new Set());

  const flashPiece = useCallback((piece: DrumPiece) => {
    const existingTimer = flashTimersRef.current.get(piece);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
    }

    const token = Date.now() + Math.random();
    setActivePieces((prev) => ({ ...prev, [piece]: token }));

    const timerId = window.setTimeout(() => {
      flashTimersRef.current.delete(piece);
      setActivePieces((prev) => {
        if (prev[piece] !== token) {
          return prev;
        }
        const next: Partial<Record<DrumPiece, number>> = {};
        for (const key of DRUM_PIECES) {
          if (key !== piece && prev[key] !== undefined) {
            next[key] = prev[key];
          }
        }
        return next;
      });
    }, PAD_FLASH_DURATION_MS);

    flashTimersRef.current.set(piece, timerId);
  }, []);

  const handleDrumInputEvent = useCallback(
    (event: DrumInputEvent) => {
      let deltaFromPrevMs: number | null = null;

      if (event.kind === 'hit') {
        for (const subscriber of hitSubscribersRef.current) {
          subscriber(event.hit);
        }

        const previousTimestamp = lastAcceptedTimestampRef.current;
        if (previousTimestamp !== null) {
          deltaFromPrevMs = Math.max(0, event.hit.timestampMs - previousTimestamp);
        }
        lastAcceptedTimestampRef.current = event.hit.timestampMs;
        flashPiece(event.hit.piece);
      }

      feedSeqRef.current += 1;
      const uid = `evt-${feedSeqRef.current}`;

      setFeedItems((prev) => [{ uid, event, deltaFromPrevMs }, ...prev].slice(0, MAX_FEED_ITEMS));

      setStats((prev) => {
        if (event.kind === 'hit') {
          return { ...prev, totalHits: prev.totalHits + 1 };
        }
        if (event.kind === 'retrigger_filtered') {
          return { ...prev, filteredCount: prev.filteredCount + 1 };
        }
        return { ...prev, unmappedCount: prev.unmappedCount + 1 };
      });
    },
    [flashPiece],
  );

  useEffect(() => {
    const filter = new RetriggerFilter(initialRetriggerMsRef.current);
    const midiService = new MidiService(initialPadMappingRef.current, filter);
    const mockEmitter = new MockHitEmitter(initialPadMappingRef.current, filter);

    retriggerFilterRef.current = filter;
    midiServiceRef.current = midiService;
    mockEmitterRef.current = mockEmitter;

    const unsubState = midiService.onStateChange((nextState) => {
      setMidiState(nextState);
    });
    const unsubRawNoteOn = midiService.onRawNoteOn((rawEvent) => {
      for (const subscriber of rawMidiSubscribersRef.current) {
        subscriber(rawEvent);
      }
    });
    const unsubMidiEvents = midiService.onEvent(handleDrumInputEvent);
    const unsubMockEvents = mockEmitter.onEvent(handleDrumInputEvent);
    const detachKeyboard = mockEmitter.attachKeyboard(window);

    const flashTimers = flashTimersRef.current;

    void midiService.connect();

    return () => {
      detachKeyboard();
      unsubMockEvents();
      unsubMidiEvents();
      unsubRawNoteOn();
      unsubState();
      midiService.dispose();

      for (const timerId of flashTimers.values()) {
        window.clearTimeout(timerId);
      }
      flashTimers.clear();
    };
  }, [handleDrumInputEvent]);

  useEffect(() => {
    midiServiceRef.current?.setPadMapping(padMapping);
    mockEmitterRef.current?.setPadMapping(padMapping);
  }, [padMapping]);

  useEffect(() => {
    retriggerFilterRef.current?.setWindowMs(effectiveRetriggerWindowMs);
  }, [effectiveRetriggerWindowMs]);

  const connectMidi = useCallback(async () => {
    if (!midiServiceRef.current) {
      return;
    }
    await midiServiceRef.current.connect();
  }, []);

  const selectDevice = useCallback((deviceId: string) => {
    setSelectedDeviceId(deviceId);
    midiServiceRef.current?.setSelectedDeviceId(deviceId);
  }, []);

  const updateRetriggerWindowMs = useCallback(
    (windowMs: number) => {
      const normalized = Math.min(80, Math.max(0, Math.round(windowMs)));
      retriggerFilterRef.current?.setWindowMs(normalized);
      if (onChangeRetriggerWindowMs) {
        onChangeRetriggerWindowMs(normalized);
      } else {
        setInternalRetriggerWindowMs(normalized);
      }
    },
    [onChangeRetriggerWindowMs],
  );

  const setKeyboardEnabled = useCallback((enabled: boolean) => {
    setKeyboardEnabledState(enabled);
    mockEmitterRef.current?.setKeyboardEnabled(enabled);
  }, []);

  const setSimulatedVelocity = useCallback((velocity: number) => {
    const normalized = Math.min(127, Math.max(1, Math.round(velocity)));
    setSimulatedVelocityState(normalized);
    mockEmitterRef.current?.setDefaultVelocity(normalized);
  }, []);

  const triggerSimulatedHit = useCallback(
    (piece: DrumPiece, source: Extract<DrumHitSource, 'keyboard' | 'pad-ui'> = 'pad-ui') => {
      mockEmitterRef.current?.triggerPad(piece, simulatedVelocity, source);
    },
    [simulatedVelocity],
  );

  const clearFeed = useCallback(() => {
    lastAcceptedTimestampRef.current = null;
    setFeedItems([]);
    setStats({
      totalHits: 0,
      filteredCount: 0,
      unmappedCount: 0,
    });
  }, []);

  const subscribeToHits = useCallback((listener: (hit: DrumHit) => void) => {
    hitSubscribersRef.current.add(listener);
    return () => {
      hitSubscribersRef.current.delete(listener);
    };
  }, []);

  const subscribeToRawMidiNoteOn = useCallback((listener: (event: RawMidiNoteOnEvent) => void) => {
    rawMidiSubscribersRef.current.add(listener);
    return () => {
      rawMidiSubscribersRef.current.delete(listener);
    };
  }, []);

  return {
    midiState,
    selectedDeviceId,
    retriggerWindowMs: effectiveRetriggerWindowMs,
    keyboardEnabled,
    simulatedVelocity,
    feedItems,
    activePieces,
    stats,
    connectMidi,
    selectDevice,
    updateRetriggerWindowMs,
    setKeyboardEnabled,
    setSimulatedVelocity,
    triggerSimulatedHit,
    clearFeed,
    subscribeToHits,
    subscribeToRawMidiNoteOn,
  };
}
