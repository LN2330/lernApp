import {
  AvatarKey,
  ChildProfile,
  ChildWorkspaceData,
  CoachMessage,
  CoachSession,
  DEFAULT_GRADING_SCALE,
  DEFAULT_SUBJECTS,
  FamilyDoc,
  Flashcard,
  FlashcardMastery,
  GradingScale,
  LearningAttempt,
  Material,
  MaterialSourceType,
  PracticeExam,
  Subject,
  Topic,
} from '../types';

export const LOCAL_FAMILY_ID = 'local_family';
const STORAGE_KEY = 'mein_lerncampus_store_v1';

interface LocalStoreData {
  version: 1;
  family: FamilyDoc;
  children: ChildProfile[];
  workspaces: Record<string, ChildWorkspaceData>;
}

function emptyWorkspace(): ChildWorkspaceData {
  return {
    subjects: [],
    topics: [],
    materials: [],
    flashcards: [],
    attempts: [],
    exams: [],
    coachSessions: [],
  };
}

function createDefaultStore(): LocalStoreData {
  const now = new Date().toISOString();
  return {
    version: 1,
    family: {
      id: LOCAL_FAMILY_ID,
      ownerId: LOCAL_FAMILY_ID,
      ownerEmail: '',
      gradingScale: { ...DEFAULT_GRADING_SCALE },
      createdAt: now,
      updatedAt: now,
    },
    children: [],
    workspaces: {},
  };
}

function readStore(): LocalStoreData {
  if (typeof window === 'undefined') {
    return createDefaultStore();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createDefaultStore();
      writeStore(initial);
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
    const fallback = createDefaultStore();
    return {
      version: 1,
      family: parsed.family
        ? {
            ...fallback.family,
            ...parsed.family,
            gradingScale: {
              ...DEFAULT_GRADING_SCALE,
              ...(parsed.family.gradingScale || {}),
            },
          }
        : fallback.family,
      children: Array.isArray(parsed.children) ? parsed.children : [],
      workspaces: parsed.workspaces && typeof parsed.workspaces === 'object' ? parsed.workspaces : {},
    };
  } catch {
    return createDefaultStore();
  }
}

function writeStore(store: LocalStoreData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    throw new Error(
      'Der lokale Gerätespeicher ist voll. Bitte exportiere ein Backup im Elternbereich und lösche nicht mehr benötigte Materialien.'
    );
  }
}

function getWorkspaceMutable(store: LocalStoreData, childId: string): ChildWorkspaceData {
  if (!store.workspaces[childId]) {
    store.workspaces[childId] = emptyWorkspace();
  }
  const ws = store.workspaces[childId];
  ws.subjects ||= [];
  ws.topics ||= [];
  ws.materials ||= [];
  ws.flashcards ||= [];
  ws.attempts ||= [];
  ws.exams ||= [];
  ws.coachSessions ||= [];
  return ws;
}

