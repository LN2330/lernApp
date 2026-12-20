import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardPaste,
  FileImage,
  FileText,
  Loader2,
  PenLine,
  Plus,
  Save,
  ScanText,
} from 'lucide-react';
import { ChildWorkspaceData, MaterialSourceType } from '../types';
import { runOcrUpload } from '../lib/aiClient';

interface UploadMaterialSectionProps {
  workspace: ChildWorkspaceData;
  initialSubjectId: string | null;
  initialTopicId: string | null;
  onAddTopic: (input: { subjectId: string; title: string }) => Promise<{ id: string }>;
  onSaveMaterial: (input: {
    subjectId: string;
    topicId: string;
    title: string;
    sourceType: MaterialSourceType;
    extractedText: string;
    unreadableSections: string[];
    verifiedByUser: boolean;
    fileName?: string;
  }) => Promise<void>;
  onDoneNavigate: (subjectId: string, topicId: string) => void;
}

const SOURCE_MODES: Array<{
  id: MaterialSourceType;
  label: string;
  desc: string;
  isFile: boolean;
  accept?: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'photo_notebook',
    label: 'Schulheft / Tafelbild',
    desc: 'Foto aufnehmen oder auswählen',
    isFile: true,
    accept: 'image/*',
    icon: Camera,
  },
  {
    id: 'photo_worksheet',
    label: 'Arbeitsblatt (Foto)',
    desc: 'Abgeknipstes Arbeitsblatt scannen',
    isFile: true,
    accept: 'image/*',
    icon: FileImage,
  },
  {
    id: 'pdf',
    label: 'PDF-Datei',
    desc: 'Unterrichts-PDF auslesen',
    isFile: true,
    accept: 'application/pdf',
    icon: FileText,
  },
  {
    id: 'text_note',
    label: 'Eigene Notizen',
    desc: 'Direkt eintippen',
    isFile: false,
    icon: PenLine,
  },
  {
    id: 'copied_content',
    label: 'Kopierter Inhalt',
    desc: 'Text einfügen & prüfen',
    isFile: false,
    icon: ClipboardPaste,
  },
];

