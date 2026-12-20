import 'dotenv/config';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import http from 'http';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-helium';

function getGenAI(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY ist auf dem Server nicht konfiguriert.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Lightweight per-IP rate limiter for AI endpoints (60 requests / minute)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function aiRateLimit(req: Request, res: Response, next: NextFunction): void {
  const key = req.ip || 'local';
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    if (rateBuckets.size > 1000) rateBuckets.clear();
    rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    next();
    return;
  }
  if (bucket.count >= 60) {
    res.status(429).json({
      error: 'Zu viele Anfragen in kurzer Zeit. Bitte warte einen kurzen Moment und versuche es erneut.',
    });
    return;
  }
  bucket.count += 1;
  next();
}

// Graceful retry helper for transient Gemini API failures
async function callGeminiWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const retryable = msg.includes('503') || msg.includes('500') || msg.includes('DEADLINE_EXCEEDED');
      if (!retryable || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 700 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY')) {
    return { status: 500, message: 'Der KI-Dienst ist momentan nicht eingerichtet. Bitte prüfe die Server-Einstellungen.' };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return { status: 429, message: 'Die KI ist gerade stark ausgelastet. Bitte versuche es in einem kurzen Moment erneut.' };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return { status: 502, message: 'Der KI-Zugriff konnte nicht autorisiert werden. Bitte prüfe den hinterlegten API-Schlüssel.' };
  }
  return { status: 500, message: `KI-Verarbeitung fehlgeschlagen: ${raw.slice(0, 200)}` };
}

function parseJsonSafe<T>(text: string | undefined, fallbackError: string): T {
  const trimmed = (text || '').trim();
  if (!trimmed) {
    throw new Error(fallbackError);
  }
  // Strip markdown fences if model accidentally includes them
  const cleaned = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  return JSON.parse(cleaned) as T;
}

function buildStudentContext(body: {
  childName?: string;
  gradeLevel?: number;
  schoolType?: string;
  subjectName?: string;
  topicTitle?: string;
}): string {
  const name = String(body.childName || 'Schüler/in').slice(0, 60);
  const grade = Math.max(1, Math.min(13, Number(body.gradeLevel) || 5));
  const school = body.schoolType ? `, Schulform: ${String(body.schoolType).slice(0, 60)}` : '';
  const subject = String(body.subjectName || 'Allgemein').slice(0, 60);
  const topic = String(body.topicTitle || 'Unterrichtsthema').slice(0, 100);
  return `Kind: ${name}, Klassenstufe: ${grade}${school}. Fach: ${subject}. Thema: ${topic}.`;
}

const STRICT_GROUNDING_POLICY = `
VERBINDLICHE QUALITÄTS- UND INHALTSREGELN:
1. Antworte IMMER vollständig auf Deutsch (außer bei fremdsprachigen Fachinhalten wie Englisch-Vokabeln/Sätzen aus dem Material).
2. Nutze ZUERST UND STRIKT die tatsächlich hochgeladenen Unterrichtsinhalte des Kindes als Wissensbasis.
3. Setze KEIN Wissen voraus, das noch nicht im hochgeladenen Material vorkommt. Wenn ein ergänzender Hinweis pädagogisch absolut nötig ist, kennzeichne ihn ausdrücklich mit "[Zusatzwissen]".
4. Überprüfe JEDE Aufgabe, JEDE Musterlösung und JEDEN Rechenweg vor der Ausgabe sorgfältig auf 100% fachliche und rechnerische Korrektheit.
5. Passe Sprache, Ton und Erklärungen freundlich, motivierend und exakt an die Klassenstufe des Kindes an (ohne kindische Übertreibung).
`.trim();

const ALLOWED_UPLOAD_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_UPLOAD_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Nur Fotos (JPG, PNG, WEBP, HEIC) und PDF-Dateien werden unterstützt.'));
    }
  },
});

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', app: 'Mein LernCampus' });
});

