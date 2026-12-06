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
    <section className="border-t border-neutral-100 bg-white pt-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">Timeline ({timeline.title})</h2>
          <p className="text-xs text-neutral-500">
            Faixa: {timeline.trackName} · Modo:{' '}
            {timeline.mappingMode === 'grouped' ? 'Agrupado' : 'Estrito'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="measure-filter-select" className="text-xs text-neutral-500">
            Compasso:
          </label>
          <select
            id="measure-filter-select"
            value={selectedMeasureIndex}
            onChange={(event) => setSelectedMeasureIndex(event.target.value)}
            className="border-b border-neutral-200 bg-white py-1 text-xs text-neutral-800 outline-none focus:border-cyan-600"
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

      <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-2 py-1.5 text-xs">
        <div>
          <span className="text-neutral-400">Compassos </span>
          <strong className="font-mono text-neutral-900">{timeline.measures.length}</strong>
        </div>
        <div>
          <span className="text-neutral-400">BPM inicial </span>
          <strong className="font-mono text-cyan-700">{timeline.getInitialBpm()}</strong>
        </div>
        <div>
          <span className="text-neutral-400">Duração </span>
          <strong className="font-mono text-neutral-900">{totalSeconds} s</strong>
        </div>
        <div>
          <span className="text-neutral-400">Notas </span>
          <strong className="font-mono text-emerald-700">{timeline.notes.length}</strong>
        </div>
        <div>
          <span className="text-neutral-400">Não mapeadas </span>
          <strong className="font-mono text-amber-700">{timeline.unmappedNotes.length}</strong>
        </div>
      </div>

      {selectedMeasure ? (
        <div className="mb-3 border-l-2 border-cyan-600 px-3 py-1 text-xs text-neutral-700">
          Compasso {selectedMeasure.measureNumber}: Fórmula {selectedMeasure.timeSignatureNumerator}
          /{selectedMeasure.timeSignatureDenominator}, início em{' '}
          {selectedMeasure.startTimeMs.toFixed(1)} ms, duração{' '}
          {selectedMeasure.durationMs.toFixed(1)} ms, andamento {selectedMeasure.tempoBpm} BPM.
        </div>
      ) : null}

      <div className="max-h-72 overflow-auto bg-white">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 border-b border-neutral-200 bg-white text-[11px] uppercase tracking-wider text-neutral-400">
            <tr>
              <th className="px-3 py-2 font-medium">Comp.</th>
              <th className="px-3 py-2 font-medium">Pulso</th>
              <th className="px-3 py-2 font-medium">Tempo (ms)</th>
              <th className="px-3 py-2 font-medium">Peça</th>
              <th className="px-3 py-2 font-medium">MIDI</th>
              <th className="px-3 py-2 font-medium">Detalhes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {notes.map((note) => {
              const metadata = getDrumPieceMetadata(note.piece);
              const simultaneousCount = chordCountById.get(note.chordGroupId) ?? 1;

              return (
                <tr key={note.id}>
                  <td className="px-3 py-1.5 font-mono text-neutral-700">
                    {note.measureIndex + 1}
                  </td>
                  <td className="px-3 py-1.5 font-mono text-neutral-700">
                    {note.beatPositionInMeasure}
                  </td>
                  <td className="px-3 py-1.5 font-mono text-cyan-700">
                    {note.targetTimeMs.toFixed(1)}
                  </td>
                  <td className="px-3 py-1.5 font-medium text-neutral-900">{metadata.label}</td>
                  <td className="px-3 py-1.5 font-mono text-neutral-500">{note.rawMidiNote}</td>
                  <td className="px-3 py-1.5 text-neutral-600">
                    <div className="flex flex-wrap gap-2">
                      {simultaneousCount > 1 ? (
                        <span className="text-[11px] text-neutral-500">
                          Simultânea ({simultaneousCount})
                        </span>
                      ) : null}
                      {note.isGhost ? (
                        <span className="text-[11px] text-neutral-400">Ghost</span>
                      ) : null}
                      {note.isAccent ? (
                        <span className="text-[11px] font-medium text-amber-700">Acento</span>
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
        <div className="mt-3 border-l-2 border-amber-500 px-3 py-1 text-xs text-amber-900">
          Notas MIDI ignoradas por não possuírem mapeamento padrão:{' '}
          {Array.from(new Set(timeline.unmappedNotes.map((item) => item.rawMidiNote))).join(', ')}.
        </div>
      ) : null}
    </section>
  );
}
