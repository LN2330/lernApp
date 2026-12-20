import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ClipboardCheck,
  Edit3,
  FileText,
  Layers,
  MessageCircle,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  Check,
  X,
} from 'lucide-react';
import { ChildWorkspaceData, DEFAULT_SUBJECTS, Material, NavSection, Subject, Topic } from '../types';
import { SubjectIcon } from './SubjectIcon';

interface SubjectsSectionProps {
  workspace: ChildWorkspaceData;
  selectedSubjectId: string | null;
  selectedTopicId: string | null;
  onSelectSubject: (id: string | null) => void;
  onSelectTopic: (id: string | null) => void;
  onAddSubject: (input: { name: string; icon: string; color: string }) => Promise<void>;
  onDeleteSubject: (subjectId: string) => Promise<void>;
  onAddTopic: (input: { subjectId: string; title: string; description?: string }) => Promise<unknown>;
  onDeleteTopic: (topicId: string) => Promise<void>;
  onUpdateMaterial: (
    materialId: string,
    updates: { title: string; extractedText: string; unreadableSections: string[]; verifiedByUser: boolean }
  ) => Promise<void>;
  onDeleteMaterial: (materialId: string) => Promise<void>;
  onLaunchTool: (section: NavSection, subjectId: string, topicId: string) => void;
}

const ICON_OPTIONS = [
  { key: 'book-open', label: 'Buch' },
  { key: 'languages', label: 'Sprache' },
  { key: 'calculator', label: 'Rechnen' },
  { key: 'atom', label: 'Physik' },
  { key: 'leaf', label: 'Biologie' },
  { key: 'landmark', label: 'Geschichte' },
  { key: 'globe', label: 'Erdkunde' },
  { key: 'flask', label: 'Chemie' },
  { key: 'music', label: 'Musik' },
  { key: 'palette', label: 'Kunst' },
];

const COLOR_OPTIONS = ['#1D4ED8', '#0891B2', '#4F46E5', '#7C3AED', '#059669', '#B45309', '#0D9488', '#BE123C'];

