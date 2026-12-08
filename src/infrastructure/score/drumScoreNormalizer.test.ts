import { Settings, importer, midi, model, rendering } from '@coderline/alphatab';
import { describe, expect, it } from 'vitest';
import { ScorePercussionMapper } from '../../domain/score/scorePercussionMapper.ts';
import { ScoreTimeline } from '../../domain/score/scoreTimeline.ts';
import { extractRawScoreFromAlphaTab } from './alphaTabExtractor.ts';
import { normalizeDrumScore } from './drumScoreNormalizer.ts';
import { SAMPLE_DRUM_MUSICXML } from './sampleDrumScore.ts';

function toComparableNotes(timeline: ScoreTimeline) {
  return timeline.notes
    .map((note) => ({
      measureIndex: note.measureIndex,
      tick: Math.round(note.tick),
      targetTimeMs: Math.round(note.targetTimeMs),
      piece: note.piece,
    }))
    .sort((a, b) => (a.tick !== b.tick ? a.tick - b.tick : a.piece.localeCompare(b.piece)));
}

describe('drumScoreNormalizer', () => {
  it('divide compassos de bateria de 1 voz em mãos (acima) e pés (abaixo) preservando a timeline', () => {
    const bytes = new TextEncoder().encode(SAMPLE_DRUM_MUSICXML);
    const originalScore = importer.ScoreLoader.loadScoreFromBytes(bytes);
    const mapper = new ScorePercussionMapper();
    const originalTimeline = ScoreTimeline.fromRawScore(
      extractRawScoreFromAlphaTab(originalScore, 0),
      mapper,
    );

    const normalizedScore = importer.ScoreLoader.loadScoreFromBytes(bytes);
    const settings = new Settings();
    normalizeDrumScore(normalizedScore, settings);

    const staff = normalizedScore.tracks[0]?.staves[0];
    expect(staff).toBeDefined();
    if (!staff) {
      return;
    }

    for (const bar of staff.bars) {
      const nonEmptyVoices = bar.voices.filter((voice) => !voice.isEmpty);
      expect(nonEmptyVoices).toHaveLength(2);

      const handVoice = nonEmptyVoices[0];
      const footVoice = nonEmptyVoices[1];
      expect(handVoice).toBeDefined();
      expect(footVoice).toBeDefined();

      for (const beat of handVoice?.beats ?? []) {
        if (!beat.isRest) {
          expect(beat.preferredBeamDirection).toBe(rendering.BeamDirection.Up);
        } else {
          expect(beat.style?.colors.get(model.BeatSubElement.StandardNotationRests)?.a).toBe(0);
        }
      }

      for (const beat of footVoice?.beats ?? []) {
        if (!beat.isRest) {
          expect(beat.preferredBeamDirection).toBe(rendering.BeamDirection.Down);
        } else {
          expect(beat.style?.colors.get(model.BeatSubElement.StandardNotationRests)?.a).toBe(0);
        }
      }
    }

    const normalizedTimeline = ScoreTimeline.fromRawScore(
      extractRawScoreFromAlphaTab(normalizedScore, 0),
      mapper,
    );

    expect(toComparableNotes(normalizedTimeline)).toEqual(toComparableNotes(originalTimeline));
  });

  it('renderiza todas as notas após a separação em duas vozes com bounds válidos', () => {
    const bytes = new TextEncoder().encode(SAMPLE_DRUM_MUSICXML);
    const score = importer.ScoreLoader.loadScoreFromBytes(bytes);
    const settings = new Settings();
    settings.core.engine = 'svg';
    settings.core.useWorkers = false;
    settings.core.includeNoteBounds = true;

    normalizeDrumScore(score, settings);

    const renderer = new rendering.ScoreRenderer(settings);
    renderer.width = 1000;
    renderer.renderScore(score, [0]);

    let renderedNoteCount = 0;
    for (const system of renderer.boundsLookup?.staffSystems ?? []) {
      for (const masterBar of system.bars) {
        for (const bar of masterBar.bars) {
          for (const beat of bar.beats) {
            for (const noteBounds of beat.notes ?? []) {
              expect(noteBounds.noteHeadBounds.w).toBeGreaterThan(0);
              renderedNoteCount += 1;
            }
          }
        }
      }
    }

    expect(renderedNoteCount).toBe(47);
  });

  it('preserva compassos que já possuem duas vozes e aplica direção de hastes', () => {
    const score = new model.Score();
    const track = new model.Track();
    const staff = new model.Staff();
    staff.isPercussion = true;
    const masterBar = new model.MasterBar();
    const bar = new model.Bar();

    const voice1 = new model.Voice();
    const handBeat = new model.Beat();
    const snareNote = new model.Note();
    snareNote.tone = 2;
    snareNote.octave = 3;
    handBeat.addNote(snareNote);
    voice1.addBeat(handBeat);

    const voice2 = new model.Voice();
    const footBeat = new model.Beat();
    const kickNote = new model.Note();
    kickNote.tone = 0;
    kickNote.octave = 3;
    footBeat.addNote(kickNote);
    voice2.addBeat(footBeat);

    bar.addVoice(voice1);
    bar.addVoice(voice2);
    staff.addBar(bar);
    track.addStaff(staff);
    score.addMasterBar(masterBar);
    score.addTrack(track);

    normalizeDrumScore(score);

    expect(bar.voices).toHaveLength(2);
    expect(handBeat.preferredBeamDirection).toBe(rendering.BeamDirection.Up);
    expect(footBeat.preferredBeamDirection).toBe(rendering.BeamDirection.Down);
  });

  function createSyntheticDrumTrack(
    barConfigs: readonly ('empty' | 'hands_and_feet' | 'hands_only' | 'feet_only')[],
  ): {
    score: model.Score;
    track: model.Track;
    staff: model.Staff;
  } {
    const score = new model.Score();

    const track = new model.Track();
    track.name = 'Drums';
    track.playbackInfo.primaryChannel = 9;
    track.playbackInfo.secondaryChannel = 9;

    const snareArticulation = new model.InstrumentArticulation(
      'Snare',
      5,
      38,
      model.MusicFontSymbol.NoteheadBlack,
      model.MusicFontSymbol.NoteheadHalf,
      model.MusicFontSymbol.NoteheadWhole,
    );
    const kickArticulation = new model.InstrumentArticulation(
      'Kick',
      9,
      36,
      model.MusicFontSymbol.NoteheadBlack,
      model.MusicFontSymbol.NoteheadHalf,
      model.MusicFontSymbol.NoteheadWhole,
    );
    const snareArtIndex = track.getOrRegisterPercussionArticulation(snareArticulation);
    const kickArtIndex = track.getOrRegisterPercussionArticulation(kickArticulation);

    const staff = new model.Staff();
    staff.isPercussion = true;
    staff.showTablature = false;
    track.addStaff(staff);
    score.addTrack(track);

    for (const kind of barConfigs) {
      const masterBar = new model.MasterBar();
      masterBar.timeSignatureNumerator = 4;
      masterBar.timeSignatureDenominator = 4;
      score.addMasterBar(masterBar);

      const bar = new model.Bar();
      const voice = new model.Voice();
      bar.addVoice(voice);
      staff.addBar(bar);

      if (kind === 'empty') {
        const emptyBeat = new model.Beat();
        emptyBeat.isEmpty = true;
        emptyBeat.duration = model.Duration.Whole;
        voice.addBeat(emptyBeat);
        continue;
      }

      const beat = new model.Beat();
      beat.duration = model.Duration.Whole;

      if (kind === 'hands_and_feet' || kind === 'hands_only') {
        const snare = new model.Note();
        snare.percussionArticulation = snareArtIndex;
        beat.addNote(snare);
      }

      if (kind === 'hands_and_feet' || kind === 'feet_only') {
        const kick = new model.Note();
        kick.percussionArticulation = kickArtIndex;
        beat.addNote(kick);
      }

      voice.addBeat(beat);
    }

    return { score, track, staff };
  }

  it('equaliza vozes em pauta mista (vazio, mãos+pés, só mãos, só pés) sem falhar no finish, renderização ou MIDI', () => {
    const settings = new Settings();
    settings.core.engine = 'svg';
    settings.core.useWorkers = false;
    settings.core.includeNoteBounds = true;

    const { score, staff } = createSyntheticDrumTrack([
      'empty',
      'hands_and_feet',
      'hands_only',
      'feet_only',
      'empty',
      'hands_and_feet',
    ]);
    score.finish(settings);

    const mapper = new ScorePercussionMapper();
    const originalTimeline = ScoreTimeline.fromRawScore(
      extractRawScoreFromAlphaTab(score, 0),
      mapper,
    );

    expect(() => normalizeDrumScore(score, settings)).not.toThrow();

    for (const bar of staff.bars) {
      expect(bar.voices).toHaveLength(2);
      for (const voice of bar.voices) {
        expect(voice.beats.length).toBeGreaterThanOrEqual(1);
      }
    }

    expect(staff.bars[0]?.voices[1]?.isEmpty).toBe(true);
    expect(staff.bars[1]?.voices[1]?.isEmpty).toBe(false);
    expect(staff.bars[2]?.voices[1]?.isEmpty).toBe(true);
    expect(staff.bars[3]?.voices[1]?.isEmpty).toBe(true);
    expect(staff.bars[4]?.voices[1]?.isEmpty).toBe(true);
    expect(staff.bars[5]?.voices[1]?.isEmpty).toBe(false);

    const normalizedTimeline = ScoreTimeline.fromRawScore(
      extractRawScoreFromAlphaTab(score, 0),
      mapper,
    );
    expect(toComparableNotes(normalizedTimeline)).toEqual(toComparableNotes(originalTimeline));

    const renderer = new rendering.ScoreRenderer(settings);
    renderer.width = 1000;
    renderer.renderScore(score, [0]);

    let renderedNoteCount = 0;
    for (const system of renderer.boundsLookup?.staffSystems ?? []) {
      for (const masterBar of system.bars) {
        for (const bar of masterBar.bars) {
          for (const beat of bar.beats) {
            for (const noteBounds of beat.notes ?? []) {
              expect(noteBounds.noteHeadBounds.w).toBeGreaterThan(0);
              renderedNoteCount += 1;
            }
          }
        }
      }
    }
    expect(renderedNoteCount).toBe(6);

    const midiFile = new midi.MidiFile();
    const midiGenerator = new midi.MidiFileGenerator(
      score,
      settings,
      new midi.AlphaSynthMidiFileHandler(midiFile),
    );
    expect(() => midiGenerator.generate()).not.toThrow();
    expect(midiFile.events.length).toBeGreaterThan(0);
  });

  it('reutiliza segunda voz vazia preexistente em vez de criar uma terceira voz', () => {
    const settings = new Settings();
    const { score, staff } = createSyntheticDrumTrack(['hands_and_feet', 'empty']);

    for (const bar of staff.bars) {
      const placeholderVoice = new model.Voice();
      const emptyBeat = new model.Beat();
      emptyBeat.isEmpty = true;
      emptyBeat.duration = model.Duration.Whole;
      placeholderVoice.addBeat(emptyBeat);
      bar.addVoice(placeholderVoice);
    }

    score.finish(settings);
    normalizeDrumScore(score, settings);

    expect(staff.bars[0]?.voices).toHaveLength(2);
    expect(staff.bars[0]?.voices[1]?.isEmpty).toBe(false);
    expect(staff.bars[1]?.voices).toHaveLength(2);
    expect(staff.bars[1]?.voices[1]?.isEmpty).toBe(true);
  });

  it('normaliza faixa de bateria em partitura multipista sem afetar faixas melódicas', () => {
    const settings = new Settings();
    settings.core.engine = 'svg';
    settings.core.useWorkers = false;
    settings.core.includeNoteBounds = true;

    const { score, staff: drumStaff } = createSyntheticDrumTrack([
      'empty',
      'hands_and_feet',
      'empty',
    ]);

    const guitarTrack = new model.Track();
    guitarTrack.name = 'Guitar';
    guitarTrack.playbackInfo.primaryChannel = 0;
    guitarTrack.playbackInfo.secondaryChannel = 1;
    const guitarStaff = new model.Staff();
    guitarStaff.isPercussion = false;
    guitarTrack.addStaff(guitarStaff);

    for (let i = 0; i < score.masterBars.length; i += 1) {
      const bar = new model.Bar();
      const voice = new model.Voice();
      const beat = new model.Beat();
      beat.duration = model.Duration.Whole;
      const note = new model.Note();
      note.fret = 0;
      note.string = 1;
      beat.addNote(note);
      voice.addBeat(beat);
      bar.addVoice(voice);
      guitarStaff.addBar(bar);
    }

    score.addTrack(guitarTrack);

    score.finish(settings);
    expect(() => normalizeDrumScore(score, settings)).not.toThrow();

    expect(guitarStaff.bars.every((bar) => bar.voices.length === 1)).toBe(true);
    expect(drumStaff.bars.every((bar) => bar.voices.length === 2)).toBe(true);

    const renderer = new rendering.ScoreRenderer(settings);
    renderer.width = 1000;
    expect(() => renderer.renderScore(score, [0])).not.toThrow();
    expect(() => renderer.renderScore(score, [1])).not.toThrow();

    const midiFile = new midi.MidiFile();
    const midiGenerator = new midi.MidiFileGenerator(
      score,
      settings,
      new midi.AlphaSynthMidiFileHandler(midiFile),
    );
    expect(() => midiGenerator.generate()).not.toThrow();
    expect(midiFile.events.length).toBeGreaterThan(0);
  });
});
