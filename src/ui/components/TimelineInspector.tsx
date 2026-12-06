import { useState } from 'react';
import { getDrumPieceMetadata } from '../../domain/drum/drumPiece.ts';
import type { ScoreTimeline } from '../../domain/score/scoreTimeline.ts';

interface TimelineInspectorProps {
  readonly timeline: ScoreTimeline;
}

export function TimelineInspector({ timeline }: TimelineInspectorProps) {
  const [selectedMeasureIndex, setSelectedMeasureIndex] = useState<string>('all');

  const notes =
    selectedMeasureIndex === 'all'
      ? timeline.notes
      : timeline.getNotesInMeasure(Number(selectedMeasureIndex));

  const chordCountById = new Map<string, number>();
  for (const group of timeline.chordGroups) {
    chordCountById.set(group.chordGroupId, group.notes.length);
  }

  const totalSeconds = (timeline.getTotalDurationMs() / 1000).toFixed(1);
  const selectedMeasure =
    selectedMeasureIndex === 'all' ? undefined : timeline.getMeasure(Number(selectedMeasureIndex));

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">
            Inspetor da Timeline Extraída ({timeline.title})
          </h2>
          <p className="text-xs text-slate-400">
            Faixa: {timeline.trackName} | Modo:{' '}
            {timeline.mappingMode === 'grouped' ? 'Agrupado' : 'Estrito'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="measure-filter-select" className="text-xs text-slate-400">
            Compasso:
          </label>
          <select
            id="measure-filter-select"
            value={selectedMeasureIndex}
            onChange={(event) => setSelectedMeasureIndex(event.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-500"
          >
            <option value="all">Todos ({timeline.measures.length})</option>
            {timeline.measures.map((measure) => (
              <option key={measure.measureIndex} value={measure.measureIndex}>
                Compasso {measure.measureNumber} ({measure.timeSignatureNumerator}/
                {measure.timeSignatureDenominator}, {measure.tempoBpm} BPM)
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2">
          <div className="text-[11px] text-slate-400">Compassos</div>
          <div className="font-mono text-base font-bold text-white">{timeline.measures.length}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2">
          <div className="text-[11px] text-slate-400">BPM inicial</div>
          <div className="font-mono text-base font-bold text-sky-300">
            {timeline.getInitialBpm()}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2">
          <div className="text-[11px] text-slate-400">Duração</div>
          <div className="font-mono text-base font-bold text-slate-100">{totalSeconds} s</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2">
          <div className="text-[11px] text-slate-400">Notas mapeadas</div>
          <div className="font-mono text-base font-bold text-emerald-300">
            {timeline.notes.length}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2">
          <div className="text-[11px] text-slate-400">Não mapeadas</div>
          <div className="font-mono text-base font-bold text-amber-300">
            {timeline.unmappedNotes.length}
          </div>
        </div>
      </div>

      {selectedMeasure ? (
        <div className="mb-3 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs text-slate-300">
          Compasso {selectedMeasure.measureNumber}: Fórmula {selectedMeasure.timeSignatureNumerator}
          /{selectedMeasure.timeSignatureDenominator}, início em{' '}
          {selectedMeasure.startTimeMs.toFixed(1)} ms, duração{' '}
          {selectedMeasure.durationMs.toFixed(1)} ms, andamento {selectedMeasure.tempoBpm} BPM.
        </div>
      ) : null}

      <div className="max-h-80 overflow-auto rounded-xl border border-slate-800 bg-slate-950/50">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 bg-slate-900/95 text-[11px] uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-3 py-2 font-medium">Comp.</th>
              <th className="px-3 py-2 font-medium">Pulso</th>
              <th className="px-3 py-2 font-medium">Tempo (ms)</th>
              <th className="px-3 py-2 font-medium">Peça</th>
              <th className="px-3 py-2 font-medium">MIDI</th>
              <th className="px-3 py-2 font-medium">Detalhes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {notes.map((note) => {
              const metadata = getDrumPieceMetadata(note.piece);
              const simultaneousCount = chordCountById.get(note.chordGroupId) ?? 1;

              return (
                <tr key={note.id} className="hover:bg-slate-900/60">
                  <td className="px-3 py-1.5 font-mono text-slate-300">{note.measureIndex + 1}</td>
                  <td className="px-3 py-1.5 font-mono text-slate-300">
                    {note.beatPositionInMeasure}
                  </td>
                  <td className="px-3 py-1.5 font-mono text-sky-300">
                    {note.targetTimeMs.toFixed(1)}
                  </td>
                  <td className="px-3 py-1.5 font-medium text-slate-100">{metadata.label}</td>
                  <td className="px-3 py-1.5 font-mono text-slate-400">{note.rawMidiNote}</td>
                  <td className="px-3 py-1.5 text-slate-400">
                    <div className="flex flex-wrap gap-1.5">
                      {simultaneousCount > 1 ? (
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-200">
                          Simultânea ({simultaneousCount})
                        </span>
                      ) : null}
                      {note.isGhost ? (
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                          Ghost
                        </span>
                      ) : null}
                      {note.isAccent ? (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-200">
                          Acento
                        </span>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {timeline.unmappedNotes.length > 0 ? (
        <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          Notas MIDI ignoradas por não possuírem mapeamento padrão:{' '}
          {Array.from(new Set(timeline.unmappedNotes.map((item) => item.rawMidiNote))).join(', ')}.
        </div>
      ) : null}
    </section>
  );
}
