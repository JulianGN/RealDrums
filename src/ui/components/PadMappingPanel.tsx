import { Download, Plus, Radio, RotateCcw, Trash2, Upload, X } from 'lucide-react';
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
    <div className="flex flex-col gap-6 bg-white">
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
          className={`flex items-center justify-between gap-3 border-l-2 px-3 py-1.5 text-xs ${
            feedback.tone === 'success'
              ? 'border-cyan-600 text-neutral-900'
              : 'border-rose-600 text-rose-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Fechar aviso"
            className="cursor-pointer p-0.5 text-cyan-700 hover:text-cyan-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      <section className="border-b border-neutral-100 pb-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-1 flex-col gap-1 sm:max-w-sm">
            <label htmlFor="drum-profile-name" className="text-xs font-medium text-neutral-500">
              Perfil de bateria
            </label>
            <div className="flex items-center gap-2">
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
                className="w-full border-b border-neutral-200 bg-white py-1 text-sm text-neutral-900 outline-none focus:border-cyan-600"
              />
              <button
                type="button"
                onClick={handleSaveProfileName}
                className="cursor-pointer px-2 py-1 text-xs font-semibold text-cyan-700 hover:text-cyan-900"
              >
                Salvar
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={handleExport}
              title="Exportar perfil em JSON"
              className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-cyan-700 hover:text-cyan-900"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Exportar</span>
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              title="Importar perfil JSON"
              className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-cyan-700 hover:text-cyan-900"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Importar</span>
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
              title="Restaurar mapeamento padrão GM"
              className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-cyan-700 hover:text-cyan-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Padrão GM</span>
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
              title="Resetar todas as preferências"
              className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-rose-700 hover:text-rose-900"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Resetar</span>
            </button>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-neutral-900">
            Mapeamento de Pads com Aprendizado
          </h2>
          <p className="text-xs text-neutral-500">
            Clique no ícone de aprendizado da peça desejada e bata no pad físico para vincular o
            código MIDI.
          </p>
        </div>

        {learningPiece ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-l-2 border-cyan-600 px-3 py-2 text-xs text-neutral-900">
            <span className="font-semibold">
              Ouvindo MIDI... Bata no pad físico para vincular a{' '}
              <span className="text-cyan-700">{getDrumPieceMetadata(learningPiece).label}</span>.
            </span>
            <button
              type="button"
              onClick={() => setLearningPiece(null)}
              className="cursor-pointer text-xs font-semibold text-cyan-700 hover:text-cyan-900"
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
                className={`flex flex-col justify-between border-b pb-3 transition ${
                  isLearning ? 'border-cyan-600' : 'border-neutral-100'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-neutral-900">{item.label}</span>
                    <button
                      type="button"
                      onClick={() => setLearningPiece(isLearning ? null : item.piece)}
                      title={isLearning ? 'Cancelar aprendizado' : 'Aprender nota MIDI pelo pad'}
                      className={`inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold transition ${
                        isLearning ? 'text-cyan-700 underline' : 'text-cyan-700 hover:text-cyan-900'
                      }`}
                    >
                      <Radio className="h-3.5 w-3.5" />
                      <span>{isLearning ? 'Ouvindo...' : 'Aprender'}</span>
                    </button>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-2">
                    {notes.length === 0 ? (
                      <span className="text-[11px] text-neutral-400">Nenhuma nota vinculada</span>
                    ) : (
                      notes.map((midiNote) => (
                        <span
                          key={midiNote}
                          className="inline-flex items-center gap-1 font-mono text-xs text-neutral-700"
                        >
                          <span>{midiNote}</span>
                          <button
                            type="button"
                            aria-label={`Remover nota ${midiNote} de ${item.label}`}
                            onClick={() => onUpdatePadMapping(padMapping.withoutNote(midiNote))}
                            className="cursor-pointer text-neutral-400 hover:text-rose-600"
                          >
                            ×
                          </button>
                        </span>
                      ))
                    )}
                  </div>
                </div>

                <div className="mt-2 flex items-center gap-1.5">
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
                    className="w-full border-b border-neutral-200 bg-white py-1 font-mono text-xs text-neutral-900 outline-none focus:border-cyan-600"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddManualNote(item.piece)}
                    title={`Adicionar nota para ${item.label}`}
                    aria-label={`Adicionar nota para ${item.label}`}
                    className="cursor-pointer p-1 text-cyan-700 hover:text-cyan-900"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 border-t border-neutral-100 pt-5 lg:grid-cols-2">
        <section>
          <h2 className="text-sm font-semibold text-neutral-900">
            Calibração do Pedal de Chimbal (CC4)
          </h2>
          <p className="mt-1 text-xs text-neutral-500">
            Define o ponto de corte entre chimbal aberto e fechado quando o módulo envia CC4.
          </p>

          <div className="mt-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-neutral-500">Leitura atual do pedal:</span>
              <span className="font-mono font-semibold text-cyan-700">{cc4StatusLabel}</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-neutral-100">
              <div
                className="h-full rounded-full bg-cyan-600 transition-all duration-100"
                style={{
                  width: `${hiHatPedalCc4 === null ? 0 : Math.round((hiHatPedalCc4 / 127) * 100)}%`,
                }}
              />
            </div>

            <div className="mt-4 flex items-center justify-between text-xs">
              <label htmlFor="cc4-threshold-slider" className="text-neutral-700">
                Limiar CC4 (abaixo = aberto, igual/acima = fechado)
              </label>
              <span className="font-mono font-bold text-neutral-900">
                {padMapping.hiHatCcThreshold}
              </span>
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
              className="mt-2 w-full accent-cyan-600"
            />
            <p className="mt-2 text-[11px] text-neutral-400">
              Notas da zona de chimbal controladas por CC4:{' '}
              {zoneNotes.length > 0 ? zoneNotes.join(', ') : 'Nenhuma'}.
            </p>
          </div>
        </section>

        <section>
          <h2 className="text-sm font-semibold text-neutral-900">
            Preferências de Tempo e Calibração
          </h2>
          <p className="mt-1 text-xs text-neutral-500">
            Todas as alterações são salvas automaticamente e aplicadas na partitura.
          </p>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="text-xs">
              <div className="mb-1 flex justify-between">
                <label htmlFor="calib-offset-slider" className="text-neutral-700">
                  Offset de hardware
                </label>
                <span className="font-mono font-semibold text-cyan-700">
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
                className="w-full accent-cyan-600"
              />
            </div>

            <div className="text-xs">
              <div className="mb-1 flex justify-between">
                <label htmlFor="calib-retrigger-slider" className="text-neutral-700">
                  Anti-retrigger
                </label>
                <span className="font-mono font-semibold text-cyan-700">
                  {settings.retriggerWindowMs} ms
                </span>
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
                className="w-full accent-cyan-600"
              />
            </div>

            <div className="text-xs">
              <div className="mb-1 flex justify-between">
                <label htmlFor="calib-perfect-slider" className="text-neutral-700">
                  Faixa Perfeita
                </label>
                <span className="font-mono font-semibold text-emerald-700">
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
                className="w-full accent-emerald-600"
              />
            </div>

            <div className="text-xs">
              <div className="mb-1 flex justify-between">
                <label htmlFor="calib-tolerance-slider" className="text-neutral-700">
                  Tolerância Aceita
                </label>
                <span className="font-mono font-semibold text-amber-700">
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
                className="w-full accent-amber-600"
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
