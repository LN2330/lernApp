import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  ClipboardCheck,
  FolderKanban,
  HelpCircle,
  Home,
  Layers,
  Loader2,
  Menu,
  MessageCircle,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  LOCAL_FAMILY_ID,
  createChildWithDefaults,
  createMaterial,
  createSubject,
  createTopic,
  deleteFlashcard,
  deleteMaterial,
  deleteSubject,
  deleteTopic,
  ensureFamilyDoc,
  importAllDataJson,
  listChildren,
  loadChildWorkspace,
  saveFlashcardsBatch,
  saveLearningAttempt,
  savePracticeExam,
  updateChildProfile,
  updateFamilySettings,
  updateFlashcardMastery,
  updateMaterialText,
  updateTopicMastery,
  upsertCoachSession,
} from './lib/storageService';
import {
  AvatarKey,
  ChildProfile,
  ChildWorkspaceData,
  CoachMessage,
  ExerciseMode,
  FamilyDoc,
  FlashcardMastery,
  GradingScale,
  MaterialSourceType,
  NavSection,
  PracticeExam,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { OnboardingSetup, ProfilePicker, WelcomeView } from './components/AuthOnboarding';
import { ChildAvatar } from './components/SubjectIcon';
import { HomeDashboardSection } from './components/HomeDashboardSection';
import { SubjectsSection } from './components/SubjectsSection';
import { UploadMaterialSection } from './components/UploadMaterialSection';
import { QuizAndExerciseSection } from './components/QuizAndExerciseSection';
import { PracticeExamSection } from './components/PracticeExamSection';
import { FlashcardsSection } from './components/FlashcardsSection';
import { CoachSection } from './components/CoachSection';
import { ProgressSection } from './components/ProgressSection';
import { ParentAreaSection } from './components/ParentAreaSection';

const EMPTY_WORKSPACE: ChildWorkspaceData = {
  subjects: [],
  topics: [],
  materials: [],
  flashcards: [],
  attempts: [],
  exams: [],
  coachSessions: [],
};

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'mein-lernen', label: 'Mein Lernen', icon: Home },
  { id: 'meine-faecher', label: 'Meine Fächer', icon: FolderKanban },
  { id: 'hochladen', label: 'Unterricht hochladen', icon: Upload },
  { id: 'wissen-abfragen', label: 'Wissen abfragen', icon: HelpCircle },
  { id: 'uebungen', label: 'Übungen', icon: Sparkles },
  { id: 'probeklassenarbeiten', label: 'Probeklassenarbeiten', icon: ClipboardCheck },
  { id: 'lernkarten', label: 'Meine Lernkarten', icon: Layers },
  { id: 'lernfortschritt', label: 'Mein Lernfortschritt', icon: BarChart3 },
  { id: 'lerncoach', label: 'KI-Lerncoach', icon: MessageCircle },
];

