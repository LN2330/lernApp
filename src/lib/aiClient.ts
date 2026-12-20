import {
  AnswerEvaluation,
  ExerciseMode,
  GradingScale,
  PracticeExam,
  QuestionType,
  QuizQuestion,
} from '../types';

async function postJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Anfrage fehlgeschlagen (${res.status})`);
  }
  return data;
}

export interface OcrResult {
  suggestedTitle: string;
  extractedText: string;
  unreadableSections: string[];
  confidenceNote: string;
}

export async function runOcrUpload(
  file: File,
  sourceType: string,
  subjectName?: string
): Promise<OcrResult> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('sourceType', sourceType);
  if (subjectName) formData.append('subjectName', subjectName);

  const res = await fetch('/api/ai/ocr', {
    method: 'POST',
    body: formData,
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & OcrResult;
  if (!res.ok) {
    throw new Error(data.error || 'Texterkennung fehlgeschlagen.');
  }
  return data;
}

export interface StudentAiContext {
  childName: string;
  gradeLevel: number;
  schoolType?: string;
  subjectName: string;
  topicTitle: string;
  materialsText: string;
}

export async function generateQuiz(
  ctx: StudentAiContext,
  options: {
    questionTypes: QuestionType[];
    questionCount: number;
    difficulty: 'leicht' | 'mittel' | 'schwer';
  }
): Promise<{ questions: QuizQuestion[] }> {
  return postJson('/api/ai/quiz/generate', { ...ctx, ...options });
}

export async function generateExercises(
  ctx: StudentAiContext,
  options: {
    mode: ExerciseMode;
    weakPoints: string[];
    count: number;
  }
): Promise<{ questions: QuizQuestion[] }> {
  return postJson('/api/ai/exercise/generate', { ...ctx, ...options });
}

export async function evaluateAnswer(
  ctx: StudentAiContext,
  payload: {
    question: string;
    correctAnswer: string;
    studentAnswer: string;
    includeFollowUp: boolean;
  }
): Promise<AnswerEvaluation> {
  return postJson('/api/ai/answer/evaluate', { ...ctx, ...payload });
}

export async function generatePracticeExam(
  ctx: StudentAiContext,
  options: {
    difficulty: 'leicht' | 'mittel' | 'schwer';
    taskCount: number;
    durationMinutes: number;
  }
): Promise<{ title: string; instructions: string; tasks: QuizQuestion[] }> {
  return postJson('/api/ai/exam/generate', { ...ctx, ...options });
}

export async function gradePracticeExam(
  ctx: StudentAiContext,
  payload: {
    tasks: QuizQuestion[];
    answers: Record<string, string>;
    gradingScale: GradingScale;
  }
): Promise<
  Pick<
    PracticeExam,
    | 'earnedPoints'
    | 'maxPoints'
    | 'percentage'
    | 'grade'
    | 'gradeLabel'
    | 'errorAnalysis'
    | 'recommendations'
    | 'weakTopics'
    | 'taskResults'
  >
> {
  return postJson('/api/ai/exam/grade', { ...ctx, ...payload });
}

export async function generateFlashcards(
  ctx: StudentAiContext,
  count: number
): Promise<{
  cards: Array<{ front: string; back: string; hint?: string; sourceQuote?: string }>;
}> {
  return postJson('/api/ai/flashcards/generate', { ...ctx, count });
}

export async function sendCoachMessage(
  ctx: StudentAiContext,
  payload: {
    history: Array<{ role: 'user' | 'coach'; text: string }>;
    message: string;
    requestHintOnly?: boolean;
  }
): Promise<{ reply: string }> {
  return postJson('/api/ai/coach/chat', { ...ctx, ...payload });
}
