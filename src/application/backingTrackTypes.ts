import type { BackingTrackBarMapping } from '../domain/score/backingTrackAlignment.ts';

export type SoundFontLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface BackingTrackChannelState {
  readonly trackIndex: number;
  readonly name: string;
  readonly isPercussion: boolean;
  readonly muted: boolean;
  readonly solo: boolean;
  readonly volume: number;
}

export interface BackingTrackController {
  readonly isReady: () => boolean;
  readonly hasAudibleTrack: () => boolean;
  readonly activateAudio: () => void;
  readonly play: () => boolean;
  readonly pause: () => void;
  readonly stop: () => void;
  readonly setLinearTickPosition: (linearTick: number) => void;
  readonly setPlaybackSpeed: (rate: number) => void;
  readonly setMasterVolume: (volume: number) => void;
  readonly getBarMappings: () => readonly BackingTrackBarMapping[];
  readonly subscribeToPositionChanged: (
    listener: (linearTick: number, isSeek: boolean) => void,
  ) => () => void;
}
