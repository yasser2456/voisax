import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const BCP47_LOCALE_MAP: Record<string, string> = {
  ar: 'ar-EG',
  en: 'en-US',
  fr: 'fr-FR',
  es: 'es-ES',
  de: 'de-DE',
  tr: 'tr-TR',
  hi: 'hi-IN',
  ur: 'ur-PK',
  fa: 'fa-IR',
  id: 'id-ID',
  pt: 'pt-BR',
  ru: 'ru-RU',
  zh: 'cmn-CN',
  ja: 'ja-JP',
  ko: 'ko-KR',
  it: 'it-IT',
};

function getErrorStatusAndCode(err: unknown): { status: number; code: string; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return { status: 429, code: 'RATE_LIMIT', message: 'Rate limit exceeded. Please retry shortly.' };
  }
  if (msg.includes('SAFETY') || msg.includes('BLOCKED') || msg.includes('PROHIBITED')) {
    return { status: 422, code: 'SAFETY_BLOCKED', message: 'Content was blocked by safety filters.' };
  }
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return { status: 403, code: 'AUTH_ERROR', message: 'Gemini API key is missing or unauthorized.' };
  }
  return { status: 500, code: 'AI_ERROR', message: msg || 'Voice generation failed.' };
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let attempt = 0;
  let lastError: unknown;
  while (attempt <= maxRetries) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const { status } = getErrorStatusAndCode(err);
      if (status === 429 && attempt < maxRetries) {
        const delayMs = 900 * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, delayMs));
        attempt++;
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/ai/tts/single', async (req, res) => {
    try {
      const { text, voice, styleDirective, language } = req.body as {
        text?: string;
        voice?: string;
        styleDirective?: string;
        language?: string;
      };

      if (!text || !text.trim()) {
        return res.status(400).json({ code: 'INVALID_INPUT', message: 'Text is required.' });
      }
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({ code: 'NO_API_KEY', message: 'GEMINI_API_KEY is not configured.' });
      }

      const mappedLang = language && language !== 'auto' ? BCP47_LOCALE_MAP[language] : undefined;
      const speechEntry: { voice: string; language?: string } = {
        voice: voice || 'Achernar',
      };
      if (mappedLang) {
        speechEntry.language = mappedLang;
      }

      const interaction = await withRetry(() =>
        audioAi.interactions.create({
          model: 'gemini-3.8-flash-lite-tts',
          input: [
            {
              type: 'text',
              text: text.trim(),
              annotations: styleDirective
                ? [{ type: 'speech_metadata', style: styleDirective }]
                : undefined,
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [speechEntry],
          },
          store: false,
        })
      );

      const audio = interaction.output_audio;
      if (!audio?.data) {
        return res.status(502).json({ code: 'EMPTY_AUDIO', message: 'No audio returned by TTS model.' });
      }

      return res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
      });
    } catch (err) {
      const mapped = getErrorStatusAndCode(err);
      console.error('TTS single error:', mapped.message);
      return res.status(mapped.status).json({ code: mapped.code, message: mapped.message });
    }
  });

  app.post('/api/ai/tts/duo', async (req, res) => {
    try {
      const { turns, speakers } = req.body as {
        turns?: Array<{ speakerName: string; text: string; styleDirective?: string }>;
        speakers?: Array<{ speaker: string; voice: string }>;
      };

      if (!turns || turns.length === 0 || !speakers || speakers.length < 2) {
        return res.status(400).json({ code: 'INVALID_INPUT', message: 'Duo turns and 2 speakers are required.' });
      }
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({ code: 'NO_API_KEY', message: 'GEMINI_API_KEY is not configured.' });
      }

      const inputBlocks = turns.map((turn) => ({
        type: 'text' as const,
        text: `${turn.speakerName}: ${turn.text.trim()}`,
        annotations: [
          {
            type: 'speech_metadata' as const,
            speaker: turn.speakerName,
            style: turn.styleDirective || 'Natural expressive conversational delivery',
          },
        ],
      }));

      const interaction = await withRetry(() =>
        audioAi.interactions.create({
          model: 'gemini-3.8-flash-tts',
          input: inputBlocks,
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: {
              speakers: speakers.slice(0, 2),
            },
          },
          store: false,
        })
      );

      const audio = interaction.output_audio;
      if (!audio?.data) {
        return res.status(502).json({ code: 'EMPTY_AUDIO', message: 'No audio returned by Duo TTS model.' });
      }

      return res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
      });
    } catch (err) {
      const mapped = getErrorStatusAndCode(err);
      console.error('TTS duo error:', mapped.message);
      return res.status(mapped.status).json({ code: mapped.code, message: mapped.message });
    }
  });

  app.post('/api/ai/text/tashkeel', async (req, res) => {
    try {
      const { text } = req.body as { text?: string };
      if (!text || !text.trim()) {
        return res.status(400).json({ code: 'INVALID_INPUT', message: 'Text is required.' });
      }
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({ code: 'NO_API_KEY', message: 'GEMINI_API_KEY is not configured.' });
      }

      const interaction = await withRetry(() =>
        ai.interactions.create({
          model: 'gemini-4-hydrogen',
          input: text.trim(),
          system_instruction:
            'Add accurate, natural Arabic diacritics (Tashkeel / الحركات والتشكيل) to the user text to optimize pronunciation for Arabic text-to-speech. Preserve the exact wording, punctuation, and meaning without adding commentary.',
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                diacritizedText: { type: 'string' },
              },
              required: ['diacritizedText'],
            },
          },
          generation_config: { thinking_level: 'low' },
          store: false,
        })
      );

      const parsed = JSON.parse(interaction.output_text || '{}') as { diacritizedText?: string };
      return res.json({ diacritizedText: parsed.diacritizedText || text });
    } catch (err) {
      const mapped = getErrorStatusAndCode(err);
      console.error('Tashkeel error:', mapped.message);
      return res.status(mapped.status).json({ code: mapped.code, message: mapped.message });
    }
  });

  app.post('/api/ai/text/duo-parse', async (req, res) => {
    try {
      const { input, targetLanguage } = req.body as { input?: string; targetLanguage?: string };
      if (!input || !input.trim()) {
        return res.status(400).json({ code: 'INVALID_INPUT', message: 'Dialogue or scene idea is required.' });
      }
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({ code: 'NO_API_KEY', message: 'GEMINI_API_KEY is not configured.' });
      }

      const langHint =
        targetLanguage && targetLanguage !== 'auto'
          ? `Write or preserve the dialogue in language code "${targetLanguage}".`
          : 'Match the language of the user prompt (defaulting to natural Arabic if Arabic is used).';

      const interaction = await withRetry(() =>
        ai.interactions.create({
          model: 'gemini-4-hydrogen',
          input: input.trim(),
          system_instruction: `You are a dialogue director for a two-speaker voice studio.
If the user provides a formatted dialogue (e.g., "Ahmed: ... / Sara: ..."), split it accurately into turns for speaker A and speaker B, preserving names and meaning while adding rich acting emotion tags (e.g. "angry", "whispering", "laughing", "sarcastic", "calm", "excited", "worried").
If the user provides only a short scene idea or premise, write a vivid, natural 4 to 8 turn two-speaker dialogue bringing the scene to life.
${langHint}
Use natural expressive pacing.`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                detectedLanguage: { type: 'string' },
                turns: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      speaker: { type: 'string', enum: ['A', 'B'] },
                      name: { type: 'string' },
                      text: { type: 'string' },
                      emotion: { type: 'string' },
                    },
                    required: ['speaker', 'name', 'text', 'emotion'],
                  },
                },
              },
              required: ['detectedLanguage', 'turns'],
            },
          },
          generation_config: { thinking_level: 'low' },
          store: false,
        })
      );

      const parsed = JSON.parse(interaction.output_text || '{}') as {
        detectedLanguage?: string;
        turns?: Array<{ speaker: 'A' | 'B'; name: string; text: string; emotion: string }>;
      };

      const turns = (parsed.turns || []).map((t, idx) => ({
        id: `turn_${Date.now()}_${idx}`,
        speaker: t.speaker === 'B' ? 'B' : 'A',
        name: t.name || (t.speaker === 'B' ? 'Speaker B' : 'Speaker A'),
        text: t.text,
        emotion: t.emotion || 'natural',
      }));

      return res.json({
        detectedLanguage: parsed.detectedLanguage || 'ar',
        turns,
      });
    } catch (err) {
      const mapped = getErrorStatusAndCode(err);
      console.error('Duo parse error:', mapped.message);
      return res.status(mapped.status).json({ code: mapped.code, message: mapped.message });
    }
  });

  app.post('/api/ai/text/detect-language', async (req, res) => {
    try {
      const { text } = req.body as { text?: string };
      if (!text || !text.trim()) {
        return res.status(400).json({ code: 'INVALID_INPUT', message: 'Text is required.' });
      }
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({ code: 'NO_API_KEY', message: 'GEMINI_API_KEY is not configured.' });
      }

      const interaction = await withRetry(() =>
        ai.interactions.create({
          model: 'gemini-4-hydrogen',
          input: text.trim().slice(0, 600),
          system_instruction:
            'Detect the ISO 639-1 two-letter language code of the input from: ar, en, fr, es, de, tr, hi, ur, fa, id, pt, ru, zh, ja, ko, it.',
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                language: {
                  type: 'string',
                  enum: ['ar', 'en', 'fr', 'es', 'de', 'tr', 'hi', 'ur', 'fa', 'id', 'pt', 'ru', 'zh', 'ja', 'ko', 'it'],
                },
              },
              required: ['language'],
            },
          },
          generation_config: { thinking_level: 'low' },
          store: false,
        })
      );

      const parsed = JSON.parse(interaction.output_text || '{}') as { language?: string };
      return res.json({ language: parsed.language || 'ar' });
    } catch (err) {
      const mapped = getErrorStatusAndCode(err);
      return res.status(mapped.status).json({ code: mapped.code, message: mapped.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Voisax server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
