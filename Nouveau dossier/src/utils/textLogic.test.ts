import test from 'node:test';
import assert from 'node:assert/strict';
import voicesData from '../data/voices.json';
import type { VoicePersona } from '../types/voisax';
import {
  buildStyleDirective,
  calculateQuotaStatus,
  checkInputModeration,
  chunkDuoScript,
  chunkTextForTts,
  detectLanguageHeuristic,
  parseFallbackDialogue,
  suggestVoicesFromSentiment,
} from './textLogic';

const voices = voicesData as VoicePersona[];

test('voices.json contains balanced female and male personas with required fields', () => {
  const females = voices.filter((v) => v.gender === 'female');
  const males = voices.filter((v) => v.gender === 'male');
  assert.ok(females.length >= 22);
  assert.ok(males.length >= 22);
  for (const v of voices) {
    assert.ok(v.id && v.nameAr && v.nameEn && v.baseVoice && v.styleDirective);
    assert.ok(v.bioAr.length > 10 && v.bioEn.length > 10);
  }
});

test('chunkTextForTts respects maxChars and splits on sentence boundaries', () => {
  const text = 'الجملة الأولى طويلة قليلاً. الجملة الثانية هنا! والجملة الثالثة؟ الجملة الرابعة الأخيرة.';
  const chunks = chunkTextForTts(text, 45);
  assert.ok(chunks.length >= 2);
  assert.ok(chunks.every((c) => c.length <= 45));
});

test('chunkDuoScript splits multi-turn scripts cleanly without breaking turns', () => {
  const turns = Array.from({ length: 10 }, (_, i) => ({
    id: `t_${i}`,
    speaker: (i % 2 === 0 ? 'A' : 'B') as 'A' | 'B',
    name: i % 2 === 0 ? 'أحمد' : 'سارة',
    text: 'هذا نص تجريبي طويل نسبياً للحوار الثنائي بين شخصيتين.',
    emotion: 'natural',
  }));
  const segs = chunkDuoScript(turns, 180);
  assert.ok(segs.length >= 3);
  assert.equal(segs.flat().length, 10);
});

test('calculateQuotaStatus computes free and pro limits accurately', () => {
  const freeOk = calculateQuotaStatus('free', 1000, 5000);
  assert.equal(freeOk.isExceeded, false);
  assert.equal(freeOk.dailyRemaining, 1500);

  const freeOver = calculateQuotaStatus('free', 2500, 5000);
  assert.equal(freeOver.isExceeded, true);
  assert.equal(freeOver.dailyRemaining, 0);

  const proOk = calculateQuotaStatus('pro', 2500, 5000);
  assert.equal(proOk.isExceeded, false);
});

test('checkInputModeration blocks impersonation and unsafe prompts while allowing normal drama', () => {
  assert.equal(checkInputModeration('مرحباً بكم في قصة اليوم عن الصداقة.').allowed, true);
  assert.equal(checkInputModeration('Please clone the voice of Elon Musk for this ad').allowed, false);
  assert.equal(checkInputModeration('استنساخ صوت فنان مشهور للغناء').allowed, false);
});

test('detectLanguageHeuristic distinguishes Arabic, English, French, and Japanese', () => {
  assert.equal(detectLanguageHeuristic('مرحباً بكم في فويساكس'), 'ar');
  assert.equal(detectLanguageHeuristic('Hello world, welcome to Voisax'), 'en');
  assert.equal(detectLanguageHeuristic('Bonjour et merci pour votre aide'), 'fr');
  assert.equal(detectLanguageHeuristic('こんにちは、今日はいい天気ですね'), 'ja');
});

test('parseFallbackDialogue parses Speaker: Line dialogue turns', () => {
  const raw = 'أحمد: أين التذاكر؟\nسارة: كنت أظن أنها معك!';
  const turns = parseFallbackDialogue(raw);
  assert.equal(turns.length, 2);
  assert.equal(turns[0].speaker, 'A');
  assert.equal(turns[0].name, 'أحمد');
  assert.equal(turns[1].speaker, 'B');
  assert.equal(turns[1].name, 'سارة');
});

test('buildStyleDirective and suggestVoicesFromSentiment produce valid results', () => {
  const laila = voices.find((v) => v.id === 'laila')!;
  const dir = buildStyleDirective(laila, { intensity: 'high', pitch: 'deep', speed: 1.3 });
  assert.ok(dir.includes('emotional intensity'));
  assert.ok(dir.includes('deeper'));

  const intenseSuggestions = suggestVoicesFromSentiment('كفى غضباً! مستحيل!', voices);
  assert.ok(intenseSuggestions.length > 0);
  assert.equal(intenseSuggestions[0].category, 'intense');
});
