import {
  DRUM_PIECE_CATALOG,
  type DrumPiece,
  type DrumPieceCategory,
} from '../../domain/drum/drumPiece.ts';
import { type PadMapping } from '../../domain/drum/padMapping.ts';

interface DrumSimulatorGridProps {
  readonly padMapping: PadMapping;
  readonly activePieces: Partial<Record<DrumPiece, number>>;
  readonly keyboardEnabled: boolean;
  readonly simulatedVelocity: number;
  readonly onToggleKeyboard: (enabled: boolean) => void;
  readonly onChangeVelocity: (velocity: number) => void;
  readonly onTriggerPad: (piece: DrumPiece) => void;
}

const CATEGORY_LABEL: Record<DrumPieceCategory, string> = {
  core: 'Base',
  tom: 'Tons',
  cymbal: 'Pratos',
};

const CATEGORY_BORDER: Record<DrumPieceCategory, string> = {
  core: 'border-sky-500/30 hover:border-sky-400',
  tom: 'border-violet-500/30 hover:border-violet-400',
  cymbal: 'border-amber-500/30 hover:border-amber-400',
};

export function DrumSimulatorGrid({
  padMapping,
  activePieces,
  keyboardEnabled,
  simulatedVelocity,
  onToggleKeyboard,
  onChangeVelocity,
  onTriggerPad,
}: DrumSimulatorGridProps) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">Simulador de Pads e Teclado</h2>
          <p className="text-xs text-slate-400">
            Dispara golpes no mesmo contrato do MIDI real para validar mapeamento e tempo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-200">
            <input
              type="checkbox"
              checked={keyboardEnabled}
              onChange={(event) => onToggleKeyboard(event.target.checked)}
              className="h-4 w-4 rounded border-slate-700 bg-slate-950 accent-sky-400"
            />
            <span>Atalhos de teclado</span>
          </label>

          <div className="flex items-center gap-2">
            <label htmlFor="sim-velocity-slider" className="text-xs text-slate-400">
              Velocity
            </label>
            <input
              id="sim-velocity-slider"
              type="range"
              min={1}
              max={127}
              value={simulatedVelocity}
              onChange={(event) => onChangeVelocity(Number(event.target.value))}
              className="w-24 accent-sky-400"
            />
            <span className="w-8 text-right font-mono text-xs font-semibold text-slate-200">
              {simulatedVelocity}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
        {DRUM_PIECE_CATALOG.map((item) => {
          const isActive = activePieces[item.piece] !== undefined;
          const primaryNote = padMapping.getPrimaryMidiNote(item.piece);

          return (
            <button
              key={item.piece}
              type="button"
              onClick={() => onTriggerPad(item.piece)}
              className={`group flex cursor-pointer flex-col justify-between rounded-xl border p-3 text-left transition duration-100 active:scale-[0.98] ${
                isActive
                  ? 'border-emerald-400 bg-emerald-500/20 shadow-[0_0_20px_rgba(16,185,129,0.25)]'
                  : `bg-slate-950/70 ${CATEGORY_BORDER[item.category]}`
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-semibold text-slate-100">{item.label}</span>
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                  {CATEGORY_LABEL[item.category]}
                </span>
              </div>

              <div className="mt-3 flex items-center justify-between text-[11px] text-slate-400">
                <span className="rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 font-mono text-slate-300">
                  {item.defaultKeyLabel}
                </span>
                <span className="font-mono">MIDI {primaryNote ?? '-'}</span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
