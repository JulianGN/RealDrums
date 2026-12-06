import { Download, Maximize2, RefreshCw, WifiOff } from 'lucide-react';
import type { MidiConnectionStatus } from '../../infrastructure/midi/drumInputPort.ts';

export type AppTab = 'score' | 'pads' | 'midi';

interface HeaderBarProps {
  readonly activeTab: AppTab;
  readonly onSelectTab: (tab: AppTab) => void;
  readonly status: MidiConnectionStatus;
  readonly connectedDeviceCount: number;
  readonly onReconnect: () => void;
  readonly canInstallPwa: boolean;
  readonly isOffline: boolean;
  readonly isOfflineReady: boolean;
  readonly canEnterReadingMode: boolean;
  readonly onInstallPwa: () => void;
  readonly onEnterReadingMode: () => void;
}

const STATUS_BADGE: Record<
  MidiConnectionStatus,
  { readonly label: string; readonly dotClass: string; readonly textClass: string }
> = {
  idle: {
    label: 'MIDI ocioso',
    dotClass: 'bg-neutral-300',
    textClass: 'text-neutral-500',
  },
  connecting: {
    label: 'Conectando...',
    dotClass: 'bg-amber-500',
    textClass: 'text-amber-700',
  },
  connected: {
    label: 'MIDI ativo',
    dotClass: 'bg-cyan-600',
    textClass: 'text-cyan-700',
  },
  denied: {
    label: 'Permissão negada',
    dotClass: 'bg-rose-500',
    textClass: 'text-rose-700',
  },
  unsupported: {
    label: 'Sem Web MIDI',
    dotClass: 'bg-neutral-300',
    textClass: 'text-neutral-500',
  },
  error: {
    label: 'Erro MIDI',
    dotClass: 'bg-rose-500',
    textClass: 'text-rose-700',
  },
};

export function HeaderBar({
  activeTab,
  onSelectTab,
  status,
  connectedDeviceCount,
  onReconnect,
  canInstallPwa,
  isOffline,
  isOfflineReady,
  canEnterReadingMode,
  onInstallPwa,
  onEnterReadingMode,
}: HeaderBarProps) {
  const badge = STATUS_BADGE[status];

  return (
    <header className="border-b border-neutral-100 bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <div className="flex flex-wrap items-center gap-5 sm:gap-7">
          <div className="flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-cyan-600" />
            <h1 className="text-lg font-bold tracking-tight text-neutral-900">RealDrums</h1>
            {isOffline ? (
              <span
                title="Sem conexão (modo offline)"
                aria-label="Modo offline"
                className="inline-flex items-center text-neutral-500"
              >
                <WifiOff className="h-3.5 w-3.5" />
              </span>
            ) : isOfflineReady ? (
              <span
                title="Pronto para uso sem internet"
                className="hidden text-[11px] font-medium text-cyan-700 sm:inline"
              >
                Offline pronto
              </span>
            ) : null}
          </div>

          <nav aria-label="Navegação principal" className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onSelectTab('score')}
              className={`cursor-pointer border-b-2 px-3 py-2 text-xs font-semibold transition sm:text-sm ${
                activeTab === 'score'
                  ? 'border-cyan-600 text-cyan-700'
                  : 'border-transparent text-neutral-500 hover:text-neutral-900'
              }`}
            >
              Partitura
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('pads')}
              className={`cursor-pointer border-b-2 px-3 py-2 text-xs font-semibold transition sm:text-sm ${
                activeTab === 'pads'
                  ? 'border-cyan-600 text-cyan-700'
                  : 'border-transparent text-neutral-500 hover:text-neutral-900'
              }`}
            >
              Pads
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('midi')}
              className={`cursor-pointer border-b-2 px-3 py-2 text-xs font-semibold transition sm:text-sm ${
                activeTab === 'midi'
                  ? 'border-cyan-600 text-cyan-700'
                  : 'border-transparent text-neutral-500 hover:text-neutral-900'
              }`}
            >
              MIDI
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <span
            title={badge.label}
            className={`inline-flex items-center gap-1.5 text-xs font-medium ${badge.textClass}`}
          >
            <span className={`h-2 w-2 rounded-full ${badge.dotClass}`} />
            <span className="hidden sm:inline">
              {badge.label}
              {status === 'connected' ? ` (${connectedDeviceCount})` : ''}
            </span>
          </span>

          <button
            type="button"
            onClick={onReconnect}
            title={status === 'connected' ? 'Atualizar dispositivos MIDI' : 'Conectar MIDI'}
            aria-label={status === 'connected' ? 'Atualizar dispositivos MIDI' : 'Conectar MIDI'}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 px-1.5 text-xs font-medium text-cyan-700 transition hover:text-cyan-900"
          >
            <RefreshCw className="h-4 w-4" />
            <span className="hidden md:inline">
              {status === 'connected' ? 'Atualizar MIDI' : 'Conectar MIDI'}
            </span>
          </button>

          {canEnterReadingMode ? (
            <button
              type="button"
              onClick={onEnterReadingMode}
              title="Modo leitura em tela limpa (Esc para sair)"
              aria-label="Ativar modo leitura"
              className="inline-flex min-h-9 cursor-pointer items-center justify-center px-1.5 text-cyan-700 transition hover:text-cyan-900"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          ) : null}

          {canInstallPwa ? (
            <button
              type="button"
              onClick={onInstallPwa}
              title="Instalar RealDrums como aplicativo"
              aria-label="Instalar aplicativo"
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border border-cyan-600 bg-white px-2.5 py-1 text-xs font-semibold text-cyan-700 transition hover:bg-cyan-50/50"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Instalar</span>
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