// 1. OCR for photos (notebook, board, worksheet) and PDFs
app.post(
  '/api/ai/ocr',
  aiRateLimit,
  (req, res, next) => {
    upload.single('file')(req, res, (err) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Datei-Upload fehlgeschlagen.';
        res.status(400).json({ error: message });
        return;
      }
      next();
    });
  },
  async (req: Request, res: Response) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Bitte wähle ein Foto oder eine PDF-Datei aus.' });
        return;
      }

      const sourceType = String(req.body?.sourceType || 'photo_notebook').slice(0, 40);
      const subjectHint = String(req.body?.subjectName || '').slice(0, 60);
      const base64Data = file.buffer.toString('base64');
      const isPdf = file.mimetype === 'application/pdf';
      const normalizedMime = file.mimetype === 'image/jpg' ? 'image/jpeg' : file.mimetype;

      const ai = getGenAI();
      const ocrSystemInstruction = `Du bist ein hochpräzises OCR-Texterkennungssystem für Schulhefte, Tafelbilder, Arbeitsblätter und Schul-PDFs auf Deutsch.
STRENGE REGELN:
- Lies den sichtbaren Text originalgetreu aus.
- Erfinde NIEMALS fehlende Inhalte, Zahlen, Wörter oder Sätze.
- Verändere fachliche Inhalte oder Schüler-Notizen nicht unbemerkt.
- Wenn Wörter, Formeln, Handschrift oder Stellen nicht sicher lesbar sind, markiere sie exakt im Text mit [UNLESERLICH: kurze Beschreibung, z.B. "Wort in Zeile 3"] und liste jede unleserliche Stelle zusätzlich im Array "unreadableSections" auf.
- Strukturiere den erkannten Text klar und übersichtlich mit Überschriften, Absätzen, Aufzählungen oder Tabellen-Zeilen (einfacher, gut lesbarer Klartext/Markdown-Stil ohne HTML).
- Wenn Diagramme, Skizzen oder Rechenwege vorkommen, beschreibe nur das tatsächlich Sichtbare knapp in eckigen Klammern, z.B. [Skizze: Dreieck mit Seiten a=4cm, b=3cm].`;

      const interaction = await callGeminiWithRetry(() =>
        ai.interactions.create({
          model: MODEL_NAME,
          system_instruction: ocrSystemInstruction,
          input: [
            isPdf
              ? { type: 'document', mime_type: 'application/pdf', data: base64Data }
              : { type: 'image', mime_type: normalizedMime, data: base64Data },
            {
              type: 'text',
              text: `Erkenne den gesamten Text aus dieser Datei (Typ: ${sourceType}${subjectHint ? `, Fach-Hinweis: ${subjectHint}` : ''}). Markiere alle unklaren oder unleserlichen Stellen ausdrücklich.`,
            },
          ],
          generation_config: { thinking_level: 'medium' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                suggestedTitle: {
                  type: 'string',
                  description: 'Kurzer passender Titel für das erkannte Unterrichtsmaterial (max. 80 Zeichen).',
                },
                extractedText: {
                  type: 'string',
                  description: 'Der vollständig und originalgetreu erkannte Text inklusive [UNLESERLICH: ...] Markierungen.',
                },
                unreadableSections: {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'Liste aller unleserlichen oder unsicheren Stellen zur Kontrolle durch das Kind.',
                },
                confidenceNote: {
                  type: 'string',
                  description: 'Kurzer freundlicher Hinweis auf Deutsch zur Lesbarkeit (1 Satz).',
                },
              },
              required: ['suggestedTitle', 'extractedText', 'unreadableSections', 'confidenceNote'],
            },
          },
          store: false,
        })
      );

      const parsed = parseJsonSafe<{
        suggestedTitle: string;
        extractedText: string;
        unreadableSections: string[];
        confidenceNote: string;
      }>(interaction.output_text, 'OCR hat keine auswertbare Antwort geliefert.');

      res.json(parsed);
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  }
);

