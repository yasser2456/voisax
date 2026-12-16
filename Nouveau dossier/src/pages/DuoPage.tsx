import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Plus,
  Sparkles,
  Trash2,
  Users,
  Wand2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PersonaAvatar } from '../components/PersonaAvatar';
import { VoicePickerModal } from '../components/VoicePickerModal';
import { WaveformPlayer } from '../components/WaveformPlayer';
import { SUPPORTED_LANGUAGES } from '../locales/languages';
import {
  AiServiceError,
  generateDuoSpeech,
  parseOrGenerateDuoScript,
} from '../services/ai';
import {
  saveGenerationToCloud,
  updateGenerationInCloud,
  updateUserCloudField,
} from '../services/firebase';
import { cacheAudioClip } from '../services/offlineCache';
import { ALL_VOICES, useVoisaxStore } from '../store/useVoisaxStore';
import type {
  AmbienceMode,
  DuoTurn,
  GenerationRecord,
  OutputLanguageSelection,
  VoicePersona,
} from '../types/voisax';
import {
  calculateQuotaStatus,
  checkInputModeration,
  parseFallbackDialogue,
} from '../utils/textLogic';

const EMOTION_TAGS = [
  'natural',
  'angry',
  'calm',
  'sarcastic',
  'laughing',
  'whispering',
  'excited',
  'worried',
  'sad',
  'curious',
];

