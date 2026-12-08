import { Settings, model, rendering } from '@coderline/alphatab';
import type { DrumPiece } from '../../domain/drum/drumPiece.ts';
import { ScorePercussionMapper } from '../../domain/score/scorePercussionMapper.ts';

const FOOT_PIECES: ReadonlySet<DrumPiece> = new Set<DrumPiece>(['kick', 'hihat_pedal']);

const DEFAULT_MAPPER = new ScorePercussionMapper(undefined, 'grouped');

/**
 * Garante cabeças de nota padrão em articulações de percussão importadas sem `<notehead>`
 * explícito (comum em MusicXML), evitando notas renderizadas com largura zero.
 */
export function ensurePercussionNoteHeads(track: {
  readonly percussionArticulations: ReadonlyArray<{
    noteHeadDefault: model.MusicFontSymbol;
    noteHeadHalf: model.MusicFontSymbol;
    noteHeadWhole: model.MusicFontSymbol;
  }>;
}): void {
  for (const articulation of track.percussionArticulations) {
    if (articulation.noteHeadDefault < 0) {
      articulation.noteHeadDefault = model.MusicFontSymbol.NoteheadBlack;
    }
    if (articulation.noteHeadHalf < 0) {
      articulation.noteHeadHalf = model.MusicFontSymbol.NoteheadHalf;
    }
    if (articulation.noteHeadWhole < 0) {
      articulation.noteHeadWhole = model.MusicFontSymbol.NoteheadWhole;
    }
  }
}

function resolveNoteMidi(track: model.Track, note: model.Note): number {
  if (note.percussionArticulation >= 0) {
    const articulation = track.percussionArticulations[note.percussionArticulation];
    if (articulation) {
      return Math.round(articulation.outputMidiNumber);
    }
  }
  return Math.round(note.realValue);
}

function isFootNote(track: model.Track, note: model.Note): boolean {
  const midi = resolveNoteMidi(track, note);
  const piece = DEFAULT_MAPPER.resolveMidiNote(midi);
  return piece !== null && FOOT_PIECES.has(piece);
}

function applyHiddenRestStyle(beat: model.Beat): void {
  const style = beat.style ?? new model.BeatStyle();
  style.colors.set(model.BeatSubElement.StandardNotationRests, new model.Color(0, 0, 0, 0));
  beat.style = style;
}

function copyBeatTiming(source: model.Beat, target: model.Beat): void {
  target.duration = source.duration;
  target.dots = source.dots;
  target.tupletNumerator = source.tupletNumerator;
  target.tupletDenominator = source.tupletDenominator;
  target.graceType = source.graceType;
  target.dynamics = source.dynamics;
  if (source.overrideDisplayDuration !== undefined) {
    target.overrideDisplayDuration = source.overrideDisplayDuration;
  }
}

function createEmptyQuarterBeat(): model.Beat {
  const emptyBeat = new model.Beat();
  emptyBeat.isEmpty = true;
  emptyBeat.duration = model.Duration.Quarter;
  return emptyBeat;
}

function appendPlaceholderVoice(bar: model.Bar): void {
  const voice = new model.Voice();
  bar.addVoice(voice);
  voice.addBeat(createEmptyQuarterBeat());
}

function equalizeStaffVoices(staff: model.Staff): void {
  const targetVoiceCount = Math.max(1, ...staff.bars.map((bar) => bar.voices.length));

  for (const bar of staff.bars) {
    while (bar.voices.length < targetVoiceCount) {
      appendPlaceholderVoice(bar);
    }

    for (const voice of bar.voices) {
      if (voice.beats.length === 0) {
        voice.addBeat(createEmptyQuarterBeat());
      }
    }
  }
}

function resetStaffDerivedState(staff: model.Staff): void {
  for (const bar of staff.bars) {
    for (const voice of bar.voices) {
      for (const beat of voice.beats) {
        beat.nextBeat = null;
        beat.previousBeat = null;
        beat.tupletGroup = null;
        beat.graceGroup = null;
        beat.noteValueLookup.clear();
      }
    }
  }
}

function createHiddenRestBeat(templateBeat: model.Beat): model.Beat {
  const restBeat = new model.Beat();
  copyBeatTiming(templateBeat, restBeat);
  restBeat.isEmpty = templateBeat.isEmpty;
  applyHiddenRestStyle(restBeat);
  return restBeat;
}