function clampString(value: string | undefined, max: number): string {
  return (value ?? '').trim().slice(0, max);
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`;
}

function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'string') return Date.parse(ts) || 0;
  return 0;
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const text = `${salt}:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(text);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic hash for non-secure contexts
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function ensureFamilyDoc(_uid: string = LOCAL_FAMILY_ID): Promise<FamilyDoc> {
  const store = readStore();
  return store.family;
}

export async function updateFamilySettings(
  _uid: string,
  updates: { gradingScale?: GradingScale; parentPinHash?: string }
): Promise<void> {
  const store = readStore();
  if (updates.gradingScale) {
    store.family.gradingScale = { ...updates.gradingScale };
  }
  if (typeof updates.parentPinHash === 'string') {
    store.family.parentPinHash = clampString(updates.parentPinHash, 128);
  }
  store.family.updatedAt = new Date().toISOString();
  writeStore(store);
}

export async function listChildren(_uid: string = LOCAL_FAMILY_ID): Promise<ChildProfile[]> {
  const store = readStore();
  return [...store.children].sort((a, b) => (a.slot || 0) - (b.slot || 0));
}

export async function createChildWithDefaults(
  uid: string,
  input: {
    slot: 1 | 2;
    firstName: string;
    gradeLevel: number;
    schoolType?: string;
    avatarKey: AvatarKey;
    accentColor: string;
  }
): Promise<ChildProfile> {
  const store = readStore();
  const now = new Date().toISOString();
  const childId = `child_${input.slot}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const trimmedSchool = clampString(input.schoolType, 60);

  const child: ChildProfile = {
    id: childId,
    ownerId: uid,
    slot: input.slot,
    firstName: clampString(input.firstName, 60) || `Kind ${input.slot}`,
    gradeLevel: Math.max(1, Math.min(13, Math.round(input.gradeLevel))),
    schoolType: trimmedSchool || undefined,
    avatarKey: input.avatarKey,
    accentColor: clampString(input.accentColor, 32) || '#2563EB',
    createdAt: now,
    updatedAt: now,
  };

  store.children.push(child);

  const ws = emptyWorkspace();
  ws.subjects = DEFAULT_SUBJECTS.map((subj, idx) => ({
    id: `subj_${idx + 1}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    ownerId: uid,
    childId,
    name: subj.name,
    icon: subj.icon,
    color: subj.color,
    createdAt: now,
    updatedAt: now,
  }));
  store.workspaces[childId] = ws;

  writeStore(store);
  return child;
}

export async function updateChildProfile(
  _uid: string,
  childId: string,
  updates: {
    firstName: string;
    gradeLevel: number;
    schoolType?: string;
    avatarKey: AvatarKey;
    accentColor: string;
  }
): Promise<void> {
  const store = readStore();
  const now = new Date().toISOString();
  store.children = store.children.map((c) =>
    c.id === childId
      ? {
          ...c,
          firstName: clampString(updates.firstName, 60) || c.firstName,
          gradeLevel: Math.max(1, Math.min(13, Math.round(updates.gradeLevel))),
          schoolType: clampString(updates.schoolType, 60) || undefined,
          avatarKey: updates.avatarKey,
          accentColor: clampString(updates.accentColor, 32) || c.accentColor,
          updatedAt: now,
        }
      : c
  );
  writeStore(store);
}

export async function loadChildWorkspace(_uid: string, childId: string): Promise<ChildWorkspaceData> {
  const store = readStore();
  const ws = getWorkspaceMutable(store, childId);
  return {
    subjects: [...ws.subjects],
    topics: [...ws.topics],
    materials: [...ws.materials].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)),
    flashcards: [...ws.flashcards].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)),
    attempts: [...ws.attempts].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)),
    exams: [...ws.exams].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt)),
    coachSessions: [...ws.coachSessions].sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt)),
  };
}

export async function createSubject(
  uid: string,
  childId: string,
  input: { name: string; icon: string; color: string }
): Promise<Subject> {
  const store = readStore();
  const ws = getWorkspaceMutable(store, childId);
  const now = new Date().toISOString();
  const subject: Subject = {
    id: generateId('subj'),
    ownerId: uid,
    childId,
    name: clampString(input.name, 60),
    icon: clampString(input.icon, 40) || 'book-open',
    color: clampString(input.color, 32) || '#2563EB',
    createdAt: now,
    updatedAt: now,
  };
  ws.subjects.push(subject);
  writeStore(store);
  return subject;
}

export async function deleteSubject(_uid: string, childId: string, subjectId: string): Promise<void> {
  const store = readStore();
  const ws = getWorkspaceMutable(store, childId);
  ws.subjects = ws.subjects.filter((s) => s.id !== subjectId);
  ws.topics = ws.topics.filter((t) => t.subjectId !== subjectId);
  ws.materials = ws.materials.filter((m) => m.subjectId !== subjectId);
  ws.flashcards = ws.flashcards.filter((f) => f.subjectId !== subjectId);
  writeStore(store);
}