// 2. Generate Knowledge Check (Wissensabfrage)
app.post('/api/ai/quiz/generate', aiRateLimit, async (req: Request, res: Response) => {
  try {
    const {
      childName,
      gradeLevel,
      schoolType,
      subjectName,
      topicTitle,
      materialsText,
      questionTypes,
      questionCount,
      difficulty,
    } = req.body as {
      childName?: string;
      gradeLevel?: number;
      schoolType?: string;
      subjectName?: string;
      topicTitle?: string;
      materialsText?: string;
      questionTypes?: string[];
      questionCount?: number;
      difficulty?: string;
    };

    const cleanMaterial = String(materialsText || '').trim().slice(0, 45000);
    if (cleanMaterial.length < 15) {
      res.status(400).json({ error: 'Bitte lade zuerst genügend Unterrichtsmaterial zu diesem Thema hoch.' });
      return;
    }

    const allowedTypes = ['open', 'multiple_choice', 'true_false', 'fill_blank', 'matching', 'short_answer'];
    const selectedTypes = Array.isArray(questionTypes)
      ? questionTypes.filter((t) => allowedTypes.includes(t))
      : allowedTypes;
    const typesToUse = selectedTypes.length > 0 ? selectedTypes : allowedTypes;
    const count = Math.max(3, Math.min(12, Number(questionCount) || 6));
    const diff = String(difficulty || 'mittel').slice(0, 20);

    const ai = getGenAI();
    const interaction = await callGeminiWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: `${STRICT_GROUNDING_POLICY}
Du erstellst eine abwechslungsreiche Wissensabfrage für ein Schulkind.
Verwende ausschließlich diese Aufgabentypen: ${typesToUse.join(', ')}.
Regeln pro Aufgabentyp:
- "multiple_choice": genau 4 sinnvolle Antwortoptionen in "options", "correctAnswer" muss EXAKT einer Option entsprechen.
- "true_false": "options" = ["Richtig", "Falsch"], "correctAnswer" = "Richtig" oder "Falsch".
- "fill_blank": Satz mit genau einer klaren Lücke "___", "correctAnswer" = das fehlende Wort / der fehlende Ausdruck.
- "matching": "matchingPairs" mit 3 bis 4 eindeutigen Paaren ({ left, right }), "correctAnswer" = kurze Zusammenfassung der richtigen Zuordnungen.
- "short_answer": präzise Frage mit kurzer Antwort (1–8 Wörter).
- "open": offene Verständnis- oder Erklärungsfrage mit klarer Musterantwort in "correctAnswer".
Jede Frage MUSS ein kurzes "sourceExcerpt" (Zitat/Verweis aus dem hochgeladenen Material) und eine sehr verständliche "explanation" enthalten.
Prüfe jede Lösung doppelt auf fachliche Richtigkeit!`,
        input: `${buildStudentContext({ childName, gradeLevel, schoolType, subjectName, topicTitle })}
Gewünschte Anzahl Fragen: ${count}
Schwierigkeitsgrad: ${diff}

HOCHGELADENE UNTERRICHTSINHALTE:
"""
${cleanMaterial}
"""

Erstelle jetzt exakt ${count} fachlich geprüfte Fragen aus diesen Inhalten.`,
        generation_config: { thinking_level: 'medium' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    type: {
                      type: 'string',
                      enum: ['open', 'multiple_choice', 'true_false', 'fill_blank', 'matching', 'short_answer'],
                    },
                    question: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    matchingPairs: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          left: { type: 'string' },
                          right: { type: 'string' },
                        },
                        required: ['left', 'right'],
                      },
                    },
                    correctAnswer: { type: 'string' },
                    hint: { type: 'string' },
                    explanation: { type: 'string' },
                    sourceExcerpt: { type: 'string' },
                    difficulty: { type: 'string', enum: ['leicht', 'mittel', 'schwer'] },
                    isAdditionalKnowledge: { type: 'boolean' },
                  },
                  required: [
                    'id',
                    'type',
                    'question',
                    'correctAnswer',
                    'hint',
                    'explanation',
                    'sourceExcerpt',
                    'difficulty',
                  ],
                },
              },
            },
            required: ['questions'],
          },
        },
        store: false,
      })
    );

    const parsed = parseJsonSafe<{ questions: unknown[] }>(
      interaction.output_text,
      'Wissensabfrage konnte nicht erstellt werden.'
    );
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

