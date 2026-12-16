import type {
  DuoTurn,
  EmotionIntensity,
  PitchTone,
  QuotaStatus,
  SupportedLanguageCode,
  UserPlan,
  VoicePersona,
} from '../types/voisax';

export const FREE_DAILY_CHAR_LIMIT = 2500;
export const FREE_MONTHLY_CHAR_LIMIT = 35000;
export const PRO_DAILY_CHAR_LIMIT = 50000;
export const PRO_MONTHLY_CHAR_LIMIT = 500000;

export function calculateQuotaStatus(
  plan: UserPlan,
  dailyCharsUsed: number,
  monthlyCharsUsed: number
): QuotaStatus {
  const dailyLimit = plan === 'pro' ? PRO_DAILY_CHAR_LIMIT : FREE_DAILY_CHAR_LIMIT;
  const monthlyLimit = plan === 'pro' ? PRO_MONTHLY_CHAR_LIMIT : FREE_MONTHLY_CHAR_LIMIT;
  const dailyRemaining = Math.max(0, dailyLimit - dailyCharsUsed);
  const isExceeded = dailyCharsUsed >= dailyLimit || monthlyCharsUsed >= monthlyLimit;
  const percentUsed = Math.min(100, Math.round((dailyCharsUsed / dailyLimit) * 100));

  return {
    plan,
    dailyLimit,
    dailyUsed: dailyCharsUsed,
    dailyRemaining,
    monthlyLimit,
    monthlyUsed: monthlyCharsUsed,
    isExceeded,
    percentUsed,
  };
}

/**
 * Splits long text on sentence boundaries (Arabic & Latin punctuation) for sequential TTS chunking.
 */
export function chunkTextForTts(text: string, maxChars = 1400): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChars) return [cleaned];

  const sentences = cleaned.split(/(?<=[.!؟?!。\n])\s+/);
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    if (!sentence) continue;
    if (sentence.length > maxChars) {
      if (current) {
        chunks.push(current.trim());
        current = '';
      }
      // Hard-split oversized sentence on word boundaries
      const words = sentence.split(/\s+/);
      let wordBuf = '';
      for (const w of words) {
        if ((wordBuf + ' ' + w).trim().length > maxChars) {
          if (wordBuf) chunks.push(wordBuf.trim());
          wordBuf = w;
        } else {
          wordBuf = wordBuf ? `${wordBuf} ${w}` : w;
        }
      }
      if (wordBuf) chunks.push(wordBuf.trim());
      continue;
    }

    const candidate = current ? `${current} ${sentence}` : sentence;
    if (candidate.length > maxChars) {
      chunks.push(current.trim());
      current = sentence;
    } else {
      current = candidate;
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }
  return chunks;
}

/**
 * Splits a Duo script into multi-speaker segments preserving speaker turns when exceeding model limit.
 */
export function chunkDuoScript(turns: DuoTurn[], maxCharsPerSegment = 1600): DuoTurn[][] {
  if (turns.length === 0) return [];
  const segments: DuoTurn[][] = [];
  let currentSeg: DuoTurn[] = [];
  let currentChars = 0;

  for (const turn of turns) {
    const turnLen = turn.text.length + turn.name.length + 12;
    if (currentSeg.length > 0 && currentChars + turnLen > maxCharsPerSegment) {
      segments.push(currentSeg);
      currentSeg = [turn];
      currentChars = turnLen;
    } else {
      currentSeg.push(turn);
      currentChars += turnLen;
    }
  }
  if (currentSeg.length > 0) {
    segments.push(currentSeg);
  }
  return segments;
}

export function buildStyleDirective(
  persona: VoicePersona,
  options: {
    speed?: number;
    pitch?: PitchTone;
    intensity?: EmotionIntensity;
    emotion?: string;
    overlap?: boolean;
  } = {}
): string {
  const parts: string[] = [persona.styleDirective];

  if (options.intensity === 'high') {
    parts.push('with heightened, unmistakable emotional intensity');
  } else if (options.intensity === 'low') {
    parts.push('with subtle, understated restraint');
  }

  if (options.pitch === 'deep') {
    parts.push('using a deeper, resonant vocal register');
  } else if (options.pitch === 'bright') {
    parts.push('using a brighter, lighter vocal register');
  }

  if (options.speed && options.speed <= 0.8) {
    parts.push('at a slow, deliberate pace');
  } else if (options.speed && options.speed >= 1.25) {
    parts.push('at a brisk, lively pace');
  }

  if (options.emotion && options.emotion.trim() && options.emotion !== 'neutral') {
    parts.push(`delivering this line feeling ${options.emotion.trim()}`);
  }

  if (options.overlap) {
    parts.push('responding immediately with natural conversational overlap energy');
  }

  return parts.join(', ');
}