export async function createTopic(
  uid: string,
  childId: string,
  input: { subjectId: string; title: string; description?: string }
): Promise<Topic> {
  const store = readStore();
  const ws = getWorkspaceMutable(store, childId);
  const now = new Date().toISOString();
  const desc = clampString(input.description, 400);
  const topic: Topic = {
    id: generateId('topic'),
    ownerId: uid,
    childId,
    subjectId: input.subjectId,
    title: clampString(input.title, 100),
    description: desc || undefined,
    masteryPercent: 0,
    needsReview: false,
    createdAt: now,
    updatedAt: now,
  };
  ws.topics.push(topic);
  writeStore(store);
  return topic;
}

export async function updateTopicMastery(
  _uid: string,
  childId: string,
  topicId: string,
  masteryPercent: number,
  needsReview: boolean
): Promise<void> {
  const store = readStore();
  const ws = getWorkspaceMutable(store, childId);
  const now = new Date().toISOString();
  ws.topics = ws.topics.map((t) =>
    t.id === topicId
      ? {
          ...t,
          masteryPercent: Math.max(0, Math.min(100, Math.round(masteryPercent))),
          needsReview,
          updatedAt: now,
        }
      : t
  );
  writeStore(store);
}

export async function deleteTopic(_uid: string, childId: string, topicId: string): Promise<void> {
  const store = readStore();
  const ws = getWorkspaceMutable(store, childId);
  ws.topics = ws.topics.filter((t) => t.id !== topicId);
  ws.materials = ws.materials.filter((m) => m.topicId !== topicId);
  ws.flashcards = ws.flashcards.filter((f) => f.topicId !== topicId);
  writeStore(store);
}

export async function createMaterial(
  uid: string,
  childId: string,
  input: {
    subjectId: string;
    topicId: string;
    title: string;
    sourceType: MaterialSourceType;
    extractedText: string;
    unreadableSections: string[];
    verifiedByUser: boolean;
    fileName?: string;
  }
): Promise<Material> {
  const store = readStore();
  const ws = getWorkspaceMutable(store, childId);
  const now = new Date().toISOString();
  const cleanSections = (input.unreadableSections || [])
    .slice(0, 30)
    .map((s) => clampString(s, 300))
    .filter(Boolean);
  const cleanFileName = clampString(input.fileName, 200);

  const material: Material = {
    id: generateId('mat'),
    ownerId: uid,
    childId,
    subjectId: input.subjectId,
    topicId: input.topicId,
    title: clampString(input.title, 140),
    sourceType: input.sourceType,
    extractedText: clampString(input.extractedText, 60000),
    unreadableSections: cleanSections,
    verifiedByUser: Boolean(input.verifiedByUser),
    fileName: cleanFileName || undefined,
    createdAt: now,
    updatedAt: now,
  };
  ws.materials.unshift(material);
  writeStore(store);
  return material;
}

export async function updateMaterialText(
  _uid: string,
  childId: string,
  materialId: string,
  updates: { title: string; extractedText: string; unreadableSections: string[]; verifiedByUser: boolean }
): Promise<void> {
  const store = readStore();
  const ws = getWorkspaceMutable(store, childId);
  const now = new Date().toISOString();
  ws.materials = ws.materials.map((m) =>
    m.id === materialId
      ? {
          ...m,
          title: clampString(updates.title, 140),
          extractedText: clampString(updates.extractedText, 60000),
          unreadableSections: (updates.unreadableSections || [])
            .slice(0, 30)
            .map((s) => clampString(s, 300))
            .filter(Boolean),
          verifiedByUser: Boolean(updates.verifiedByUser),
          updatedAt: now,
        }
      : m
  );
  writeStore(store);
}

export async function deleteMaterial(_uid: string, childId: string, materialId: string): Promise<void> {
  const store = readStore();
  const ws = getWorkspaceMutable(store, childId);
  ws.materials = ws.materials.filter((m) => m.id !== materialId);
  writeStore(store);
}