// 3. Generate Exercises (Übungen — 5 modes including Wiederholung & Steigend)
app.post('/api/ai/exercise/generate', aiRateLimit, async (req: Request, res: Response) => {
  try {
    const {
      childName,
      gradeLevel,
      schoolType,
      subjectName,
      topicTitle,
      materialsText,
      mode,
      weakPoints,
      count,
    } = req.body as {
      childName?: string;
      gradeLevel?: number;
      schoolType?: string;
      subjectName?: string;
      topicTitle?: string;
      materialsText?: string;
      mode?: string;
      weakPoints?: string[];
      count?: number;
    };

    const cleanMaterial = String(materialsText || '').trim().slice(0, 45000);
    if (cleanMaterial.length < 15) {
      res.status(400).json({ error: 'Bitte lade zuerst Unterrichtsmaterial zu diesem Thema hoch.' });
      return;
    }

    const exerciseMode = String(mode || 'mittel');
    const taskCount = Math.max(3, Math.min(10, Number(count) || 5));
    const weakList = Array.isArray(weakPoints) ? weakPoints.slice(0, 12).join('; ') : '';

    const modeInstructions: Record<string, string> = {
      leicht: 'Erstelle ausschließlich leichte, motivierende Einstiegsaufgaben (difficulty: "leicht") zum sicheren Verstehen der Grundlagen aus dem Material.',
      mittel: 'Erstelle mittelschwere Übungsaufgaben (difficulty: "mittel"), die sicheres Anwenden des Unterrichtsstoffs trainieren.',
      schwer: 'Erstelle anspruchsvolle Aufgaben (difficulty: "schwer") mit Transfer und genauem Begründen, aber strikt auf Basis des hochgeladenen Stoffs.',
      wiederholung: `Erstelle gezielte Wiederholungsaufgaben. Berücksichtige dabei besonders diese bisherigen Schwierigkeiten des Kindes: ${weakList || 'wichtige Kernbegriffe und typische Stolperstellen aus dem Material'}.`,
      steigend: 'Erstelle Aufgaben mit klar steigender Schwierigkeit: beginne mit 1–2 leichten Aufgaben ("leicht"), gehe dann zu mittleren ("mittel") über und schließe mit 1–2 schweren Aufgaben ("schwer") ab.',
    };

    const ai = getGenAI();
    const interaction = await callGeminiWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: `${STRICT_GROUNDING_POLICY}
Du erstellst individuelle Übungsaufgaben für ein Kind.
${modeInstructions[exerciseMode] || modeInstructions.mittel}
Nutze eine abwechslungsreiche Mischung aus multiple_choice, fill_blank, short_answer, true_false und open.
Prüfe jede Aufgabe und jede Lösung doppelt auf fachliche Korrektheit.`,
        input: `${buildStudentContext({ childName, gradeLevel, schoolType, subjectName, topicTitle })}
Anzahl Aufgaben: ${taskCount}

HOCHGELADENE UNTERRICHTSINHALTE:
"""
${cleanMaterial}
"""`,
        generation_config: { thinking_level: 'medium' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    type: {
                      type: 'string',
                      enum: ['open', 'multiple_choice', 'true_false', 'fill_blank', 'short_answer'],
                    },
                    question: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    correctAnswer: { type: 'string' },
                    hint: { type: 'string' },
                    explanation: { type: 'string' },
                    sourceExcerpt: { type: 'string' },
                    difficulty: { type: 'string', enum: ['leicht', 'mittel', 'schwer'] },
                    isAdditionalKnowledge: { type: 'boolean' },
                  },
                  required: [
                    'id',
                    'type',
                    'question',
                    'correctAnswer',
                    'hint',
                    'explanation',
                    'sourceExcerpt',
                    'difficulty',
                  ],
                },
              },
            },
            required: ['questions'],
          },
        },
        store: false,
      })
    );

    const parsed = parseJsonSafe<{ questions: unknown[] }>(
      interaction.output_text,
      'Übungen konnten nicht erstellt werden.'
    );
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

// 4. Evaluate an answer + optionally generate a tailored follow-up exercise when wrong
app.post('/api/ai/answer/evaluate', aiRateLimit, async (req: Request, res: Response) => {
  try {
    const {
      childName,
      gradeLevel,
      schoolType,
      subjectName,
      topicTitle,
      materialsText,
      question,
      correctAnswer,
      studentAnswer,
      includeFollowUp,
    } = req.body as {
      childName?: string;
      gradeLevel?: number;
      schoolType?: string;
      subjectName?: string;
      topicTitle?: string;
      materialsText?: string;
      question?: string;
      correctAnswer?: string;
      studentAnswer?: string;
      includeFollowUp?: boolean;
    };

    const ai = getGenAI();
    const interaction = await callGeminiWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: `${STRICT_GROUNDING_POLICY}
Du bewertest die Antwort eines Kindes auf eine Lernaufgabe fair, ermutigend und fachlich exakt.
- Prüfe inhaltliche und rechnerische Richtigkeit anhand des Materials und der Musterantwort (kleine Rechtschreibfehler bei Sachfächern tolerant bewerten, solange der Fachinhalt stimmt; bei Rechtschreib-/Vokabelaufgaben genau prüfen).
- Erkläre klar und kindgerecht, WARUM die Antwort richtig oder falsch ist.
- Wenn die Antwort FALSCH oder unvollständig ist UND "includeFollowUp" angefordert wurde, erstelle zusätzlich eine passende neue Übungsaufgabe ("followUpTask") zum genau gleichen Lernpunkt aus dem Material, damit das Kind es direkt noch einmal üben kann.`,
        input: `${buildStudentContext({ childName, gradeLevel, schoolType, subjectName, topicTitle })}
Frage: ${String(question || '').slice(0, 1200)}
Musterantwort: ${String(correctAnswer || '').slice(0, 1200)}
Antwort des Kindes: ${String(studentAnswer || '').slice(0, 2000)}
Passende neue Übung bei Fehler erstellen: ${includeFollowUp ? 'JA' : 'NEIN'}

UNTERRICHTSMATERIAL (Auszug):
"""
${String(materialsText || '').slice(0, 25000)}
"""`,
        generation_config: { thinking_level: 'medium' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              isCorrect: { type: 'boolean' },
              partialScore: { type: 'number', description: 'Wert zwischen 0 und 1.' },
              feedback: { type: 'string', description: 'Kurzes motivierendes Feedback (1-2 Sätze).' },
              explanation: { type: 'string', description: 'Verständliche Erklärung, warum die Antwort richtig oder falsch ist.' },
              mistakeCategory: {
                type: 'string',
                description: 'Kurzer Name des Lernpunkts bei Fehlern (z.B. "Brüche erweitern" oder "Simple Past Endung"). Leer wenn richtig.',
              },
              followUpTask: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  type: { type: 'string', enum: ['multiple_choice', 'fill_blank', 'short_answer', 'true_false', 'open'] },
                  question: { type: 'string' },
                  options: { type: 'array', items: { type: 'string' } },
                  correctAnswer: { type: 'string' },
                  hint: { type: 'string' },
                  explanation: { type: 'string' },
                  sourceExcerpt: { type: 'string' },
                  difficulty: { type: 'string', enum: ['leicht', 'mittel', 'schwer'] },
                },
                required: ['id', 'type', 'question', 'correctAnswer', 'hint', 'explanation', 'sourceExcerpt', 'difficulty'],
              },
            },
            required: ['isCorrect', 'partialScore', 'feedback', 'explanation'],
          },
        },
        store: false,
      })
    );

    const parsed = parseJsonSafe<Record<string, unknown>>(
      interaction.output_text,
      'Antwort konnte nicht ausgewertet werden.'
    );
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