function MainApp() {
  const familyUid = LOCAL_FAMILY_ID;
  const [family, setFamily] = useState<FamilyDoc | null>(null);
  const [childrenList, setChildrenList] = useState<ChildProfile[]>([]);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [creatingProfiles, setCreatingProfiles] = useState(false);

  const [activeChild, setActiveChild] = useState<ChildProfile | null>(null);
  const [workspace, setWorkspace] = useState<ChildWorkspaceData>(EMPTY_WORKSPACE);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const [activeSection, setActiveSection] = useState<NavSection>('mein-lernen');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [exerciseInitialMode, setExerciseInitialMode] = useState<ExerciseMode | undefined>(undefined);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('lerncampus_theme') === 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      window.localStorage.setItem('lerncampus_theme', 'dark');
    } else {
      root.classList.remove('dark');
      window.localStorage.setItem('lerncampus_theme', 'light');
    }
  }, [darkMode]);

  // Load local family & children immediately on boot (no login required)
  useEffect(() => {
    let active = true;
    setBootstrapping(true);
    Promise.all([ensureFamilyDoc(familyUid), listChildren(familyUid)])
      .then(([fam, kids]) => {
        if (!active) return;
        setFamily(fam);
        setChildrenList(kids);
      })
      .finally(() => {
        if (active) setBootstrapping(false);
      });

    return () => {
      active = false;
    };
  }, [familyUid]);

  // Load strictly isolated workspace whenever activeChild changes
  const refreshWorkspace = useCallback(async () => {
    if (!activeChild) return;
    setLoadingWorkspace(true);
    try {
      const data = await loadChildWorkspace(familyUid, activeChild.id);
      setWorkspace(data);
    } finally {
      setLoadingWorkspace(false);
    }
  }, [familyUid, activeChild]);

  useEffect(() => {
    if (!activeChild) {
      setWorkspace(EMPTY_WORKSPACE);
      return;
    }
    void refreshWorkspace();
  }, [activeChild, refreshWorkspace]);

  const handleImportBackupFromWelcome = (rawJson: string) => {
    try {
      const restored = importAllDataJson(rawJson);
      setFamily(restored.family);
      setChildrenList(restored.children);
      setImportError(null);
      setShowOnboarding(false);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Backup konnte nicht geladen werden.'
      );
    }
  };

  const handleDataRestored = (restored: { family: FamilyDoc; children: ChildProfile[] }) => {
    setFamily(restored.family);
    setChildrenList(restored.children);
    setActiveChild(null);
    setActiveSection('mein-lernen');
  };

  const handleCreateChildren = async (
    profiles: Array<{
      slot: 1 | 2;
      firstName: string;
      gradeLevel: number;
      schoolType?: string;
      avatarKey: AvatarKey;
      accentColor: string;
    }>
  ) => {
    setCreatingProfiles(true);
    try {
      const created: ChildProfile[] = [];
      for (const p of profiles) {
        const kid = await createChildWithDefaults(familyUid, p);
        created.push(kid);
      }
      setChildrenList(created);
      setShowOnboarding(false);
    } finally {
      setCreatingProfiles(false);
    }
  };

  const handleSelectChild = (kid: ChildProfile) => {
    setActiveChild(kid);
    setActiveSection('mein-lernen');
    setSelectedSubjectId(null);
    setSelectedTopicId(null);
    setExerciseInitialMode(undefined);
    setMobileMenuOpen(false);
  };

  const handleNavigate = (section: NavSection) => {
    setActiveSection(section);
    setExerciseInitialMode(undefined);
    setMobileMenuOpen(false);
  };

  const handleLaunchTool = (section: NavSection, subjectId: string, topicId: string) => {
    setSelectedSubjectId(subjectId);
    setSelectedTopicId(topicId);
    setExerciseInitialMode(undefined);
    setActiveSection(section);
  };

  const handleStartTargetedReview = (subjectId: string, topicId: string) => {
    setSelectedSubjectId(subjectId);
    setSelectedTopicId(topicId);
    setExerciseInitialMode('wiederholung');
    setActiveSection('uebungen');
  };

  // Mutation handlers (strictly scoped to activeChild.id)
  const handleAddSubject = async (input: { name: string; icon: string; color: string }) => {
    if (!activeChild) return;
    const created = await createSubject(familyUid, activeChild.id, input);
    setWorkspace((prev) => ({ ...prev, subjects: [...prev.subjects, created] }));
  };

  const handleDeleteSubject = async (subjectId: string) => {
    if (!activeChild) return;
    await deleteSubject(familyUid, activeChild.id, subjectId);
    setWorkspace((prev) => ({
      ...prev,
      subjects: prev.subjects.filter((s) => s.id !== subjectId),
      topics: prev.topics.filter((t) => t.subjectId !== subjectId),
      materials: prev.materials.filter((m) => m.subjectId !== subjectId),
      flashcards: prev.flashcards.filter((f) => f.subjectId !== subjectId),
    }));
    if (selectedSubjectId === subjectId) {
      setSelectedSubjectId(null);
      setSelectedTopicId(null);
    }
  };

  const handleAddTopic = async (input: { subjectId: string; title: string; description?: string }) => {
    if (!activeChild) return { id: '' };
    const created = await createTopic(familyUid, activeChild.id, input);
    setWorkspace((prev) => ({ ...prev, topics: [...prev.topics, created] }));
    return created;
  };

  const handleDeleteTopic = async (topicId: string) => {
    if (!activeChild) return;
    await deleteTopic(familyUid, activeChild.id, topicId);
    setWorkspace((prev) => ({
      ...prev,
      topics: prev.topics.filter((t) => t.id !== topicId),
      materials: prev.materials.filter((m) => m.topicId !== topicId),
      flashcards: prev.flashcards.filter((f) => f.topicId !== topicId),
    }));
    if (selectedTopicId === topicId) setSelectedTopicId(null);
  };

  const handleSaveMaterial = async (input: {
    subjectId: string;
    topicId: string;
    title: string;
    sourceType: MaterialSourceType;
    extractedText: string;
    unreadableSections: string[];
    verifiedByUser: boolean;
    fileName?: string;
  }) => {
    if (!activeChild) return;
    const created = await createMaterial(familyUid, activeChild.id, input);
    setWorkspace((prev) => ({ ...prev, materials: [created, ...prev.materials] }));
  };

  const handleUpdateMaterial = async (
    materialId: string,
    updates: { title: string; extractedText: string; unreadableSections: string[]; verifiedByUser: boolean }
  ) => {
    if (!activeChild) return;
    await updateMaterialText(familyUid, activeChild.id, materialId, updates);
    setWorkspace((prev) => ({
      ...prev,
      materials: prev.materials.map((m) => (m.id === materialId ? { ...m, ...updates } : m)),
    }));
  };

  const handleDeleteMaterial = async (materialId: string) => {
    if (!activeChild) return;
    await deleteMaterial(familyUid, activeChild.id, materialId);
    setWorkspace((prev) => ({ ...prev, materials: prev.materials.filter((m) => m.id !== materialId) }));
  };

  const handleSaveAttempt = async (attemptInput: {
    subjectId: string;
    topicId: string;
    mode: 'quiz' | 'exercise';
    difficulty: ExerciseMode | 'gemischt';
    totalQuestions: number;
    correctCount: number;
    scorePercent: number;
    weakPoints: string[];
    summary: string;
  }) => {
    if (!activeChild) return;
    const saved = await saveLearningAttempt(familyUid, activeChild.id, attemptInput);

    // Recompute topic mastery & needsReview flag cleanly
    const allTopicAttempts = [
      saved,
      ...workspace.attempts.filter((a) => a.topicId === attemptInput.topicId),
    ];
    const avgMastery = Math.round(
      allTopicAttempts.reduce((s, a) => s + a.scorePercent, 0) / allTopicAttempts.length
    );
    const needsReview = avgMastery < 70 || attemptInput.weakPoints.length > 0;
    await updateTopicMastery(familyUid, activeChild.id, attemptInput.topicId, avgMastery, needsReview);

    setWorkspace((prev) => ({
      ...prev,
      attempts: [saved, ...prev.attempts],
      topics: prev.topics.map((t) =>
        t.id === attemptInput.topicId ? { ...t, masteryPercent: avgMastery, needsReview } : t
      ),
    }));
  };

  const handleSaveExam = async (
    examInput: Omit<PracticeExam, 'id' | 'ownerId' | 'childId' | 'createdAt' | 'status'>
  ): Promise<PracticeExam> => {
    if (!activeChild) {
      throw new Error('Kein aktives Kinderprofil.');
    }
    const saved = await savePracticeExam(familyUid, activeChild.id, examInput);
    const needsReview = saved.percentage < 70 || saved.weakTopics.length > 0;
    await updateTopicMastery(familyUid, activeChild.id, examInput.topicId, saved.percentage, needsReview);
    setWorkspace((prev) => ({
      ...prev,
      exams: [saved, ...prev.exams],
      topics: prev.topics.map((t) =>
        t.id === examInput.topicId ? { ...t, masteryPercent: saved.percentage, needsReview } : t
      ),
    }));
    return saved;
  };

  const handleSaveFlashcards = async (
    subjectId: string,
    topicId: string,
    cards: Array<{ front: string; back: string; hint?: string; sourceQuote?: string }>
  ) => {
    if (!activeChild) return;
    const created = await saveFlashcardsBatch(familyUid, activeChild.id, subjectId, topicId, cards);
    setWorkspace((prev) => ({ ...prev, flashcards: [...created, ...prev.flashcards] }));
  };

  const handleRateFlashcard = async (
    cardId: string,
    masteryLevel: FlashcardMastery,
    reviewCount: number,
    correctCount: number
  ) => {
    if (!activeChild) return;
    await updateFlashcardMastery(familyUid, activeChild.id, cardId, masteryLevel, reviewCount, correctCount);
    setWorkspace((prev) => ({
      ...prev,
      flashcards: prev.flashcards.map((c) =>
        c.id === cardId ? { ...c, masteryLevel, reviewCount, correctCount } : c
      ),
    }));
  };

  const handleDeleteFlashcard = async (cardId: string) => {
    if (!activeChild) return;
    await deleteFlashcard(familyUid, activeChild.id, cardId);
    setWorkspace((prev) => ({ ...prev, flashcards: prev.flashcards.filter((c) => c.id !== cardId) }));
  };

  const handleSaveCoachSession = async (input: {
    sessionId?: string;
    subjectId: string;
    topicId: string;
    title: string;
    messages: CoachMessage[];
  }) => {
    if (!activeChild) {
      throw new Error('Kein aktives Kinderprofil.');
    }
    const saved = await upsertCoachSession(familyUid, activeChild.id, input);
    setWorkspace((prev) => {
      const exists = prev.coachSessions.some((s) => s.id === saved.id);
      return {
        ...prev,
        coachSessions: exists
          ? prev.coachSessions.map((s) => (s.id === saved.id ? saved : s))
          : [saved, ...prev.coachSessions],
      };
    });
    return saved;
  };

  const handleUpdateChildProfile = async (
    childId: string,
    updates: {
      firstName: string;
      gradeLevel: number;
      schoolType?: string;
      avatarKey: AvatarKey;
      accentColor: string;
    }
  ) => {
    await updateChildProfile(familyUid, childId, updates);
    setChildrenList((prev) => prev.map((c) => (c.id === childId ? { ...c, ...updates } : c)));
    if (activeChild?.id === childId) {
      setActiveChild((prev) => (prev ? { ...prev, ...updates } : prev));
    }
  };

  const handleUpdateFamily = async (updates: { gradingScale?: GradingScale; parentPinHash?: string }) => {
    await updateFamilySettings(familyUid, updates);
    setFamily((prev) => (prev ? { ...prev, ...updates } : prev));
  };

  // Loading initial local family state
  if (bootstrapping) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F7F9FC] dark:bg-[#0B1120] text-slate-700 dark:text-slate-300">
        <Loader2 className="w-9 h-9 text-blue-700 dark:text-blue-400 animate-spin" />
        <p className="mt-3 text-sm font-medium">Mein LernCampus wird geladen…</p>
      </div>
    );
  }

  // First-time start: welcome screen -> create the 2 child profiles (or restore backup)
  if (childrenList.length === 0) {
    if (!showOnboarding) {
      return (
        <>
          <WelcomeView
            onStartSetup={() => setShowOnboarding(true)}
            onImportBackup={handleImportBackupFromWelcome}
            importError={importError}
          />
          <OfflineIndicator />
        </>
      );
    }
    return <OnboardingSetup onCreateChildren={handleCreateChildren} saving={creatingProfiles} />;
  }

  // Parent Area opened directly from profile picker
  if (!activeChild && activeSection === 'elternbereich' && family) {
    return (
      <div className="min-h-screen bg-[#F7F9FC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100">
        <header className="sticky top-0 z-30 h-16 px-6 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#0B1120]/90 backdrop-blur-md flex items-center justify-between gap-4">
          <span className="text-lg font-bold font-display">Mein LernCampus</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Darstellung wechseln"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('mein-lernen')}
              className="min-h-[44px] px-4 rounded-xl bg-blue-700 text-white text-sm font-semibold"
            >
              Zur Profilauswahl
            </button>
          </div>
        </header>
        <main className="max-w-5xl mx-auto p-6">
          <ParentAreaSection
            uid={familyUid}
            family={family}
            childrenList={childrenList}
            onUpdateChild={handleUpdateChildProfile}
            onUpdateFamily={handleUpdateFamily}
            onDataRestored={handleDataRestored}
          />
        </main>
        <OfflineIndicator />
      </div>
    );
  }

  // Profile Picker screen
  if (!activeChild) {
    return (
      <>
        <ProfilePicker
          childrenList={childrenList}
          onSelectChild={handleSelectChild}
          onOpenParentArea={() => setActiveSection('elternbereich')}
        />
        <OfflineIndicator />
      </>
    );
  }

  // Active Child Workspace Shell (Tablet & Desktop optimized)
  return (
    <div className="min-h-screen bg-[#F7F9FC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex">
      {/* Desktop / Tablet Landscape Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-72 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] sticky top-0 h-screen">
        <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800">
          <span className="text-lg font-extrabold font-display tracking-tight text-slate-900 dark:text-white">
            Mein LernCampus
          </span>
        </div>

        {/* Active Child Switcher Card */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <ChildAvatar avatarKey={activeChild.avatarKey} firstName={activeChild.firstName} size="sm" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {activeChild.firstName}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Klasse {activeChild.gradeLevel}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveChild(null)}
              title="Kind wechseln"
              className="min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              Wechseln
            </button>
          </div>
        </div>

        {/* 8 Core Learning Areas + KI-Lerncoach */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-1" aria-label="Hauptnavigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Utility Actions */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
          <button
            type="button"
            onClick={() => handleNavigate('elternbereich')}
            className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition-colors ${
              activeSection === 'elternbereich'
                ? 'bg-blue-700 text-white'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Elternbereich</span>
          </button>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="flex-1 min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{darkMode ? 'Hellmodus' : 'Dunkelmodus'}</span>
            </button>
          </div>
          <div className="pt-1">
            <PWAInstallButton compact />
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact Mobile / Tablet Portrait Header (<= 56px) */}
        <header className="lg:hidden sticky top-0 z-30 h-14 px-4 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0B1120]/95 backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Menü öffnen"
              className="min-h-[44px] min-w-[44px] -ml-1 flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-base font-bold font-display truncate">Mein LernCampus</span>
          </div>

          <button
            type="button"
            onClick={() => setActiveChild(null)}
            className="inline-flex items-center gap-2 min-h-[44px] px-2.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <ChildAvatar avatarKey={activeChild.avatarKey} firstName={activeChild.firstName} size="sm" />
            <span className="hidden sm:inline">{activeChild.firstName}</span>
          </button>
        </header>

        {/* Mobile / Tablet Drawer Menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative z-10 w-80 max-w-[85vw] bg-white dark:bg-[#131C31] h-full flex flex-col p-4 overflow-y-auto">
              <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
                <span className="text-lg font-extrabold font-display">Mein LernCampus</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Menü schließen"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="py-3 space-y-1 flex-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigate(item.id)}
                      className={`w-full min-h-[46px] px-4 rounded-xl flex items-center gap-3 text-sm font-semibold ${
                        active
                          ? 'bg-blue-700 text-white'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => handleNavigate('elternbereich')}
                  className="w-full min-h-[46px] px-4 rounded-xl flex items-center gap-3 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Elternbereich</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setActiveChild(null);
                  }}
                  className="w-full min-h-[46px] px-4 rounded-xl flex items-center gap-3 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Users className="w-4 h-4 shrink-0" />
                  <span>Kind wechseln</span>
                </button>
              </div>
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <PWAInstallButton compact />
                <button
                  type="button"
                  onClick={() => setDarkMode((d) => !d)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center justify-center gap-2"
                >
                  {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                  {darkMode ? 'Hellmodus' : 'Dunkelmodus'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Active Section Viewport */}
        <main className="flex-1 p-5 sm:p-8 pb-24 lg:pb-10">
          {loadingWorkspace ? (
            <div className="py-20 flex flex-col items-center justify-center text-slate-500">
              <Loader2 className="w-8 h-8 text-blue-700 animate-spin" />
              <p className="mt-3 text-sm">Lade Lernbereich von {activeChild.firstName}…</p>
            </div>
          ) : (
            <>
              {activeSection === 'mein-lernen' && (
                <HomeDashboardSection
                  child={activeChild}
                  workspace={workspace}
                  onNavigate={handleNavigate}
                  onStartTargetedReview={handleStartTargetedReview}
                />
              )}

              {activeSection === 'meine-faecher' && (
                <SubjectsSection
                  workspace={workspace}
                  selectedSubjectId={selectedSubjectId}
                  selectedTopicId={selectedTopicId}
                  onSelectSubject={(id) => {
                    setSelectedSubjectId(id);
                    setSelectedTopicId(null);
                  }}
                  onSelectTopic={setSelectedTopicId}
                  onAddSubject={handleAddSubject}
                  onDeleteSubject={handleDeleteSubject}
                  onAddTopic={handleAddTopic}
                  onDeleteTopic={handleDeleteTopic}
                  onUpdateMaterial={handleUpdateMaterial}
                  onDeleteMaterial={handleDeleteMaterial}
                  onLaunchTool={handleLaunchTool}
                />
              )}

              {activeSection === 'hochladen' && (
                <UploadMaterialSection
                  workspace={workspace}
                  initialSubjectId={selectedSubjectId}
                  initialTopicId={selectedTopicId}
                  onAddTopic={handleAddTopic}
                  onSaveMaterial={handleSaveMaterial}
                  onDoneNavigate={(subjId, topId) => {
                    setSelectedSubjectId(subjId);
                    setSelectedTopicId(topId);
                    setActiveSection('meine-faecher');
                  }}
                />
              )}

              {activeSection === 'wissen-abfragen' && (
                <QuizAndExerciseSection
                  key="quiz-mode"
                  mode="quiz"
                  child={activeChild}
                  workspace={workspace}
                  initialSubjectId={selectedSubjectId}
                  initialTopicId={selectedTopicId}
                  onGoUpload={(sId, tId) => handleLaunchTool('hochladen', sId, tId)}
                  onSaveAttempt={handleSaveAttempt}
                />
              )}

              {activeSection === 'uebungen' && (
                <QuizAndExerciseSection
                  key={`exercise-${exerciseInitialMode || 'default'}`}
                  mode="exercise"
                  child={activeChild}
                  workspace={workspace}
                  initialSubjectId={selectedSubjectId}
                  initialTopicId={selectedTopicId}
                  initialExerciseMode={exerciseInitialMode}
                  onGoUpload={(sId, tId) => handleLaunchTool('hochladen', sId, tId)}
                  onSaveAttempt={handleSaveAttempt}
                />
              )}

              {activeSection === 'probeklassenarbeiten' && family && (
                <PracticeExamSection
                  child={activeChild}
                  workspace={workspace}
                  gradingScale={family.gradingScale}
                  initialSubjectId={selectedSubjectId}
                  initialTopicId={selectedTopicId}
                  onGoUpload={(sId, tId) => handleLaunchTool('hochladen', sId, tId)}
                  onSaveExam={handleSaveExam}
                />
              )}

              {activeSection === 'lernkarten' && (
                <FlashcardsSection
                  child={activeChild}
                  workspace={workspace}
                  initialSubjectId={selectedSubjectId}
                  initialTopicId={selectedTopicId}
                  onGoUpload={(sId, tId) => handleLaunchTool('hochladen', sId, tId)}
                  onSaveCards={handleSaveFlashcards}
                  onRateCard={handleRateFlashcard}
                  onDeleteCard={handleDeleteFlashcard}
                />
              )}

              {activeSection === 'lernfortschritt' && (
                <ProgressSection
                  child={activeChild}
                  workspace={workspace}
                  onStartTargetedReview={handleStartTargetedReview}
                />
              )}

              {activeSection === 'lerncoach' && (
                <CoachSection
                  child={activeChild}
                  workspace={workspace}
                  initialSubjectId={selectedSubjectId}
                  initialTopicId={selectedTopicId}
                  onGoUpload={(sId, tId) => handleLaunchTool('hochladen', sId, tId)}
                  onSaveSession={handleSaveCoachSession}
                />
              )}

              {activeSection === 'elternbereich' && family && (
                <ParentAreaSection
                  uid={familyUid}
                  family={family}
                  childrenList={childrenList}
                  onUpdateChild={handleUpdateChildProfile}
                  onUpdateFamily={handleUpdateFamily}
                  onDataRestored={handleDataRestored}
                />
              )}
            </>
          )}
        </main>

        {/* Tablet Portrait / Mobile Bottom Tab Bar (ergonomic thumb-zone) */}
        <nav
          aria-label="Schnellnavigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#0B1120]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 h-16 pb-safe"
        >
          {(
            [
              { id: 'mein-lernen', label: 'Start', icon: Home },
              { id: 'meine-faecher', label: 'Fächer', icon: FolderKanban },
              { id: 'hochladen', label: 'Upload', icon: Upload },
              { id: 'uebungen', label: 'Üben', icon: Sparkles },
              { id: 'lerncoach', label: 'Coach', icon: MessageCircle },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleNavigate(tab.id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                  active ? 'text-blue-700 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