export const SubjectsSection: React.FC<SubjectsSectionProps> = ({
  workspace,
  selectedSubjectId,
  selectedTopicId,
  onSelectSubject,
  onSelectTopic,
  onAddSubject,
  onDeleteSubject,
  onAddTopic,
  onDeleteTopic,
  onUpdateMaterial,
  onDeleteMaterial,
  onLaunchTool,
}) => {
  const [showAddSubject, setShowAddSubject] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectIcon, setNewSubjectIcon] = useState('flask');
  const [newSubjectColor, setNewSubjectColor] = useState('#1D4ED8');
  const [savingSubject, setSavingSubject] = useState(false);

  const [showAddTopic, setShowAddTopic] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicDesc, setNewTopicDesc] = useState('');
  const [savingTopic, setSavingTopic] = useState(false);

  const [editingMaterial, setEditingMaterial] = useState<Material | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editText, setEditText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const activeSubject: Subject | undefined = useMemo(
    () => workspace.subjects.find((s) => s.id === selectedSubjectId),
    [workspace.subjects, selectedSubjectId]
  );

  const subjectTopics = useMemo(
    () => workspace.topics.filter((t) => t.subjectId === selectedSubjectId),
    [workspace.topics, selectedSubjectId]
  );

  const activeTopic: Topic | undefined = useMemo(
    () => workspace.topics.find((t) => t.id === selectedTopicId),
    [workspace.topics, selectedTopicId]
  );

  const topicMaterials = useMemo(
    () => workspace.materials.filter((m) => m.topicId === selectedTopicId),
    [workspace.materials, selectedTopicId]
  );

  const suggestedTopicNames = useMemo(() => {
    if (!activeSubject) return [];
    const match = DEFAULT_SUBJECTS.find((d) => d.name.toLowerCase() === activeSubject.name.toLowerCase());
    return match ? match.sampleTopics : ['Kapitel 1', 'Übungen', 'Klassenarbeit'];
  }, [activeSubject]);

  const handleCreateSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjectName.trim()) return;
    setSavingSubject(true);
    try {
      await onAddSubject({ name: newSubjectName.trim(), icon: newSubjectIcon, color: newSubjectColor });
      setNewSubjectName('');
      setShowAddSubject(false);
    } finally {
      setSavingSubject(false);
    }
  };

  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubjectId || !newTopicTitle.trim()) return;
    setSavingTopic(true);
    try {
      await onAddTopic({
        subjectId: selectedSubjectId,
        title: newTopicTitle.trim(),
        description: newTopicDesc.trim() || undefined,
      });
      setNewTopicTitle('');
      setNewTopicDesc('');
      setShowAddTopic(false);
    } finally {
      setSavingTopic(false);
    }
  };

  const handleQuickTopic = async (title: string) => {
    if (!selectedSubjectId) return;
    const exists = subjectTopics.some((t) => t.title.toLowerCase() === title.toLowerCase());
    if (exists) return;
    await onAddTopic({ subjectId: selectedSubjectId, title });
  };

  const openMaterialEditor = (mat: Material) => {
    setEditingMaterial(mat);
    setEditTitle(mat.title);
    setEditText(mat.extractedText);
  };

  const saveMaterialEdit = async () => {
    if (!editingMaterial || !editTitle.trim() || !editText.trim()) return;
    setSavingEdit(true);
    try {
      const remainingUnreadable = (editText.match(/\[UNLESERLICH:[^\]]*\]/g) || []).slice(0, 30);
      await onUpdateMaterial(editingMaterial.id, {
        title: editTitle.trim(),
        extractedText: editText.trim(),
        unreadableSections: remainingUnreadable,
        verifiedByUser: true,
      });
      setEditingMaterial(null);
    } finally {
      setSavingEdit(false);
    }
  };

  // Level 3: Topic Detail View
  if (activeSubject && activeTopic) {
    const topicCardsCount = workspace.flashcards.filter((c) => c.topicId === activeTopic.id).length;
    const topicAttemptsCount = workspace.attempts.filter((a) => a.topicId === activeTopic.id).length;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={() => onSelectTopic(null)}
              className="inline-flex items-center gap-2 min-h-[44px] text-sm font-semibold text-blue-700 dark:text-blue-400 hover:underline"
            >
              <ArrowLeft className="w-4 h-4" />
              Zurück zu {activeSubject.name}
            </button>
            <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white">
              {activeTopic.title}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {activeSubject.name} · {topicMaterials.length} Materialien · {topicCardsCount} Lernkarten · {topicAttemptsCount} Lernrunden
            </p>
          </div>
          <button
            type="button"
            onClick={() => onLaunchTool('hochladen', activeSubject.id, activeTopic.id)}
            className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
          >
            <Upload className="w-4 h-4" />
            Material hochladen
          </button>
        </div>

        {/* Direct Learning Actions for this Topic */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
          <button
            type="button"
            disabled={topicMaterials.length === 0}
            onClick={() => onLaunchTool('wissen-abfragen', activeSubject.id, activeTopic.id)}
            className="min-h-[60px] p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] hover:border-blue-500 disabled:opacity-50 text-left transition-colors"
          >
            <BookOpen className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            <p className="mt-2 text-sm font-bold font-display text-slate-900 dark:text-white">Wissen abfragen</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">6 Fragetypen</p>
          </button>
          <button
            type="button"
            disabled={topicMaterials.length === 0}
            onClick={() => onLaunchTool('uebungen', activeSubject.id, activeTopic.id)}
            className="min-h-[60px] p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] hover:border-blue-500 disabled:opacity-50 text-left transition-colors"
          >
            <Sparkles className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <p className="mt-2 text-sm font-bold font-display text-slate-900 dark:text-white">Übungen starten</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Leicht bis schwer</p>
          </button>
          <button
            type="button"
            disabled={topicMaterials.length === 0}
            onClick={() => onLaunchTool('probeklassenarbeiten', activeSubject.id, activeTopic.id)}
            className="min-h-[60px] p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] hover:border-blue-500 disabled:opacity-50 text-left transition-colors"
          >
            <ClipboardCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <p className="mt-2 text-sm font-bold font-display text-slate-900 dark:text-white">Probeklassenarbeit</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Mit Note & Musterlösung</p>
          </button>
          <button
            type="button"
            disabled={topicMaterials.length === 0}
            onClick={() => onLaunchTool('lernkarten', activeSubject.id, activeTopic.id)}
            className="min-h-[60px] p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] hover:border-blue-500 disabled:opacity-50 text-left transition-colors"
          >
            <Layers className="w-5 h-5 text-amber-600 dark:text-amber-400" />
            <p className="mt-2 text-sm font-bold font-display text-slate-900 dark:text-white">Lernkarten</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{topicCardsCount} vorhanden</p>
          </button>
          <button
            type="button"
            onClick={() => onLaunchTool('lerncoach', activeSubject.id, activeTopic.id)}
            className="min-h-[60px] p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] hover:border-blue-500 text-left transition-colors"
          >
            <MessageCircle className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            <p className="mt-2 text-sm font-bold font-display text-slate-900 dark:text-white">KI-Lerncoach</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Fragen & Hinweise</p>
          </button>
        </div>

        {/* Uploaded Materials List */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-6">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
              Hochgeladene Unterrichtsinhalte
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {topicMaterials.length} Einträge
            </span>
          </div>

          {topicMaterials.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center">
              <FileText className="w-9 h-9 text-slate-400 mx-auto" />
              <p className="mt-3 text-base font-semibold text-slate-800 dark:text-slate-200">
                Noch kein Unterrichtsmaterial für „{activeTopic.title}“
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Lade ein Foto aus deinem Schulheft, ein Arbeitsblatt, eine PDF-Datei oder eigene Notizen hoch. Danach erstellt dir die KI passende Aufgaben.
              </p>
              <button
                type="button"
                onClick={() => onLaunchTool('hochladen', activeSubject.id, activeTopic.id)}
                className="mt-5 inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
              >
                <Upload className="w-4 h-4" />
                Erstes Material hochladen
              </button>
            </div>
          ) : (
            <div className="mt-5 divide-y divide-slate-200 dark:divide-slate-800">
              {topicMaterials.map((mat) => (
                <div key={mat.id} className="py-5 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">{mat.title}</h3>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {mat.sourceType === 'photo_notebook' && 'Foto: Schulheft / Tafelbild'}
                        {mat.sourceType === 'photo_worksheet' && 'Foto: Arbeitsblatt'}
                        {mat.sourceType === 'pdf' && 'PDF-Dokument'}
                        {mat.sourceType === 'text_note' && 'Eigene Notiz'}
                        {mat.sourceType === 'copied_content' && 'Kopierter Inhalt'}
                        {mat.fileName ? ` · ${mat.fileName}` : ''}
                        {' · '}
                        {mat.verifiedByUser ? 'Geprüft' : 'Ungeprüft'}
                        {mat.unreadableSections.length > 0
                          ? ` · ${mat.unreadableSections.length} unleserliche Stelle(n)`
                          : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openMaterialEditor(mat)}
                        className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Edit3 className="w-4 h-4" />
                        Bearbeiten
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteMaterial(mat.id)}
                        aria-label="Material löschen"
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <pre className="mt-3 whitespace-pre-wrap font-sans text-sm text-slate-700 dark:text-slate-300 bg-[#F7F9FC] dark:bg-slate-900/60 rounded-xl p-4 max-h-60 overflow-y-auto leading-relaxed">
                    {mat.extractedText}
                  </pre>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Edit Material Modal */}
        {editingMaterial && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
            <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-lg font-bold font-display text-slate-900 dark:text-white">
                  Unterrichtsinhalt bearbeiten
                </h3>
                <button
                  type="button"
                  onClick={() => setEditingMaterial(null)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="mt-4 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Titel
                  </label>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    maxLength={140}
                    className="w-full min-h-[46px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Geprüfter Text
                  </label>
                  <textarea
                    rows={10}
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    className="w-full p-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm leading-relaxed"
                  />
                </div>
              </div>
              <div className="mt-5 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditingMaterial(null)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200"
                >
                  Abbrechen
                </button>
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => void saveMaterialEdit()}
                  className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
                >
                  <Check className="w-4 h-4" />
                  {savingEdit ? 'Speichert…' : 'Änderungen speichern'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Level 2: Subject Detail -> Topics List
  if (activeSubject) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={() => onSelectSubject(null)}
              className="inline-flex items-center gap-2 min-h-[44px] text-sm font-semibold text-blue-700 dark:text-blue-400 hover:underline"
            >
              <ArrowLeft className="w-4 h-4" />
              Alle Fächer
            </button>
            <div className="mt-1 flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center text-white shrink-0"
                style={{ backgroundColor: activeSubject.color }}
              >
                <SubjectIcon icon={activeSubject.icon} className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white">
                  {activeSubject.name}
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {subjectTopics.length} Themen ·{' '}
                  {workspace.materials.filter((m) => m.subjectId === activeSubject.id).length} Materialien
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAddTopic(true)}
            className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
          >
            <Plus className="w-4 h-4" />
            Neues Thema anlegen
          </button>
        </div>

        {/* Quick Topic Suggestions */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-5">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Schnellstart – typische Themen für {activeSubject.name} hinzufügen:
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {suggestedTopicNames.map((name) => {
              const alreadyExists = subjectTopics.some((t) => t.title.toLowerCase() === name.toLowerCase());
              return (
                <button
                  key={name}
                  type="button"
                  disabled={alreadyExists}
                  onClick={() => void handleQuickTopic(name)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-900/60 hover:border-blue-500 disabled:opacity-45 text-sm font-medium text-slate-800 dark:text-slate-200 transition-colors"
                >
                  {alreadyExists ? `${name} ✓` : `+ ${name}`}
                </button>
              );
            })}
          </div>
        </div>

        {/* Add Topic Form */}
        {showAddTopic && (
          <form
            onSubmit={(e) => void handleCreateTopic(e)}
            className="rounded-2xl border border-blue-200 dark:border-blue-900/60 bg-white dark:bg-[#131C31] p-6 space-y-4"
          >
            <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
              Neues Thema in {activeSubject.name}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Thema / Unterrichtseinheit
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  placeholder="z. B. Unit 1, Bruchrechnung, Klassenarbeit 2"
                  value={newTopicTitle}
                  onChange={(e) => setNewTopicTitle(e.target.value)}
                  className="w-full min-h-[46px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Kurze Beschreibung (optional)
                </label>
                <input
                  type="text"
                  maxLength={400}
                  placeholder="z. B. Seiten 14–22 im Buch, Simple Past"
                  value={newTopicDesc}
                  onChange={(e) => setNewTopicDesc(e.target.value)}
                  className="w-full min-h-[46px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowAddTopic(false)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                disabled={savingTopic}
                className="min-h-[44px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
              >
                {savingTopic ? 'Speichert…' : 'Thema anlegen'}
              </button>
            </div>
          </form>
        )}

        {/* Topic Grid */}
        {subjectTopics.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131C31] p-10 text-center">
            <p className="text-base font-semibold text-slate-800 dark:text-slate-200">
              Noch keine Themen in {activeSubject.name}
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Lege oben ein Thema an oder nutze einen Schnellstart-Vorschlag, um deine Unterrichtsmaterialien zu sortieren.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {subjectTopics.map((topic) => {
              const matCount = workspace.materials.filter((m) => m.topicId === topic.id).length;
              const cardCount = workspace.flashcards.filter((c) => c.topicId === topic.id).length;
              return (
                <div
                  key={topic.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-5 flex flex-col justify-between gap-4 hover:border-blue-500 transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectTopic(topic.id)}
                        className="text-left text-lg font-bold font-display text-slate-900 dark:text-white hover:text-blue-700 dark:hover:text-blue-400"
                      >
                        {topic.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteTopic(topic.id)}
                        aria-label={`Thema ${topic.title} löschen`}
                        className="min-h-[40px] min-w-[40px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    {topic.description && (
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 line-clamp-2">
                        {topic.description}
                      </p>
                    )}
                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {matCount} Materialien · {cardCount} Lernkarten · Lernstand {topic.masteryPercent}%
                    </p>
                    <div className="mt-2 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          topic.needsReview
                            ? 'bg-amber-500'
                            : topic.masteryPercent >= 75
                            ? 'bg-emerald-600'
                            : 'bg-blue-600'
                        }`}
                        style={{ width: `${Math.max(4, topic.masteryPercent)}%` }}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectTopic(topic.id)}
                    className="w-full min-h-[44px] rounded-xl bg-[#F7F9FC] dark:bg-slate-800/80 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-sm font-semibold text-blue-700 dark:text-blue-400 transition-colors"
                  >
                    Thema öffnen
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Level 1: All Subjects Overview
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white">
            Meine Fächer
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Wähle ein Fach aus, um Themen anzulegen und deine Unterrichtsinhalte zu verwalten.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddSubject(true)}
          className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
        >
          <Plus className="w-4 h-4" />
          Fach hinzufügen
        </button>
      </div>

      {showAddSubject && (
        <form
          onSubmit={(e) => void handleCreateSubject(e)}
          className="rounded-2xl border border-blue-200 dark:border-blue-900/60 bg-white dark:bg-[#131C31] p-6 space-y-5"
        >
          <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
            Eigenes Schulfach hinzufügen
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Name des Fachs
              </label>
              <input
                type="text"
                required
                maxLength={60}
                placeholder="z. B. Chemie, Latein, Französisch, Informatik"
                value={newSubjectName}
                onChange={(e) => setNewSubjectName(e.target.value)}
                className="w-full min-h-[46px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Symbol
              </label>
              <select
                value={newSubjectIcon}
                onChange={(e) => setNewSubjectIcon(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              >
                {ICON_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Farbe
              </label>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {COLOR_OPTIONS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setNewSubjectColor(hex)}
                    aria-label={`Farbe ${hex}`}
                    className={`w-9 h-9 rounded-xl transition-transform ${
                      newSubjectColor === hex ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-105' : ''
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>
          </div>
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowAddSubject(false)}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              disabled={savingSubject}
              className="min-h-[44px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
            >
              {savingSubject ? 'Speichert…' : 'Fach speichern'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {workspace.subjects.map((subject) => {
          const topicCount = workspace.topics.filter((t) => t.subjectId === subject.id).length;
          const matCount = workspace.materials.filter((m) => m.subjectId === subject.id).length;
          const subjTopics = workspace.topics.filter((t) => t.subjectId === subject.id);
          const avgMastery =
            subjTopics.length > 0
              ? Math.round(subjTopics.reduce((acc, t) => acc + t.masteryPercent, 0) / subjTopics.length)
              : 0;

          return (
            <div
              key={subject.id}
              className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] hover:border-blue-500 p-5 flex flex-col justify-between gap-4 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectSubject(subject.id)}
                  className="flex items-center gap-3.5 text-left flex-1 min-w-0"
                >
                  <div
                    className="w-12 h-12 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: subject.color }}
                  >
                    <SubjectIcon icon={subject.icon} className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white truncate group-hover:text-blue-700 dark:group-hover:text-blue-400">
                      {subject.name}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {topicCount} Themen · {matCount} Materialien
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void onDeleteSubject(subject.id)}
                  aria-label={`Fach ${subject.name} löschen`}
                  className="min-h-[40px] min-w-[40px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums mb-1.5">
                  <span>Fortschritt</span>
                  <span>{avgMastery}%</span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${Math.max(4, avgMastery)}%`, backgroundColor: subject.color }}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectSubject(subject.id)}
                className="w-full min-h-[44px] rounded-xl bg-[#F7F9FC] dark:bg-slate-800/80 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-sm font-semibold text-slate-800 dark:text-slate-200 transition-colors"
              >
                Themen anzeigen
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
