import { model } from '@coderline/alphatab';
import type {
  RawScoreData,
  RawScoreMeasure,
  RawScoreNote,
} from '../../domain/score/scoreTimeline.ts';
import type { TempoChange } from '../../domain/score/tempoMap.ts';

const DEFAULT_ALPHATAB_PPQ = 960;
const PERCUSSION_MIDI_CHANNEL = 9;

export interface ScoreTrackSummary {
  readonly index: number;
  readonly name: string;
  readonly shortName: string;
  readonly isPercussion: boolean;
  readonly noteCount: number;
}

function isTrackPercussion(track: model.Track): boolean {
  return (
    track.staves.some((staff) => staff.isPercussion) ||
    track.playbackInfo.primaryChannel === PERCUSSION_MIDI_CHANNEL ||
    track.percussionArticulations.length > 0
  );
}

function countTrackNotes(track: model.Track): number {
  let count = 0;
  for (const staff of track.staves) {
    for (const bar of staff.bars) {
      for (const voice of bar.voices) {
        for (const beat of voice.beats) {
          if (beat.isRest) {
            continue;
          }
          for (const note of beat.notes) {
            if (!note.isTieDestination) {
              count += 1;
            }
          }
        }
      }
    }
  }
  return count;
}

/** Lista as faixas disponíveis em um Score do alphaTab indicando quais são de percussão. */
export function extractTrackSummaries(score: model.Score): ScoreTrackSummary[] {
  return score.tracks.map((track, index) => ({
    index,
    name: track.name.trim() || `Faixa ${index + 1}`,
    shortName: track.shortName.trim() || `F${index + 1}`,
    isPercussion: isTrackPercussion(track),
    noteCount: countTrackNotes(track),
  }));
}

/** Seleciona automaticamente o índice da faixa de bateria mais apropriada. */
export function findDefaultDrumTrackIndex(tracks: readonly ScoreTrackSummary[]): number {
  const percussionWithNotes = tracks.find((track) => track.isPercussion && track.noteCount > 0);
  if (percussionWithNotes) {
    return percussionWithNotes.index;
  }

  const firstPercussion = tracks.find((track) => track.isPercussion);
  if (firstPercussion) {
    return firstPercussion.index;
  }

  return 0;
}

function resolvePpq(score: model.Score): number {
  for (const masterBar of score.masterBars) {
    if (masterBar.isAnacrusis) {
      continue;
    }
    const quarterUnits =
      masterBar.timeSignatureNumerator * (4 / Math.max(1, masterBar.timeSignatureDenominator));
    const duration = masterBar.calculateDuration(false);
    if (quarterUnits > 0 && duration > 0) {
      const candidate = Math.round(duration / quarterUnits);
      if (candidate > 0) {
        return candidate;
      }
    }
  }

  return DEFAULT_ALPHATAB_PPQ;
}

function resolveNoteMidi(
  track: model.Track,
  note: model.Note,
): { readonly rawMidiNote: number; readonly articulationName?: string } | null {
  if (note.percussionArticulation >= 0) {
    const articulation = track.percussionArticulations[note.percussionArticulation];
    if (articulation) {
      const midi = Math.round(articulation.outputMidiNumber);
      if (midi >= 0 && midi <= 127) {
        const articulationName =
          articulation.elementType.trim() || articulation.uniqueId.trim() || undefined;
        return articulationName !== undefined
          ? { rawMidiNote: midi, articulationName }
          : { rawMidiNote: midi };
      }
    }
  }

  const fallbackMidi = Math.round(note.realValue);
  if (fallbackMidi >= 0 && fallbackMidi <= 127) {
    return { rawMidiNote: fallbackMidi };
  }

  return null;
}

/** Extrai medidas, alterações de andamento e notas da faixa escolhida para o domínio. */
export function extractRawScoreFromAlphaTab(score: model.Score, trackIndex: number): RawScoreData {
  const track = score.tracks[trackIndex];
  if (!track) {
    throw new RangeError(`Faixa ${trackIndex} não encontrada na partitura.`);
  }

  const ppq = resolvePpq(score);
  const initialBpm = score.tempo > 0 ? score.tempo : 120;

  const measures: RawScoreMeasure[] = score.masterBars.map((masterBar, measureIndex) => {
    const numerator = masterBar.timeSignatureNumerator > 0 ? masterBar.timeSignatureNumerator : 4;
    const denominator =
      masterBar.timeSignatureDenominator > 0 ? masterBar.timeSignatureDenominator : 4;
    const computedDuration = masterBar.calculateDuration();
    const fallbackDuration = ppq * numerator * (4 / denominator);
    const durationTicks = computedDuration > 0 ? computedDuration : fallbackDuration;

    const tempoChanges: TempoChange[] = [];
    for (const automation of masterBar.tempoAutomations) {
      if (automation.value > 0) {
        const ratio = Math.min(1, Math.max(0, automation.ratioPosition));
        const tick = Math.max(0, Math.round(masterBar.start + ratio * durationTicks));
        tempoChanges.push({
          tick,
          bpm: automation.value,
        });
      }
    }

    return {
      measureIndex,
      timeSignatureNumerator: numerator,
      timeSignatureDenominator: denominator,
      startTick: Math.max(0, masterBar.start),
      durationTicks,
      tempoChanges,
    };
  });

  const notes: RawScoreNote[] = [];

  for (const staff of track.staves) {
    for (const bar of staff.bars) {
      const measureIndex = bar.index;
      for (const voice of bar.voices) {
        for (let beatIndex = 0; beatIndex < voice.beats.length; beatIndex += 1) {
          const beat = voice.beats[beatIndex];
          if (!beat || beat.isRest) {
            continue;
          }

          for (const note of beat.notes) {
            if (note.isTieDestination) {
              continue;
            }

            const resolved = resolveNoteMidi(track, note);
            if (!resolved) {
              continue;
            }

            notes.push({
              measureIndex,
              beatIndex,
              voiceIndex: voice.index,
              tick: Math.max(0, beat.absolutePlaybackStart),
              durationTicks: Math.max(0, beat.playbackDuration),
              rawMidiNote: resolved.rawMidiNote,
              sourceNoteId: note.id,
              ...(resolved.articulationName !== undefined
                ? { articulationName: resolved.articulationName }
                : {}),
              isGhost: note.isGhost,
              isAccent: note.accentuated !== model.AccentuationType.None,
            });
          }
        }
      }
    }
  }

  return {
    title: score.title,
    artist: score.artist,
    trackIndex,
    trackName: track.name,
    ppq,
    initialBpm,
    measures,
    notes,
  };
}