// 5. Generate Practice Exam (Probeklassenarbeit)
app.post('/api/ai/exam/generate', aiRateLimit, async (req: Request, res: Response) => {
  try {
    const {
      childName,
      gradeLevel,
      schoolType,
      subjectName,
      topicTitle,
      materialsText,
      difficulty,
      taskCount,
      durationMinutes,
    } = req.body as {
      childName?: string;
      gradeLevel?: number;
      schoolType?: string;
      subjectName?: string;
      topicTitle?: string;
      materialsText?: string;
      difficulty?: string;
      taskCount?: number;
      durationMinutes?: number;
    };

    const cleanMaterial = String(materialsText || '').trim().slice(0, 45000);
    if (cleanMaterial.length < 15) {
      res.status(400).json({ error: 'Bitte lade zuerst Unterrichtsmaterial zu diesem Thema hoch.' });
      return;
    }

    const count = Math.max(4, Math.min(15, Number(taskCount) || 8));
    const duration = Math.max(10, Math.min(120, Number(durationMinutes) || 30));
    const diff = String(difficulty || 'mittel');

    const ai = getGenAI();
    const interaction = await callGeminiWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: `${STRICT_GROUNDING_POLICY}
Du erstellst eine realistische, schulnahe Probeklassenarbeit für das angegebene Fach, Thema und die Klassenstufe.
- Orientiere dich so genau wie möglich an den hochgeladenen Unterrichtsinhalten.
- Verwende eine realistische Mischung verschiedener Aufgabentypen (multiple_choice, true_false, fill_blank, short_answer, open, matching).
- Vergib sinnvolle, transparente Punktzahlen ("points", zwischen 1 und 6 Punkten je nach Umfang).
- Prüfe jede Aufgabe, jeden Rechenweg und jede Musterlösung vorab sorgfältig auf fachliche Richtigkeit.`,
        input: `${buildStudentContext({ childName, gradeLevel, schoolType, subjectName, topicTitle })}
Schwierigkeitsgrad: ${diff}
Anzahl Aufgaben: ${count}
Bearbeitungszeit: ${duration} Minuten

HOCHGELADENE UNTERRICHTSINHALTE:
"""
${cleanMaterial}
"""`,
        generation_config: { thinking_level: 'high' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              instructions: { type: 'string' },
              tasks: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    type: {
                      type: 'string',
                      enum: ['open', 'multiple_choice', 'true_false', 'fill_blank', 'matching', 'short_answer'],
                    },
                    question: { type: 'string' },
                    options: { type: 'array', items: { type: 'string' } },
                    matchingPairs: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          left: { type: 'string' },
                          right: { type: 'string' },
                        },
                        required: ['left', 'right'],
                      },
                    },
                    correctAnswer: { type: 'string' },
                    hint: { type: 'string' },
                    explanation: { type: 'string' },
                    sourceExcerpt: { type: 'string' },
                    difficulty: { type: 'string', enum: ['leicht', 'mittel', 'schwer'] },
                    points: { type: 'integer' },
                    isAdditionalKnowledge: { type: 'boolean' },
                  },
                  required: [
                    'id',
                    'type',
                    'question',
                    'correctAnswer',
                    'hint',
                    'explanation',
                    'sourceExcerpt',
                    'difficulty',
                    'points',
                  ],
                },
              },
            },
            required: ['title', 'instructions', 'tasks'],
          },
        },
        store: false,
      })
    );

    const parsed = parseJsonSafe<Record<string, unknown>>(
      interaction.output_text,
      'Probeklassenarbeit konnte nicht erstellt werden.'
    );
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

