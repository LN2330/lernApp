import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  HelpCircle,
  Loader2,
  RefreshCw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  AnswerEvaluation,
  ChildProfile,
  ChildWorkspaceData,
  ExerciseMode,
  QuestionType,
  QuizQuestion,
} from '../types';
import { evaluateAnswer, generateExercises, generateQuiz } from '../lib/aiClient';
import { combineMaterialsText, TopicPickerBar } from './TopicPickerBar';

interface QuizAndExerciseSectionProps {
  mode: 'quiz' | 'exercise';
  child: ChildProfile;
  workspace: ChildWorkspaceData;
  initialSubjectId: string | null;
  initialTopicId: string | null;
  initialExerciseMode?: ExerciseMode;
  onGoUpload: (subjectId: string, topicId: string) => void;
  onSaveAttempt: (attempt: {
    subjectId: string;
    topicId: string;
    mode: 'quiz' | 'exercise';
    difficulty: ExerciseMode | 'gemischt';
    totalQuestions: number;
    correctCount: number;
    scorePercent: number;
    weakPoints: string[];
    summary: string;
  }) => Promise<void>;
}

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  multiple_choice: 'Multiple-Choice',
  true_false: 'Richtig oder Falsch',
  fill_blank: 'Lückentext',
  short_answer: 'Kurze Antwort',
  open: 'Offene Frage',
  matching: 'Zuordnungsaufgabe',
};

const EXERCISE_MODE_OPTIONS: Array<{ id: ExerciseMode; title: string; desc: string }> = [
  { id: 'leicht', title: 'Leichte Einstiegsaufgaben', desc: 'Grundlagen sicher verstehen' },
  { id: 'mittel', title: 'Mittelschwere Aufgaben', desc: 'Stoff sicher anwenden' },
  { id: 'schwer', title: 'Schwierige Aufgaben', desc: 'Vertiefen & genau begründen' },
  { id: 'wiederholung', title: 'Wiederholungsaufgaben', desc: 'Gezielt frühere Fehler üben' },
  { id: 'steigend', title: 'Steigende Schwierigkeit', desc: 'Von leicht nach schwer' },
];

