import { type PadMapping } from '../../domain/drum/padMapping.ts';
import type { MidiStateSnapshot } from '../../infrastructure/midi/drumInputPort.ts';
import type { MidiPlatformSupport } from '../../infrastructure/midi/platformSupport.ts';

interface MidiStatusPanelProps {
  readonly padMapping: PadMapping;
  readonly midiState: MidiStateSnapshot;
  readonly selectedDeviceId: string;
  readonly retriggerWindowMs: number;
  readonly platformSupport?: MidiPlatformSupport;
  readonly onSelectDevice: (deviceId: string) => void;
  readonly onChangeRetriggerWindowMs: (windowMs: number) => void;
}

export function MidiStatusPanel({
  padMapping,
  midiState,
  selectedDeviceId,
  retriggerWindowMs,
  platformSupport,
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
    <section className="bg-white">
      <div className="mb-3">
        <h2 className="text-sm font-semibold text-neutral-900">
          Diagnóstico MIDI e Calibração Base
        </h2>
        <p className="text-xs text-neutral-500">
          Hot-plug automático de entradas USB MIDI, leitura de CC4 e filtro anti-retrigger.
        </p>
      </div>

      {platformSupport ? (
        <div
          className={`mb-4 border-l-2 px-3 py-1.5 text-xs leading-relaxed ${
            platformSupport.isWebMidiAvailable
              ? 'border-cyan-600 text-neutral-800'
              : 'border-amber-500 text-amber-950'
          }`}
        >
          <div className="font-semibold">{platformSupport.headline}</div>
          <p className="mt-0.5 text-neutral-600">{platformSupport.guidance}</p>
        </div>
      ) : null}

      {midiState.errorMessage ? (
        <div className="mb-4 border-l-2 border-amber-500 px-3 py-1.5 text-xs leading-relaxed text-amber-900">
          {midiState.errorMessage}
        </div>
      ) : null}

      <div className="grid gap-5 border-b border-neutral-100 pb-4 sm:grid-cols-3">
        <div>
          <label
            htmlFor="midi-device-select"
            className="mb-1.5 block text-xs font-medium text-neutral-500"
          >
            Dispositivo de entrada
          </label>
          <select
            id="midi-device-select"
            value={selectedDeviceId}
            onChange={(event) => onSelectDevice(event.target.value)}
            className="w-full border-b border-neutral-200 bg-white py-1.5 text-sm text-neutral-900 outline-none focus:border-cyan-600"
          >
            <option value="all">Todos ({connectedDevices.length})</option>
            {midiState.devices.map((device) => (
              <option key={device.id} value={device.id}>
                {device.name} ({device.state === 'connected' ? 'Conectado' : 'Desconectado'})
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-[11px] text-neutral-400">
            {connectedDevices.length === 0
              ? 'Nenhuma bateria MIDI detectada.'
              : `${connectedDevices.length} entrada(s) pronta(s).`}
          </p>
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-medium text-neutral-500">
            Pedal de Chimbal (CC4)
          </span>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-neutral-900">{hiHatLabel}</span>
            <span className="font-mono text-xs text-neutral-500">
              Limiar {padMapping.hiHatCcThreshold}
            </span>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-neutral-100">
            <div
              className="h-full rounded-full bg-cyan-600 transition-all duration-100"
              style={{ width: `${cc4 === null ? 0 : Math.round((cc4 / 127) * 100)}%` }}
            />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="retrigger-slider" className="text-xs font-medium text-neutral-500">
              Anti-retrigger
            </label>
            <span className="font-mono text-xs font-semibold text-cyan-700">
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
            className="mt-1.5 w-full accent-cyan-600"
          />
          <p className="mt-1 text-[11px] text-neutral-400">
            Suprime vibrações duplas na mesma peça.
          </p>
        </div>
      </div>

      {midiState.devices.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-4 text-xs">
          {midiState.devices.map((device) => (
            <div key={device.id} className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  device.state === 'connected' ? 'bg-cyan-600' : 'bg-neutral-300'
                }`}
              />
              <span className="font-medium text-neutral-900">{device.name}</span>
              <span className="text-neutral-400">({device.manufacturer})</span>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
