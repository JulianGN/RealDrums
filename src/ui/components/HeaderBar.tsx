import type { MidiConnectionStatus } from '../../infrastructure/midi/drumInputPort.ts';

export type AppTab = 'score' | 'pads' | 'midi';

interface HeaderBarProps {
  readonly activeTab: AppTab;
  readonly onSelectTab: (tab: AppTab) => void;
  readonly status: MidiConnectionStatus;
  readonly connectedDeviceCount: number;
  readonly onReconnect: () => void;
}

const STATUS_BADGE: Record<
  MidiConnectionStatus,
  { readonly label: string; readonly classes: string }
> = {
  idle: {
    label: 'MIDI ocioso',
    classes: 'border-slate-700 bg-slate-800/80 text-slate-300',
  },
  connecting: {
    label: 'Conectando MIDI...',
    classes: 'border-amber-500/40 bg-amber-500/15 text-amber-200',
  },
  connected: {
    label: 'Web MIDI ativo',
    classes: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200',
  },
  denied: {
    label: 'Permissão negada',
    classes: 'border-rose-500/40 bg-rose-500/15 text-rose-200',
  },
  unsupported: {
    label: 'Web MIDI indisponível',
    classes: 'border-amber-500/40 bg-amber-500/15 text-amber-200',
  },
  error: {
    label: 'Erro MIDI',
    classes: 'border-rose-500/40 bg-rose-500/15 text-rose-200',
  },
};

export function HeaderBar({
  activeTab,
  onSelectTab,
  status,
  connectedDeviceCount,
  onReconnect,
}: HeaderBarProps) {
  const badge = STATUS_BADGE[status];

  return (
    <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">RealDrums</h1>
            <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 text-xs font-medium text-sky-300">
              Etapa 5: Pads e Calibração
            </span>
          </div>
          <p className="text-sm text-slate-400">
            Leitura real de partitura de bateria com avaliação rítmica via USB MIDI
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <nav
            aria-label="Navegação principal"
            className="flex rounded-xl border border-slate-800 bg-slate-950/80 p-1"
          >
            <button
              type="button"
              onClick={() => onSelectTab('score')}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'score'
                  ? 'bg-sky-500/20 text-sky-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Partitura
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('pads')}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'pads'
                  ? 'bg-sky-500/20 text-sky-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Pads e Calibração
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('midi')}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'midi'
                  ? 'bg-sky-500/20 text-sky-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Diagnóstico MIDI
            </button>
          </nav>

          <span
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${badge.classes}`}
          >
            <span className="h-2 w-2 rounded-full bg-current" />
            <span>
              {badge.label}
              {status === 'connected' ? ` (${connectedDeviceCount} disp.)` : ''}
            </span>
          </span>

          <button
            type="button"
            onClick={onReconnect}
            className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-sm font-medium text-slate-100 transition hover:border-sky-500/60 hover:bg-slate-700 active:scale-[0.99]"
          >
            {status === 'connected' ? 'Atualizar MIDI' : 'Conectar MIDI'}
          </button>
        </div>
      </div>
    </header>
  );
}