export async function saveFlashcardsBatch(
  uid: string,
  childId: string,
  subjectId: string,
  topicId: string,
  cards: Array<{ front: string; back: string; hint?: string; sourceQuote?: string }>
): Promise<Flashcard[]> {
  const store = readStore();
  const ws = getWorkspaceMutable(store, childId);
  const now = new Date().toISOString();
  const created: Flashcard[] = cards.slice(0, 25).map((c) => {
    const hint = clampString(c.hint, 500);
    const sourceQuote = clampString(c.sourceQuote, 500);
    return {
      id: generateId('card'),
      ownerId: uid,
      childId,
      subjectId,
      topicId,
      front: clampString(c.front, 1000),
      back: clampString(c.back, 2000),
      hint: hint || undefined,
      sourceQuote: sourceQuote || undefined,
      masteryLevel: 'neu' as FlashcardMastery,
      reviewCount: 0,
      correctCount: 0,
      createdAt: now,
      updatedAt: now,
    };
  });
  ws.flashcards = [...created, ...ws.flashcards];
  writeStore(store);
  return created;
}

export async function updateFlashcardMastery(
  _uid: string,
  childId: string,
  cardId: string,
  masteryLevel: FlashcardMastery,
  reviewCount: number,
  correctCount: number
): Promise<void> {
  const store = readStore();
  const ws = getWorkspaceMutable(store, childId);
  const now = new Date().toISOString();
  ws.flashcards = ws.flashcards.map((c) =>
    c.id === cardId
      ? {
          ...c,
          masteryLevel,
          reviewCount: Math.max(0, Math.round(reviewCount)),
          correctCount: Math.max(0, Math.round(correctCount)),
          updatedAt: now,
        }
      : c
  );
  writeStore(store);
}

export async function deleteFlashcard(_uid: string, childId: string, cardId: string): Promise<void> {
  const store = readStore();
  const ws = getWorkspaceMutable(store, childId);
  ws.flashcards = ws.flashcards.filter((c) => c.id !== cardId);
  writeStore(store);
}

export async function saveLearningAttempt(
  uid: string,
  childId: string,
  input: Omit<LearningAttempt, 'id' | 'ownerId' | 'childId' | 'createdAt'>
): Promise<LearningAttempt> {
  const store = readStore();
  const ws = getWorkspaceMutable(store, childId);
  const now = new Date().toISOString();
  const weakPoints = (input.weakPoints || [])
    .slice(0, 20)
    .map((w) => clampString(w, 200))
    .filter(Boolean);

  const attempt: LearningAttempt = {
    id: generateId('att'),
    ownerId: uid,
    childId,
    subjectId: input.subjectId,
    topicId: input.topicId,
    mode: input.mode,
    difficulty: input.difficulty,
    totalQuestions: Math.max(1, Math.round(input.totalQuestions)),
    correctCount: Math.max(0, Math.round(input.correctCount)),
    scorePercent: Math.max(0, Math.min(100, Math.round(input.scorePercent))),
    weakPoints,
    summary: clampString(input.summary, 1000) || 'Lernsitzung abgeschlossen',
    createdAt: now,
  };
  ws.attempts.unshift(attempt);
  ws.attempts = ws.attempts.slice(0, 150);
  writeStore(store);
  return attempt;
}

