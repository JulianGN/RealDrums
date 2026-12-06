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
    <section className="flex h-full flex-col rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">Monitor de Golpes ao Vivo</h2>
          <p className="text-xs text-slate-400">
            Últimos eventos normalizados com nota MIDI, velocity e timestamp.
          </p>
        </div>

        <button
          type="button"
          onClick={onClear}
          disabled={feedItems.length === 0}
          className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Limpar histórico
        </button>
      </div>

      <div className="mb-4 grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2">
          <div className="text-[11px] text-slate-400">Aceitos</div>
          <div className="font-mono text-lg font-bold text-emerald-300">{stats.totalHits}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2">
          <div className="text-[11px] text-slate-400">Anti-retrigger</div>
          <div className="font-mono text-lg font-bold text-amber-300">{stats.filteredCount}</div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2">
          <div className="text-[11px] text-slate-400">Não mapeados</div>
          <div className="font-mono text-lg font-bold text-rose-300">{stats.unmappedCount}</div>
        </div>
      </div>

      {feedItems.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-4 py-12 text-center">
          <p className="text-sm font-medium text-slate-300">Nenhum golpe registrado ainda</p>
          <p className="mt-1 max-w-xs text-xs text-slate-500">
            Toque na bateria eletrônica conectada via USB ou use os pads e atalhos do simulador.
          </p>
        </div>
      ) : (
        <div className="max-h-[480px] flex-1 overflow-auto rounded-xl border border-slate-800 bg-slate-950/50">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 bg-slate-900/95 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-3 py-2.5 font-medium">Evento</th>
                <th className="px-3 py-2.5 font-medium">Origem</th>
                <th className="px-3 py-2.5 font-medium">MIDI</th>
                <th className="px-3 py-2.5 font-medium">Velocity</th>
                <th className="px-3 py-2.5 text-right font-medium">Tempo / Δt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {feedItems.map(({ uid, event, deltaFromPrevMs }) => {
                if (event.kind === 'hit') {
                  const metadata = getDrumPieceMetadata(event.hit.piece);
                  const velocityPercent = Math.round(event.hit.normalizedVelocity() * 100);

                  return (
                    <tr key={uid} className="hover:bg-slate-900/60">
                      <td className="px-3 py-2 font-medium text-slate-100">{metadata.label}</td>
                      <td className="px-3 py-2 text-slate-300">{SOURCE_LABEL[event.hit.source]}</td>
                      <td className="px-3 py-2 font-mono text-slate-300">{event.hit.midiNote}</td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-800">
                            <div
                              className="h-full rounded-full bg-emerald-400"
                              style={{ width: `${velocityPercent}%` }}
                            />
                          </div>
                          <span className="font-mono text-slate-300">{event.hit.velocity}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-slate-400">
                        <div>{formatTimestamp(event.hit.timestampMs)}</div>
                        {deltaFromPrevMs !== null ? (
                          <div className="text-[10px] text-sky-400">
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
                    <tr key={uid} className="bg-amber-500/5 text-amber-200">
                      <td className="px-3 py-2 font-medium">
                        {metadata.label} (suprimido por retrigger)
                      </td>
                      <td className="px-3 py-2">{SOURCE_LABEL[event.source]}</td>
                      <td className="px-3 py-2 font-mono">{event.midiNote}</td>
                      <td className="px-3 py-2 font-mono">{event.velocity}</td>
                      <td className="px-3 py-2 text-right font-mono">
                        {formatTimestamp(event.timestampMs)}
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr key={uid} className="bg-rose-500/5 text-rose-200">
                    <td className="px-3 py-2 font-medium">
                      Nota não mapeada (Ch {event.channel + 1})
                    </td>
                    <td className="px-3 py-2">MIDI USB</td>
                    <td className="px-3 py-2 font-mono">{event.midiNote}</td>
                    <td className="px-3 py-2 font-mono">{event.velocity}</td>
                    <td className="px-3 py-2 text-right font-mono">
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