export const DuoPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const isArabicUi = i18n.language === 'ar';

  const duoInput = useVoisaxStore((s) => s.duoInput);
  const setDuoInput = useVoisaxStore((s) => s.setDuoInput);
  const duoScript = useVoisaxStore((s) => s.duoScript);
  const setDuoScript = useVoisaxStore((s) => s.setDuoScript);
  const duoVoiceAId = useVoisaxStore((s) => s.duoVoiceAId);
  const duoVoiceBId = useVoisaxStore((s) => s.duoVoiceBId);
  const setDuoVoices = useVoisaxStore((s) => s.setDuoVoices);
  const duoGapMs = useVoisaxStore((s) => s.duoGapMs);
  const duoOverlap = useVoisaxStore((s) => s.duoOverlap);
  const duoAmbience = useVoisaxStore((s) => s.duoAmbience);
  const setDuoSettings = useVoisaxStore((s) => s.setDuoSettings);
  const duoPlayerRecord = useVoisaxStore((s) => s.duoPlayerRecord);
  const setDuoPlayerRecord = useVoisaxStore((s) => s.setDuoPlayerRecord);

  const plan = useVoisaxStore((s) => s.plan);
  const usage = useVoisaxStore((s) => s.usage);
  const user = useVoisaxStore((s) => s.user);
  const settings = useVoisaxStore((s) => s.settings);
  const recordCharsUsage = useVoisaxStore((s) => s.recordCharsUsage);
  const addLibraryRecord = useVoisaxStore((s) => s.addLibraryRecord);
  const updateLibraryRecord = useVoisaxStore((s) => s.updateLibraryRecord);
  const library = useVoisaxStore((s) => s.library);

  const [targetLang, setTargetLang] = useState<OutputLanguageSelection>('auto');
  const [pickerSlot, setPickerSlot] = useState<'A' | 'B' | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [progressMsg, setProgressMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeTurnIdx, setActiveTurnIdx] = useState<number | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});

  const voiceA = useMemo(
    () => ALL_VOICES.find((v) => v.id === duoVoiceAId) || ALL_VOICES[0],
    [duoVoiceAId]
  );
  const voiceB = useMemo(
    () => ALL_VOICES.find((v) => v.id === duoVoiceBId) || ALL_VOICES[1],
    [duoVoiceBId]
  );

  const quota = useMemo(
    () => calculateQuotaStatus(plan, usage.dailyCharsUsed, usage.monthlyCharsUsed),
    [plan, usage]
  );

  const mapAiError = (err: unknown): string => {
    if (err instanceof AiServiceError) {
      if (err.status === 429) return t('errors.rateLimit');
      if (err.status === 422) return t('errors.safetyBlocked');
      return err.message;
    }
    return err instanceof Error ? err.message : t('errors.generic');
  };

  const handleLoadExample = () => {
    const sample = isArabicUi
      ? 'كريم: أين تذاكر السفر؟ الطائرة ستقلع بعد ساعة!\nليلى: تنفّس بهدوء يا كريم... التذاكر في حقيبتك الأمامية منذ الصباح.'
      : 'Karim: Where are the boarding passes? Our flight leaves in an hour!\nLaila: Take a slow breath, Karim—they have been in your front pocket since breakfast.';
    setDuoInput(sample);
    setDuoScript(parseFallbackDialogue(sample));
  };

  const handleAnalyze = async () => {
    if (!duoInput.trim()) return;
    setErrorMsg(null);
    const mod = checkInputModeration(duoInput);
    if (!mod.allowed) {
      setErrorMsg(t(mod.reasonKey || 'errors.safetyBlocked'));
      return;
    }

    setIsAnalyzing(true);
    try {
      const res = await parseOrGenerateDuoScript(duoInput, targetLang);
      setDuoScript(res.turns);
    } catch (err) {
      setErrorMsg(mapAiError(err));
    } finally {
      setIsAnalyzing(false);
    }
  };

  const updateTurn = (id: string, patch: Partial<DuoTurn>) => {
    setDuoScript(duoScript.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  };

  const removeTurn = (id: string) => {
    setDuoScript(duoScript.filter((t) => t.id !== id));
  };

  const moveTurn = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= duoScript.length) return;
    const next = [...duoScript];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    setDuoScript(next);
  };

  const addEmptyTurn = () => {
    const lastSpeaker = duoScript[duoScript.length - 1]?.speaker;
    const nextSpeaker: 'A' | 'B' = lastSpeaker === 'A' ? 'B' : 'A';
    const fallbackName =
      duoScript.find((t) => t.speaker === nextSpeaker)?.name ||
      (nextSpeaker === 'A'
        ? isArabicUi
          ? voiceA.nameAr
          : voiceA.nameEn
        : isArabicUi
        ? voiceB.nameAr
        : voiceB.nameEn);
    setDuoScript([
      ...duoScript,
      {
        id: `turn_${Date.now()}`,
        speaker: nextSpeaker,
        name: fallbackName,
        text: '',
        emotion: 'natural',
      },
    ]);
  };

  const handleGenerateDuo = async () => {
    setErrorMsg(null);
    const validTurns = duoScript.filter((t) => t.text.trim().length > 0);
    if (validTurns.length === 0) return;

    if (
      (voiceA.tier === 'pro' || voiceB.tier === 'pro') &&
      plan === 'free'
    ) {
      setErrorMsg(t('errors.proVoiceLocked'));
      return;
    }

    const totalChars = validTurns.reduce((s, t) => s + t.text.length, 0);
    for (const turn of validTurns) {
      const mod = checkInputModeration(turn.text);
      if (!mod.allowed) {
        setErrorMsg(t(mod.reasonKey || 'errors.safetyBlocked'));
        return;
      }
    }

    if (quota.isExceeded || totalChars > quota.dailyRemaining) {
      setErrorMsg(t('errors.quotaExceeded'));
      return;
    }

    setIsGenerating(true);
    setProgressMsg(t('studio.generating'));
    try {
      const result = await generateDuoSpeech({
        turns: validTurns,
        voiceA,
        voiceB,
        gapMs: duoGapMs,
        overlapFeel: duoOverlap,
        ambience: duoAmbience,
        normalize: settings.normalizeVolume,
        onProgress: (cur, total) => {
          if (total > 1) {
            setProgressMsg(t('studio.chunkProgress', { current: cur, total }));
          }
        },
      });

      const nA = isArabicUi ? voiceA.nameAr : voiceA.nameEn;
      const nB = isArabicUi ? voiceB.nameAr : voiceB.nameEn;
      const id = `duo_${Date.now()}`;
      const record: GenerationRecord = {
        id,
        uid: user?.uid || 'guest',
        title: `${nA} & ${nB}`,
        type: 'duo',
        text: validTurns.map((tr) => `${tr.name}: ${tr.text}`).join('\n').slice(0, 7800),
        script: validTurns,
        voiceIds: [voiceA.id, voiceB.id],
        voiceNames: [nA, nB],
        language: targetLang === 'auto' ? (isArabicUi ? 'ar' : 'en') : targetLang,
        params: {
          speed: 1,
          pitch: 'natural',
          intensity: 'medium',
          pauseMs: duoGapMs,
          ambience: duoAmbience,
          overlapFeel: duoOverlap,
          normalize: settings.normalizeVolume,
        },
        durationSec: result.durationSec,
        format: settings.defaultFormat,
        audioBase64: result.wavBase64,
        hasLocalAudio: true,
        waveform: result.waveform,
        createdAt: Date.now(),
        favorite: false,
      };

      setDuoPlayerRecord(record);
      await cacheAudioClip(id, result.wavBase64);
      recordCharsUsage(totalChars);
      if (user) {
        const nextUsage = useVoisaxStore.getState().usage;
        void updateUserCloudField(user.uid, { usage: nextUsage }).catch(() => {});
      }
    } catch (err) {
      setErrorMsg(mapAiError(err));
    } finally {
      setIsGenerating(false);
      setProgressMsg(null);
    }
  };

  // Proportional timeline tracking to highlight active turn during Duo playback
  const handleTimelineTick = (currentTime: number, duration: number) => {
    if (!duration || duoScript.length === 0) {
      setActiveTurnIdx(null);
      return;
    }
    const totalChars = duoScript.reduce((s, tr) => s + Math.max(8, tr.text.length), 0);
    const ratio = currentTime / duration;
    let acc = 0;
    for (let i = 0; i < duoScript.length; i++) {
      const weight = Math.max(8, duoScript[i].text.length) / totalChars;
      acc += weight;
      if (ratio <= acc) {
        setActiveTurnIdx(i);
        return;
      }
    }
    setActiveTurnIdx(duoScript.length - 1);
  };

  const handleSaveDuo = async (record: GenerationRecord) => {
    addLibraryRecord(record);
    setSavedIds((prev) => ({ ...prev, [record.id]: true }));
    if (record.audioBase64) {
      await cacheAudioClip(record.id, record.audioBase64);
    }
    if (user) {
      await saveGenerationToCloud({ ...record, uid: user.uid }).catch(() => {});
    }
  };

  const handleRenameDuo = async (id: string, newTitle: string) => {
    if (duoPlayerRecord?.id === id) {
      setDuoPlayerRecord({ ...duoPlayerRecord, title: newTitle });
    }
    updateLibraryRecord(id, { title: newTitle });
    if (user) {
      await updateGenerationInCloud(id, { title: newTitle }).catch(() => {});
    }
  };

  const handlePickerSelect = (voice: VoicePersona) => {
    if (pickerSlot === 'A') {
      setDuoVoices(voice.id, duoVoiceBId);
    } else if (pickerSlot === 'B') {
      setDuoVoices(duoVoiceAId, voice.id);
    }
    setPickerSlot(null);
  };

  const isPlayerSaved = Boolean(
    duoPlayerRecord &&
      (savedIds[duoPlayerRecord.id] || library.some((r) => r.id === duoPlayerRecord.id))
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 headline-balance">
          {t('duo.title')}
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          {t('duo.subtitle')}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Input + Editable Chat-Bubble Script */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#151B23] p-5 space-y-4">
            <textarea
              value={duoInput}
              onChange={(e) => setDuoInput(e.target.value)}
              rows={4}
              placeholder={t('duo.inputPlaceholder')}
              aria-label={t('duo.title')}
              className="w-full rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-900/60 p-4 text-sm leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--voisax-accent)]"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleAnalyze}
                  disabled={!duoInput.trim() || isAnalyzing}
                  className="min-h-[42px] px-4 rounded-xl bg-[var(--voisax-accent)] text-white text-xs font-semibold flex items-center gap-2 hover:opacity-95 disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  <Wand2 className={`w-4 h-4 ${isAnalyzing ? 'animate-pulse' : ''}`} />
                  <span>{isAnalyzing ? t('duo.analyzing') : t('duo.analyzeScript')}</span>
                </button>

                <button
                  type="button"
                  onClick={handleLoadExample}
                  className="min-h-[42px] px-3.5 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {t('duo.loadExample')}
                </button>
              </div>

              <select
                value={targetLang}
                onChange={(e) => setTargetLang(e.target.value as OutputLanguageSelection)}
                aria-label={t('studio.outputLang')}
                className="rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <option value="auto">{t('studio.autoDetect')}</option>
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Chat-Bubble Editable Script Timeline */}
          <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#151B23] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {t('duo.timelineTitle')} ({duoScript.length})
              </h2>
              <button
                type="button"
                onClick={addEmptyTurn}
                className="min-h-[36px] px-3 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('duo.addTurn')}</span>
              </button>
            </div>

            {duoScript.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {t('duo.subtitle')}
              </div>
            ) : (
              <div className="space-y-3">
                {duoScript.map((turn, idx) => {
                  const isA = turn.speaker === 'A';
                  const isHighlighted = activeTurnIdx === idx;
                  return (
                    <div
                      key={turn.id}
                      className={`rounded-2xl border p-4 space-y-2.5 transition-all ${
                        isHighlighted
                          ? 'ring-2 ring-[#E86A53] border-[#E86A53]'
                          : isA
                          ? 'border-[#0F4C5C]/25 bg-[#0F4C5C]/[0.04] dark:bg-teal-950/20 dark:border-teal-900/50'
                          : 'border-[#E86A53]/25 bg-[#E86A53]/[0.05] dark:bg-orange-950/20 dark:border-orange-900/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              updateTurn(turn.id, { speaker: isA ? 'B' : 'A' })
                            }
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold text-white ${
                              isA ? 'bg-[#0F4C5C]' : 'bg-[#E86A53]'
                            }`}
                          >
                            {isA ? 'A' : 'B'}
                          </button>
                          <input
                            type="text"
                            value={turn.name}
                            onChange={(e) => updateTurn(turn.id, { name: e.target.value })}
                            className="w-28 rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-900 dark:text-slate-100"
                          />
                          <select
                            value={turn.emotion}
                            onChange={(e) =>
                              updateTurn(turn.id, { emotion: e.target.value })
                            }
                            aria-label="Emotion"
                            className="rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs text-slate-700 dark:text-slate-200"
                          >
                            {EMOTION_TAGS.map((em) => (
                              <option key={em} value={em}>
                                {em}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveTurn(idx, -1)}
                            disabled={idx === 0}
                            aria-label={t('batch.moveUp')}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-30"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveTurn(idx, 1)}
                            disabled={idx === duoScript.length - 1}
                            aria-label={t('batch.moveDown')}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-30"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeTurn(turn.id)}
                            aria-label={t('app.delete')}
                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <textarea
                        value={turn.text}
                        onChange={(e) => updateTurn(turn.id, { text: e.target.value })}
                        rows={2}
                        className="w-full rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-sm text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-4 flex items-center justify-between gap-3"
            >
              <p className="text-xs font-medium text-rose-800 dark:text-rose-200">
                {errorMsg}
              </p>
              <button
                type="button"
                onClick={handleGenerateDuo}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold whitespace-nowrap shrink-0"
              >
                {t('app.retry')}
              </button>
            </div>
          )}

          {duoPlayerRecord && (
            <WaveformPlayer
              record={duoPlayerRecord}
              onSaveToLibrary={handleSaveDuo}
              onRegenerate={handleGenerateDuo}
              onRename={handleRenameDuo}
              onTimeUpdate={handleTimelineTick}
              isSaved={isPlayerSaved}
            />
          )}
        </div>

        {/* Right: Speaker Voice Assignment & Duo Settings */}
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#151B23] p-5 space-y-4">
            <div className="space-y-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t('duo.smartPair')}
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setDuoVoices('karim', 'laila')}
                  className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#E86A53]" />
                  <span>{t('duo.pairAngryCalm')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDuoVoices('fadi', 'lulu')}
                  className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800"
                >
                  {t('duo.pairComedy')}
                </button>
                <button
                  type="button"
                  onClick={() => setDuoVoices('hassan', 'amira')}
                  className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800"
                >
                  {t('duo.pairNews')}
                </button>
              </div>
            </div>

            {/* Speaker A */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[#0F4C5C] dark:text-teal-300">
                {t('duo.speakerA')}
              </span>
              <button
                type="button"
                onClick={() => setPickerSlot('A')}
                className="w-full flex items-center justify-between gap-3 p-3 rounded-xl border border-stone-200 dark:border-slate-700 hover:bg-stone-50 dark:hover:bg-slate-800/60 text-start"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <PersonaAvatar persona={voiceA} size="sm" />
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                      {isArabicUi ? voiceA.nameAr : voiceA.nameEn}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {isArabicUi ? voiceA.moodAr : voiceA.moodEn}
                    </div>
                  </div>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            </div>

            {/* Speaker B */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-[#E86A53]">
                {t('duo.speakerB')}
              </span>
              <button
                type="button"
                onClick={() => setPickerSlot('B')}
                className="w-full flex items-center justify-between gap-3 p-3 rounded-xl border border-stone-200 dark:border-slate-700 hover:bg-stone-50 dark:hover:bg-slate-800/60 text-start"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <PersonaAvatar persona={voiceB} size="sm" />
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                      {isArabicUi ? voiceB.nameAr : voiceB.nameEn}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {isArabicUi ? voiceB.moodAr : voiceB.moodEn}
                    </div>
                  </div>
                </div>
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            </div>

            {/* Gap between turns */}
            <div className="space-y-1.5 pt-2 border-t border-stone-100 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="duo-gap"
                  className="font-semibold text-slate-600 dark:text-slate-300"
                >
                  {t('duo.turnGap')}
                </label>
                <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {duoGapMs}ms
                </span>
              </div>
              <input
                id="duo-gap"
                type="range"
                min={0}
                max={1000}
                step={40}
                value={duoGapMs}
                onChange={(e) => setDuoSettings({ duoGapMs: Number(e.target.value) })}
                className="w-full accent-[var(--voisax-accent)]"
              />
            </div>

            {/* Overlap feel toggle */}
            <label className="flex items-center justify-between gap-3 cursor-pointer py-1">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {t('duo.overlapFeel')}
              </span>
              <input
                type="checkbox"
                checked={duoOverlap}
                onChange={(e) => setDuoSettings({ duoOverlap: e.target.checked })}
                className="w-4 h-4 accent-[var(--voisax-accent)]"
              />
            </label>

            {/* Ambience */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('duo.ambience')}
              </span>
              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-stone-100 dark:bg-slate-900">
                {(['none', 'cafe', 'street', 'room'] as AmbienceMode[]).map((amb) => (
                  <button
                    key={amb}
                    type="button"
                    onClick={() => setDuoSettings({ duoAmbience: amb })}
                    className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      duoAmbience === amb
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {amb === 'none'
                      ? t('duo.ambienceNone')
                      : amb === 'cafe'
                      ? t('duo.ambienceCafe')
                      : amb === 'street'
                      ? t('duo.ambienceStreet')
                      : t('duo.ambienceRoom')}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleGenerateDuo}
              disabled={
                isGenerating ||
                duoScript.filter((tr) => tr.text.trim().length > 0).length === 0
              }
              className="w-full min-h-[48px] rounded-xl bg-[var(--voisax-accent)] text-white text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-45 transition-opacity"
            >
              <Users className={`w-4 h-4 ${isGenerating ? 'animate-pulse' : ''}`} />
              <span>
                {isGenerating ? progressMsg || t('studio.generating') : t('duo.generateDuo')}
              </span>
            </button>
          </div>
        </div>
      </div>

      <VoicePickerModal
        isOpen={pickerSlot !== null}
        selectedVoiceId={pickerSlot === 'B' ? duoVoiceBId : duoVoiceAId}
        onSelect={handlePickerSelect}
        onClose={() => setPickerSlot(null)}
      />
    </div>
  );
};
