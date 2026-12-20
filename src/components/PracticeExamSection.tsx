import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  Loader2,
  Send,
  XCircle,
} from 'lucide-react';
import {
  ChildProfile,
  ChildWorkspaceData,
  GradingScale,
  PracticeExam,
  QuizQuestion,
} from '../types';
import { generatePracticeExam, gradePracticeExam } from '../lib/aiClient';
import { combineMaterialsText, TopicPickerBar } from './TopicPickerBar';

interface PracticeExamSectionProps {
  child: ChildProfile;
  workspace: ChildWorkspaceData;
  gradingScale: GradingScale;
  initialSubjectId: string | null;
  initialTopicId: string | null;
  onGoUpload: (subjectId: string, topicId: string) => void;
  onSaveExam: (
    exam: Omit<PracticeExam, 'id' | 'ownerId' | 'childId' | 'createdAt' | 'status'>
  ) => Promise<PracticeExam>;
}

export const PracticeExamSection: React.FC<PracticeExamSectionProps> = ({
  child,
  workspace,
  gradingScale,
  initialSubjectId,
  initialTopicId,
  onGoUpload,
  onSaveExam,
}) => {
  const defaultSubj = initialSubjectId || workspace.subjects[0]?.id || '';
  const defaultTopic =
    initialTopicId || workspace.topics.find((t) => t.subjectId === defaultSubj)?.id || '';

  const [subjectId, setSubjectId] = useState(defaultSubj);
  const [topicId, setTopicId] = useState(defaultTopic);
  const [difficulty, setDifficulty] = useState<'leicht' | 'mittel' | 'schwer'>('mittel');
  const [taskCount, setTaskCount] = useState(7);
  const [durationMinutes, setDurationMinutes] = useState(30);

  const [stage, setStage] = useState<'config' | 'generating' | 'writing' | 'grading' | 'result'>('config');
  const [error, setError] = useState<string | null>(null);

  const [examTitle, setExamTitle] = useState('');
  const [examInstructions, setExamInstructions] = useState('');
  const [tasks, setTasks] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [matchingMaps, setMatchingMaps] = useState<Record<string, Record<string, string>>>({});
  const [secondsLeft, setSecondsLeft] = useState(1800);
  const [startedAt, setStartedAt] = useState<number>(Date.now());

  const [completedExam, setCompletedExam] = useState<PracticeExam | null>(null);

  useEffect(() => {
    if (initialSubjectId) setSubjectId(initialSubjectId);
    if (initialTopicId) setTopicId(initialTopicId);
  }, [initialSubjectId, initialTopicId]);

  useEffect(() => {
    if (stage !== 'writing') return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [stage]);

  const activeSubject = workspace.subjects.find((s) => s.id === subjectId);
  const activeTopic = workspace.topics.find((t) => t.id === topicId);
  const topicMaterials = useMemo(
    () => workspace.materials.filter((m) => m.topicId === topicId),
    [workspace.materials, topicId]
  );

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleGenerate = async () => {
    if (!activeSubject || !activeTopic || topicMaterials.length === 0) return;
    setError(null);
    setStage('generating');
    try {
      const generated = await generatePracticeExam(
        {
          childName: child.firstName,
          gradeLevel: child.gradeLevel,
          schoolType: child.schoolType,
          subjectName: activeSubject.name,
          topicTitle: activeTopic.title,
          materialsText: combineMaterialsText(topicMaterials),
        },
        { difficulty, taskCount, durationMinutes }
      );
      setExamTitle(generated.title || `Probeklassenarbeit: ${activeTopic.title}`);
      setExamInstructions(generated.instructions || 'Bearbeite alle Aufgaben sorgfältig.');
      setTasks(generated.tasks || []);
      setAnswers({});
      setMatchingMaps({});
      setSecondsLeft(durationMinutes * 60);
      setStartedAt(Date.now());
      setStage('writing');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Probeklassenarbeit konnte nicht erstellt werden.');
      setStage('config');
    }
  };

  const handleSubmitExam = async () => {
    if (!activeSubject || !activeTopic) return;
    setError(null);
    setStage('grading');
    const timeSpentSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));

    // Merge matching selections into readable answers map
    const finalAnswers: Record<string, string> = { ...answers };
    tasks.forEach((t) => {
      if (t.type === 'matching' && matchingMaps[t.id]) {
        finalAnswers[t.id] = Object.entries(matchingMaps[t.id])
          .map(([k, v]) => `${k} → ${v}`)
          .join('; ');
      }
    });

    try {
      const graded = await gradePracticeExam(
        {
          childName: child.firstName,
          gradeLevel: child.gradeLevel,
          schoolType: child.schoolType,
          subjectName: activeSubject.name,
          topicTitle: activeTopic.title,
          materialsText: combineMaterialsText(topicMaterials),
        },
        { tasks, answers: finalAnswers, gradingScale }
      );

      const saved = await onSaveExam({
        subjectId,
        topicId,
        title: examTitle,
        difficulty,
        durationMinutes,
        timeSpentSeconds,
        ...graded,
      });
      setCompletedExam(saved);
      setStage('result');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Auswertung fehlgeschlagen.');
      setStage('writing');
    }
  };

  const totalMaxPoints = useMemo(
    () => tasks.reduce((sum, t) => sum + (Number(t.points) || 2), 0),
    [tasks]
  );

  // Result View (also used when inspecting a past exam)
  if (stage === 'result' && completedExam) {
    const subjName = workspace.subjects.find((s) => s.id === completedExam.subjectId)?.name || 'Fach';
    const topName = workspace.topics.find((t) => t.id === completedExam.topicId)?.title || 'Thema';

    return (
      <div className="space-y-6 max-w-4xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-blue-700 dark:text-blue-400">
              {subjName} · {topName}
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white">
              {completedExam.title}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => {
              setCompletedExam(null);
              setStage('config');
            }}
            className="min-h-[44px] px-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131C31] text-sm font-semibold text-slate-800 dark:text-slate-200"
          >
            Neue Probeklassenarbeit
          </button>
        </div>

        {/* Grade & Score KPI Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Schulnote</p>
            <p className="mt-2 text-2xl font-extrabold font-display text-blue-700 dark:text-blue-400">
              {completedExam.gradeLabel}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Punkte</p>
            <p className="mt-2 text-2xl font-extrabold font-mono-tabular text-slate-900 dark:text-white">
              {completedExam.earnedPoints} / {completedExam.maxPoints}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Ergebnis</p>
            <p className="mt-2 text-2xl font-extrabold font-mono-tabular text-slate-900 dark:text-white">
              {completedExam.percentage}%
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Bearbeitungszeit</p>
            <p className="mt-2 text-2xl font-extrabold font-mono-tabular text-slate-900 dark:text-white">
              {Math.max(1, Math.round(completedExam.timeSpentSeconds / 60))} Min.
            </p>
          </div>
        </div>

        {/* Error Analysis & Study Recommendations */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-6">
            <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
              Fehleranalyse
            </h2>
            <p className="mt-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
              {completedExam.errorAnalysis}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-6">
            <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
              Empfehlungen für deine weitere Vorbereitung
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-slate-700 dark:text-slate-300 list-disc list-inside">
              {completedExam.recommendations.map((rec, idx) => (
                <li key={idx} className="leading-relaxed">
                  {rec}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Task-by-Task Model Solutions */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-6 space-y-5">
          <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
            Ausführliche Musterlösungen
          </h2>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {completedExam.taskResults.map((res, idx) => (
              <div key={res.taskId || idx} className="py-5 first:pt-0 last:pb-0 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    {res.isCorrect ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                    )}
                    <p className="text-base font-bold text-slate-900 dark:text-white">
                      Aufgabe {idx + 1}: {res.question}
                    </p>
                  </div>
                  <span className="font-mono-tabular text-sm font-bold text-slate-700 dark:text-slate-300 shrink-0">
                    {res.earnedPoints} / {res.maxPoints} P.
                  </span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  <strong>Deine Antwort:</strong> {res.studentAnswer}
                </p>
                <div className="rounded-xl bg-[#F7F9FC] dark:bg-slate-900/60 p-4 text-sm text-slate-800 dark:text-slate-200 space-y-1.5">
                  <p>
                    <strong>Musterlösung:</strong> {res.modelSolution}
                  </p>
                  <p className="text-slate-600 dark:text-slate-400">
                    <strong>Rückmeldung:</strong> {res.feedback}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white">
          Probeklassenarbeiten
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Schreibe eine realistische Probeklassenarbeit exakt zu deinen hochgeladenen Unterrichtsinhalten – mit Zeitvorgabe, Punktevergabe, Schulnote und ausführlicher Musterlösung.
        </p>
      </div>

      {stage === 'config' && (
        <>
          <TopicPickerBar
            workspace={workspace}
            subjectId={subjectId}
            topicId={topicId}
            onChangeSubject={setSubjectId}
            onChangeTopic={setTopicId}
            onGoUpload={onGoUpload}
          />

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-6 space-y-6">
            <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
              Klassenarbeit einstellen
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Schwierigkeitsgrad
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['leicht', 'mittel', 'schwer'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDifficulty(d)}
                      className={`min-h-[44px] rounded-xl text-sm font-semibold capitalize transition-colors ${
                        difficulty === d
                          ? 'bg-blue-700 text-white'
                          : 'bg-[#F7F9FC] dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Anzahl Aufgaben: <span className="font-mono-tabular text-blue-700 dark:text-blue-400">{taskCount}</span>
                </label>
                <input
                  type="range"
                  min={4}
                  max={14}
                  value={taskCount}
                  onChange={(e) => setTaskCount(Number(e.target.value))}
                  className="w-full accent-blue-700"
                />
                <div className="flex justify-between text-xs text-slate-500 font-mono-tabular mt-1">
                  <span>4</span>
                  <span>9</span>
                  <span>14</span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  Bearbeitungszeit: <span className="font-mono-tabular text-blue-700 dark:text-blue-400">{durationMinutes} Min.</span>
                </label>
                <input
                  type="range"
                  min={15}
                  max={90}
                  step={5}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full accent-blue-700"
                />
                <div className="flex justify-between text-xs text-slate-500 font-mono-tabular mt-1">
                  <span>15 Min</span>
                  <span>45 Min</span>
                  <span>90 Min</span>
                </div>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-sm text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={topicMaterials.length === 0}
              onClick={() => void handleGenerate()}
              className="inline-flex items-center gap-2 min-h-[50px] px-7 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-base font-semibold transition-colors"
            >
              <ClipboardCheck className="w-5 h-5" />
              Probeklassenarbeit erstellen & starten
            </button>
          </section>

          {/* Past Exams History */}
          {workspace.exams.length > 0 && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-6">
              <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
                Vergangene Probeklassenarbeiten
              </h2>
              <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
                {workspace.exams.map((ex) => {
                  const sName = workspace.subjects.find((s) => s.id === ex.subjectId)?.name || 'Fach';
                  return (
                    <div
                      key={ex.id}
                      className="py-4 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">{ex.title}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {sName} · {ex.earnedPoints}/{ex.maxPoints} Punkte · {ex.percentage}% · {ex.gradeLabel}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCompletedExam(ex);
                          setStage('result');
                        }}
                        className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-blue-700 dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <FileCheck2 className="w-4 h-4" />
                        Auswertung öffnen
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}

      {(stage === 'generating' || stage === 'grading') && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-12 text-center">
          <Loader2 className="w-10 h-10 text-blue-700 dark:text-blue-400 animate-spin mx-auto" />
          <p className="mt-4 text-base font-bold text-slate-900 dark:text-white">
            {stage === 'generating'
              ? 'Deine Probeklassenarbeit wird zusammengestellt und fachlich überprüft…'
              : 'Deine Klassenarbeit wird korrigiert, benotet und Musterlösungen erstellt…'}
          </p>
        </div>
      )}

      {stage === 'writing' && (
        <div className="space-y-6">
          {/* Exam Header Bar */}
          <div className="sticky top-16 z-20 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#131C31]/95 backdrop-blur-md p-4 flex flex-wrap items-center justify-between gap-4 shadow-xs">
            <div>
              <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
                {examTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {tasks.length} Aufgaben · Gesamt {totalMaxPoints} Punkte
              </p>
            </div>
            <div className="flex items-center gap-4">
              <div
                className={`inline-flex items-center gap-2 font-mono-tabular text-base font-bold ${
                  secondsLeft < 180 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span>{formatClock(secondsLeft)}</span>
              </div>
              <button
                type="button"
                onClick={() => void handleSubmitExam()}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
              >
                <Send className="w-4 h-4" />
                Abgeben & auswerten
              </button>
            </div>
          </div>

          {examInstructions && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-4 text-sm text-slate-700 dark:text-slate-300">
              <strong>Hinweise:</strong> {examInstructions}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Exam Tasks */}
          <div className="space-y-5">
            {tasks.map((task, idx) => (
              <div
                key={task.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-6 space-y-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <h3 className="text-base font-bold font-display text-slate-900 dark:text-white leading-snug">
                    Aufgabe {idx + 1}: {task.question}
                  </h3>
                  <span className="font-mono-tabular text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                    {task.points || 2} Punkte
                  </span>
                </div>

                {(task.type === 'multiple_choice' || task.type === 'true_false') && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(task.options || ['Richtig', 'Falsch']).map((opt) => {
                      const selected = answers[task.id] === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setAnswers((prev) => ({ ...prev, [task.id]: opt }))}
                          className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-left text-sm font-medium transition-colors ${
                            selected
                              ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-100'
                              : 'border-slate-200 dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-900/50 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}

                {task.type === 'matching' && task.matchingPairs && (
                  <div className="space-y-2.5">
                    {task.matchingPairs.map((pair) => {
                      const rightList = [...task.matchingPairs!.map((p) => p.right)].sort((a, b) =>
                        a.localeCompare(b)
                      );
                      return (
                        <div
                          key={pair.left}
                          className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center p-3 rounded-xl bg-[#F7F9FC] dark:bg-slate-900/50"
                        >
                          <span className="text-sm font-semibold">{pair.left}</span>
                          <select
                            value={matchingMaps[task.id]?.[pair.left] || ''}
                            onChange={(e) =>
                              setMatchingMaps((prev) => ({
                                ...prev,
                                [task.id]: { ...(prev[task.id] || {}), [pair.left]: e.target.value },
                              }))
                            }
                            className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                          >
                            <option value="">Zuordnung wählen…</option>
                            {rightList.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                )}

                {(task.type === 'fill_blank' || task.type === 'short_answer') && (
                  <input
                    type="text"
                    placeholder="Antwort eingeben…"
                    value={answers[task.id] || ''}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [task.id]: e.target.value }))}
                    className="w-full min-h-[48px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                )}

                {task.type === 'open' && (
                  <textarea
                    rows={4}
                    placeholder="Schreibe deine ausführliche Lösung / deinen Rechenweg…"
                    value={answers[task.id] || ''}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [task.id]: e.target.value }))}
                    className="w-full p-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => void handleSubmitExam()}
              className="inline-flex items-center gap-2 min-h-[52px] px-7 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-base font-semibold"
            >
              <Send className="w-5 h-5" />
              Probeklassenarbeit jetzt abgeben
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