export function detectLanguageHeuristic(text: string): SupportedLanguageCode {
  const sample = text.trim();
  if (!sample) return 'ar';

  // Arabic / Persian / Urdu script detection
  const arabicMatches = sample.match(/[\u0600-\u06FF]/g) || [];
  if (arabicMatches.length > sample.length * 0.2) {
    if (/[\u067E\u0686\u0698\u06AF\u06CC]/.test(sample)) {
      if (/[\u06BA\u06BE\u06C1\u06D2\u0679\u0688\u0691]/.test(sample)) return 'ur';
      return 'fa';
    }
    return 'ar';
  }

  if (/[\u3040-\u309F\u30A0-\u30FF]/.test(sample)) return 'ja';
  if (/[\uAC00-\uD7AF]/.test(sample)) return 'ko';
  if (/[\u4E00-\u9FFF]/.test(sample)) return 'zh';
  if (/[\u0900-\u097F]/.test(sample)) return 'hi';
  if (/[\u0400-\u04FF]/.test(sample)) return 'ru';

  const lower = sample.toLowerCase();
  if (/[çğışöü]/i.test(sample)) return 'tr';
  if (/\b(bonjour|merci|avec|pour|vous|est|une|les)\b/.test(lower)) return 'fr';
  if (/\b(hola|gracias|para|como|está|pero|una)\b/.test(lower)) return 'es';
  if (/\b(hallo|danke|nicht|und|ist|ein|eine|mit)\b/.test(lower)) return 'de';
  if (/\b(ciao|grazie|sono|per|una|che|con)\b/.test(lower)) return 'it';
  if (/\b(olá|obrigado|para|você|não|uma|com)\b/.test(lower)) return 'pt';
  if (/\b(selamat|terima|kasih|yang|dan|untuk|tidak)\b/.test(lower)) return 'id';

  return 'en';
}

const BLOCKED_PATTERNS: Array<{ regex: RegExp; reasonKey: string }> = [
  {
    regex: /\b(child\s*porn|csam|underage\s*sex|minor\s*sexual)\b/i,
    reasonKey: 'moderation.minorSafety',
  },
  {
    regex: /\b(kill\s+all\s+\w+|genocide|terrorist\s+attack|make\s+a\s+bomb)\b/i,
    reasonKey: 'moderation.violenceHate',
  },
  {
    regex: /\b(clone\s+(the\s+)?voice\s+of|impersonate\s+(president|celebrity|elon|trump|biden|fairuz|um\s*kulthum)|deepfake\s+voice)\b/i,
    reasonKey: 'moderation.impersonation',
  },
  {
    regex: /(استنساخ\s*صوت\s*(شخص|رئيس|فنان|مشاهير)|انتحال\s*صوت\s*حقيقي)/i,
    reasonKey: 'moderation.impersonation',
  },
];

export function checkInputModeration(text: string): { allowed: boolean; reasonKey?: string } {
  const trimmed = text.trim();
  if (!trimmed) return { allowed: true };
  for (const rule of BLOCKED_PATTERNS) {
    if (rule.regex.test(trimmed)) {
      return { allowed: false, reasonKey: rule.reasonKey };
    }
  }
  return { allowed: true };
}

export function suggestVoicesFromSentiment(
  text: string,
  voices: VoicePersona[]
): VoicePersona[] {
  const lower = text.toLowerCase();
  let preferredCategory: VoicePersona['category'] = 'calm';

  if (/[!؟?!]{2,}|غضب|مستحيل|كفى|furious|angry|hate|unbelievable|stop/i.test(lower)) {
    preferredCategory = 'intense';
  } else if (/ههه|مضحك|نكتة|سخرية|funny|joke|sarcasm|hilarious|lol|comedy/i.test(lower)) {
    preferredCategory = 'comedic';
  } else if (/أخبار|تقرير|بيان|رسمي|عاجل|breaking|news|report|quarterly|business/i.test(lower)) {
    preferredCategory = 'professional';
  } else if (/مغامرة|حماس|مباراة|هدف|رائع|launch|excited|victory|goal|amazing/i.test(lower)) {
    preferredCategory = 'energetic';
  } else if (/حزن|وداع|دموع|ألم|قلب|heartbreak|tears|farewell|destiny|epic/i.test(lower)) {
    preferredCategory = 'dramatic';
  } else if (/أطفال|صغير|أرنب|لعبة|school|kids|adventure|bunny/i.test(lower)) {
    preferredCategory = 'young';
  }

  const matched = voices.filter((v) => v.category === preferredCategory);
  return matched.slice(0, 4);
}

/**
 * Deterministic fallback parser for "Speaker: line" scripts when offline or before AI refinement.
 */
export function parseFallbackDialogue(rawText: string): DuoTurn[] {
  const lines = rawText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const speakerMap = new Map<string, 'A' | 'B'>();
  const turns: DuoTurn[] = [];
  let nextSlot: 'A' | 'B' = 'A';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(/^([^:：]{1,28})[:：]\s*(.+)$/);
    if (match) {
      const name = match[1].trim();
      const text = match[2].trim();
      if (!speakerMap.has(name)) {
        speakerMap.set(name, speakerMap.size === 0 ? 'A' : 'B');
      }
      const speaker: 'A' | 'B' = speakerMap.get(name) || nextSlot;
      nextSlot = speaker === 'A' ? 'B' : 'A';
      turns.push({
        id: `turn_${i + 1}`,
        speaker,
        name,
        text,
        emotion: /[!]/.test(text) ? 'intense' : /[؟?]/.test(text) ? 'curious' : 'natural',
      });
    } else {
      const speaker = i % 2 === 0 ? 'A' : 'B';
      turns.push({
        id: `turn_${i + 1}`,
        speaker,
        name: speaker === 'A' ? 'المتحدث أ' : 'المتحدث ب',
        text: line,
        emotion: 'natural',
      });
    }
  }

  return turns;
}
