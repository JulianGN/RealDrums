import { useDrumInput } from './application/useDrumInput.ts';
import { DrumSimulatorGrid } from './ui/components/DrumSimulatorGrid.tsx';
import { HeaderBar } from './ui/components/HeaderBar.tsx';
import { HitFeedTable } from './ui/components/HitFeedTable.tsx';
import { MidiStatusPanel } from './ui/components/MidiStatusPanel.tsx';

export function App() {
  const {
    midiState,
    selectedDeviceId,
    retriggerWindowMs,
    keyboardEnabled,
    simulatedVelocity,
    feedItems,
    activePieces,
    stats,
    connectMidi,
    selectDevice,
    updateRetriggerWindowMs,
    setKeyboardEnabled,
    setSimulatedVelocity,
    triggerSimulatedHit,
    clearFeed,
  } = useDrumInput();

  const connectedDeviceCount = midiState.devices.filter(
    (device) => device.state === 'connected',
  ).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <HeaderBar
        status={midiState.status}
        connectedDeviceCount={connectedDeviceCount}
        onReconnect={() => {
          void connectMidi();
        }}
      />

      <main className="mx-auto grid max-w-7xl gap-5 px-4 py-6 sm:px-6 lg:grid-cols-12">
        <div className="flex flex-col gap-5 lg:col-span-7">
          <MidiStatusPanel
            midiState={midiState}
            selectedDeviceId={selectedDeviceId}
            retriggerWindowMs={retriggerWindowMs}
            onSelectDevice={selectDevice}
            onChangeRetriggerWindowMs={updateRetriggerWindowMs}
          />

          <DrumSimulatorGrid
            activePieces={activePieces}
            keyboardEnabled={keyboardEnabled}
            simulatedVelocity={simulatedVelocity}
            onToggleKeyboard={setKeyboardEnabled}
            onChangeVelocity={setSimulatedVelocity}
            onTriggerPad={(piece) => triggerSimulatedHit(piece, 'pad-ui')}
          />
        </div>

        <div className="lg:col-span-5">
          <HitFeedTable feedItems={feedItems} stats={stats} onClear={clearFeed} />
        </div>
      </main>
    </div>
  );
}