// 6. Grade Practice Exam (Auswertung, Punkte, Note, Musterlösungen, Fehleranalyse, Empfehlungen)
app.post('/api/ai/exam/grade', aiRateLimit, async (req: Request, res: Response) => {
  try {
    const {
      childName,
      gradeLevel,
      schoolType,
      subjectName,
      topicTitle,
      materialsText,
      tasks,
      answers,
      gradingScale,
    } = req.body as {
      childName?: string;
      gradeLevel?: number;
      schoolType?: string;
      subjectName?: string;
      topicTitle?: string;
      materialsText?: string;
      tasks?: Array<{
        id: string;
        type: string;
        question: string;
        correctAnswer: string;
        explanation: string;
        points: number;
      }>;
      answers?: Record<string, string>;
      gradingScale?: { grade1: number; grade2: number; grade3: number; grade4: number; grade5: number };
    };

    if (!Array.isArray(tasks) || tasks.length === 0) {
      res.status(400).json({ error: 'Keine Aufgaben zur Auswertung übergeben.' });
      return;
    }

    const scale = gradingScale || { grade1: 92, grade2: 81, grade3: 67, grade4: 50, grade5: 30 };

    const submissionList = tasks.map((t, idx) => ({
      nr: idx + 1,
      taskId: t.id,
      type: t.type,
      maxPoints: Number(t.points) || 2,
      question: t.question,
      expectedAnswer: t.correctAnswer,
      studentAnswer: String(answers?.[t.id] || '').trim() || '(Keine Antwort eingegeben)',
    }));

    const ai = getGenAI();
    const interaction = await callGeminiWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: `${STRICT_GROUNDING_POLICY}
Du korrigierst eine abgeschlossene Probeklassenarbeit pädagogisch fair, sorgfältig und ermutigend.
- Bewerte jede Aufgabe einzeln mit "earnedPoints" zwischen 0 und "maxPoints" (Teilpunkte in 0.5er-Schritten sind erlaubt, wenn ein Teil richtig ist).
- Überprüfe die Musterlösung ("modelSolution") nochmals auf 100% fachliche Korrektheit und erkläre sie ausführlich und leicht verständlich.
- Erstelle eine ehrliche, konstruktive "errorAnalysis" (Fehleranalyse) sowie konkrete, umsetzbare "recommendations" (Empfehlungen für die weitere Vorbereitung) und kurze "weakTopics" (Themen/Stolpersteine, die noch geübt werden sollten).`,
        input: `${buildStudentContext({ childName, gradeLevel, schoolType, subjectName, topicTitle })}

AUFGABEN UND ANTWORTEN DES KINDES:
${JSON.stringify(submissionList, null, 2)}

UNTERRICHTSMATERIAL (Referenz):
"""
${String(materialsText || '').slice(0, 20000)}
"""`,
        generation_config: { thinking_level: 'high' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              taskResults: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    taskId: { type: 'string' },
                    earnedPoints: { type: 'number' },
                    maxPoints: { type: 'number' },
                    isCorrect: { type: 'boolean' },
                    modelSolution: { type: 'string' },
                    feedback: { type: 'string' },
                  },
                  required: ['taskId', 'earnedPoints', 'maxPoints', 'isCorrect', 'modelSolution', 'feedback'],
                },
              },
              errorAnalysis: { type: 'string' },
              recommendations: { type: 'array', items: { type: 'string' } },
              weakTopics: { type: 'array', items: { type: 'string' } },
            },
            required: ['taskResults', 'errorAnalysis', 'recommendations', 'weakTopics'],
          },
        },
        store: false,
      })
    );

    const parsed = parseJsonSafe<{
      taskResults: Array<{
        taskId: string;
        earnedPoints: number;
        maxPoints: number;
        isCorrect: boolean;
        modelSolution: string;
        feedback: string;
      }>;
      errorAnalysis: string;
      recommendations: string[];
      weakTopics: string[];
    }>(interaction.output_text, 'Probeklassenarbeit konnte nicht ausgewertet werden.');

    // Deterministic point & grade calculation on server using family's grading scale
    let earnedPoints = 0;
    let maxPoints = 0;
    const enrichedResults = tasks.map((t) => {
      const graded = parsed.taskResults.find((r) => r.taskId === t.id);
      const mp = Math.max(1, Number(t.points) || 2);
      const ep = Math.max(0, Math.min(mp, Number(graded?.earnedPoints) || 0));
      earnedPoints += ep;
      maxPoints += mp;
      return {
        taskId: t.id,
        question: t.question,
        type: t.type,
        studentAnswer: String(answers?.[t.id] || '').trim() || '(Keine Antwort)',
        modelSolution: graded?.modelSolution || t.correctAnswer,
        earnedPoints: ep,
        maxPoints: mp,
        feedback: graded?.feedback || t.explanation,
        isCorrect: Boolean(graded?.isCorrect ?? ep >= mp * 0.8),
      };
    });

    const percentage = maxPoints > 0 ? Math.round((earnedPoints / maxPoints) * 100) : 0;
    let grade = 6;
    let gradeLabel = 'Ungenügend (6)';
    if (percentage >= scale.grade1) {
      grade = 1;
      gradeLabel = 'Sehr gut (1)';
    } else if (percentage >= scale.grade2) {
      grade = 2;
      gradeLabel = 'Gut (2)';
    } else if (percentage >= scale.grade3) {
      grade = 3;
      gradeLabel = 'Befriedigend (3)';
    } else if (percentage >= scale.grade4) {
      grade = 4;
      gradeLabel = 'Ausreichend (4)';
    } else if (percentage >= scale.grade5) {
      grade = 5;
      gradeLabel = 'Mangelhaft (5)';
    }

    res.json({
      earnedPoints: Math.round(earnedPoints * 10) / 10,
      maxPoints,
      percentage,
      grade,
      gradeLabel,
      errorAnalysis: parsed.errorAnalysis,
      recommendations: parsed.recommendations,
      weakTopics: parsed.weakTopics,
      taskResults: enrichedResults,
    });
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

