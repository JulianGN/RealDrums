import { useEffect, useRef, useState } from 'react';
import {
  DRUM_PIECE_CATALOG,
  getDrumPieceMetadata,
  type DrumPiece,
} from '../../domain/drum/drumPiece.ts';
import type { PadMapping } from '../../domain/drum/padMapping.ts';
import type { UserSettings } from '../../domain/settings/userSettings.ts';
import type { RawMidiNoteOnEvent } from '../../infrastructure/midi/drumInputPort.ts';

interface PadMappingPanelProps {
  readonly padMapping: PadMapping;
  readonly settings: UserSettings;
  readonly hiHatPedalCc4: number | null;
  readonly subscribeToRawMidiNoteOn: (listener: (event: RawMidiNoteOnEvent) => void) => () => void;
  readonly onUpdatePadMapping: (nextMapping: PadMapping) => void;
  readonly onResetPadMapping: () => void;
  readonly onResetAllSettings: () => void;
  readonly onUpdateSettings: (partial: Partial<UserSettings>) => void;
  readonly onExportProfileJson: () => string;
  readonly onImportProfileJson: (
    jsonText: string,
  ) => { readonly ok: true } | { readonly ok: false; readonly error: string };
}

export function PadMappingPanel({
  padMapping,
  settings,
  hiHatPedalCc4,
  subscribeToRawMidiNoteOn,
  onUpdatePadMapping,
  onResetPadMapping,
  onResetAllSettings,
  onUpdateSettings,
  onExportProfileJson,
  onImportProfileJson,
}: PadMappingPanelProps) {
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [learningPiece, setLearningPiece] = useState<DrumPiece | null>(null);
  const [manualNoteByPiece, setManualNoteByPiece] = useState<Partial<Record<DrumPiece, string>>>(
    {},
  );
  const [profileNameDraft, setProfileNameDraft] = useState<string>(padMapping.name);
  const [feedback, setFeedback] = useState<{
    readonly tone: 'success' | 'error';
    readonly text: string;
  } | null>(null);

  useEffect(() => {
    setProfileNameDraft(padMapping.name);
  }, [padMapping.name]);

  useEffect(() => {
    if (!learningPiece) {
      return;
    }

    return subscribeToRawMidiNoteOn((rawEvent) => {
      const pieceLabel = getDrumPieceMetadata(learningPiece).label;
      onUpdatePadMapping(padMapping.withNoteAssigned(rawEvent.midiNote, learningPiece));
      setLearningPiece(null);
      setFeedback({
        tone: 'success',
        text: `Nota MIDI ${rawEvent.midiNote} (${rawEvent.deviceName}) vinculada a ${pieceLabel}.`,
      });
    });
  }, [learningPiece, padMapping, onUpdatePadMapping, subscribeToRawMidiNoteOn]);

  const handleSaveProfileName = () => {
    const trimmed = profileNameDraft.trim();
    if (!trimmed) {
      setProfileNameDraft(padMapping.name);
      return;
    }
    if (trimmed !== padMapping.name) {
      onUpdatePadMapping(padMapping.withName(trimmed));
      setFeedback({ tone: 'success', text: `Nome do perfil atualizado para "${trimmed}".` });
    }
  };

  const handleExport = () => {
    const jsonText = onExportProfileJson();
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = padMapping.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    link.href = url;
    link.download = `realdrums-${safeName || 'perfil'}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setFeedback({ tone: 'success', text: 'Perfil exportado em JSON com sucesso.' });
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      const result = onImportProfileJson(text);
      if (result.ok) {
        setFeedback({ tone: 'success', text: `Perfil "${file.name}" importado e salvo.` });
      } else {
        setFeedback({ tone: 'error', text: result.error });
      }
    } catch {
      setFeedback({ tone: 'error', text: 'Não foi possível ler o arquivo selecionado.' });
    }
  };

  const handleAddManualNote = (piece: DrumPiece) => {
    const rawValue = (manualNoteByPiece[piece] ?? '').trim();
    const parsed = Number(rawValue);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 127 || rawValue === '') {
      setFeedback({
        tone: 'error',
        text: 'Informe uma nota MIDI inteira válida entre 0 e 127.',
      });
      return;
    }

    onUpdatePadMapping(padMapping.withNoteAssigned(parsed, piece));
    setManualNoteByPiece((prev) => ({ ...prev, [piece]: '' }));
    setFeedback({
      tone: 'success',
      text: `Nota MIDI ${parsed} adicionada a ${getDrumPieceMetadata(piece).label}.`,
    });
  };

  const cc4StatusLabel =
    hiHatPedalCc4 === null
      ? 'Aguardando CC4'
      : hiHatPedalCc4 >= padMapping.hiHatCcThreshold
        ? `Fechado (${hiHatPedalCc4})`
        : `Aberto (${hiHatPedalCc4})`;

  const zoneNotes = padMapping.getHiHatZoneNotes();

  return (
    <div className="flex flex-col gap-5">
      <input
        ref={importInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) {
            void handleImportFile(file);
          }
          event.target.value = '';
        }}
      />

      {feedback ? (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs ${
            feedback.tone === 'success'
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-100'
              : 'border-rose-500/40 bg-rose-500/15 text-rose-100'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="cursor-pointer rounded px-2 py-0.5 font-semibold hover:bg-white/10"
          >
            Fechar
          </button>
        </div>
      ) : null}

      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-1 flex-col gap-1.5 sm:max-w-sm">
            <label htmlFor="drum-profile-name" className="text-xs font-medium text-slate-400">
              Nome do perfil de bateria (salvo automaticamente)
            </label>
            <div className="flex gap-2">
              <input
                id="drum-profile-name"
                type="text"
                value={profileNameDraft}
                onChange={(event) => setProfileNameDraft(event.target.value)}
                onBlur={handleSaveProfileName}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    handleSaveProfileName();
                  }
                }}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-sky-500"
              />
              <button
                type="button"
                onClick={handleSaveProfileName}
                className="cursor-pointer rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
              >
                Salvar
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExport}
              className="cursor-pointer rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-100 hover:bg-slate-700"
            >
              Exportar perfil (.json)
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              className="cursor-pointer rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-100 hover:bg-slate-700"
            >
              Importar perfil (.json)
            </button>
            <button
              type="button"
              onClick={() => {
                onResetPadMapping();
                setLearningPiece(null);
                setFeedback({
                  tone: 'success',
                  text: 'Mapa de pads restaurado para General MIDI padrão.',
                });
              }}
              className="cursor-pointer rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-medium text-amber-200 hover:bg-amber-500/20"
            >
              Restaurar padrão GM
            </button>
            <button
              type="button"
              onClick={() => {
                onResetAllSettings();
                setLearningPiece(null);
                setFeedback({
                  tone: 'success',
                  text: 'Todas as preferências foram restauradas para o padrão.',
                });
              }}
              className="cursor-pointer rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
            >
              Resetar tudo
            </button>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              Mapeamento de Pads com Modo Aprendizado
            </h2>
            <p className="text-xs text-slate-400">
              Clique em &quot;Aprender pad&quot; na peça desejada e bata no pad físico da bateria
              para vincular o código MIDI automaticamente.
            </p>
          </div>
        </div>

        {learningPiece ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-500/50 bg-sky-500/15 px-4 py-3 text-xs text-sky-100">
            <span className="font-semibold">
              Ouvindo MIDI... Bata agora no pad físico para vincular a{' '}
              <span className="text-sky-300">{getDrumPieceMetadata(learningPiece).label}</span>.
            </span>
            <button
              type="button"
              onClick={() => setLearningPiece(null)}
              className="cursor-pointer rounded-lg border border-sky-400/40 bg-slate-900/80 px-3 py-1 font-semibold text-sky-200 hover:bg-slate-800"
            >
              Cancelar
            </button>
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {DRUM_PIECE_CATALOG.map((item) => {
            const notes = padMapping.getNotesForPiece(item.piece);
            const isLearning = learningPiece === item.piece;

            return (
              <div
                key={item.piece}
                className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                  isLearning ? 'border-sky-400 bg-sky-500/10' : 'border-slate-800 bg-slate-950/60'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-100">{item.label}</span>
                    <button
                      type="button"
                      onClick={() => setLearningPiece(isLearning ? null : item.piece)}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                        isLearning
                          ? 'bg-sky-400 text-slate-950'
                          : 'border border-slate-700 bg-slate-800 text-slate-200 hover:border-sky-500/50 hover:bg-slate-700'
                      }`}
                    >
                      {isLearning ? 'Ouvindo...' : 'Aprender pad'}
                    </button>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {notes.length === 0 ? (
                      <span className="text-[11px] text-slate-500">Nenhuma nota vinculada</span>
                    ) : (
                      notes.map((midiNote) => (
                        <span
                          key={midiNote}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-xs text-slate-200"
                        >
                          <span>{midiNote}</span>
                          <button
                            type="button"
                            aria-label={`Remover nota ${midiNote} de ${item.label}`}
                            onClick={() => onUpdatePadMapping(padMapping.withoutNote(midiNote))}
                            className="cursor-pointer text-slate-400 hover:text-rose-300"
                          >
                            ×
                          </button>
                        </span>
                      ))
                    )}
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-1.5 border-t border-slate-800/80 pt-2.5">
                  <input
                    type="number"
                    min={0}
                    max={127}
                    placeholder="Nota 0..127"
                    aria-label={`Adicionar nota MIDI manual para ${item.label}`}
                    value={manualNoteByPiece[item.piece] ?? ''}
                    onChange={(event) =>
                      setManualNoteByPiece((prev) => ({
                        ...prev,
                        [item.piece]: event.target.value,
                      }))
                    }
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        handleAddManualNote(item.piece);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-xs text-slate-100 outline-none focus:border-sky-500"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddManualNote(item.piece)}
                    className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 sm:p-5">
          <h2 className="text-base font-semibold text-white">
            Calibração do Pedal de Chimbal (CC4)
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Define o ponto de corte entre chimbal aberto e fechado quando o módulo envia CC4.
          </p>

          <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Leitura atual do pedal:</span>
              <span className="font-mono font-semibold text-sky-300">{cc4StatusLabel}</span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-sky-400 transition-all duration-100"
                style={{
                  width: `${hiHatPedalCc4 === null ? 0 : Math.round((hiHatPedalCc4 / 127) * 100)}%`,
                }}
              />
            </div>

            <div className="mt-4 flex items-center justify-between text-xs">
              <label htmlFor="cc4-threshold-slider" className="text-slate-300">
                Limiar CC4 (abaixo = aberto, igual/acima = fechado)
              </label>
              <span className="font-mono font-bold text-white">{padMapping.hiHatCcThreshold}</span>
            </div>
            <input
              id="cc4-threshold-slider"
              type="range"
              min={1}
              max={127}
              value={padMapping.hiHatCcThreshold}
              onChange={(event) =>
                onUpdatePadMapping(padMapping.withHiHatCcThreshold(Number(event.target.value)))
              }
              className="mt-2 w-full accent-sky-400"
            />
            <p className="mt-2 text-[11px] text-slate-500">
              Notas da zona de chimbal controladas por CC4:{' '}
              {zoneNotes.length > 0 ? zoneNotes.join(', ') : 'Nenhuma'}.
            </p>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 sm:p-5">
          <h2 className="text-base font-semibold text-white">Preferências de Tempo e Calibração</h2>
          <p className="mt-1 text-xs text-slate-400">
            Todas as alterações são salvas automaticamente e aplicadas na partitura.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
              <div className="mb-1 flex justify-between">
                <label htmlFor="calib-offset-slider" className="text-slate-300">
                  Offset de hardware
                </label>
                <span className="font-mono text-sky-300">
                  {settings.offsetMs >= 0 ? `+${settings.offsetMs}` : settings.offsetMs} ms
                </span>
              </div>
              <input
                id="calib-offset-slider"
                type="range"
                min={-150}
                max={150}
                step={2}
                value={settings.offsetMs}
                onChange={(event) => onUpdateSettings({ offsetMs: Number(event.target.value) })}
                className="w-full accent-sky-400"
              />
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
              <div className="mb-1 flex justify-between">
                <label htmlFor="calib-retrigger-slider" className="text-slate-300">
                  Anti-retrigger
                </label>
                <span className="font-mono text-sky-300">{settings.retriggerWindowMs} ms</span>
              </div>
              <input
                id="calib-retrigger-slider"
                type="range"
                min={0}
                max={80}
                step={1}
                value={settings.retriggerWindowMs}
                onChange={(event) =>
                  onUpdateSettings({ retriggerWindowMs: Number(event.target.value) })
                }
                className="w-full accent-sky-400"
              />
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
              <div className="mb-1 flex justify-between">
                <label htmlFor="calib-perfect-slider" className="text-slate-300">
                  Faixa Perfeita
                </label>
                <span className="font-mono text-emerald-300">
                  +/- {settings.perfectWindowMs} ms
                </span>
              </div>
              <input
                id="calib-perfect-slider"
                type="range"
                min={15}
                max={80}
                step={5}
                value={settings.perfectWindowMs}
                onChange={(event) => {
                  const nextPerfect = Number(event.target.value);
                  onUpdateSettings({
                    perfectWindowMs: nextPerfect,
                    toleranceWindowMs: Math.max(nextPerfect, settings.toleranceWindowMs),
                  });
                }}
                className="w-full accent-emerald-400"
              />
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs">
              <div className="mb-1 flex justify-between">
                <label htmlFor="calib-tolerance-slider" className="text-slate-300">
                  Tolerância Aceita
                </label>
                <span className="font-mono text-amber-300">
                  +/- {settings.toleranceWindowMs} ms
                </span>
              </div>
              <input
                id="calib-tolerance-slider"
                type="range"
                min={30}
                max={140}
                step={5}
                value={settings.toleranceWindowMs}
                onChange={(event) => {
                  const nextTolerance = Number(event.target.value);
                  onUpdateSettings({
                    toleranceWindowMs: nextTolerance,
                    perfectWindowMs: Math.min(settings.perfectWindowMs, nextTolerance),
                  });
                }}
                className="w-full accent-amber-400"
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