function normalizeMultiVoiceBar(voices: readonly model.Voice[]): void {
  const firstVoice = voices[0];
  const secondVoice = voices[1];

  if (firstVoice) {
    for (const beat of firstVoice.beats) {
      if (!beat.isRest && beat.preferredBeamDirection === null) {
        beat.preferredBeamDirection = rendering.BeamDirection.Up;
      }
    }
  }

  if (secondVoice) {
    for (const beat of secondVoice.beats) {
      if (!beat.isRest && beat.preferredBeamDirection === null) {
        beat.preferredBeamDirection = rendering.BeamDirection.Down;
      }
    }
  }
}

function createFootBeat(templateBeat: model.Beat, footNotes: readonly model.Note[]): model.Beat {
  const footBeat = new model.Beat();
  copyBeatTiming(templateBeat, footBeat);
  footBeat.preferredBeamDirection = rendering.BeamDirection.Down;
  for (const footNote of footNotes) {
    templateBeat.removeNote(footNote);
    footBeat.addNote(footNote);
  }
  return footBeat;
}

function reindexBeatNotes(beat: model.Beat): void {
  for (let i = 0; i < beat.notes.length; i += 1) {
    const note = beat.notes[i];
    if (note) {
      note.index = i;
    }
  }
}

function normalizeSingleVoiceBar(
  track: model.Track,
  bar: model.Bar,
  handVoice: model.Voice,
): boolean {
  let hasHands = false;
  let hasFeet = false;

  for (const beat of handVoice.beats) {
    for (const note of beat.notes) {
      if (isFootNote(track, note)) {
        hasFeet = true;
      } else {
        hasHands = true;
      }
    }
  }

  if (!hasHands && !hasFeet) {
    return false;
  }

  if (!hasFeet) {
    for (const beat of handVoice.beats) {
      if (!beat.isRest) {
        beat.preferredBeamDirection = rendering.BeamDirection.Up;
      }
    }
    return false;
  }

  if (!hasHands) {
    for (const beat of handVoice.beats) {
      if (!beat.isRest) {
        beat.preferredBeamDirection = rendering.BeamDirection.Down;
      }
    }
    return false;
  }

  const existingEmptyVoice = bar.voices.find(
    (voice) => voice.index > handVoice.index && voice.isEmpty,
  );
  let footVoice: model.Voice;
  if (existingEmptyVoice) {
    existingEmptyVoice.beats.length = 0;
    footVoice = existingEmptyVoice;
  } else {
    footVoice = new model.Voice();
    bar.addVoice(footVoice);
  }

  for (const beat of handVoice.beats) {
    if (beat.isRest) {
      footVoice.addBeat(createHiddenRestBeat(beat));
      continue;
    }

    const handNotes: model.Note[] = [];
    const footNotes: model.Note[] = [];

    for (const note of beat.notes) {
      if (isFootNote(track, note)) {
        footNotes.push(note);
      } else {
        handNotes.push(note);
      }
    }

    if (handNotes.length === 0) {
      const footBeat = createFootBeat(beat, footNotes);
      applyHiddenRestStyle(beat);
      footVoice.addBeat(footBeat);
      continue;
    }

    if (footNotes.length === 0) {
      beat.preferredBeamDirection = rendering.BeamDirection.Up;
      footVoice.addBeat(createHiddenRestBeat(beat));
      continue;
    }

    const footBeat = createFootBeat(beat, footNotes);
    reindexBeatNotes(beat);
    beat.preferredBeamDirection = rendering.BeamDirection.Up;
    footVoice.addBeat(footBeat);
  }

  return true;
}

/**
 * Padroniza faixas de bateria separando mãos (hastes para cima) e pés (hastes para baixo)
 * em duas vozes quando o compasso original vem em voz única, preservando compassos já
 * divididos em múltiplas vozes.
 */
export function normalizeDrumScore(score: model.Score, settings?: Settings): void {
  const finishSettings = settings ?? new Settings();

  for (const track of score.tracks) {
    const hasPercussionStaff = track.staves.some((staff) => staff.isPercussion);
    if (!hasPercussionStaff) {
      continue;
    }

    ensurePercussionNoteHeads(track);

    for (const staff of track.staves) {
      if (!staff.isPercussion) {
        continue;
      }

      let didModifyStaff = false;

      for (const bar of staff.bars) {
        const nonEmptyVoices = bar.voices.filter((voice) => !voice.isEmpty);
        if (nonEmptyVoices.length >= 2) {
          normalizeMultiVoiceBar(nonEmptyVoices);
          continue;
        }

        const singleVoice = nonEmptyVoices[0];
        if (singleVoice && normalizeSingleVoiceBar(track, bar, singleVoice)) {
          didModifyStaff = true;
        }
      }

      if (didModifyStaff) {
        equalizeStaffVoices(staff);
        resetStaffDerivedState(staff);
        staff.finish(finishSettings, new Map());
      }
    }
  }
}
