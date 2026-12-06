import { useEffect, useState } from 'react';
import { useDrumInput } from './application/useDrumInput.ts';
import { usePracticeSession } from './application/usePracticeSession.ts';
import { useScoreSession } from './application/useScoreSession.ts';
import { useUserSettings } from './application/useUserSettings.ts';
import { DrumSimulatorGrid } from './ui/components/DrumSimulatorGrid.tsx';
import { HeaderBar, type AppTab } from './ui/components/HeaderBar.tsx';
import { HitFeedTable } from './ui/components/HitFeedTable.tsx';
import { MidiStatusPanel } from './ui/components/MidiStatusPanel.tsx';
import { PadMappingPanel } from './ui/components/PadMappingPanel.tsx';
import { ScoreToolbar } from './ui/components/ScoreToolbar.tsx';
import { ScoreViewport } from './ui/components/ScoreViewport.tsx';
import { TimelineInspector } from './ui/components/TimelineInspector.tsx';
import { TransportBar } from './ui/components/TransportBar.tsx';

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('score');
  const [isInspectorOpen, setIsInspectorOpen] = useState<boolean>(false);

  const userSettings = useUserSettings();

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
    subscribeToHits,
    subscribeToRawMidiNoteOn,
  } = useDrumInput({
    padMapping: userSettings.padMapping,
    retriggerWindowMs: userSettings.settings.retriggerWindowMs,
    onChangeRetriggerWindowMs: (windowMs) => {
      userSettings.updateSettings({ retriggerWindowMs: windowMs });
    },
  });

  const scoreSession = useScoreSession({
    layoutMode: userSettings.settings.scoreLayoutMode,
    mappingMode: userSettings.settings.scoreMappingMode,
    onChangeLayoutMode: (mode) => {
      userSettings.updateSettings({ scoreLayoutMode: mode });
    },
    onChangeMappingMode: (mode) => {
      userSettings.updateSettings({ scoreMappingMode: mode });
    },
  });

  const practiceSession = usePracticeSession({
    timeline: scoreSession.timeline,
    visualLayout: scoreSession.visualLayout,
    subscribeToHits,
    persistedSettings: userSettings.settings,
    onPersistSettings: userSettings.updateSettings,
  });

  const { playbackState, pause, play } = practiceSession;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat) {
        return;
      }
      if (event.ctrlKey || event.altKey || event.metaKey) {
        return;
      }
      if (activeTab !== 'score' || scoreSession.status !== 'ready' || scoreSession.isRendering) {
        return;
      }

      const target = event.target;
      if (target instanceof HTMLElement) {
        const tagName = target.tagName;
        if (
          target.isContentEditable ||
          tagName === 'INPUT' ||
          tagName === 'TEXTAREA' ||
          tagName === 'SELECT'
        ) {
          return;
        }
      }

      event.preventDefault();
      if (playbackState === 'playing' || playbackState === 'counting_in') {
        pause();
      } else {
        void play();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeTab, scoreSession.status, scoreSession.isRendering, playbackState, pause, play]);

  const connectedDeviceCount = midiState.devices.filter(
    (device) => device.state === 'connected',
  ).length;

  const loopRange =
    practiceSession.rewindConfig.enabled &&
    practiceSession.rewindConfig.mode === 'passage' &&
    practiceSession.rewindConfig.passageStrategy === 'loop_ab'
      ? {
          startMeasureIndex: practiceSession.rewindConfig.loopStartMeasureIndex,
          endMeasureIndex: practiceSession.rewindConfig.loopEndMeasureIndex,
        }
      : null;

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
        {userSettings.recoveredNotice ? (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-xs text-amber-100">
            <span>
              Preferências salvas anteriormente estavam corrompidas e foram restauradas para o
              padrão com segurança.
            </span>
            <button
              type="button"
              onClick={userSettings.dismissRecoveredNotice}
              className="cursor-pointer rounded px-2 py-0.5 font-semibold hover:bg-white/10"
            >
              Fechar
            </button>
          </div>
        ) : null}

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

          {scoreSession.status === 'ready' && scoreSession.timeline ? (
            <TransportBar
              disabled={scoreSession.isRendering}
              playbackState={practiceSession.playbackState}
              countInBars={practiceSession.countInBars}
              countInProgress={practiceSession.countInProgress}
              totalMeasures={scoreSession.timeline.measures.length}
              currentMeasureIndex={practiceSession.currentMeasureIndex}
              currentTimeMs={practiceSession.currentTimeMs}
              totalDurationMs={scoreSession.timeline.getTotalDurationMs()}
              playbackRate={practiceSession.playbackRate}
              effectiveBpm={practiceSession.effectiveBpm}
              offsetMs={practiceSession.offsetMs}
              metronomeMuted={practiceSession.metronomeMuted}
              metronomeVolume={practiceSession.metronomeVolume}
              perfectWindowMs={practiceSession.perfectWindowMs}
              toleranceWindowMs={practiceSession.toleranceWindowMs}
              rewindConfig={practiceSession.rewindConfig}
              rewindBanner={practiceSession.rewindBanner}
              summary={practiceSession.summary}
              onPlay={() => {
                void practiceSession.play();
              }}
              onPause={practiceSession.pause}
              onStop={practiceSession.stop}
              onChangeCountInBars={practiceSession.setCountInBars}
              onChangePlaybackRate={practiceSession.setPlaybackRate}
              onChangeManualBpm={practiceSession.setManualBpm}
              onChangeOffsetMs={practiceSession.setOffsetMs}
              onToggleMetronomeMute={practiceSession.setMetronomeMuted}
              onChangeMetronomeVolume={practiceSession.setMetronomeVolume}
              onChangeTolerance={practiceSession.setToleranceWindows}
              onToggleRewindEnabled={practiceSession.toggleRewindEnabled}
              onUpdateRewindConfig={practiceSession.updateRewindConfig}
              onDismissRewindBanner={practiceSession.dismissRewindBanner}
            />
          ) : null}

          <ScoreViewport
            containerRef={scoreSession.containerRef}
            status={scoreSession.status}
            layoutMode={scoreSession.layoutMode}
            isRendering={scoreSession.isRendering}
            errorMessage={scoreSession.errorMessage}
            visualLayout={scoreSession.visualLayout}
            timeline={scoreSession.timeline}
            evaluations={practiceSession.evaluations}
            evaluationVersion={practiceSession.evaluationVersion}
            loopRange={loopRange}
            countInProgress={practiceSession.countInProgress}
            isPlaying={practiceSession.playbackState === 'playing'}
            subscribeToCursorFrame={practiceSession.subscribeToCursorFrame}
            onClickMeasure={practiceSession.seekToMeasure}
            onDropFile={(file) => {
              void scoreSession.loadFile(file);
            }}
            onLoadSample={scoreSession.loadSampleScore}
          />

          {isInspectorOpen && scoreSession.timeline ? (
            <TimelineInspector timeline={scoreSession.timeline} />
          ) : null}
        </div>

        <div className={activeTab === 'pads' ? 'block' : 'hidden'}>
          <PadMappingPanel
            padMapping={userSettings.padMapping}
            settings={userSettings.settings}
            hiHatPedalCc4={midiState.hiHatPedalCc4}
            subscribeToRawMidiNoteOn={subscribeToRawMidiNoteOn}
            onUpdatePadMapping={userSettings.updatePadMapping}
            onResetPadMapping={userSettings.resetPadMappingToGm}
            onResetAllSettings={userSettings.resetAllSettings}
            onUpdateSettings={userSettings.updateSettings}
            onExportProfileJson={userSettings.exportProfileJson}
            onImportProfileJson={userSettings.importProfileJson}
          />
        </div>

        <div className={activeTab === 'midi' ? 'grid gap-5 lg:grid-cols-12' : 'hidden'}>
          <div className="flex flex-col gap-5 lg:col-span-7">
            <MidiStatusPanel
              padMapping={userSettings.padMapping}
              midiState={midiState}
              selectedDeviceId={selectedDeviceId}
              retriggerWindowMs={retriggerWindowMs}
              onSelectDevice={selectDevice}
              onChangeRetriggerWindowMs={updateRetriggerWindowMs}
            />

            <DrumSimulatorGrid
              padMapping={userSettings.padMapping}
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
