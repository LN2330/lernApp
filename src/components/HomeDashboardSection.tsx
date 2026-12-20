import React from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  FolderKanban,
  HelpCircle,
  Layers,
  MessageCircle,
  RefreshCw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { ChildProfile, ChildWorkspaceData, NavSection } from '../types';
import { ChildAvatar } from './SubjectIcon';

interface HomeDashboardSectionProps {
  child: ChildProfile;
  workspace: ChildWorkspaceData;
  onNavigate: (section: NavSection) => void;
  onStartTargetedReview: (subjectId: string, topicId: string) => void;
}

export const HomeDashboardSection: React.FC<HomeDashboardSectionProps> = ({
  child,
  workspace,
  onNavigate,
  onStartTargetedReview,
}) => {
  const weakTopic = workspace.topics
    .filter((t) => t.needsReview || (t.masteryPercent > 0 && t.masteryPercent < 70))
    .sort((a, b) => a.masteryPercent - b.masteryPercent)[0];

  const weakSubject = weakTopic
    ? workspace.subjects.find((s) => s.id === weakTopic.subjectId)
    : undefined;

  const avgAccuracy =
    workspace.attempts.length > 0
      ? Math.round(
          workspace.attempts.reduce((acc, a) => acc + a.scorePercent, 0) / workspace.attempts.length
        )
      : null;

  const startseiteCards: Array<{
    id: NavSection;
    nr: string;
    title: string;
    subtitle: string;
    meta: string;
    icon: React.FC<{ className?: string }>;
    accent: string;
  }> = [
    {
      id: 'meine-faecher',
      nr: '02',
      title: 'Meine Fächer',
      subtitle: 'Fächer, Themen & Unterrichtseinheiten verwalten',
      meta: `${workspace.subjects.length} Fächer · ${workspace.topics.length} Themen`,
      icon: FolderKanban,
      accent: 'text-blue-700 dark:text-blue-400',
    },
    {
      id: 'hochladen',
      nr: '03',
      title: 'Unterricht hochladen',
      subtitle: 'Heftfotos, Arbeitsblätter, PDFs & Notizen scannen',
      meta: `${workspace.materials.length} geprüfte Inhalte`,
      icon: Upload,
      accent: 'text-cyan-700 dark:text-cyan-400',
    },
    {
      id: 'wissen-abfragen',
      nr: '04',
      title: 'Wissen abfragen',
      subtitle: '6 Fragetypen mit verständlicher Erklärung',
      meta: 'Offen · MC · Lückentext · Zuordnung',
      icon: HelpCircle,
      accent: 'text-indigo-700 dark:text-indigo-400',
    },
    {
      id: 'uebungen',
      nr: '05',
      title: 'Übungen',
      subtitle: 'Leicht bis schwer, Wiederholung & neue Übung bei Fehlern',
      meta: `${workspace.attempts.length} abgeschlossene Runden`,
      icon: Sparkles,
      accent: 'text-violet-700 dark:text-violet-400',
    },
    {
      id: 'probeklassenarbeiten',
      nr: '06',
      title: 'Probeklassenarbeiten',
      subtitle: 'Realistische Tests mit Note, Punkten & Musterlösung',
      meta: `${workspace.exams.length} geschriebene Arbeiten`,
      icon: ClipboardCheck,
      accent: 'text-emerald-700 dark:text-emerald-400',
    },
    {
      id: 'lernkarten',
      nr: '07',
      title: 'Meine Lernkarten',
      subtitle: 'Digitale Karteikarten automatisch aus deinem Stoff',
      meta: `${workspace.flashcards.length} Lernkarten`,
      icon: Layers,
      accent: 'text-amber-700 dark:text-amber-400',
    },
    {
      id: 'lernfortschritt',
      nr: '08',
      title: 'Mein Lernfortschritt',
      subtitle: 'Stärken, Stolpersteine & Wiederholungsempfehlungen',
      meta: avgAccuracy !== null ? `Ø ${avgAccuracy}% richtig` : 'Startet nach erster Runde',
      icon: BarChart3,
      accent: 'text-teal-700 dark:text-teal-400',
    },
    {
      id: 'lerncoach',
      nr: 'KI',
      title: 'KI-Lerncoach',
      subtitle: 'Erklärt einfach, Schritt für Schritt & mit Hinweisen',
      meta: `Angepasst an Klasse ${child.gradeLevel}`,
      icon: MessageCircle,
      accent: 'text-blue-700 dark:text-blue-400',
    },
  ];

  return (
    <div className="space-y-8 max-w-6xl">
      {/* 1. Mein Lernen – Focal Anchor Hero */}
      <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex items-start sm:items-center gap-5">
          <ChildAvatar avatarKey={child.avatarKey} firstName={child.firstName} size="lg" />
          <div>
            <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
              01. Mein Lernen · Klasse {child.gradeLevel}
              {child.schoolType ? ` · ${child.schoolType}` : ''}
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white">
              Hallo {child.firstName}, schön dass du da bist!
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 max-w-xl">
              {workspace.materials.length === 0
                ? 'Starte damit, ein Foto aus deinem Schulheft, ein Arbeitsblatt oder eine PDF hochzuladen. Danach erstelle ich dir sofort passende Übungen.'
                : `Du hast bereits ${workspace.materials.length} geprüfte Unterrichtsmaterialien in ${workspace.topics.length} Themen gesammelt. Wähle einfach aus, womit du heute weitermachen möchtest.`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate(workspace.materials.length === 0 ? 'hochladen' : 'uebungen')}
            className="inline-flex items-center justify-center gap-2 min-h-[50px] px-6 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
          >
            <BookOpen className="w-4 h-4" />
            <span>{workspace.materials.length === 0 ? 'Erstes Material hochladen' : 'Direkt weiterüben'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Targeted review banner if a topic needs practice */}
      {weakTopic && (
        <section className="rounded-2xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/70 dark:bg-amber-950/30 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
              Empfehlung für heute
            </p>
            <p className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
              {weakSubject?.name}: {weakTopic.title} noch einmal festigen ({weakTopic.masteryPercent}%)
            </p>
          </div>
          <button
            type="button"
            onClick={() => onStartTargetedReview(weakTopic.subjectId, weakTopic.id)}
            className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-4 h-4" />
            Wiederholung starten
          </button>
        </section>
      )}

      {/* All Startseite Learning Modules Grid */}
      <section>
        <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white mb-4">
          Alle Lernbereiche
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {startseiteCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onNavigate(card.id)}
                className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] hover:border-blue-500 dark:hover:border-blue-500 p-5 text-left flex flex-col justify-between gap-4 transition-colors active:scale-[0.99]"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <Icon className={`w-6 h-6 ${card.accent}`} />
                    <span className="font-mono-tabular text-xs font-semibold text-slate-400 dark:text-slate-500">
                      {card.nr}
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-bold font-display text-slate-900 dark:text-white group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
                    {card.title}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-snug">
                    {card.subtitle}
                  </p>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums pt-3 border-t border-slate-100 dark:border-slate-800">
                  {card.meta}
                </p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
