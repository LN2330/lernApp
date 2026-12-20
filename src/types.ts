export type NavSection =
  | 'mein-lernen'
  | 'meine-faecher'
  | 'hochladen'
  | 'wissen-abfragen'
  | 'uebungen'
  | 'probeklassenarbeiten'
  | 'lernkarten'
  | 'lernfortschritt'
  | 'lerncoach'
  | 'elternbereich';

export interface GradingScale {
  grade1: number; // e.g. 92
  grade2: number; // e.g. 81
  grade3: number; // e.g. 67
  grade4: number; // e.g. 50
  grade5: number; // e.g. 30
}

export const DEFAULT_GRADING_SCALE: GradingScale = {
  grade1: 92,
  grade2: 81,
  grade3: 67,
  grade4: 50,
  grade5: 30,
};

export interface FamilyDoc {
  id: string;
  ownerId: string;
  ownerEmail: string;
  parentPinHash?: string;
  gradingScale: GradingScale;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AvatarKey = 'fox' | 'owl';

export interface ChildProfile {
  id: string;
  ownerId: string;
  slot: 1 | 2;
  firstName: string;
  gradeLevel: number;
  schoolType?: string;
  avatarKey: AvatarKey;
  accentColor: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Subject {
  id: string;
  ownerId: string;
  childId: string;
  name: string;
  icon: string;
  color: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Topic {
  id: string;
  ownerId: string;
  childId: string;
  subjectId: string;
  title: string;
  description?: string;
  masteryPercent: number;
  needsReview: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MaterialSourceType =
  | 'photo_notebook'
  | 'photo_worksheet'
  | 'pdf'
  | 'text_note'
  | 'copied_content';

export interface Material {
  id: string;
  ownerId: string;
  childId: string;
  subjectId: string;
  topicId: string;
  title: string;
  sourceType: MaterialSourceType;
  extractedText: string;
  unreadableSections: string[];
  verifiedByUser: boolean;
  fileName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type FlashcardMastery = 'neu' | 'unsicher' | 'fast_sicher' | 'sicher';

export interface Flashcard {
  id: string;
  ownerId: string;
  childId: string;
  subjectId: string;
  topicId: string;
  front: string;
  back: string;
  hint?: string;
  sourceQuote?: string;
  masteryLevel: FlashcardMastery;
  reviewCount: number;
  correctCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type QuestionType =
  | 'open'
  | 'multiple_choice'
  | 'true_false'
  | 'fill_blank'
  | 'matching'
  | 'short_answer';

export interface MatchingPair {
  left: string;
  right: string;
}

export interface QuizQuestion {
  id: string;
  type: QuestionType;
  question: string;
  options?: string[];
  correctAnswer: string;
  matchingPairs?: MatchingPair[];
  hint: string;
  explanation: string;
  sourceExcerpt: string;
  difficulty: 'leicht' | 'mittel' | 'schwer';
  points?: number;
  isAdditionalKnowledge?: boolean;
}

export interface AnswerEvaluation {
  isCorrect: boolean;
  partialScore: number; // 0 to 1
  feedback: string;
  explanation: string;
  mistakeCategory?: string;
  followUpTask?: QuizQuestion;
}

export type ExerciseMode = 'leicht' | 'mittel' | 'schwer' | 'wiederholung' | 'steigend';

export interface LearningAttempt {
  id: string;
  ownerId: string;
  childId: string;
  subjectId: string;
  topicId: string;
  mode: 'quiz' | 'exercise';
  difficulty: ExerciseMode | 'gemischt';
  totalQuestions: number;
  correctCount: number;
  scorePercent: number;
  weakPoints: string[];
  summary: string;
  createdAt?: unknown;
}

export interface ExamTaskResult {
  taskId: string;
  question: string;
  type: QuestionType;
  studentAnswer: string;
  modelSolution: string;
  earnedPoints: number;
  maxPoints: number;
  feedback: string;
  isCorrect: boolean;
}

export interface PracticeExam {
  id: string;
  ownerId: string;
  childId: string;
  subjectId: string;
  topicId: string;
  title: string;
  difficulty: 'leicht' | 'mittel' | 'schwer';
  durationMinutes: number;
  timeSpentSeconds: number;
  earnedPoints: number;
  maxPoints: number;
  percentage: number;
  grade: number;
  gradeLabel: string;
  errorAnalysis: string;
  recommendations: string[];
  weakTopics: string[];
  taskResults: ExamTaskResult[];
  status: 'completed';
  createdAt?: unknown;
}

export interface CoachMessage {
  role: 'user' | 'coach';
  text: string;
  timestamp: string;
}

export interface CoachSession {
  id: string;
  ownerId: string;
  childId: string;
  subjectId: string;
  topicId: string;
  title: string;
  messages: CoachMessage[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChildWorkspaceData {
  subjects: Subject[];
  topics: Topic[];
  materials: Material[];
  flashcards: Flashcard[];
  attempts: LearningAttempt[];
  exams: PracticeExam[];
  coachSessions: CoachSession[];
}

export const DEFAULT_SUBJECTS: Array<{ name: string; icon: string; color: string; sampleTopics: string[] }> = [
  { name: 'Deutsch', icon: 'book-open', color: '#2563EB', sampleTopics: ['Rechtschreibung', 'Grammatik', 'Aufsatz'] },
  { name: 'Englisch', icon: 'languages', color: '#0891B2', sampleTopics: ['Unit 1', 'Unit 2', 'Vokabeln', 'Grammatik', 'Klassenarbeit'] },
  { name: 'Mathematik', icon: 'calculator', color: '#4F46E5', sampleTopics: ['Bruchrechnung', 'Geometrie', 'Textaufgaben'] },
  { name: 'Physik', icon: 'atom', color: '#7C3AED', sampleTopics: ['Optik', 'Elektrizität', 'Mechanik'] },
  { name: 'Biologie', icon: 'leaf', color: '#059669', sampleTopics: ['Zellen', 'Pflanzen', 'Ökosystem'] },
  { name: 'Geschichte', icon: 'landmark', color: '#B45309', sampleTopics: ['Antike', 'Mittelalter', 'Neuzeit'] },
  { name: 'Erdkunde', icon: 'globe', color: '#0D9488', sampleTopics: ['Klimazonen', 'Europa', 'Kartenkunde'] },
];

export const SCHOOL_TYPES = [
  'Grundschule',
  'Gymnasium',
  'Realschule',
  'Gesamtschule',
  'Oberschule',
  'Sekundarschule',
  'Hauptschule',
  'Gemeinschaftsschule',
  'Sonstige',
];

export function calculateGermanGrade(
  percentage: number,
  scale: GradingScale = DEFAULT_GRADING_SCALE
): { grade: number; label: string } {
  const pct = Math.max(0, Math.min(100, Math.round(percentage)));
  if (pct >= scale.grade1) return { grade: 1, label: 'Sehr gut (1)' };
  if (pct >= scale.grade2) return { grade: 2, label: 'Gut (2)' };
  if (pct >= scale.grade3) return { grade: 3, label: 'Befriedigend (3)' };
  if (pct >= scale.grade4) return { grade: 4, label: 'Ausreichend (4)' };
  if (pct >= scale.grade5) return { grade: 5, label: 'Mangelhaft (5)' };
  return { grade: 6, label: 'Ungenügend (6)' };
}