// 7. Generate Flashcards (Lernkarten)
app.post('/api/ai/flashcards/generate', aiRateLimit, async (req: Request, res: Response) => {
  try {
    const { childName, gradeLevel, schoolType, subjectName, topicTitle, materialsText, count } = req.body as {
      childName?: string;
      gradeLevel?: number;
      schoolType?: string;
      subjectName?: string;
      topicTitle?: string;
      materialsText?: string;
      count?: number;
    };

    const cleanMaterial = String(materialsText || '').trim().slice(0, 45000);
    if (cleanMaterial.length < 15) {
      res.status(400).json({ error: 'Bitte lade zuerst Unterrichtsmaterial zu diesem Thema hoch.' });
      return;
    }

    const cardCount = Math.max(4, Math.min(20, Number(count) || 8));
    const ai = getGenAI();
    const interaction = await callGeminiWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: `${STRICT_GROUNDING_POLICY}
Du erstellst prägnante, gut lernbare digitale Karteikarten (Vorderseite = klare Frage/Begriff/Vokabel, Rückseite = präzise, geprüfte Antwort/Erklärung).
Jede Karte enthält zusätzlich einen kurzen Merk-Hinweis ("hint") und den passenden Kurzverweis ("sourceQuote") aus dem hochgeladenen Material.`,
        input: `${buildStudentContext({ childName, gradeLevel, schoolType, subjectName, topicTitle })}
Anzahl Lernkarten: ${cardCount}

HOCHGELADENE UNTERRICHTSINHALTE:
"""
${cleanMaterial}
"""`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              cards: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    front: { type: 'string' },
                    back: { type: 'string' },
                    hint: { type: 'string' },
                    sourceQuote: { type: 'string' },
                  },
                  required: ['front', 'back', 'hint', 'sourceQuote'],
                },
              },
            },
            required: ['cards'],
          },
        },
        store: false,
      })
    );

    const parsed = parseJsonSafe<{ cards: unknown[] }>(
      interaction.output_text,
      'Lernkarten konnten nicht erstellt werden.'
    );
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