export const UploadMaterialSection: React.FC<UploadMaterialSectionProps> = ({
  workspace,
  initialSubjectId,
  initialTopicId,
  onAddTopic,
  onSaveMaterial,
  onDoneNavigate,
}) => {
  const [sourceType, setSourceType] = useState<MaterialSourceType>('photo_notebook');
  const [subjectId, setSubjectId] = useState<string>(
    initialSubjectId || workspace.subjects[0]?.id || ''
  );
  const [topicId, setTopicId] = useState<string>(initialTopicId || '');

  const [quickTopicName, setQuickTopicName] = useState('');
  const [creatingTopic, setCreatingTopic] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocrNote, setOcrNote] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [extractedText, setExtractedText] = useState('');
  const [unreadableSections, setUnreadableSections] = useState<string[]>([]);
  const [verifiedChecked, setVerifiedChecked] = useState(false);
  const [hasReviewedStage, setHasReviewedStage] = useState(false);

  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const topicsForSubject = useMemo(
    () => workspace.topics.filter((t) => t.subjectId === subjectId),
    [workspace.topics, subjectId]
  );

  useEffect(() => {
    if (initialSubjectId) setSubjectId(initialSubjectId);
  }, [initialSubjectId]);

  useEffect(() => {
    if (initialTopicId) {
      setTopicId(initialTopicId);
    } else if (!topicsForSubject.some((t) => t.id === topicId)) {
      setTopicId(topicsForSubject[0]?.id || '');
    }
  }, [initialTopicId, topicsForSubject, topicId]);

  const activeSourceMeta = SOURCE_MODES.find((m) => m.id === sourceType) || SOURCE_MODES[0];
  const activeSubject = workspace.subjects.find((s) => s.id === subjectId);

  const handleQuickCreateTopic = async () => {
    if (!subjectId || !quickTopicName.trim()) return;
    setCreatingTopic(true);
    try {
      const created = await onAddTopic({ subjectId, title: quickTopicName.trim() });
      setTopicId(created.id);
      setQuickTopicName('');
    } finally {
      setCreatingTopic(false);
    }
  };

  const handleRunOcr = async (fileToScan: File) => {
    setSelectedFile(fileToScan);
    setOcrError(null);
    setOcrNote(null);
    setOcrLoading(true);
    setSavedSuccess(false);
    try {
      const result = await runOcrUpload(fileToScan, sourceType, activeSubject?.name);
      setTitle(result.suggestedTitle || fileToScan.name.replace(/\.[^.]+$/, ''));
      setExtractedText(result.extractedText || '');
      setUnreadableSections(Array.isArray(result.unreadableSections) ? result.unreadableSections : []);
      setOcrNote(result.confidenceNote || null);
      setVerifiedChecked(false);
      setHasReviewedStage(true);
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'Texterkennung fehlgeschlagen.');
    } finally {
      setOcrLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    void handleRunOcr(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setOcrError(null);
    if (!subjectId) {
      setOcrError('Bitte wähle zuerst ein Fach aus.');
      return;
    }
    if (!topicId) {
      setOcrError('Bitte wähle ein Thema aus oder lege direkt ein neues Thema an.');
      return;
    }
    if (!title.trim() || !extractedText.trim()) {
      setOcrError('Bitte gib einen Titel und den Unterrichtstext ein.');
      return;
    }
    if (!verifiedChecked) {
      setOcrError('Bitte bestätige zuerst, dass du den erkannten Text geprüft und korrigiert hast.');
      return;
    }

    setSaving(true);
    try {
      const detectedMarkers = (extractedText.match(/\[UNLESERLICH:[^\]]*\]/g) || []).slice(0, 30);
      await onSaveMaterial({
        subjectId,
        topicId,
        title: title.trim(),
        sourceType,
        extractedText: extractedText.trim(),
        unreadableSections: detectedMarkers,
        verifiedByUser: true,
        fileName: selectedFile?.name,
      });
      setSavedSuccess(true);
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : 'Speichern fehlgeschlagen.');
    } finally {
      setSaving(false);
    }
  };

  const resetForm = () => {
    setSelectedFile(null);
    setTitle('');
    setExtractedText('');
    setUnreadableSections([]);
    setOcrNote(null);
    setVerifiedChecked(false);
    setHasReviewedStage(false);
    setSavedSuccess(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white">
          Unterricht hochladen
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Lade Fotos von Schulheften, Tafelbildern, Arbeitsblättern oder PDFs hoch – oder füge eigene Notizen ein. Du prüfst den Text immer selbst vor dem Speichern.
        </p>
      </div>

      {/* Step 1: Select Subject & Topic */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-6 space-y-4">
        <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
          1. Fach und Thema wählen
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Schulfach
            </label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            >
              {workspace.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Thema / Einheit
            </label>
            {topicsForSubject.length > 0 ? (
              <select
                value={topicId}
                onChange={(e) => setTopicId(e.target.value)}
                className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              >
                {topicsForSubject.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-sm text-amber-700 dark:text-amber-400 py-3">
                Lege rechts direkt dein erstes Thema für dieses Fach an.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <input
            type="text"
            placeholder="Neues Thema direkt anlegen (z. B. Unit 2 oder Bruchrechnung)"
            maxLength={100}
            value={quickTopicName}
            onChange={(e) => setQuickTopicName(e.target.value)}
            className="flex-1 min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
          />
          <button
            type="button"
            disabled={!quickTopicName.trim() || creatingTopic}
            onClick={() => void handleQuickCreateTopic()}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 text-sm font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {creatingTopic ? 'Erstellt…' : 'Thema hinzufügen'}
          </button>
        </div>
      </section>

      {/* Step 2: Source Selection */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-6 space-y-5">
        <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
          2. Art des Unterrichtsmaterials
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {SOURCE_MODES.map((m) => {
            const Icon = m.icon;
            const active = sourceType === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setSourceType(m.id);
                  setOcrError(null);
                  if (!m.isFile) {
                    setHasReviewedStage(true);
                  }
                }}
                className={`min-h-[88px] p-4 rounded-2xl border text-left transition-colors ${
                  active
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200'
                    : 'border-slate-200 dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-900/50 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                }`}
              >
                <Icon className="w-5 h-5" />
                <p className="mt-2.5 text-sm font-bold leading-snug">{m.label}</p>
                <p className="mt-0.5 text-xs opacity-80">{m.desc}</p>
              </button>
            );
          })}
        </div>

        {/* File upload dropzone for photos & PDFs */}
        {activeSourceMeta.isFile && (
          <div className="rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-900/50 p-6 sm:p-8 text-center">
            <input
              ref={fileInputRef}
              type="file"
              accept={activeSourceMeta.accept}
              capture={sourceType === 'photo_notebook' || sourceType === 'photo_worksheet' ? 'environment' : undefined}
              onChange={handleFileChange}
              className="hidden"
              id="material-file-input"
            />

            {ocrLoading ? (
              <div className="py-6 flex flex-col items-center">
                <Loader2 className="w-10 h-10 text-blue-700 dark:text-blue-400 animate-spin" />
                <p className="mt-4 text-base font-bold text-slate-900 dark:text-white">
                  Texterkennung (OCR) liest dein Material aus…
                </p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Unleserliche Stellen werden automatisch markiert, damit du sie kontrollieren kannst.
                </p>
              </div>
            ) : (
              <div>
                <ScanText className="w-10 h-10 text-blue-700 dark:text-blue-400 mx-auto" />
                <p className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                  {selectedFile ? `Ausgewählt: ${selectedFile.name}` : `${activeSourceMeta.label} auswählen`}
                </p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Unterstützt Fotos (JPG, PNG, WEBP, HEIC) und PDF-Dateien bis 20 MB.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <label
                    htmlFor="material-file-input"
                    className="cursor-pointer inline-flex items-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
                  >
                    <Camera className="w-4 h-4" />
                    {sourceType === 'pdf' ? 'PDF-Datei öffnen' : 'Foto aufnehmen oder wählen'}
                  </label>
                </div>
              </div>
            )}
          </div>
        )}

        {ocrError && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 p-4 text-sm text-rose-700 dark:text-rose-300">
            {ocrError}
          </div>
        )}
      </section>

      {/* Step 3: Mandatory Verification & Editing before Save */}
      {(hasReviewedStage || !activeSourceMeta.isFile || extractedText) && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-6 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
                3. Erkannten Inhalt prüfen & korrigieren
              </h2>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                Lies den Text kurz durch. Die KI erfindet keine Inhalte – unklare Stellen sind mit [UNLESERLICH: …] markiert.
              </p>
            </div>
            {ocrNote && (
              <p className="text-xs font-medium text-blue-700 dark:text-blue-400 max-w-sm">
                {ocrNote}
              </p>
            )}
          </div>

          {unreadableSections.length > 0 && (
            <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-semibold text-sm">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Bitte prüfe diese unleserlichen Stellen im Text:</span>
              </div>
              <ul className="mt-2 list-disc list-inside text-sm text-amber-900 dark:text-amber-200 space-y-1">
                {unreadableSections.map((sec, idx) => (
                  <li key={idx}>{sec}</li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Titel des Materials
            </label>
            <input
              type="text"
              required
              maxLength={140}
              placeholder="z. B. Heftaufschrieb Bruchrechnung S. 12"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Unterrichtsinhalt (kann direkt bearbeitet werden)
            </label>
            <textarea
              rows={11}
              required
              placeholder={
                activeSourceMeta.isFile
                  ? 'Hier erscheint der erkannte Text zur Kontrolle…'
                  : 'Schreibe oder füge hier deine Unterrichtsinhalte, Vokabeln, Regeln oder Merksätze ein…'
              }
              value={extractedText}
              onChange={(e) => setExtractedText(e.target.value)}
              className="w-full p-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm leading-relaxed"
            />
          </div>

          <label className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-900/50 cursor-pointer">
            <input
              type="checkbox"
              checked={verifiedChecked}
              onChange={(e) => setVerifiedChecked(e.target.checked)}
              className="mt-0.5 w-5 h-5 rounded border-slate-300 text-blue-700 focus:ring-blue-600 shrink-0"
            />
            <span className="text-sm text-slate-800 dark:text-slate-200 leading-snug">
              Ich habe den Inhalt kontrolliert und eventuelle Fehler oder [UNLESERLICH]-Markierungen geprüft.
            </span>
          </label>

          {savedSuccess ? (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3 text-emerald-800 dark:text-emerald-200">
                <CheckCircle2 className="w-6 h-6 shrink-0" />
                <div>
                  <p className="font-bold text-sm">Material erfolgreich gespeichert!</p>
                  <p className="text-xs opacity-90">
                    Du kannst jetzt direkt Abfragen, Übungen, Lernkarten oder eine Probeklassenarbeit erstellen.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={resetForm}
                  className="min-h-[44px] px-4 rounded-xl border border-emerald-300 dark:border-emerald-700 text-sm font-semibold text-emerald-900 dark:text-emerald-200"
                >
                  Weiteres Material
                </button>
                <button
                  type="button"
                  onClick={() => onDoneNavigate(subjectId, topicId)}
                  className="min-h-[44px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold"
                >
                  Zum Thema wechseln
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={resetForm}
                className="min-h-[46px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                Zurücksetzen
              </button>
              <button
                type="submit"
                disabled={saving || !verifiedChecked}
                className="inline-flex items-center gap-2 min-h-[48px] px-6 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Wird gespeichert…' : 'Geprüftes Material speichern'}
              </button>
            </div>
          )}
        </form>
      )}
    </div>
  );
};
