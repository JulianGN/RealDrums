import { Trash2 } from 'lucide-react';
import type { DrumFeedItem, DrumInputStats } from '../../application/useDrumInput.ts';
import type { DrumHitSource } from '../../domain/drum/drumHit.ts';
import { getDrumPieceMetadata } from '../../domain/drum/drumPiece.ts';

interface HitFeedTableProps {
  readonly feedItems: readonly DrumFeedItem[];
  readonly stats: DrumInputStats;
  readonly onClear: () => void;
}

const SOURCE_LABEL: Record<DrumHitSource, string> = {
  midi: 'MIDI USB',
  keyboard: 'Teclado',
  'pad-ui': 'Pad UI',
};

function formatTimestamp(ms: number): string {
  return `${ms.toFixed(1)} ms`;
}

export function HitFeedTable({ feedItems, stats, onClear }: HitFeedTableProps) {
  return (
    <section className="flex h-full flex-col bg-white">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">Monitor de Golpes</h2>
          <p className="text-xs text-neutral-500">
            Eventos normalizados com nota MIDI, velocity e timestamp.
          </p>
        </div>

        <button
          type="button"
          onClick={onClear}
          disabled={feedItems.length === 0}
          title="Limpar histórico de golpes"
          aria-label="Limpar histórico de golpes"
          className="inline-flex cursor-pointer items-center gap-1 px-1 text-xs font-medium text-cyan-700 transition hover:text-cyan-900 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Limpar</span>
        </button>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-6 border-b border-neutral-100 pb-2.5 text-xs">
        <div>
          <span className="text-neutral-400">Aceitos </span>
          <strong className="font-mono text-emerald-700">{stats.totalHits}</strong>
        </div>
        <div>
          <span className="text-neutral-400">Retrigger </span>
          <strong className="font-mono text-amber-700">{stats.filteredCount}</strong>
        </div>
        <div>
          <span className="text-neutral-400">Não mapeados </span>
          <strong className="font-mono text-rose-700">{stats.unmappedCount}</strong>
        </div>
      </div>

      {feedItems.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-4 py-12 text-center">
          <p className="text-sm font-medium text-neutral-700">Nenhum golpe registrado ainda</p>
          <p className="mt-1 max-w-xs text-xs text-neutral-400">
            Toque na bateria eletrônica conectada via USB ou use os pads e atalhos do simulador.
          </p>
        </div>
      ) : (
        <div className="max-h-[480px] flex-1 overflow-auto bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 border-b border-neutral-200 bg-white text-[11px] uppercase tracking-wider text-neutral-400">
              <tr>
                <th className="px-2 py-2 font-medium">Evento</th>
                <th className="px-2 py-2 font-medium">Origem</th>
                <th className="px-2 py-2 font-medium">MIDI</th>
                <th className="px-2 py-2 font-medium">Velocity</th>
                <th className="px-2 py-2 text-right font-medium">Tempo / Δt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {feedItems.map(({ uid, event, deltaFromPrevMs }) => {
                if (event.kind === 'hit') {
                  const metadata = getDrumPieceMetadata(event.hit.piece);
                  const velocityPercent = Math.round(event.hit.normalizedVelocity() * 100);

                  return (
                    <tr key={uid}>
                      <td className="px-2 py-2 font-medium text-neutral-900">{metadata.label}</td>
                      <td className="px-2 py-2 text-neutral-600">
                        {SOURCE_LABEL[event.hit.source]}
                      </td>
                      <td className="px-2 py-2 font-mono text-neutral-600">{event.hit.midiNote}</td>
                      <td className="px-2 py-2">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-14 overflow-hidden rounded-full bg-neutral-100">
                            <div
                              className="h-full rounded-full bg-cyan-600"
                              style={{ width: `${velocityPercent}%` }}
                            />
                          </div>
                          <span className="font-mono text-neutral-700">{event.hit.velocity}</span>
                        </div>
                      </td>
                      <td className="px-2 py-2 text-right font-mono text-neutral-500">
                        <div>{formatTimestamp(event.hit.timestampMs)}</div>
                        {deltaFromPrevMs !== null ? (
                          <div className="text-[10px] text-cyan-700">
                            +{deltaFromPrevMs.toFixed(1)} ms
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                }

                if (event.kind === 'retrigger_filtered') {
                  const metadata = getDrumPieceMetadata(event.piece);

                  return (
                    <tr key={uid} className="text-amber-800">
                      <td className="px-2 py-2 font-medium">{metadata.label} (retrigger)</td>
                      <td className="px-2 py-2">{SOURCE_LABEL[event.source]}</td>
                      <td className="px-2 py-2 font-mono">{event.midiNote}</td>
                      <td className="px-2 py-2 font-mono">{event.velocity}</td>
                      <td className="px-2 py-2 text-right font-mono">
                        {formatTimestamp(event.timestampMs)}
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr key={uid} className="text-rose-800">
                    <td className="px-2 py-2 font-medium">Não mapeada (Ch {event.channel + 1})</td>
                    <td className="px-2 py-2">MIDI USB</td>
                    <td className="px-2 py-2 font-mono">{event.midiNote}</td>
                    <td className="px-2 py-2 font-mono">{event.velocity}</td>
                    <td className="px-2 py-2 text-right font-mono">
                      {formatTimestamp(event.timestampMs)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
