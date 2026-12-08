import { X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDrumInput } from './application/useDrumInput.ts';
import { usePracticeSession } from './application/usePracticeSession.ts';
import { usePwaStatus } from './application/usePwaStatus.ts';
import { useScoreSession } from './application/useScoreSession.ts';
import { useUserSettings } from './application/useUserSettings.ts';
import { detectCurrentBrowserMidiSupport } from './infrastructure/midi/platformSupport.ts';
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
  const [readingMode, setReadingMode] = useState<boolean>(false);
  const [platformNoticeDismissed, setPlatformNoticeDismissed] = useState<boolean>(false);

  const userSettings = useUserSettings();
  const pwa = usePwaStatus();
  const platformSupport = useMemo(() => detectCurrentBrowserMidiSupport(), []);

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
    backingTrack: scoreSession.backingTrackController,
    persistedSettings: userSettings.settings,
    onPersistSettings: userSettings.updateSettings,
  });

  const { playbackState, pause, play } = practiceSession;
  const isScoreReady = scoreSession.status === 'ready' && scoreSession.timeline !== null;
  const isReadingModeActive = readingMode && activeTab === 'score' && isScoreReady;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Escape' && isReadingModeActive) {
        setReadingMode(false);
        return;
      }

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
  }, [
    activeTab,
    isReadingModeActive,
    scoreSession.status,
    scoreSession.isRendering,
    playbackState,
    pause,
    play,
  ]);

  const connectedDeviceCount = useMemo(
    () => midiState.devices.filter((device) => device.state === 'connected').length,
    [midiState.devices],
  );

  const {
    playbackLoop,
    rewindConfig,
    setLoopAll,
    setLoopMeasure,
    setLoopNone,
    currentMeasureIndex,
  } = practiceSession;

  const loopRange = useMemo(() => {
    if (playbackLoop.mode === 'measure' || playbackLoop.mode === 'range') {
      return {
        startMeasureIndex: playbackLoop.startMeasureIndex,
        endMeasureIndex: playbackLoop.endMeasureIndex,
      };
    }
    if (
      rewindConfig.enabled &&
      rewindConfig.mode === 'passage' &&
      rewindConfig.passageStrategy === 'loop_ab'
    ) {
      return {
        startMeasureIndex: rewindConfig.loopStartMeasureIndex,
        endMeasureIndex: rewindConfig.loopEndMeasureIndex,
      };
    }
    return null;
  }, [playbackLoop, rewindConfig]);

  const handleToggleQuickLoop = useCallback(() => {
    if (playbackLoop.mode === 'none') {
      setLoopAll();
    } else if (playbackLoop.mode === 'all') {
      setLoopMeasure(currentMeasureIndex);
    } else {
      setLoopNone();
    }
  }, [playbackLoop.mode, currentMeasureIndex, setLoopAll, setLoopMeasure, setLoopNone]);

  const { loadFile } = scoreSession;
  const handleDropFile = useCallback(
    (file: File) => {
      void loadFile(file);
    },
    [loadFile],
  );

  const handlePlay = useCallback(() => {
    void play();
  }, [play]);

  const handleExitReadingMode = useCallback(() => {
    setReadingMode(false);
  }, []);

  const handleEnterReadingMode = useCallback(() => {
    setReadingMode(true);
  }, []);

  const handleToggleInspector = useCallback(() => {
    setIsInspectorOpen((prev) => !prev);
  }, []);

  const handleReconnectMidi = useCallback(() => {
    void connectMidi();
  }, [connectMidi]);

  const handleInstallPwa = useCallback(() => {
    void pwa.promptInstall();
  }, [pwa]);

  const showPlatformBanner =
    !platformNoticeDismissed &&
    !isReadingModeActive &&
    (platformSupport.kind === 'ios_safari' || platformSupport.kind === 'insecure_context');

  return (
    <div className="min-h-screen bg-white text-neutral-900">
      {!isReadingModeActive ? (
        <HeaderBar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          status={midiState.status}
          connectedDeviceCount={connectedDeviceCount}
          onReconnect={handleReconnectMidi}
          canInstallPwa={pwa.canInstall}
          isOffline={pwa.isOffline}
          isOfflineReady={pwa.isOfflineReady}
          canEnterReadingMode={activeTab === 'score' && isScoreReady}
          onInstallPwa={handleInstallPwa}
          onEnterReadingMode={handleEnterReadingMode}
        />
      ) : null}

      <main
        className={
          isReadingModeActive
            ? 'mx-auto max-w-7xl px-2 py-2 sm:px-4'
            : 'mx-auto max-w-7xl px-4 py-4 sm:px-6'
        }
      >
        {pwa.needRefresh && !isReadingModeActive ? (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-l-2 border-cyan-600 px-3 py-1.5 text-xs text-neutral-900">
            <span>Nova versão do RealDrums disponível offline.</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  void pwa.applyUpdate();
                }}
                className="cursor-pointer font-semibold text-cyan-700 hover:text-cyan-900"
              >
                Atualizar agora
              </button>
              <button
                type="button"
                onClick={pwa.dismissNotifications}
                className="cursor-pointer font-medium text-cyan-700 hover:text-cyan-900"
              >
                Depois
              </button>
            </div>
          </div>
        ) : null}

        {showPlatformBanner ? (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-l-2 border-amber-500 px-3 py-1.5 text-xs text-amber-950">
            <div>
              <strong>{platformSupport.headline}:</strong> {platformSupport.guidance}
            </div>
            <button
              type="button"
              onClick={() => setPlatformNoticeDismissed(true)}
              aria-label="Fechar aviso"
              className="cursor-pointer p-0.5 text-cyan-700 hover:text-cyan-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {userSettings.recoveredNotice && !isReadingModeActive ? (
          <div className="mb-3 flex items-center justify-between gap-3 border-l-2 border-amber-500 px-3 py-1.5 text-xs text-amber-950">
            <span>
              Preferências salvas anteriormente estavam corrompidas e foram restauradas para o
              padrão com segurança.
            </span>
            <button
              type="button"
              onClick={userSettings.dismissRecoveredNotice}
              aria-label="Fechar aviso"
              className="cursor-pointer p-0.5 text-cyan-700 hover:text-cyan-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        <div
          className={
            activeTab === 'score'
              ? isReadingModeActive
                ? 'flex flex-col gap-2'
                : 'flex flex-col gap-2'
              : 'hidden'
          }
        >
          {!isReadingModeActive ? (
            <ScoreToolbar
              hasScore={scoreSession.status === 'ready'}
              fileName={scoreSession.fileName}
              tracks={scoreSession.tracks}
              selectedTrackIndex={scoreSession.selectedTrackIndex}
              layoutMode={scoreSession.layoutMode}
              zoomScale={scoreSession.zoomScale}
              mappingMode={scoreSession.mappingMode}
              isInspectorOpen={isInspectorOpen}
              onSelectFile={handleDropFile}
              onLoadSample={scoreSession.loadSampleScore}
              onSelectTrack={scoreSession.selectTrack}
              onChangeLayoutMode={scoreSession.setLayoutMode}
              onChangeZoomScale={scoreSession.setZoomScale}
              onChangeMappingMode={scoreSession.setMappingMode}
              onToggleInspector={handleToggleInspector}
            />
          ) : null}

          {isScoreReady && scoreSession.timeline ? (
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
              backingTrackEnabled={practiceSession.backingTrackEnabled}
              backingTrackVolume={practiceSession.backingTrackVolume}
              backingTrackOffsetMs={practiceSession.backingTrackOffsetMs}
              mixerTracks={scoreSession.mixerTracks}
              soundFontStatus={scoreSession.soundFontStatus}
              soundFontProgress={scoreSession.soundFontProgress}
              hasNonPercussionTracks={scoreSession.hasNonPercussionTracks}
              perfectWindowMs={practiceSession.perfectWindowMs}
              toleranceWindowMs={practiceSession.toleranceWindowMs}
              rewindConfig={practiceSession.rewindConfig}
              rewindBanner={practiceSession.rewindBanner}
              playbackLoop={practiceSession.playbackLoop}
              summary={practiceSession.summary}
              subscribeToCursorFrame={practiceSession.subscribeToCursorFrame}
              compactMode={isReadingModeActive}
              onExitReadingMode={handleExitReadingMode}
              onPlay={handlePlay}
              onPause={practiceSession.pause}
              onStop={practiceSession.stop}
              onChangeCountInBars={practiceSession.setCountInBars}
              onChangePlaybackRate={practiceSession.setPlaybackRate}
              onChangeManualBpm={practiceSession.setManualBpm}
              onChangeOffsetMs={practiceSession.setOffsetMs}
              onToggleMetronomeMute={practiceSession.setMetronomeMuted}
              onChangeMetronomeVolume={practiceSession.setMetronomeVolume}
              onToggleBackingTrack={practiceSession.setBackingTrackEnabled}
              onChangeBackingTrackVolume={practiceSession.setBackingTrackVolume}
              onChangeBackingTrackOffsetMs={practiceSession.setBackingTrackOffsetMs}
              onToggleTrackMute={scoreSession.setTrackMuted}
              onToggleTrackSolo={scoreSession.setTrackSolo}
              onChangeTrackVolume={scoreSession.setTrackVolume}
              onChangeTolerance={practiceSession.setToleranceWindows}
              onToggleRewindEnabled={practiceSession.toggleRewindEnabled}
              onUpdateRewindConfig={practiceSession.updateRewindConfig}
              onDismissRewindBanner={practiceSession.dismissRewindBanner}
              onToggleQuickLoop={handleToggleQuickLoop}
              onSetLoopNone={practiceSession.setLoopNone}
              onSetLoopAll={practiceSession.setLoopAll}
              onSetLoopRange={practiceSession.setLoopRange}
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
            playbackLoopMode={practiceSession.playbackLoop.mode}
            currentMeasureIndex={practiceSession.currentMeasureIndex}
            countInProgress={practiceSession.countInProgress}
            isPlaying={practiceSession.playbackState === 'playing'}
            subscribeToCursorFrame={practiceSession.subscribeToCursorFrame}
            onClickMeasure={practiceSession.seekToMeasure}
            onSetLoopMeasure={practiceSession.setLoopMeasure}
            onSetLoopRange={practiceSession.setLoopRange}
            onSetLoopAll={practiceSession.setLoopAll}
            onClearLoop={practiceSession.setLoopNone}
            onDropFile={handleDropFile}
            onLoadSample={scoreSession.loadSampleScore}
          />

          {!isReadingModeActive && isInspectorOpen && scoreSession.timeline ? (
            <TimelineInspector timeline={scoreSession.timeline} />
          ) : null}
        </div>

        {activeTab === 'pads' ? (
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
        ) : null}

        {activeTab === 'midi' ? (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="flex flex-col gap-6 lg:col-span-7">
              <MidiStatusPanel
                padMapping={userSettings.padMapping}
                midiState={midiState}
                selectedDeviceId={selectedDeviceId}
                retriggerWindowMs={retriggerWindowMs}
                platformSupport={platformSupport}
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
        ) : null}
      </main>
    </div>
  );
}
