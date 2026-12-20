import React, { useMemo } from 'react';
import { AlertCircle, Award, BookOpenCheck, Layers, RefreshCw, TrendingUp } from 'lucide-react';
import { ChildProfile, ChildWorkspaceData } from '../types';
import { SubjectIcon } from './SubjectIcon';

interface ProgressSectionProps {
  child: ChildProfile;
  workspace: ChildWorkspaceData;
  onStartTargetedReview: (subjectId: string, topicId: string) => void;
}

export const ProgressSection: React.FC<ProgressSectionProps> = ({
  child,
  workspace,
  onStartTargetedReview,
}) => {
  const stats = useMemo(() => {
    const practicedTopicIds = new Set([
      ...workspace.attempts.map((a) => a.topicId),
      ...workspace.exams.map((e) => e.topicId),
    ]);
    const avgAccuracy =
      workspace.attempts.length > 0
        ? Math.round(
            workspace.attempts.reduce((sum, a) => sum + a.scorePercent, 0) / workspace.attempts.length
          )
        : null;
    const avgExamGrade =
      workspace.exams.length > 0
        ? (
            workspace.exams.reduce((sum, e) => sum + e.grade, 0) / workspace.exams.length
          ).toFixed(1)
        : null;
    const secureCards = workspace.flashcards.filter((c) => c.masteryLevel === 'sicher').length;

    return {
      practicedCount: practicedTopicIds.size,
      totalTopics: workspace.topics.length,
      avgAccuracy,
      avgExamGrade,
      secureCards,
      totalCards: workspace.flashcards.length,
    };
  }, [workspace]);

  const weakTopicsList = useMemo(() => {
    return workspace.topics
      .filter((t) => t.needsReview || (t.masteryPercent > 0 && t.masteryPercent < 70))
      .sort((a, b) => a.masteryPercent - b.masteryPercent);
  }, [workspace.topics]);

  const frequentMistakes = useMemo(() => {
    const counts = new Map<string, { label: string; count: number; subjectId: string; topicId: string }>();
    workspace.attempts.forEach((a) => {
      a.weakPoints.forEach((wp) => {
        const key = wp.toLowerCase();
        const prev = counts.get(key);
        counts.set(key, {
          label: wp,
          count: (prev?.count || 0) + 1,
          subjectId: a.subjectId,
          topicId: a.topicId,
        });
      });
    });
    workspace.exams.forEach((e) => {
      e.weakTopics.forEach((wp) => {
        const key = wp.toLowerCase();
        const prev = counts.get(key);
        counts.set(key, {
          label: wp,
          count: (prev?.count || 0) + 1,
          subjectId: e.subjectId,
          topicId: e.topicId,
        });
      });
    });
    return Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [workspace.attempts, workspace.exams]);

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white">
          Mein Lernfortschritt
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Hier siehst du, {child.firstName}, was du schon sicher beherrschst und welche Themen du noch gezielt wiederholen kannst.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>Geübte Themen</span>
            <BookOpenCheck className="w-4 h-4 text-blue-600" />
          </div>
          <p className="mt-2.5 text-2xl font-extrabold font-mono-tabular text-slate-900 dark:text-white">
            {stats.practicedCount} / {stats.totalTopics}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>Richtige Antworten</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-2.5 text-2xl font-extrabold font-mono-tabular text-slate-900 dark:text-white">
            {stats.avgAccuracy !== null ? `${stats.avgAccuracy}%` : '—'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>Ø Probeklassenarbeit</span>
            <Award className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="mt-2.5 text-2xl font-extrabold font-mono-tabular text-slate-900 dark:text-white">
            {stats.avgExamGrade ? `Note ${stats.avgExamGrade}` : '—'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
            <span>Sichere Lernkarten</span>
            <Layers className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-2.5 text-2xl font-extrabold font-mono-tabular text-slate-900 dark:text-white">
            {stats.secureCards} / {stats.totalCards}
          </p>
        </div>
      </div>

      {/* Targeted Review Recommendations */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-6">
        <div className="flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
          <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
            Gezielte Wiederholungsempfehlungen
          </h2>
        </div>

        {weakTopicsList.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
            Aktuell gibt es keine unsicheren Themen. Sobald bei Abfragen, Übungen oder Probeklassenarbeiten Lücken auffallen, schlägt dir Mein LernCampus hier passende Wiederholungsaufgaben vor.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {weakTopicsList.map((topic) => {
              const subj = workspace.subjects.find((s) => s.id === topic.subjectId);
              return (
                <div
                  key={topic.id}
                  className="py-4 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-4"
                >
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{topic.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {subj?.name || 'Fach'} · Aktueller Lernstand: {topic.masteryPercent}%
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStartTargetedReview(topic.subjectId, topic.id)}
                    className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold transition-colors"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Gezielt wiederholen
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Subject Progress & Frequent Errors */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-6">
          <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
            Fortschritt nach Fächern
          </h2>
          <div className="mt-4 space-y-4">
            {workspace.subjects.map((subj) => {
              const sTopics = workspace.topics.filter((t) => t.subjectId === subj.id);
              const sAttempts = workspace.attempts.filter((a) => a.subjectId === subj.id);
              const pct =
                sTopics.length > 0
                  ? Math.round(sTopics.reduce((sum, t) => sum + t.masteryPercent, 0) / sTopics.length)
                  : 0;
              return (
                <div key={subj.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                      <SubjectIcon icon={subj.icon} className="w-4 h-4 text-slate-500" />
                      {subj.name}
                    </span>
                    <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                      {pct}% · {sAttempts.length} Runden
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${Math.max(3, pct)}%`, backgroundColor: subj.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-6">
          <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
            Häufigere Stolpersteine
          </h2>
          {frequentMistakes.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
              Noch keine wiederkehrenden Fehler gespeichert.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
              {frequentMistakes.map((item, idx) => (
                <div key={idx} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{item.label}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {item.count}× aufgetreten
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStartTargetedReview(item.subjectId, item.topicId)}
                    className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    Üben
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Past Practice Exams Table */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-6">
        <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
          Ergebnisse vergangener Probeklassenarbeiten
        </h2>
        {workspace.exams.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            Du hast noch keine Probeklassenarbeit abgeschlossen.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 pr-4 font-semibold">Klassenarbeit</th>
                  <th className="py-2.5 pr-4 font-semibold">Fach</th>
                  <th className="py-2.5 pr-4 font-semibold text-right">Punkte</th>
                  <th className="py-2.5 pr-4 font-semibold text-right">Prozent</th>
                  <th className="py-2.5 font-semibold text-right">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {workspace.exams.map((ex) => {
                  const sName = workspace.subjects.find((s) => s.id === ex.subjectId)?.name || 'Fach';
                  return (
                    <tr key={ex.id}>
                      <td className="py-3 pr-4 font-medium text-slate-900 dark:text-white">{ex.title}</td>
                      <td className="py-3 pr-4 text-slate-600 dark:text-slate-400">{sName}</td>
                      <td className="py-3 pr-4 text-right font-mono-tabular">
                        {ex.earnedPoints}/{ex.maxPoints}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono-tabular">{ex.percentage}%</td>
                      <td className="py-3 text-right font-bold text-blue-700 dark:text-blue-400">
                        {ex.gradeLabel}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
