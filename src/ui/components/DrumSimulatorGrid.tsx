import { Keyboard } from 'lucide-react';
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
    <section className="border-t border-neutral-100 bg-white pt-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-neutral-900">Simulador de Pads e Teclado</h2>
          <p className="text-xs text-neutral-500">
            Dispara golpes no mesmo contrato do MIDI real para validar mapeamento e tempo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-neutral-700">
            <input
              type="checkbox"
              checked={keyboardEnabled}
              onChange={(event) => onToggleKeyboard(event.target.checked)}
              className="h-3.5 w-3.5 accent-cyan-600"
            />
            <Keyboard className="h-3.5 w-3.5 text-neutral-500" aria-hidden="true" />
            <span>Teclado</span>
          </label>

          <div className="flex items-center gap-2">
            <label htmlFor="sim-velocity-slider" className="text-xs text-neutral-500">
              Velocity
            </label>
            <input
              id="sim-velocity-slider"
              type="range"
              min={1}
              max={127}
              value={simulatedVelocity}
              onChange={(event) => onChangeVelocity(Number(event.target.value))}
              className="w-24 accent-cyan-600"
            />
            <span className="w-8 text-right font-mono text-xs font-semibold text-neutral-800">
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
              className={`group flex min-h-20 cursor-pointer flex-col justify-between rounded-md border p-3 text-left transition duration-100 active:scale-[0.98] ${
                isActive
                  ? 'border-cyan-600 bg-cyan-50/40'
                  : 'border-neutral-200/80 bg-white hover:border-cyan-500'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-semibold text-neutral-900">{item.label}</span>
                <span className="text-[10px] font-medium text-neutral-400">
                  {CATEGORY_LABEL[item.category]}
                </span>
              </div>

              <div className="mt-3 flex items-center justify-between text-[11px] text-neutral-500">
                <span className="font-mono text-cyan-700">{item.defaultKeyLabel}</span>
                <span className="font-mono">MIDI {primaryNote ?? '-'}</span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
