import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ClipboardPaste,
  Eraser,
  Layers,
  Mic,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PersonaAvatar } from '../components/PersonaAvatar';
import { VoicePickerModal } from '../components/VoicePickerModal';
import { WaveformPlayer } from '../components/WaveformPlayer';
import { SUPPORTED_LANGUAGES } from '../locales/languages';
import {
  addArabicTashkeel,
  AiServiceError,
  generateBatchSpeech,
  generateSingleSpeech,
} from '../services/ai';
import {
  saveGenerationToCloud,
  updateGenerationInCloud,
  updateUserCloudField,
} from '../services/firebase';
import { cacheAudioClip } from '../services/offlineCache';
import { ALL_VOICES, useVoisaxStore } from '../store/useVoisaxStore';
import type {
  EmotionIntensity,
  GenerationRecord,
  OutputLanguageSelection,
  PitchTone,
  VoicePersona,
} from '../types/voisax';
import {
  calculateQuotaStatus,
  checkInputModeration,
  detectLanguageHeuristic,
  suggestVoicesFromSentiment,
} from '../utils/textLogic';

export const StudioPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const isArabicUi = i18n.language === 'ar';

  const studioMode = useVoisaxStore((s) => s.studioMode);
  const setStudioMode = useVoisaxStore((s) => s.setStudioMode);
  const studioText = useVoisaxStore((s) => s.studioText);
  const setStudioText = useVoisaxStore((s) => s.setStudioText);
  const studioVoiceId = useVoisaxStore((s) => s.studioVoiceId);
  const setStudioVoiceId = useVoisaxStore((s) => s.setStudioVoiceId);
  const studioLanguage = useVoisaxStore((s) => s.studioLanguage);
  const setStudioLanguage = useVoisaxStore((s) => s.setStudioLanguage);
  const studioSpeed = useVoisaxStore((s) => s.studioSpeed);
  const studioPitch = useVoisaxStore((s) => s.studioPitch);
  const studioIntensity = useVoisaxStore((s) => s.studioIntensity);
  const studioPauseMs = useVoisaxStore((s) => s.studioPauseMs);
  const setStudioControls = useVoisaxStore((s) => s.setStudioControls);
  const activePlayerRecord = useVoisaxStore((s) => s.activePlayerRecord);
  const setActivePlayerRecord = useVoisaxStore((s) => s.setActivePlayerRecord);

  const batchQueue = useVoisaxStore((s) => s.batchQueue);
  const batchTransitionMs = useVoisaxStore((s) => s.batchTransitionMs);
  const addBatchItem = useVoisaxStore((s) => s.addBatchItem);
  const updateBatchItem = useVoisaxStore((s) => s.updateBatchItem);
  const removeBatchItem = useVoisaxStore((s) => s.removeBatchItem);
  const moveBatchItem = useVoisaxStore((s) => s.moveBatchItem);
  const setBatchQueue = useVoisaxStore((s) => s.setBatchQueue);
  const setBatchTransitionMs = useVoisaxStore((s) => s.setBatchTransitionMs);

  const settings = useVoisaxStore((s) => s.settings);
  const plan = useVoisaxStore((s) => s.plan);
  const usage = useVoisaxStore((s) => s.usage);
  const user = useVoisaxStore((s) => s.user);
  const recordCharsUsage = useVoisaxStore((s) => s.recordCharsUsage);
  const addLibraryRecord = useVoisaxStore((s) => s.addLibraryRecord);
  const updateLibraryRecord = useVoisaxStore((s) => s.updateLibraryRecord);
  const library = useVoisaxStore((s) => s.library);

  const [pickerTarget, setPickerTarget] = useState<'single' | string | null>(null);
  const [isTashkeeling, setIsTashkeeling] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [progressMsg, setProgressMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});

  const selectedVoice = useMemo(
    () => ALL_VOICES.find((v) => v.id === studioVoiceId) || ALL_VOICES[0],
    [studioVoiceId]
  );

  const detectedLang = useMemo(() => {
    if (!studioText.trim()) return isArabicUi ? 'ar' : 'en';
    return detectLanguageHeuristic(studioText);
  }, [studioText, isArabicUi]);

  const suggestedVoices = useMemo(() => {
    if (!settings.autoSuggestVoices || !studioText.trim()) return [];
    return suggestVoicesFromSentiment(studioText, ALL_VOICES);
  }, [studioText, settings.autoSuggestVoices]);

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

  const handlePaste = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) setStudioText(clip);
    } catch {
      // Clipboard blocked in some browsers
    }
  };

  const handleTashkeel = async () => {
    if (!studioText.trim()) return;
    setErrorMsg(null);
    setIsTashkeeling(true);
    try {
      const result = await addArabicTashkeel(studioText);
      setStudioText(result);
    } catch (err) {
      setErrorMsg(mapAiError(err));
    } finally {
      setIsTashkeeling(false);
    }
  };

  const handlePreviewVoice = async () => {
    setErrorMsg(null);
    setIsPreviewing(true);
    try {
      const sample = isArabicUi ? selectedVoice.sampleTextAr : selectedVoice.sampleTextEn;
      const res = await generateSingleSpeech({
        text: sample,
        persona: selectedVoice,
        language: isArabicUi ? 'ar' : 'en',
        speed: studioSpeed,
        pitch: studioPitch,
        intensity: studioIntensity,
        pauseMs: 120,
        normalize: settings.normalizeVolume,
      });
      const audio = new Audio(`data:audio/wav;base64,${res.wavBase64}`);
      await audio.play();
    } catch (err) {
      setErrorMsg(mapAiError(err));
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleGenerateSingle = async () => {
    setErrorMsg(null);
    let workingText = studioText.trim();
    if (!workingText) return;

    if (selectedVoice.tier === 'pro' && plan === 'free') {
      setErrorMsg(t('errors.proVoiceLocked'));
      return;
    }

    const mod = checkInputModeration(workingText);
    if (!mod.allowed) {
      setErrorMsg(t(mod.reasonKey || 'errors.safetyBlocked'));
      return;
    }

    if (quota.isExceeded || workingText.length > quota.dailyRemaining) {
      setErrorMsg(t('errors.quotaExceeded'));
      return;
    }

    setIsGenerating(true);
    setProgressMsg(t('studio.generating'));
    try {
      if (settings.autoArabicDiacritics && detectedLang === 'ar') {
        try {
          workingText = await addArabicTashkeel(workingText);
          setStudioText(workingText);
        } catch {
          // Proceed with original text if tashkeel fails
        }
      }

      const effectiveLang =
        studioLanguage === 'auto' ? detectedLang : studioLanguage;

      const result = await generateSingleSpeech({
        text: workingText,
        persona: selectedVoice,
        language: effectiveLang,
        speed: studioSpeed,
        pitch: studioPitch,
        intensity: studioIntensity,
        pauseMs: studioPauseMs,
        normalize: settings.normalizeVolume,
        onProgress: (cur, total) => {
          if (total > 1) {
            setProgressMsg(t('studio.chunkProgress', { current: cur, total }));
          }
        },
      });

      const voiceDisplay = isArabicUi ? selectedVoice.nameAr : selectedVoice.nameEn;
      const id = `gen_${Date.now()}`;
      const record: GenerationRecord = {
        id,
        uid: user?.uid || 'guest',
        title: workingText.slice(0, 42).trim() + (workingText.length > 42 ? '…' : ''),
        type: 'single',
        text: workingText,
        voiceIds: [selectedVoice.id],
        voiceNames: [voiceDisplay],
        language: effectiveLang,
        params: {
          speed: studioSpeed,
          pitch: studioPitch,
          intensity: studioIntensity,
          pauseMs: studioPauseMs,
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

      setActivePlayerRecord(record);
      await cacheAudioClip(id, result.wavBase64);
      recordCharsUsage(workingText.length);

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

  const handleGenerateBatch = async () => {
    setErrorMsg(null);
    const validItems = batchQueue.filter((item) => item.text.trim().length > 0);
    if (validItems.length === 0) return;

    let totalChars = 0;
    for (const item of validItems) {
      const mod = checkInputModeration(item.text);
      if (!mod.allowed) {
        setErrorMsg(t(mod.reasonKey || 'errors.safetyBlocked'));
        return;
      }
      const persona = ALL_VOICES.find((v) => v.id === item.voiceId) || ALL_VOICES[0];
      if (persona.tier === 'pro' && plan === 'free') {
        setErrorMsg(t('errors.proVoiceLocked'));
        return;
      }
      totalChars += item.text.trim().length;
    }

    if (quota.isExceeded || totalChars > quota.dailyRemaining) {
      setErrorMsg(t('errors.quotaExceeded'));
      return;
    }

    // Reset statuses to pending
    setBatchQueue(batchQueue.map((b) => ({ ...b, status: 'pending', errorMessage: undefined })));
    setIsGenerating(true);

    try {
      const prepared = validItems.map((item) => {
        const persona = ALL_VOICES.find((v) => v.id === item.voiceId) || ALL_VOICES[0];
        const lang =
          item.language === 'auto' ? detectLanguageHeuristic(item.text) : item.language;
        return {
          id: item.id,
          text: item.text.trim(),
          persona,
          language: lang as OutputLanguageSelection,
        };
      });

      const result = await generateBatchSpeech({
        items: prepared,
        speed: studioSpeed,
        pitch: studioPitch,
        intensity: studioIntensity,
        transitionPauseMs: batchTransitionMs,
        normalize: settings.normalizeVolume,
        onItemStatus: (id, status, errMessage) => {
          updateBatchItem(id, { status, errorMessage: errMessage });
          const idx = prepared.findIndex((p) => p.id === id) + 1;
          if (status === 'generating') {
            setProgressMsg(t('batch.generatingItem', { index: `${idx}/${prepared.length}` }));
          }
        },
      });

      const uniqueVoiceIds = Array.from(new Set(prepared.map((p) => p.persona.id)));
      const uniqueVoiceNames = Array.from(
        new Set(prepared.map((p) => (isArabicUi ? p.persona.nameAr : p.persona.nameEn)))
      );
      const combinedText = validItems
        .map((item) => `[${item.title}]: ${item.text.trim()}`)
        .join('\n')
        .slice(0, 7800);

      const id = `batch_${Date.now()}`;
      const record: GenerationRecord = {
        id,
        uid: user?.uid || 'guest',
        title: `${validItems[0].title} (+${validItems.length - 1})`,
        type: 'batch',
        text: combinedText,
        voiceIds: uniqueVoiceIds,
        voiceNames: uniqueVoiceNames,
        language: prepared[0].language === 'auto' ? 'ar' : prepared[0].language,
        params: {
          speed: studioSpeed,
          pitch: studioPitch,
          intensity: studioIntensity,
          pauseMs: batchTransitionMs,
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

      setActivePlayerRecord(record);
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

  const handleSaveRecord = async (record: GenerationRecord) => {
    addLibraryRecord(record);
    setSavedIds((prev) => ({ ...prev, [record.id]: true }));
    if (record.audioBase64) {
      await cacheAudioClip(record.id, record.audioBase64);
    }
    if (user) {
      await saveGenerationToCloud({ ...record, uid: user.uid }).catch(() => {});
    }
  };

  const handleRenameRecord = async (id: string, newTitle: string) => {
    if (activePlayerRecord?.id === id) {
      setActivePlayerRecord({ ...activePlayerRecord, title: newTitle });
    }
    updateLibraryRecord(id, { title: newTitle });
    if (user) {
      await updateGenerationInCloud(id, { title: newTitle }).catch(() => {});
    }
  };

  const loadSampleBatch = () => {
    setBatchQueue([
      {
        id: `batch_${Date.now()}_1`,
        title: isArabicUi ? 'مقدمة النشرة' : 'Show Intro',
        text: isArabicUi
          ? 'أهلاً بكم في حلقة اليوم، نستعرض فيها أحدث تطورات الصوت الرقمي.'
          : 'Welcome to today’s episode, exploring the latest breakthroughs in neural voice.',
        voiceId: 'amira',
        language: isArabicUi ? 'ar' : 'en',
        status: 'pending',
      },
      {
        id: `batch_${Date.now()}_2`,
        title: isArabicUi ? 'التعليق الحماسي' : 'Spotlight Segment',
        text: isArabicUi
          ? 'استعدوا لتجربة سردية لا مثيل لها تجمع بين السرعة والوضوح الفائق!'
          : 'Get ready for an unmistakable storytelling experience built for clarity and speed!',
        voiceId: 'khalid',
        language: isArabicUi ? 'ar' : 'en',
        status: 'pending',
      },
      {
        id: `batch_${Date.now()}_3`,
        title: isArabicUi ? 'الخاتمة الهادئة' : 'Closing Note',
        text: isArabicUi
          ? 'شكراً لاستماعكم، نلقاكم في الحلقة القادمة بكل ود.'
          : 'Thank you for listening—see you next time.',
        voiceId: 'omar',
        language: isArabicUi ? 'ar' : 'en',
        status: 'pending',
      },
    ]);
  };

  const handlePickerSelect = (voice: VoicePersona) => {
    if (pickerTarget === 'single') {
      setStudioVoiceId(voice.id);
    } else if (pickerTarget) {
      updateBatchItem(pickerTarget, { voiceId: voice.id });
    }
    setPickerTarget(null);
  };

  const pickerCurrentVoiceId =
    pickerTarget === 'single'
      ? studioVoiceId
      : batchQueue.find((b) => b.id === pickerTarget)?.voiceId || studioVoiceId;

  const isPlayerSaved = Boolean(
    activePlayerRecord &&
      (savedIds[activePlayerRecord.id] || library.some((r) => r.id === activePlayerRecord.id))
  );

  return (
    <div className="space-y-6">
      {/* Studio Heading & Single/Batch Segmented Mode Switch */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 headline-balance">
            {studioMode === 'single' ? t('studio.title') : t('batch.title')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {studioMode === 'single' ? t('studio.subtitle') : t('batch.subtitle')}
          </p>
        </div>

        <div
          className="inline-flex items-center p-1 rounded-xl bg-stone-200/70 dark:bg-slate-800/80 self-start"
          role="tablist"
          aria-label="Studio Mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={studioMode === 'single'}
            onClick={() => setStudioMode('single')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              studioMode === 'single'
                ? 'bg-white dark:bg-[#151B23] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>{t('studio.modeSingle')}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={studioMode === 'batch'}
            onClick={() => setStudioMode('batch')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              studioMode === 'batch'
                ? 'bg-white dark:bg-[#151B23] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>
              {t('studio.modeBatch')} ({batchQueue.length})
            </span>
          </button>
        </div>
      </div>

      {/* Main 2-column Studio Grid on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left/Main Column: Script Editor OR Batch Queue */}
        <div className="lg:col-span-7 space-y-5">
          {studioMode === 'single' ? (
            <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#151B23] p-5 space-y-4">
              {/* Top utility toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePaste}
                    className="min-h-[36px] px-3 rounded-lg border border-stone-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    <span>{t('studio.paste')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudioText('')}
                    disabled={!studioText}
                    className="min-h-[36px] px-3 rounded-lg border border-stone-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    <span>{t('studio.clear')}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleTashkeel}
                  disabled={!studioText.trim() || isTashkeeling}
                  className="min-h-[36px] px-3.5 rounded-lg bg-[#E86A53]/10 text-[#C84B31] dark:text-[#FF8C75] text-xs font-semibold hover:bg-[#E86A53]/20 flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-40 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isTashkeeling ? t('studio.tashkeeling') : t('studio.tashkeel')}</span>
                </button>
              </div>

              <textarea
                value={studioText}
                onChange={(e) => setStudioText(e.target.value)}
                rows={7}
                placeholder={t('studio.placeholder')}
                aria-label={t('studio.title')}
                className="w-full rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-900/60 p-4 text-base leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--voisax-accent)] resize-y"
              />

              {/* Unboxed metadata footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex items-center gap-2">
                  <span className="font-mono tabular-nums">
                    {studioText.length} {t('studio.chars')}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {t('studio.detectedLang')}:{' '}
                    <strong className="uppercase text-slate-700 dark:text-slate-200">
                      {detectedLang}
                    </strong>
                  </span>
                </div>
                <span className="font-mono tabular-nums">
                  {quota.dailyRemaining} {t('studio.chars')} ({t(`app.${plan}Badge`)})
                </span>
              </div>

              {/* Sentiment Auto-Suggest */}
              {suggestedVoices.length > 0 && (
                <div className="pt-2 border-t border-stone-100 dark:border-slate-800 space-y-2">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {t('studio.suggestedVoices')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {suggestedVoices.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setStudioVoiceId(v.id)}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors ${
                          v.id === studioVoiceId
                            ? 'border-[var(--voisax-accent)] bg-[var(--voisax-accent)]/10 text-[var(--voisax-accent)] dark:text-teal-300'
                            : 'border-stone-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <PersonaAvatar persona={v} size="sm" className="!w-5 !h-5 !rounded-md" />
                        <span>{isArabicUi ? v.nameAr : v.nameEn}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* BATCH PROCESSING QUEUE UI */
            <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#151B23] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => addBatchItem()}
                  className="min-h-[40px] px-4 rounded-xl bg-[var(--voisax-accent)] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:opacity-95"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t('batch.addItem')}</span>
                </button>
                <button
                  type="button"
                  onClick={loadSampleBatch}
                  className="min-h-[38px] px-3 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {t('batch.loadSampleBatch')}
                </button>
              </div>

              {batchQueue.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  {t('batch.emptyQueue')}
                </div>
              ) : (
                <div className="space-y-3">
                  {batchQueue.map((item, idx) => {
                    const persona =
                      ALL_VOICES.find((v) => v.id === item.voiceId) || ALL_VOICES[0];
                    const voiceName = isArabicUi ? persona.nameAr : persona.nameEn;
                    const statusLabel =
                      item.status === 'generating'
                        ? t('batch.statusGenerating')
                        : item.status === 'done'
                        ? t('batch.statusDone')
                        : item.status === 'error'
                        ? t('batch.statusError')
                        : t('batch.statusPending');

                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-stone-200 dark:border-slate-800 bg-stone-50/70 dark:bg-slate-900/50 p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span className="font-mono tabular-nums text-xs font-bold text-slate-400">
                              #{idx + 1}
                            </span>
                            <input
                              type="text"
                              value={item.title}
                              onChange={(e) =>
                                updateBatchItem(item.id, { title: e.target.value })
                              }
                              aria-label={t('batch.itemTitle')}
                              placeholder={t('batch.itemTitle')}
                              className="w-full max-w-xs rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100"
                            />
                            <span
                              className={`text-xs font-semibold ${
                                item.status === 'done'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : item.status === 'generating'
                                  ? 'text-[#E86A53]'
                                  : item.status === 'error'
                                  ? 'text-rose-600'
                                  : 'text-slate-400'
                              }`}
                            >
                              {statusLabel}
                            </span>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveBatchItem(item.id, -1)}
                              disabled={idx === 0}
                              aria-label={t('batch.moveUp')}
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-stone-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-30"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveBatchItem(item.id, 1)}
                              disabled={idx === batchQueue.length - 1}
                              aria-label={t('batch.moveDown')}
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-stone-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-30"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeBatchItem(item.id)}
                              aria-label={t('batch.removeItem')}
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-stone-200 dark:border-slate-700 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <textarea
                          value={item.text}
                          onChange={(e) => updateBatchItem(item.id, { text: e.target.value })}
                          rows={2}
                          placeholder={t('batch.itemText')}
                          className="w-full rounded-lg border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-sm text-slate-900 dark:text-slate-100"
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setPickerTarget(item.id)}
                            className="min-h-[38px] px-3 rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100"
                          >
                            <PersonaAvatar
                              persona={persona}
                              size="sm"
                              className="!w-6 !h-6 !rounded-lg"
                            />
                            <span>{voiceName}</span>
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                          </button>

                          <select
                            value={item.language}
                            onChange={(e) =>
                              updateBatchItem(item.id, {
                                language: e.target.value as OutputLanguageSelection,
                              })
                            }
                            aria-label={t('studio.outputLang')}
                            className="rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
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
                    );
                  })}
                </div>
              )}

              {/* Transition Pause Control */}
              <div className="pt-2 border-t border-stone-100 dark:border-slate-800 flex items-center justify-between gap-4">
                <label
                  htmlFor="batch-gap"
                  className="text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  {t('batch.transitionGap')}
                </label>
                <div className="flex items-center gap-3">
                  <input
                    id="batch-gap"
                    type="range"
                    min={0}
                    max={1500}
                    step={50}
                    value={batchTransitionMs}
                    onChange={(e) => setBatchTransitionMs(Number(e.target.value))}
                    className="accent-[var(--voisax-accent)]"
                  />
                  <span className="text-xs font-mono tabular-nums w-14 text-end text-slate-600 dark:text-slate-300">
                    {batchTransitionMs}ms
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Error Banner */}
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
                onClick={studioMode === 'single' ? handleGenerateSingle : handleGenerateBatch}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold whitespace-nowrap shrink-0"
              >
                {t('app.retry')}
              </button>
            </div>
          )}

          {/* Waveform Output Player */}
          {activePlayerRecord ? (
            <WaveformPlayer
              record={activePlayerRecord}
              onSaveToLibrary={handleSaveRecord}
              onRegenerate={
                studioMode === 'single' ? handleGenerateSingle : handleGenerateBatch
              }
              onRename={handleRenameRecord}
              isSaved={isPlayerSaved}
            />
          ) : (
            <div className="rounded-2xl border border-dashed border-stone-300 dark:border-slate-700 p-6 text-center text-sm text-slate-500 dark:text-slate-400">
              {t('studio.emptyAudio')}
            </div>
          )}
        </div>

        {/* Right/Sidebar Column: Selected Voice + Delivery Controls + Generate CTA */}
        <div className="lg:col-span-5 space-y-5">
          {studioMode === 'single' && (
            <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#151B23] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {t('studio.selectedVoice')}
                </span>
                <button
                  type="button"
                  onClick={handlePreviewVoice}
                  disabled={isPreviewing}
                  className="text-xs font-semibold text-[#E86A53] hover:underline flex items-center gap-1"
                >
                  <Play className={`w-3.5 h-3.5 ${isPreviewing ? 'animate-pulse' : ''}`} />
                  <span>{t('studio.previewVoice')}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setPickerTarget('single')}
                className="w-full flex items-center justify-between gap-3 p-3.5 rounded-xl border border-stone-200 dark:border-slate-700 hover:bg-stone-50 dark:hover:bg-slate-800/60 transition-colors text-start"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <PersonaAvatar persona={selectedVoice} size="md" />
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                      {isArabicUi ? selectedVoice.nameAr : selectedVoice.nameEn}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {isArabicUi ? selectedVoice.moodAr : selectedVoice.moodEn} ·{' '}
                      {selectedVoice.baseVoice}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-semibold text-[var(--voisax-accent)] dark:text-teal-300 flex items-center gap-1 whitespace-nowrap shrink-0">
                  {t('studio.changeVoice')}
                  <ChevronDown className="w-4 h-4" />
                </span>
              </button>

              {/* Output Language */}
              <div className="space-y-1.5">
                <label
                  htmlFor="studio-output-lang"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  {t('studio.outputLang')}
                </label>
                <select
                  id="studio-output-lang"
                  value={studioLanguage}
                  onChange={(e) =>
                    setStudioLanguage(e.target.value as OutputLanguageSelection)
                  }
                  className="w-full rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="auto">{t('studio.autoDetect')}</option>
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.nativeName} ({l.englishName})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Delivery Controls */}
          <div className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#151B23] p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {t('studio.controlsTitle')}
            </h2>

            {/* Speed */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="studio-speed"
                  className="font-semibold text-slate-600 dark:text-slate-300"
                >
                  {t('studio.speed')}
                </label>
                <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                  {studioSpeed.toFixed(2)}x
                </span>
              </div>
              <input
                id="studio-speed"
                type="range"
                min={0.5}
                max={2}
                step={0.05}
                value={studioSpeed}
                onChange={(e) =>
                  setStudioControls({ studioSpeed: Number(e.target.value) })
                }
                className="w-full accent-[var(--voisax-accent)]"
              />
            </div>

            {/* Pitch / Tone */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('studio.pitch')}
              </span>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-stone-100 dark:bg-slate-900">
                {(['deep', 'natural', 'bright'] as PitchTone[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setStudioControls({ studioPitch: p })}
                    className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      studioPitch === p
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {p === 'deep'
                      ? t('studio.pitchDeep')
                      : p === 'natural'
                      ? t('studio.pitchNatural')
                      : t('studio.pitchBright')}
                  </button>
                ))}
              </div>
            </div>

            {/* Emotion Intensity */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('studio.intensity')}
              </span>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-stone-100 dark:bg-slate-900">
                {(['low', 'medium', 'high'] as EmotionIntensity[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setStudioControls({ studioIntensity: lvl })}
                    className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      studioIntensity === lvl
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {lvl === 'low'
                      ? t('studio.intensityLow')
                      : lvl === 'medium'
                      ? t('studio.intensityMedium')
                      : t('studio.intensityHigh')}
                  </button>
                ))}
              </div>
            </div>

            {/* Sentence Pause */}
            {studioMode === 'single' && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor="studio-pause"
                    className="font-semibold text-slate-600 dark:text-slate-300"
                  >
                    {t('studio.pauseBetween')}
                  </label>
                  <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {studioPauseMs}ms
                  </span>
                </div>
                <input
                  id="studio-pause"
                  type="range"
                  min={0}
                  max={1200}
                  step={50}
                  value={studioPauseMs}
                  onChange={(e) =>
                    setStudioControls({ studioPauseMs: Number(e.target.value) })
                  }
                  className="w-full accent-[var(--voisax-accent)]"
                />
              </div>
            )}

            {/* Primary Generate CTA */}
            {studioMode === 'single' ? (
              <button
                type="button"
                onClick={handleGenerateSingle}
                disabled={isGenerating || !studioText.trim()}
                className="w-full min-h-[48px] rounded-xl bg-[var(--voisax-accent)] text-white text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-45 transition-opacity"
              >
                <Volume2 className={`w-4 h-4 ${isGenerating ? 'animate-pulse' : ''}`} />
                <span>{isGenerating ? progressMsg || t('studio.generating') : t('studio.generate')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGenerateBatch}
                disabled={
                  isGenerating ||
                  batchQueue.filter((i) => i.text.trim().length > 0).length === 0
                }
                className="w-full min-h-[48px] rounded-xl bg-[var(--voisax-accent)] text-white text-sm font-bold flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-45 transition-opacity"
              >
                <Layers className={`w-4 h-4 ${isGenerating ? 'animate-pulse' : ''}`} />
                <span>
                  {isGenerating
                    ? progressMsg || t('studio.generating')
                    : t('batch.generateAll', {
                        count: batchQueue.filter((i) => i.text.trim().length > 0).length,
                      })}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      <VoicePickerModal
        isOpen={pickerTarget !== null}
        selectedVoiceId={pickerCurrentVoiceId}
        onSelect={handlePickerSelect}
        onClose={() => setPickerTarget(null)}
      />
    </div>
  );
};