// 8. AI Learning Coach (KI-Lerncoach — Socratic hints, step-by-step math, grade-adapted)
app.post('/api/ai/coach/chat', aiRateLimit, async (req: Request, res: Response) => {
  try {
    const {
      childName,
      gradeLevel,
      schoolType,
      subjectName,
      topicTitle,
      materialsText,
      history,
      message,
      requestHintOnly,
    } = req.body as {
      childName?: string;
      gradeLevel?: number;
      schoolType?: string;
      subjectName?: string;
      topicTitle?: string;
      materialsText?: string;
      history?: Array<{ role: 'user' | 'coach'; text: string }>;
      message?: string;
      requestHintOnly?: boolean;
    };

    const userMsg = String(message || '').trim().slice(0, 2000);
    if (!userMsg) {
      res.status(400).json({ error: 'Bitte gib eine Frage für deinen Lerncoach ein.' });
      return;
    }

    const materialContext = String(materialsText || '').trim().slice(0, 35000);
    const historyTranscript = (Array.isArray(history) ? history.slice(-12) : [])
      .map((m) => `${m.role === 'user' ? 'Kind' : 'Lerncoach'}: ${String(m.text || '').slice(0, 1500)}`)
      .join('\n\n');

    const ai = getGenAI();
    const interaction = await callGeminiWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: `${STRICT_GROUNDING_POLICY}
Du bist der persönliche KI-Lerncoach auf "Mein LernCampus".
Deine pädagogische Arbeitsweise:
1. Sprich das Kind freundlich, respektvoll und auf Augenhöhe mit seinem Vornamen an.
2. Erkläre schwierige Themen in klaren, kurzen Abschnitten mit anschaulichen Alltagsbeispielen passend zur Klassenstufe.
3. Bei Rechenaufgaben oder Lösungswegen: erkläre Schritt für Schritt (Schritt 1, Schritt 2, ...).
4. WICHTIG (Sokratisches Prinzip): Wenn das Kind nach der Lösung einer Aufgabe fragt, verrate NICHT sofort das fertige Endergebnis, sondern gib zuerst einen hilfreichen Denkanstoß / ersten Schritt und stelle eine kleine Rückfrage — es sei denn, das Kind hat bereits ernsthaft versucht zu lösen oder bittet nach einem Hinweis ausdrücklich um die vollständige Lösung.
5. Nutze bevorzugt die hochgeladenen Unterrichtsinhalte. Falls eine Frage darüber hinausgeht, kennzeichne das kurz mit "[Zusatzwissen]".
6. Halte Antworten übersichtlich für Tablet-Bildschirme (klare Absätze, nummerierte Schritte, keine Textwände).`,
        input: `${buildStudentContext({ childName, gradeLevel, schoolType, subjectName, topicTitle })}
${requestHintOnly ? 'WUNSCH DES KINDES: Gib mir erst mal nur einen Tipp und verrate noch nicht die ganze Lösung.' : ''}

HOCHGELADENE UNTERRICHTSINHALTE ZUM THEMA:
"""
${materialContext || '(Für dieses Thema wurde noch kein Material hochgeladen – weise das Kind freundlich darauf hin, wenn nötig, und kennzeichne allgemeine Erklärungen mit [Zusatzwissen].)'}
"""

${historyTranscript ? `BISHERIGER GESPRÄCHSVERLAUF:\n${historyTranscript}\n\n` : ''}AKTUELLE FRAGE DES KINDES:
${userMsg}`,
        generation_config: { thinking_level: 'medium' },
        store: false,
      })
    );

    const reply = (interaction.output_text || '').trim();
    if (!reply) {
      res.status(500).json({ error: 'Der Lerncoach konnte gerade keine Antwort erstellen. Bitte versuche es erneut.' });
      return;
    }

    res.json({ reply });
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

// Clean /@vite/client shim used only when HMR is explicitly disabled so Vite CSS
// injection keeps working without opening failing WebSocket connections.
const NOOP_VITE_CLIENT_JS = `
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`;

// Mount Vite middleware in development or static dist in production
async function startServer(): Promise<void> {
  const isProd = process.env.NODE_ENV === 'production';
  const hmrDisabled = process.env.DISABLE_HMR === 'true';
  const httpServer = http.createServer(app);

  if (!isProd) {
    if (hmrDisabled) {
      app.get('/@vite/client', (_req, res) => {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.send(NOOP_VITE_CLIENT_JS);
      });
    }

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !hmrDisabled,
        ws: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Mein LernCampus läuft auf http://0.0.0.0:${PORT}`);
  });
}

void startServer();
