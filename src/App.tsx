import { useState } from 'react';
import { useDrumInput } from './application/useDrumInput.ts';
import { useScoreSession } from './application/useScoreSession.ts';
import { DrumSimulatorGrid } from './ui/components/DrumSimulatorGrid.tsx';
import { HeaderBar, type AppTab } from './ui/components/HeaderBar.tsx';
import { HitFeedTable } from './ui/components/HitFeedTable.tsx';
import { MidiStatusPanel } from './ui/components/MidiStatusPanel.tsx';
import { ScoreToolbar } from './ui/components/ScoreToolbar.tsx';
import { ScoreViewport } from './ui/components/ScoreViewport.tsx';
import { TimelineInspector } from './ui/components/TimelineInspector.tsx';

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('score');
  const [isInspectorOpen, setIsInspectorOpen] = useState<boolean>(false);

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

  const scoreSession = useScoreSession();

  const connectedDeviceCount = midiState.devices.filter(
    (device) => device.state === 'connected',
  ).length;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <HeaderBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        status={midiState.status}
        connectedDeviceCount={connectedDeviceCount}
        onReconnect={() => {
          void connectMidi();
        }}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className={activeTab === 'score' ? 'flex flex-col gap-5' : 'hidden'}>
          <ScoreToolbar
            hasScore={scoreSession.status === 'ready'}
            fileName={scoreSession.fileName}
            tracks={scoreSession.tracks}
            selectedTrackIndex={scoreSession.selectedTrackIndex}
            layoutMode={scoreSession.layoutMode}
            zoomScale={scoreSession.zoomScale}
            mappingMode={scoreSession.mappingMode}
            isInspectorOpen={isInspectorOpen}
            onSelectFile={(file) => {
              void scoreSession.loadFile(file);
            }}
            onLoadSample={scoreSession.loadSampleScore}
            onSelectTrack={scoreSession.selectTrack}
            onChangeLayoutMode={scoreSession.setLayoutMode}
            onChangeZoomScale={scoreSession.setZoomScale}
            onChangeMappingMode={scoreSession.setMappingMode}
            onToggleInspector={() => setIsInspectorOpen((prev) => !prev)}
          />

          <ScoreViewport
            containerRef={scoreSession.containerRef}
            status={scoreSession.status}
            layoutMode={scoreSession.layoutMode}
            isRendering={scoreSession.isRendering}
            errorMessage={scoreSession.errorMessage}
            onDropFile={(file) => {
              void scoreSession.loadFile(file);
            }}
            onLoadSample={scoreSession.loadSampleScore}
          />

          {isInspectorOpen && scoreSession.timeline ? (
            <TimelineInspector timeline={scoreSession.timeline} />
          ) : null}
        </div>

        <div className={activeTab === 'midi' ? 'grid gap-5 lg:grid-cols-12' : 'hidden'}>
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
        </div>
      </main>
    </div>
  );
}
