import type {
  AmbienceMode,
  DuoTurn,
  EmotionIntensity,
  OutputLanguageSelection,
  PitchTone,
  SupportedLanguageCode,
  VoicePersona,
} from '../types/voisax';
import {
  computeWaveformPeaks,
  concatenatePcmWithSilence,
  decodeBase64ToBytes,
  DEFAULT_SAMPLE_RATE,
  encodeBytesToBase64,
  encodePcmToWav,
  extractPcmFromAudioBytes,
  mixSyntheticAmbience,
  normalizePcm,
} from '../utils/audio';
import {
  buildStyleDirective,
  chunkDuoScript,
  chunkTextForTts,
  parseFallbackDialogue,
} from '../utils/textLogic';

export class AiServiceError extends Error {
  code: string;
  status: number;

  constructor(code: string, status: number, message: string) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function postJsonWithBackoff<T>(url: string, body: unknown, retries = 2): Promise<T> {
  let attempt = 0;
  while (attempt <= retries) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (res.ok) {
      return (await res.json()) as T;
    }

    const errBody = await res.json().catch(() => ({ code: 'NETWORK_ERROR', message: res.statusText }));
    if (res.status === 429 && attempt < retries) {
      await new Promise((r) => setTimeout(r, 900 * Math.pow(2, attempt)));
      attempt++;
      continue;
    }
    throw new AiServiceError(
      errBody.code || 'AI_ERROR',
      res.status,
      errBody.message || 'Request failed'
    );
  }
  throw new AiServiceError('RATE_LIMIT', 429, 'Rate limit exceeded');
}

export async function addArabicTashkeel(text: string): Promise<string> {
  const data = await postJsonWithBackoff<{ diacritizedText: string }>('/api/ai/text/tashkeel', {
    text,
  });
  return data.diacritizedText;
}

export async function detectLanguageAI(text: string): Promise<SupportedLanguageCode> {
  const data = await postJsonWithBackoff<{ language: SupportedLanguageCode }>(
    '/api/ai/text/detect-language',
    { text }
  );
  return data.language;
}

export async function parseOrGenerateDuoScript(
  input: string,
  targetLanguage: OutputLanguageSelection = 'auto'
): Promise<{ detectedLanguage: string; turns: DuoTurn[]; usedFallback?: boolean }> {
  try {
    const data = await postJsonWithBackoff<{ detectedLanguage: string; turns: DuoTurn[] }>(
      '/api/ai/text/duo-parse',
      { input, targetLanguage }
    );
    return data;
  } catch (err) {
    // If input already contains explicit Speaker: Line format and network fails, preserve user lines cleanly
    if (err instanceof AiServiceError && (err.status === 422 || err.status === 403 || err.status === 429)) {
      throw err;
    }
    const fallback = parseFallbackDialogue(input);
    if (fallback.length > 0) {
      return { detectedLanguage: 'ar', turns: fallback, usedFallback: true };
    }
    throw err;
  }
}

export interface GeneratedAudioResult {
  wavBase64: string;
  pcm: Int16Array;
  sampleRate: number;
  durationSec: number;
  waveform: number[];
}

export async function generateSingleSpeech(params: {
  text: string;
  persona: VoicePersona;
  language: OutputLanguageSelection;
  speed: number;
  pitch: PitchTone;
  intensity: EmotionIntensity;
  pauseMs: number;
  normalize: boolean;
  onProgress?: (currentChunk: number, totalChunks: number) => void;
}): Promise<GeneratedAudioResult> {
  const chunks = chunkTextForTts(params.text, 1400);
  const styleDirective = buildStyleDirective(params.persona, {
    speed: params.speed,
    pitch: params.pitch,
    intensity: params.intensity,
  });

  const pcmChunks: Int16Array[] = [];
  let sampleRate = DEFAULT_SAMPLE_RATE;

  for (let i = 0; i < chunks.length; i++) {
    params.onProgress?.(i + 1, chunks.length);
    const response = await postJsonWithBackoff<{ audioBase64: string; mimeType: string }>(
      '/api/ai/tts/single',
      {
        text: chunks[i],
        voice: params.persona.baseVoice,
        styleDirective,
        language: params.language,
      }
    );
    const bytes = decodeBase64ToBytes(response.audioBase64);
    const extracted = extractPcmFromAudioBytes(bytes, DEFAULT_SAMPLE_RATE);
    sampleRate = extracted.sampleRate;
    pcmChunks.push(extracted.pcm);
  }

  let combined = concatenatePcmWithSilence(pcmChunks, params.pauseMs, sampleRate);
  if (params.normalize) {
    combined = normalizePcm(combined);
  }

  const wavBytes = encodePcmToWav(combined, sampleRate);
  const wavBase64 = encodeBytesToBase64(wavBytes);
  const durationSec = combined.length / sampleRate;
  const waveform = computeWaveformPeaks(combined, 56);

  return {
    wavBase64,
    pcm: combined,
    sampleRate,
    durationSec,
    waveform,
  };
}

