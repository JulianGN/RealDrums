import { type PadMapping } from '../../domain/drum/padMapping.ts';
import type { MidiStateSnapshot } from '../../infrastructure/midi/drumInputPort.ts';

interface MidiStatusPanelProps {
  readonly padMapping: PadMapping;
  readonly midiState: MidiStateSnapshot;
  readonly selectedDeviceId: string;
  readonly retriggerWindowMs: number;
  readonly onSelectDevice: (deviceId: string) => void;
  readonly onChangeRetriggerWindowMs: (windowMs: number) => void;
}

export function MidiStatusPanel({
  padMapping,
  midiState,
  selectedDeviceId,
  retriggerWindowMs,
  onSelectDevice,
  onChangeRetriggerWindowMs,
}: MidiStatusPanelProps) {
  const connectedDevices = midiState.devices.filter((device) => device.state === 'connected');
  const cc4 = midiState.hiHatPedalCc4;
  const hiHatLabel =
    cc4 === null
      ? 'Aguardando CC4'
      : cc4 >= padMapping.hiHatCcThreshold
        ? `Fechado (${cc4})`
        : `Aberto (${cc4})`;

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-white">Diagnóstico MIDI e Calibração Base</h2>
          <p className="text-xs text-slate-400">
            Hot-plug automático de entradas USB MIDI, leitura de CC4 e filtro anti-retrigger.
          </p>
        </div>
      </div>

      {midiState.errorMessage ? (
        <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-200">
          {midiState.errorMessage}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
          <label
            htmlFor="midi-device-select"
            className="mb-1.5 block text-xs font-medium text-slate-400"
          >
            Dispositivo de entrada
          </label>
          <select
            id="midi-device-select"
            value={selectedDeviceId}
            onChange={(event) => onSelectDevice(event.target.value)}
            className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
          >
            <option value="all">Todos os dispositivos ({connectedDevices.length})</option>
            {midiState.devices.map((device) => (
              <option key={device.id} value={device.id}>
                {device.name} ({device.state === 'connected' ? 'Conectado' : 'Desconectado'})
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-[11px] text-slate-500">
            {connectedDevices.length === 0
              ? 'Nenhuma bateria MIDI detectada. Use o simulador ao lado.'
              : `${connectedDevices.length} entrada(s) pronta(s) para receber Note On.`}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
          <span className="mb-1.5 block text-xs font-medium text-slate-400">
            Pedal de Chimbal (CC4)
          </span>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-100">{hiHatLabel}</span>
            <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-300">
              Limiar {padMapping.hiHatCcThreshold}
            </span>
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-sky-400 transition-all duration-100"
              style={{ width: `${cc4 === null ? 0 : Math.round((cc4 / 127) * 100)}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            Notas da zona de chimbal alternam aberto/fechado conforme o CC4.
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="retrigger-slider" className="text-xs font-medium text-slate-400">
              Filtro anti-retrigger
            </label>
            <span className="font-mono text-xs font-semibold text-sky-300">
              {retriggerWindowMs} ms
            </span>
          </div>
          <input
            id="retrigger-slider"
            type="range"
            min={0}
            max={80}
            step={1}
            value={retriggerWindowMs}
            onChange={(event) => onChangeRetriggerWindowMs(Number(event.target.value))}
            className="mt-1.5 w-full accent-sky-400"
          />
          <p className="mt-1.5 text-[11px] text-slate-500">
            Suprime vibrações duplas consecutivas na mesma peça dentro da janela.
          </p>
        </div>
      </div>

      {midiState.devices.length > 0 ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {midiState.devices.map((device) => (
            <div
              key={device.id}
              className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-xs"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  device.state === 'connected' ? 'bg-emerald-400' : 'bg-slate-500'
                }`}
              />
              <span className="font-medium text-slate-200">{device.name}</span>
              <span className="text-slate-500">({device.manufacturer})</span>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
