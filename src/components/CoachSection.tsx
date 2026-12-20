import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Lightbulb, Loader2, MessageCircle, Send } from 'lucide-react';
import { ChildProfile, ChildWorkspaceData, CoachMessage, CoachSession } from '../types';
import { sendCoachMessage } from '../lib/aiClient';
import { combineMaterialsText, TopicPickerBar } from './TopicPickerBar';

interface CoachSectionProps {
  child: ChildProfile;
  workspace: ChildWorkspaceData;
  initialSubjectId: string | null;
  initialTopicId: string | null;
  onGoUpload: (subjectId: string, topicId: string) => void;
  onSaveSession: (input: {
    sessionId?: string;
    subjectId: string;
    topicId: string;
    title: string;
    messages: CoachMessage[];
  }) => Promise<CoachSession>;
}

const QUICK_PROMPTS = [
  'Erkläre mir dieses Thema ganz einfach.',
  'Gib mir ein gutes Beispiel aus dem Alltag.',
  'Hilf mir Schritt für Schritt bei einer Aufgabe.',
  'Was sollte ich für die Klassenarbeit sicher können?',
];

export const CoachSection: React.FC<CoachSectionProps> = ({
  child,
  workspace,
  initialSubjectId,
  initialTopicId,
  onGoUpload,
  onSaveSession,
}) => {
  const defaultSubj = initialSubjectId || workspace.subjects[0]?.id || '';
  const defaultTopic =
    initialTopicId || workspace.topics.find((t) => t.subjectId === defaultSubj)?.id || '';

  const [subjectId, setSubjectId] = useState(defaultSubj);
  const [topicId, setTopicId] = useState(defaultTopic);
  const [hintMode, setHintMode] = useState(true);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialSubjectId) setSubjectId(initialSubjectId);
    if (initialTopicId) setTopicId(initialTopicId);
  }, [initialSubjectId, initialTopicId]);

  // Load existing session for selected topic if present
  useEffect(() => {
    const existing = workspace.coachSessions.find((s) => s.topicId === topicId);
    if (existing) {
      setSessionId(existing.id);
      setMessages(existing.messages || []);
    } else {
      setSessionId(undefined);
      setMessages([]);
    }
  }, [topicId, workspace.coachSessions]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, sending]);

  const activeSubject = workspace.subjects.find((s) => s.id === subjectId);
  const activeTopic = workspace.topics.find((t) => t.id === topicId);
  const topicMaterials = useMemo(
    () => workspace.materials.filter((m) => m.topicId === topicId),
    [workspace.materials, topicId]
  );

  const handleSend = async (customText?: string) => {
    const text = (customText ?? inputText).trim();
    if (!text || sending) return;
    setError(null);
    setInputText('');

    const userMsg: CoachMessage = {
      role: 'user',
      text,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setSending(true);

    try {
      const res = await sendCoachMessage(
        {
          childName: child.firstName,
          gradeLevel: child.gradeLevel,
          schoolType: child.schoolType,
          subjectName: activeSubject?.name || 'Allgemein',
          topicTitle: activeTopic?.title || 'Lernhilfe',
          materialsText: combineMaterialsText(topicMaterials),
        },
        {
          history: messages.map((m) => ({ role: m.role, text: m.text })),
          message: text,
          requestHintOnly: hintMode,
        }
      );

      const coachMsg: CoachMessage = {
        role: 'coach',
        text: res.reply,
        timestamp: new Date().toISOString(),
      };
      const fullHistory = [...nextHistory, coachMsg];
      setMessages(fullHistory);

      if (subjectId && topicId) {
        const saved = await onSaveSession({
          sessionId,
          subjectId,
          topicId,
          title: `Lerncoach: ${activeTopic?.title || 'Gespräch'}`,
          messages: fullHistory,
        });
        setSessionId(saved.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Der Lerncoach konnte gerade nicht antworten.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white">
          KI-Lerncoach
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Stell deine Fragen zu jedem Thema. Dein Lerncoach erklärt passend zu Klasse {child.gradeLevel}, rechnet Schritt für Schritt und gibt dir zuerst hilfreiche Hinweise.
        </p>
      </div>

      <TopicPickerBar
        workspace={workspace}
        subjectId={subjectId}
        topicId={topicId}
        onChangeSubject={setSubjectId}
        onChangeTopic={setTopicId}
        onGoUpload={onGoUpload}
        allowEmptyMaterial
      />

      {/* Hint-first mode toggle */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200">
          <Lightbulb className="w-4 h-4 text-amber-500 shrink-0" />
          <span>
            <strong>Hinweis-Modus:</strong> Erst Denkanstöße geben statt sofort die Lösung zu verraten
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={hintMode}
          onClick={() => setHintMode((v) => !v)}
          className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors ${
            hintMode
              ? 'bg-blue-700 text-white'
              : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
          }`}
        >
          {hintMode ? 'Aktiv' : 'Aus'}
        </button>
      </div>

      {/* Chat Stage */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] flex flex-col h-[500px]">
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4">
              <MessageCircle className="w-10 h-10 text-blue-700 dark:text-blue-400" />
              <p className="mt-3 text-base font-bold font-display text-slate-900 dark:text-white">
                Hallo {child.firstName}! Wobei soll ich dir helfen?
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md">
                {topicMaterials.length > 0
                  ? `Ich kenne deine ${topicMaterials.length} hochgeladenen Materialien zu „${activeTopic?.title}“. Frag einfach los!`
                  : 'Du kannst direkt eine Frage stellen oder zuerst Unterrichtsmaterial zu diesem Thema hochladen.'}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void handleSend(q)}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F9FC] dark:bg-slate-900/60 hover:border-blue-500 text-sm text-slate-700 dark:text-slate-200 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, i) => (
              <div
                key={i}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-5 py-3.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-blue-700 text-white'
                      : 'bg-[#F7F9FC] dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="rounded-2xl px-5 py-3.5 bg-[#F7F9FC] dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
                <span>Lerncoach denkt nach…</span>
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="mx-5 mb-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-3"
        >
          <input
            type="text"
            placeholder="Stell deine Frage oder tippe deine Aufgabe ein…"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            className="flex-1 min-h-[48px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
          <button
            type="submit"
            disabled={!inputText.trim() || sending}
            className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-semibold shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Senden</span>
          </button>
        </form>
      </div>
    </div>
  );
};