export const QuizAndExerciseSection: React.FC<QuizAndExerciseSectionProps> = ({
  mode,
  child,
  workspace,
  initialSubjectId,
  initialTopicId,
  initialExerciseMode,
  onGoUpload,
  onSaveAttempt,
}) => {
  const defaultSubj = initialSubjectId || workspace.subjects[0]?.id || '';
  const defaultTopic =
    initialTopicId || workspace.topics.find((t) => t.subjectId === defaultSubj)?.id || '';

  const [subjectId, setSubjectId] = useState(defaultSubj);
  const [topicId, setTopicId] = useState(defaultTopic);

  // Quiz config
  const [selectedTypes, setSelectedTypes] = useState<QuestionType[]>([
    'multiple_choice',
    'true_false',
    'fill_blank',
    'matching',
    'short_answer',
    'open',
  ]);
  const [quizDifficulty, setQuizDifficulty] = useState<'leicht' | 'mittel' | 'schwer'>('mittel');
  const [questionCount, setQuestionCount] = useState(6);

  // Exercise config
  const [exerciseMode, setExerciseMode] = useState<ExerciseMode>(initialExerciseMode || 'steigend');

  // Active session state
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [userAnswer, setUserAnswer] = useState('');
  const [matchingSelections, setMatchingSelections] = useState<Record<string, string>>({});
  const [showHint, setShowHint] = useState(false);
  const [currentEval, setCurrentEval] = useState<AnswerEvaluation | null>(null);

  // Follow-up exercise on mistake
  const [activeFollowUp, setActiveFollowUp] = useState<QuizQuestion | null>(null);

  // Session tallies
  const [correctCount, setCorrectCount] = useState(0);
  const [weakPoints, setWeakPoints] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (initialSubjectId) setSubjectId(initialSubjectId);
    if (initialTopicId) setTopicId(initialTopicId);
    if (initialExerciseMode) setExerciseMode(initialExerciseMode);
  }, [initialSubjectId, initialTopicId, initialExerciseMode]);

  const activeSubject = workspace.subjects.find((s) => s.id === subjectId);
  const activeTopic = workspace.topics.find((t) => t.id === topicId);
  const topicMaterials = useMemo(
    () => workspace.materials.filter((m) => m.topicId === topicId),
    [workspace.materials, topicId]
  );

  const pastWeakPoints = useMemo(() => {
    const pts = new Set<string>();
    workspace.attempts
      .filter((a) => a.topicId === topicId)
      .forEach((a) => a.weakPoints.forEach((w) => pts.add(w)));
    workspace.exams
      .filter((e) => e.topicId === topicId)
      .forEach((e) => e.weakTopics.forEach((w) => pts.add(w)));
    return Array.from(pts).slice(0, 10);
  }, [workspace.attempts, workspace.exams, topicId]);

  const activeQuestion: QuizQuestion | undefined = activeFollowUp || questions[currentIndex];

  // Deterministic shuffled right-side options for matching tasks
  const shuffledRightOptions = useMemo(() => {
    if (!activeQuestion?.matchingPairs) return [];
    return [...activeQuestion.matchingPairs.map((p) => p.right)].sort((a, b) => a.localeCompare(b));
  }, [activeQuestion]);

  const toggleType = (t: QuestionType) => {
    setSelectedTypes((prev) => {
      if (prev.includes(t)) {
        return prev.length > 1 ? prev.filter((item) => item !== t) : prev;
      }
      return [...prev, t];
    });
  };

  const handleStart = async () => {
    if (!activeSubject || !activeTopic || topicMaterials.length === 0) return;
    setLoading(true);
    setError(null);
    setQuestions([]);
    setCurrentIndex(0);
    setCorrectCount(0);
    setWeakPoints([]);
    setFinished(false);
    setCurrentEval(null);
    setActiveFollowUp(null);
    setUserAnswer('');
    setMatchingSelections({});
    setShowHint(false);

    const ctx = {
      childName: child.firstName,
      gradeLevel: child.gradeLevel,
      schoolType: child.schoolType,
      subjectName: activeSubject.name,
      topicTitle: activeTopic.title,
      materialsText: combineMaterialsText(topicMaterials),
    };

    try {
      const result =
        mode === 'quiz'
          ? await generateQuiz(ctx, {
              questionTypes: selectedTypes,
              questionCount,
              difficulty: quizDifficulty,
            })
          : await generateExercises(ctx, {
              mode: exerciseMode,
              weakPoints: pastWeakPoints,
              count: questionCount,
            });

      if (!result.questions || result.questions.length === 0) {
        throw new Error('Es konnten keine Aufgaben aus dem Material erstellt werden.');
      }
      setQuestions(result.questions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erstellung fehlgeschlagen.');
    } finally {
      setLoading(false);
    }
  };

  const handleCheckAnswer = async () => {
    if (!activeQuestion || !activeSubject || !activeTopic) return;
    setError(null);

    // Matching evaluation locally + optional follow-up from AI if wrong in exercise mode
    if (activeQuestion.type === 'matching' && activeQuestion.matchingPairs) {
      const total = activeQuestion.matchingPairs.length;
      let right = 0;
      activeQuestion.matchingPairs.forEach((pair) => {
        if (matchingSelections[pair.left] === pair.right) right++;
      });
      const isCorrect = right === total;
      const evalResult: AnswerEvaluation = {
        isCorrect,
        partialScore: total > 0 ? right / total : 0,
        feedback: isCorrect
          ? `Klasse! Alle ${total} Zuordnungen stimmen.`
          : `Du hast ${right} von ${total} Paaren richtig zugeordnet.`,
        explanation: activeQuestion.explanation,
        mistakeCategory: isCorrect ? undefined : activeQuestion.question.slice(0, 80),
      };
      setCurrentEval(evalResult);
      if (!activeFollowUp) {
        if (isCorrect) setCorrectCount((c) => c + 1);
        else setWeakPoints((prev) => [...prev, activeQuestion.question.slice(0, 80)]);
      }
      return;
    }

    // Multiple-choice & True/False fast check (with AI follow-up generation on mistake in exercise mode)
    if (activeQuestion.type === 'multiple_choice' || activeQuestion.type === 'true_false') {
      const normalizedUser = userAnswer.trim().toLowerCase();
      const normalizedCorrect = activeQuestion.correctAnswer.trim().toLowerCase();
      const isCorrect = normalizedUser === normalizedCorrect;

      if (isCorrect || mode === 'quiz' || activeFollowUp) {
        setCurrentEval({
          isCorrect,
          partialScore: isCorrect ? 1 : 0,
          feedback: isCorrect ? 'Richtig gelöst!' : `Noch nicht ganz – richtig ist: ${activeQuestion.correctAnswer}`,
          explanation: activeQuestion.explanation,
          mistakeCategory: isCorrect ? undefined : activeQuestion.question.slice(0, 80),
        });
        if (!activeFollowUp) {
          if (isCorrect) setCorrectCount((c) => c + 1);
          else setWeakPoints((prev) => [...prev, activeQuestion.question.slice(0, 80)]);
        }
        return;
      }
    }

    // AI evaluation for open, short_answer, fill_blank, or wrong exercise MC/TF (for tailored follow-up!)
    setEvaluating(true);
    try {
      const ctx = {
        childName: child.firstName,
        gradeLevel: child.gradeLevel,
        schoolType: child.schoolType,
        subjectName: activeSubject.name,
        topicTitle: activeTopic.title,
        materialsText: combineMaterialsText(topicMaterials),
      };
      const evalRes = await evaluateAnswer(ctx, {
        question: activeQuestion.question,
        correctAnswer: activeQuestion.correctAnswer,
        studentAnswer: userAnswer.trim(),
        includeFollowUp: mode === 'exercise' && !activeFollowUp,
      });
      setCurrentEval(evalRes);
      if (!activeFollowUp) {
        if (evalRes.isCorrect) {
          setCorrectCount((c) => c + 1);
        } else if (evalRes.mistakeCategory) {
          setWeakPoints((prev) => [...prev, evalRes.mistakeCategory!]);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Auswertung fehlgeschlagen.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleNext = async () => {
    if (activeFollowUp) {
      setActiveFollowUp(null);
      setCurrentEval(null);
      setUserAnswer('');
      setMatchingSelections({});
      setShowHint(false);
    }

    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((i) => i + 1);
      setCurrentEval(null);
      setUserAnswer('');
      setMatchingSelections({});
      setShowHint(false);
    } else {
      setFinished(true);
      const total = questions.length;
      const pct = total > 0 ? Math.round((correctCount / total) * 100) : 0;
      await onSaveAttempt({
        subjectId,
        topicId,
        mode,
        difficulty: mode === 'quiz' ? quizDifficulty : exerciseMode,
        totalQuestions: total,
        correctCount,
        scorePercent: pct,
        weakPoints: Array.from(new Set(weakPoints)).slice(0, 15),
        summary: `${mode === 'quiz' ? 'Wissensabfrage' : 'Übung'} zu ${activeTopic?.title || 'Thema'}: ${correctCount} von ${total} richtig (${pct}%).`,
      });
    }
  };

  const startFollowUp = () => {
    if (!currentEval?.followUpTask) return;
    setActiveFollowUp(currentEval.followUpTask);
    setCurrentEval(null);
    setUserAnswer('');
    setMatchingSelections({});
    setShowHint(false);
  };

  const isAnswerReady = useMemo(() => {
    if (!activeQuestion) return false;
    if (activeQuestion.type === 'matching' && activeQuestion.matchingPairs) {
      return activeQuestion.matchingPairs.every((p) => Boolean(matchingSelections[p.left]));
    }
    return userAnswer.trim().length > 0;
  }, [activeQuestion, matchingSelections, userAnswer]);

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white">
          {mode === 'quiz' ? 'Wissen abfragen' : 'Übungen'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {mode === 'quiz'
            ? 'Teste dein Wissen mit 6 abwechslungsreichen Fragetypen direkt aus deinen hochgeladenen Unterrichtsinhalten.'
            : 'Trainiere gezielt in deiner Wunsch-Schwierigkeit. Bei Fehlern erklärt die KI den Grund und bietet dir direkt eine passende neue Übung an.'}
        </p>
      </div>

      {/* Setup view when no active session */}
      {questions.length === 0 && !loading && (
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
            {mode === 'quiz' ? (
              <>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Aufgabentypen auswählen
                  </h2>
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((qt) => {
                      const active = selectedTypes.includes(qt);
                      return (
                        <button
                          key={qt}
                          type="button"
                          onClick={() => toggleType(qt)}
                          className={`min-h-[46px] px-4 py-2.5 rounded-xl border text-left text-sm font-medium transition-colors flex items-center justify-between ${
                            active
                              ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <span>{QUESTION_TYPE_LABELS[qt]}</span>
                          {active && <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-sm font-bold text-slate-900 dark:text-white mb-2">
                      Schwierigkeitsgrad
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['leicht', 'mittel', 'schwer'] as const).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setQuizDifficulty(d)}
                          className={`min-h-[44px] rounded-xl text-sm font-semibold capitalize transition-colors ${
                            quizDifficulty === d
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
                    <label className="block text-sm font-bold text-slate-900 dark:text-white mb-2">
                      Anzahl Fragen: <span className="font-mono-tabular text-blue-700 dark:text-blue-400">{questionCount}</span>
                    </label>
                    <input
                      type="range"
                      min={3}
                      max={10}
                      value={questionCount}
                      onChange={(e) => setQuestionCount(Number(e.target.value))}
                      className="w-full accent-blue-700 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg"
                    />
                    <div className="flex justify-between text-xs text-slate-500 mt-1 font-mono-tabular">
                      <span>3</span>
                      <span>6</span>
                      <span>10</span>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Übungsmodus wählen
                  </h2>
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {EXERCISE_MODE_OPTIONS.map((opt) => {
                      const active = exerciseMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setExerciseMode(opt.id)}
                          className={`min-h-[72px] p-4 rounded-xl border text-left transition-colors ${
                            active
                              ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200'
                              : 'border-slate-200 dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-900/50 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <p className="text-sm font-bold">{opt.title}</p>
                          <p className="mt-0.5 text-xs opacity-80">{opt.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {exerciseMode === 'wiederholung' && pastWeakPoints.length > 0 && (
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-4 text-sm text-amber-900 dark:text-amber-200">
                    <p className="font-semibold">Wird besonders geübt:</p>
                    <p className="mt-1 text-xs leading-relaxed">{pastWeakPoints.join(' · ')}</p>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-bold text-slate-900 dark:text-white mb-2">
                    Anzahl Aufgaben: <span className="font-mono-tabular text-blue-700 dark:text-blue-400">{questionCount}</span>
                  </label>
                  <input
                    type="range"
                    min={3}
                    max={10}
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                    className="w-full max-w-md accent-blue-700 h-2 bg-slate-200 dark:bg-slate-700 rounded-lg"
                  />
                </div>
              </>
            )}

            {error && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-sm text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}

            <button
              type="button"
              disabled={topicMaterials.length === 0}
              onClick={() => void handleStart()}
              className="inline-flex items-center justify-center gap-2 min-h-[50px] px-7 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-base font-semibold transition-colors"
            >
              <Sparkles className="w-5 h-5" />
              {mode === 'quiz' ? 'Wissensabfrage starten' : 'Übungsrunde starten'}
            </button>
          </section>
        </>
      )}

      {/* Loading */}
      {loading && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-12 text-center">
          <Loader2 className="w-10 h-10 text-blue-700 dark:text-blue-400 animate-spin mx-auto" />
          <p className="mt-4 text-base font-bold text-slate-900 dark:text-white">
            Deine Aufgaben werden aus dem Unterrichtsstoff erstellt und fachlich geprüft…
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Es wird ausschließlich das verwendet, was du zu „{activeTopic?.title}“ hochgeladen hast.
          </p>
        </div>
      )}

      {/* Finished summary */}
      {finished && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-blue-700 dark:text-blue-400">
                {activeSubject?.name} · {activeTopic?.title}
              </p>
              <h2 className="mt-1 text-2xl font-extrabold font-display text-slate-900 dark:text-white">
                Super gemacht, {child.firstName}!
              </h2>
            </div>
            <div className="text-right">
              <p className="text-3xl font-extrabold font-mono-tabular text-blue-700 dark:text-blue-400">
                {Math.round((correctCount / Math.max(1, questions.length)) * 100)}%
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {correctCount} von {questions.length} richtig
              </p>
            </div>
          </div>

          {weakPoints.length > 0 && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-4">
              <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
                Das kannst du beim nächsten Mal noch einmal festigen:
              </p>
              <ul className="mt-2 list-disc list-inside text-sm text-amber-800 dark:text-amber-300 space-y-1">
                {Array.from(new Set(weakPoints)).map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void handleStart()}
              className="inline-flex items-center gap-2 min-h-[48px] px-6 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
            >
              <RefreshCw className="w-4 h-4" />
              Neue Runde starten
            </button>
            <button
              type="button"
              onClick={() => {
                setQuestions([]);
                setFinished(false);
              }}
              className="min-h-[48px] px-5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              Einstellungen ändern
            </button>
          </div>
        </div>
      )}

      {/* Active question stage */}
      {activeQuestion && !finished && !loading && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {activeFollowUp
                ? 'Zusatzübung zum gerade geübten Lernpunkt'
                : `Aufgabe ${currentIndex + 1} von ${questions.length}`}
            </span>
            <span>
              {QUESTION_TYPE_LABELS[activeQuestion.type]} · Schwierigkeit: {activeQuestion.difficulty}
              {activeQuestion.isAdditionalKnowledge ? ' · [Zusatzwissen]' : ''}
            </span>
          </div>

          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-blue-700 transition-all"
              style={{ width: `${Math.round(((currentIndex + (currentEval ? 1 : 0)) / questions.length) * 100)}%` }}
            />
          </div>

          <h2 className="text-xl font-bold font-display text-slate-900 dark:text-white leading-snug">
            {activeQuestion.question}
          </h2>

          {/* Answer input per type */}
          {(activeQuestion.type === 'multiple_choice' || activeQuestion.type === 'true_false') && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(activeQuestion.options || ['Richtig', 'Falsch']).map((opt) => {
                const selected = userAnswer === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={Boolean(currentEval)}
                    onClick={() => setUserAnswer(opt)}
                    className={`min-h-[54px] px-5 py-3.5 rounded-xl border text-left text-base font-medium transition-colors ${
                      selected
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-100'
                        : 'border-slate-200 dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-900/50 text-slate-800 dark:text-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          )}

          {activeQuestion.type === 'matching' && activeQuestion.matchingPairs && (
            <div className="space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ordne jedem Begriff links die passende Antwort rechts zu:
              </p>
              {activeQuestion.matchingPairs.map((pair) => (
                <div
                  key={pair.left}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center p-3.5 rounded-xl bg-[#F7F9FC] dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800"
                >
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">{pair.left}</span>
                  <select
                    disabled={Boolean(currentEval)}
                    value={matchingSelections[pair.left] || ''}
                    onChange={(e) =>
                      setMatchingSelections((prev) => ({ ...prev, [pair.left]: e.target.value }))
                    }
                    className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="">Passende Zuordnung wählen…</option>
                    {shuffledRightOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}

          {(activeQuestion.type === 'fill_blank' || activeQuestion.type === 'short_answer') && (
            <input
              type="text"
              disabled={Boolean(currentEval)}
              placeholder="Deine Antwort hier eingeben…"
              value={userAnswer}
              onChange={(e) => setUserAnswer(e.target.value)}
              className="w-full min-h-[52px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-base text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          )}

          {activeQuestion.type === 'open' && (
            <textarea
              rows={4}
              disabled={Boolean(currentEval)}
              placeholder="Erkläre deine Antwort in eigenen Worten…"
              value={userAnswer}
              onChange={(e) => setUserAnswer(e.target.value)}
              className="w-full p-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-base text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          )}

          {/* Optional Hint */}
          {!currentEval && activeQuestion.hint && (
            <div>
              {!showHint ? (
                <button
                  type="button"
                  onClick={() => setShowHint(true)}
                  className="inline-flex items-center gap-2 min-h-[40px] text-sm font-medium text-blue-700 dark:text-blue-400 hover:underline"
                >
                  <HelpCircle className="w-4 h-4" />
                  Kleinen Hinweis anzeigen
                </button>
              ) : (
                <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 p-4 text-sm text-blue-900 dark:text-blue-200">
                  <strong>Hinweis:</strong> {activeQuestion.hint}
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Evaluation & Explanation Box */}
          {currentEval && (
            <div
              className={`rounded-2xl border p-5 space-y-3 ${
                currentEval.isCorrect
                  ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30'
                  : 'border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30'
              }`}
            >
              <div className="flex items-center gap-2.5 font-bold text-base">
                {currentEval.isCorrect ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                )}
                <span
                  className={
                    currentEval.isCorrect
                      ? 'text-emerald-900 dark:text-emerald-200'
                      : 'text-rose-900 dark:text-rose-200'
                  }
                >
                  {currentEval.feedback}
                </span>
              </div>
              <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                <strong>Erklärung:</strong> {currentEval.explanation}
              </p>
              {!currentEval.isCorrect && (
                <p className="text-sm text-slate-800 dark:text-slate-200">
                  <strong>Richtige Lösung:</strong> {activeQuestion.correctAnswer}
                </p>
              )}
              {activeQuestion.sourceExcerpt && (
                <p className="text-xs text-slate-600 dark:text-slate-400 flex items-start gap-2 pt-2 border-t border-black/5 dark:border-white/10">
                  <BookOpen className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>Aus deinem Material: „{activeQuestion.sourceExcerpt}“</span>
                </p>
              )}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            {!currentEval ? (
              <button
                type="button"
                disabled={!isAnswerReady || evaluating}
                onClick={() => void handleCheckAnswer()}
                className="inline-flex items-center gap-2 min-h-[50px] px-7 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-base font-semibold transition-colors"
              >
                {evaluating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Antwort wird geprüft…
                  </>
                ) : (
                  'Antwort prüfen'
                )}
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-3 w-full justify-between">
                {!currentEval.isCorrect && currentEval.followUpTask && !activeFollowUp ? (
                  <button
                    type="button"
                    onClick={startFollowUp}
                    className="inline-flex items-center gap-2 min-h-[48px] px-5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold transition-colors"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Direkt ähnliche Übung probieren
                  </button>
                ) : (
                  <span />
                )}

                <button
                  type="button"
                  onClick={() => void handleNext()}
                  className="inline-flex items-center gap-2 min-h-[50px] px-6 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-base font-semibold transition-colors"
                >
                  <span>
                    {currentIndex + 1 < questions.length ? 'Nächste Aufgabe' : 'Auswertung anzeigen'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
