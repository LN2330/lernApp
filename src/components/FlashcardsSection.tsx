import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Loader2,
  Plus,
  RotateCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ChildProfile, ChildWorkspaceData, Flashcard, FlashcardMastery } from '../types';
import { generateFlashcards } from '../lib/aiClient';
import { combineMaterialsText, TopicPickerBar } from './TopicPickerBar';

interface FlashcardsSectionProps {
  child: ChildProfile;
  workspace: ChildWorkspaceData;
  initialSubjectId: string | null;
  initialTopicId: string | null;
  onGoUpload: (subjectId: string, topicId: string) => void;
  onSaveCards: (
    subjectId: string,
    topicId: string,
    cards: Array<{ front: string; back: string; hint?: string; sourceQuote?: string }>
  ) => Promise<void>;
  onRateCard: (
    cardId: string,
    masteryLevel: FlashcardMastery,
    reviewCount: number,
    correctCount: number
  ) => Promise<void>;
  onDeleteCard: (cardId: string) => Promise<void>;
}

const MASTERY_LABELS: Record<FlashcardMastery, string> = {
  neu: 'Neu',
  unsicher: 'Noch unsicher',
  fast_sicher: 'Fast sicher',
  sicher: 'Kann ich sicher',
};

export const FlashcardsSection: React.FC<FlashcardsSectionProps> = ({
  child,
  workspace,
  initialSubjectId,
  initialTopicId,
  onGoUpload,
  onSaveCards,
  onRateCard,
  onDeleteCard,
}) => {
  const defaultSubj = initialSubjectId || workspace.subjects[0]?.id || '';
  const defaultTopic =
    initialTopicId || workspace.topics.find((t) => t.subjectId === defaultSubj)?.id || '';

  const [subjectId, setSubjectId] = useState(defaultSubj);
  const [topicId, setTopicId] = useState(defaultTopic);
  const [filter, setFilter] = useState<'alle' | FlashcardMastery>('alle');

  const [generating, setGenerating] = useState(false);
  const [cardCountToGen, setCardCountToGen] = useState(8);
  const [error, setError] = useState<string | null>(null);

  const [studyIndex, setStudyIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);

  const [showManualAdd, setShowManualAdd] = useState(false);
  const [manualFront, setManualFront] = useState('');
  const [manualBack, setManualBack] = useState('');

  useEffect(() => {
    if (initialSubjectId) setSubjectId(initialSubjectId);
    if (initialTopicId) setTopicId(initialTopicId);
  }, [initialSubjectId, initialTopicId]);

  const activeSubject = workspace.subjects.find((s) => s.id === subjectId);
  const activeTopic = workspace.topics.find((t) => t.id === topicId);
  const topicMaterials = useMemo(
    () => workspace.materials.filter((m) => m.topicId === topicId),
    [workspace.materials, topicId]
  );

  const topicCards = useMemo(
    () => workspace.flashcards.filter((c) => c.topicId === topicId),
    [workspace.flashcards, topicId]
  );

  const filteredCards = useMemo(() => {
    if (filter === 'alle') return topicCards;
    return topicCards.filter((c) => c.masteryLevel === filter);
  }, [topicCards, filter]);

  useEffect(() => {
    setStudyIndex(0);
    setFlipped(false);
    setShowHint(false);
  }, [topicId, filter]);

  const currentCard: Flashcard | undefined = filteredCards[studyIndex];

  const handleGenerate = async () => {
    if (!activeSubject || !activeTopic || topicMaterials.length === 0) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await generateFlashcards(
        {
          childName: child.firstName,
          gradeLevel: child.gradeLevel,
          schoolType: child.schoolType,
          subjectName: activeSubject.name,
          topicTitle: activeTopic.title,
          materialsText: combineMaterialsText(topicMaterials),
        },
        cardCountToGen
      );
      if (!res.cards || res.cards.length === 0) {
        throw new Error('Keine Lernkarten erstellt.');
      }
      await onSaveCards(subjectId, topicId, res.cards);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lernkarten konnten nicht erstellt werden.');
    } finally {
      setGenerating(false);
    }
  };

  const handleManualSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectId || !topicId || !manualFront.trim() || !manualBack.trim()) return;
    await onSaveCards(subjectId, topicId, [{ front: manualFront.trim(), back: manualBack.trim() }]);
    setManualFront('');
    setManualBack('');
    setShowManualAdd(false);
  };

  const handleRate = async (level: FlashcardMastery) => {
    if (!currentCard) return;
    const nextReview = currentCard.reviewCount + 1;
    const nextCorrect = currentCard.correctCount + (level === 'sicher' ? 1 : 0);
    await onRateCard(currentCard.id, level, nextReview, nextCorrect);
    setFlipped(false);
    setShowHint(false);
    if (studyIndex + 1 < filteredCards.length) {
      setStudyIndex((i) => i + 1);
    } else {
      setStudyIndex(0);
    }
  };

  const sicherCount = topicCards.filter((c) => c.masteryLevel === 'sicher').length;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white">
          Meine Lernkarten
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Erstelle digitale Karteikarten direkt aus deinem Unterrichtsmaterial und markiere beim Wiederholen, was schon sicher sitzt.
        </p>
      </div>

      <TopicPickerBar
        workspace={workspace}
        subjectId={subjectId}
        topicId={topicId}
        onChangeSubject={setSubjectId}
        onChangeTopic={setTopicId}
        onGoUpload={onGoUpload}
        allowEmptyMaterial={topicCards.length > 0}
      />

      {/* Generator & Actions Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={generating || topicMaterials.length === 0}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center gap-2 min-h-[46px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Erstelle Lernkarten…
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                {cardCountToGen} Lernkarten aus Material erstellen
              </>
            )}
          </button>

          <select
            value={cardCountToGen}
            onChange={(e) => setCardCountToGen(Number(e.target.value))}
            aria-label="Anzahl neuer Lernkarten"
            className="min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          >
            {[5, 8, 12, 15].map((n) => (
              <option key={n} value={n}>
                {n} Karten
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          disabled={!topicId}
          onClick={() => setShowManualAdd((v) => !v)}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <Plus className="w-4 h-4" />
          Eigene Karte
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {showManualAdd && (
        <form
          onSubmit={(e) => void handleManualSave(e)}
          className="rounded-2xl border border-blue-200 dark:border-blue-900/60 bg-white dark:bg-[#131C31] p-6 space-y-4"
        >
          <h2 className="text-base font-bold font-display">Eigene Lernkarte anlegen</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Vorderseite (Frage / Vokabel)</label>
              <textarea
                rows={3}
                required
                value={manualFront}
                onChange={(e) => setManualFront(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Rückseite (Antwort / Erklärung)</label>
              <textarea
                rows={3}
                required
                value={manualBack}
                onChange={(e) => setManualBack(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowManualAdd(false)}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-xl bg-blue-700 text-white text-sm font-semibold"
            >
              Karte speichern
            </button>
          </div>
        </form>
      )}

      {/* Filter Tabs + Progress */}
      {topicCards.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
            {(['alle', 'unsicher', 'neu', 'fast_sicher', 'sicher'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold transition-colors ${
                  filter === f
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                {f === 'alle' ? `Alle (${topicCards.length})` : MASTERY_LABELS[f]}
              </button>
            ))}
          </div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            Sicher gelernt: {sicherCount} / {topicCards.length}
          </p>
        </div>
      )}

      {/* Interactive Study Card */}
      {currentCard ? (
        <div className="space-y-4">
          <div
            onClick={() => setFlipped((f) => !f)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setFlipped((f) => !f);
              }
            }}
            className="cursor-pointer min-h-[270px] rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131C31] p-8 flex flex-col justify-between transition-colors hover:border-blue-500"
          >
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold">
                {flipped ? 'Antwort' : 'Frage'} · Karte {studyIndex + 1} von {filteredCards.length}
              </span>
              <span>Status: {MASTERY_LABELS[currentCard.masteryLevel]}</span>
            </div>

            <div className="my-6 text-center">
              <p className="text-xl sm:text-2xl font-bold font-display text-slate-900 dark:text-white leading-snug whitespace-pre-wrap">
                {flipped ? currentCard.back : currentCard.front}
              </p>
              {flipped && currentCard.sourceQuote && (
                <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                  Aus deinem Material: „{currentCard.sourceQuote}“
                </p>
              )}
            </div>

            <div className="flex items-center justify-between text-xs text-blue-700 dark:text-blue-400 font-semibold">
              <span className="inline-flex items-center gap-1.5">
                <RotateCw className="w-4 h-4" />
                Antippen zum Umdrehen
              </span>
              {!flipped && currentCard.hint && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowHint((h) => !h);
                  }}
                  className="inline-flex items-center gap-1 min-h-[36px] hover:underline"
                >
                  <HelpCircle className="w-4 h-4" />
                  {showHint ? currentCard.hint : 'Hinweis'}
                </button>
              )}
            </div>
          </div>

          {/* Rating & Navigation Controls */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setFlipped(false);
                  setShowHint(false);
                  setStudyIndex((i) => (i - 1 + filteredCards.length) % filteredCards.length);
                }}
                aria-label="Vorherige Karte"
                className="min-h-[46px] min-w-[46px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131C31]"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setFlipped(false);
                  setShowHint(false);
                  setStudyIndex((i) => (i + 1) % filteredCards.length);
                }}
                aria-label="Nächste Karte"
                className="min-h-[46px] min-w-[46px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131C31]"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => void onDeleteCard(currentCard.id)}
                aria-label="Karte löschen"
                className="min-h-[46px] min-w-[46px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 bg-white dark:bg-[#131C31]"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 flex-1 sm:max-w-lg">
              <button
                type="button"
                onClick={() => void handleRate('unsicher')}
                className="min-h-[48px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs sm:text-sm font-semibold"
              >
                Noch unsicher
              </button>
              <button
                type="button"
                onClick={() => void handleRate('fast_sicher')}
                className="min-h-[48px] px-3 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-950/70 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs sm:text-sm font-semibold"
              >
                Fast sicher
              </button>
              <button
                type="button"
                onClick={() => void handleRate('sicher')}
                className="inline-flex items-center justify-center gap-1.5 min-h-[48px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Sicher</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131C31] p-10 text-center">
          <p className="text-base font-bold text-slate-800 dark:text-slate-200">
            {topicCards.length === 0
              ? 'Noch keine Lernkarten für dieses Thema'
              : 'Keine Karten in dieser Filter-Ansicht'}
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {topicCards.length === 0
              ? 'Klicke oben auf „Lernkarten aus Material erstellen“, damit die KI dir sofort passende Karteikarten anlegt.'
              : 'Wähle oben „Alle“, um alle deine Karten wieder zu sehen.'}
          </p>
        </div>
      )}
    </div>
  );
};