export async function generateDuoSpeech(params: {
  turns: DuoTurn[];
  voiceA: VoicePersona;
  voiceB: VoicePersona;
  gapMs: number;
  overlapFeel: boolean;
  ambience: AmbienceMode;
  normalize: boolean;
  onProgress?: (currentSeg: number, totalSegs: number) => void;
}): Promise<GeneratedAudioResult> {
  const speakerAName = params.turns.find((t) => t.speaker === 'A')?.name || params.voiceA.nameEn;
  const speakerBName = params.turns.find((t) => t.speaker === 'B')?.name || params.voiceB.nameEn;

  // Ensure speaker names are distinct for Gemini multi-speaker config
  const finalSpeakerA = speakerAName.trim() || 'Speaker A';
  const finalSpeakerB =
    speakerBName.trim() && speakerBName.trim() !== finalSpeakerA
      ? speakerBName.trim()
      : `${finalSpeakerA} 2`;

  const normalizedTurns = params.turns.map((t) => ({
    ...t,
    name: t.speaker === 'A' ? finalSpeakerA : finalSpeakerB,
  }));

  const segments = chunkDuoScript(normalizedTurns, 1600);
  const pcmSegments: Int16Array[] = [];
  let sampleRate = DEFAULT_SAMPLE_RATE;

  for (let i = 0; i < segments.length; i++) {
    params.onProgress?.(i + 1, segments.length);
    const segTurns = segments[i].map((t) => {
      const persona = t.speaker === 'A' ? params.voiceA : params.voiceB;
      return {
        speakerName: t.name,
        text: t.text,
        styleDirective: buildStyleDirective(persona, {
          emotion: t.emotion,
          overlap: params.overlapFeel,
        }),
      };
    });

    const response = await postJsonWithBackoff<{ audioBase64: string; mimeType: string }>(
      '/api/ai/tts/duo',
      {
        turns: segTurns,
        speakers: [
          { speaker: finalSpeakerA, voice: params.voiceA.baseVoice },
          { speaker: finalSpeakerB, voice: params.voiceB.baseVoice },
        ],
      }
    );

    const bytes = decodeBase64ToBytes(response.audioBase64);
    const extracted = extractPcmFromAudioBytes(bytes, DEFAULT_SAMPLE_RATE);
    sampleRate = extracted.sampleRate;
    pcmSegments.push(extracted.pcm);
  }

  let combined = concatenatePcmWithSilence(pcmSegments, params.gapMs, sampleRate);
  if (params.ambience !== 'none') {
    combined = mixSyntheticAmbience(combined, params.ambience, sampleRate);
  }
  if (params.normalize) {
    combined = normalizePcm(combined);
  }

  const wavBytes = encodePcmToWav(combined, sampleRate);
  const wavBase64 = encodeBytesToBase64(wavBytes);
  const durationSec = combined.length / sampleRate;
  const waveform = computeWaveformPeaks(combined, 64);

  return {
    wavBase64,
    pcm: combined,
    sampleRate,
    durationSec,
    waveform,
  };
}

export async function generateBatchSpeech(params: {
  items: Array<{
    id: string;
    text: string;
    persona: VoicePersona;
    language: OutputLanguageSelection;
  }>;
  speed: number;
  pitch: PitchTone;
  intensity: EmotionIntensity;
  transitionPauseMs: number;
  normalize: boolean;
  onItemStatus?: (id: string, status: 'generating' | 'done' | 'error', errorMsg?: string) => void;
}): Promise<GeneratedAudioResult> {
  const itemPcms: Int16Array[] = [];
  let sampleRate = DEFAULT_SAMPLE_RATE;

  for (const item of params.items) {
    params.onItemStatus?.(item.id, 'generating');
    try {
      const chunks = chunkTextForTts(item.text, 1400);
      const styleDirective = buildStyleDirective(item.persona, {
        speed: params.speed,
        pitch: params.pitch,
        intensity: params.intensity,
      });

      const subPcms: Int16Array[] = [];
      for (const chunk of chunks) {
        const response = await postJsonWithBackoff<{ audioBase64: string; mimeType: string }>(
          '/api/ai/tts/single',
          {
            text: chunk,
            voice: item.persona.baseVoice,
            styleDirective,
            language: item.language,
          }
        );
        const bytes = decodeBase64ToBytes(response.audioBase64);
        const extracted = extractPcmFromAudioBytes(bytes, DEFAULT_SAMPLE_RATE);
        sampleRate = extracted.sampleRate;
        subPcms.push(extracted.pcm);
      }
      const itemCombined = concatenatePcmWithSilence(subPcms, 200, sampleRate);
      itemPcms.push(itemCombined);
      params.onItemStatus?.(item.id, 'done');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Item generation failed';
      params.onItemStatus?.(item.id, 'error', msg);
      throw err;
    }
  }

  let stitched = concatenatePcmWithSilence(itemPcms, params.transitionPauseMs, sampleRate);
  if (params.normalize) {
    stitched = normalizePcm(stitched);
  }

  const wavBytes = encodePcmToWav(stitched, sampleRate);
  const wavBase64 = encodeBytesToBase64(wavBytes);
  const durationSec = stitched.length / sampleRate;
  const waveform = computeWaveformPeaks(stitched, 64);

  return {
    wavBase64,
    pcm: stitched,
    sampleRate,
    durationSec,
    waveform,
  };
}