export async function savePracticeExam(
  uid: string,
  childId: string,
  input: Omit<PracticeExam, 'id' | 'ownerId' | 'childId' | 'createdAt' | 'status'>
): Promise<PracticeExam> {
  const store = readStore();
  const ws = getWorkspaceMutable(store, childId);
  const now = new Date().toISOString();
  const exam: PracticeExam = {
    id: generateId('exam'),
    ownerId: uid,
    childId,
    subjectId: input.subjectId,
    topicId: input.topicId,
    title: clampString(input.title, 160),
    difficulty: input.difficulty,
    durationMinutes: Math.max(5, Math.min(180, Math.round(input.durationMinutes))),
    timeSpentSeconds: Math.max(0, Math.round(input.timeSpentSeconds)),
    earnedPoints: Number(input.earnedPoints) || 0,
    maxPoints: Math.max(1, Number(input.maxPoints) || 1),
    percentage: Math.max(0, Math.min(100, Math.round(input.percentage))),
    grade: Math.max(1, Math.min(6, Math.round(input.grade))),
    gradeLabel: clampString(input.gradeLabel, 40),
    errorAnalysis: clampString(input.errorAnalysis, 4000) || 'Keine besonderen Fehler festgestellt.',
    recommendations: (input.recommendations || []).slice(0, 10).map((r) => clampString(r, 300)).filter(Boolean),
    weakTopics: (input.weakTopics || []).slice(0, 10).map((w) => clampString(w, 200)).filter(Boolean),
    taskResults: (input.taskResults || []).slice(0, 30),
    status: 'completed',
    createdAt: now,
  };
  ws.exams.unshift(exam);
  ws.exams = ws.exams.slice(0, 80);
  writeStore(store);
  return exam;
}

export async function upsertCoachSession(
  uid: string,
  childId: string,
  input: {
    sessionId?: string;
    subjectId: string;
    topicId: string;
    title: string;
    messages: CoachMessage[];
  }
): Promise<CoachSession> {
  const store = readStore();
  const ws = getWorkspaceMutable(store, childId);
  const now = new Date().toISOString();
  const boundedMessages = input.messages.slice(-50).map((m) => ({
    role: m.role,
    text: clampString(m.text, 4000),
    timestamp: clampString(m.timestamp, 40),
  }));

  if (input.sessionId) {
    const existing = ws.coachSessions.find((s) => s.id === input.sessionId);
    if (existing) {
      const updated: CoachSession = {
        ...existing,
        title: clampString(input.title, 120),
        messages: boundedMessages,
        updatedAt: now,
      };
      ws.coachSessions = ws.coachSessions.map((s) => (s.id === input.sessionId ? updated : s));
      writeStore(store);
      return updated;
    }
  }

  const session: CoachSession = {
    id: generateId('coach'),
    ownerId: uid,
    childId,
    subjectId: input.subjectId,
    topicId: input.topicId,
    title: clampString(input.title, 120),
    messages: boundedMessages,
    createdAt: now,
    updatedAt: now,
  };
  ws.coachSessions.unshift(session);
  ws.coachSessions = ws.coachSessions.slice(0, 40);
  writeStore(store);
  return session;
}

export function exportAllDataJson(): string {
  const store = readStore();
  return JSON.stringify(
    {
      app: 'Mein LernCampus',
      exportedAt: new Date().toISOString(),
      ...store,
    },
    null,
    2
  );
}

export function importAllDataJson(rawJson: string): { family: FamilyDoc; children: ChildProfile[] } {
  let parsed: Partial<LocalStoreData>;
  try {
    parsed = JSON.parse(rawJson) as Partial<LocalStoreData>;
  } catch {
    throw new Error('Die ausgewählte Datei ist keine gültige JSON-Sicherungsdatei.');
  }

  if (
    parsed.version !== 1 ||
    !parsed.family ||
    !Array.isArray(parsed.children) ||
    !parsed.workspaces ||
    typeof parsed.workspaces !== 'object'
  ) {
    throw new Error('Das Backup-Format wird nicht erkannt. Bitte wähle eine Sicherung aus Mein LernCampus.');
  }

  const fallback = createDefaultStore();
  const sanitized: LocalStoreData = {
    version: 1,
    family: {
      ...fallback.family,
      ...parsed.family,
      id: LOCAL_FAMILY_ID,
      ownerId: LOCAL_FAMILY_ID,
      gradingScale: {
        ...DEFAULT_GRADING_SCALE,
        ...(parsed.family.gradingScale || {}),
      },
      updatedAt: new Date().toISOString(),
    },
    children: parsed.children.slice(0, 2),
    workspaces: parsed.workspaces,
  };

  writeStore(sanitized);
  return {
    family: sanitized.family,
    children: [...sanitized.children].sort((a, b) => (a.slot || 0) - (b.slot || 0)),
  };
}
