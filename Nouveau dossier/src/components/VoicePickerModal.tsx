import React, { useMemo, useState } from 'react';
import { Heart, Play, Search, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ALL_VOICES, useVoisaxStore } from '../store/useVoisaxStore';
import { generateSingleSpeech } from '../services/ai';
import type { VoiceCategory, VoiceGender, VoicePersona } from '../types/voisax';
import { PersonaAvatar } from './PersonaAvatar';

interface VoicePickerModalProps {
  isOpen: boolean;
  selectedVoiceId: string;
  onSelect: (voice: VoicePersona) => void;
  onClose: () => void;
}

export const VoicePickerModal: React.FC<VoicePickerModalProps> = ({
  isOpen,
  selectedVoiceId,
  onSelect,
  onClose,
}) => {
  const { t, i18n } = useTranslation();
  const isArabic = i18n.language === 'ar';
  const favoriteVoiceIds = useVoisaxStore((s) => s.favoriteVoiceIds);
  const toggleFavoriteVoice = useVoisaxStore((s) => s.toggleFavoriteVoice);
  const plan = useVoisaxStore((s) => s.plan);

  const [query, setQuery] = useState('');
  const [gender, setGender] = useState<'all' | VoiceGender>('all');
  const [category, setCategory] = useState<'all' | VoiceCategory>('all');
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_VOICES.filter((v) => {
      if (gender !== 'all' && v.gender !== gender) return false;
      if (category !== 'all' && v.category !== category) return false;
      if (onlyFavs && !favoriteVoiceIds.includes(v.id)) return false;
      if (!q) return true;
      return (
        v.nameAr.includes(q) ||
        v.nameEn.toLowerCase().includes(q) ||
        v.moodAr.includes(q) ||
        v.moodEn.toLowerCase().includes(q) ||
        v.bioAr.includes(q) ||
        v.bioEn.toLowerCase().includes(q)
      );
    });
  }, [query, gender, category, onlyFavs, favoriteVoiceIds]);

  if (!isOpen) return null;

  const handlePreview = async (e: React.MouseEvent, voice: VoicePersona) => {
    e.stopPropagation();
    setPreviewError(null);
    setPreviewingId(voice.id);
    try {
      const sample = isArabic ? voice.sampleTextAr : voice.sampleTextEn;
      const result = await generateSingleSpeech({
        text: sample,
        persona: voice,
        language: isArabic ? 'ar' : 'en',
        speed: 1,
        pitch: 'natural',
        intensity: 'medium',
        pauseMs: 100,
        normalize: true,
      });
      const audio = new Audio(`data:audio/wav;base64,${result.wavBase64}`);
      await audio.play();
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setPreviewingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50 backdrop-blur-sm p-0 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={t('studio.changeVoice')}
    >
      <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#151B23] border border-stone-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Grab handle on mobile */}
        <div className="md:hidden w-10 h-1.5 rounded-full bg-stone-300 dark:bg-slate-700 mx-auto mt-3" />

        <div className="p-5 border-b border-stone-200 dark:border-slate-800 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {t('voices.title')} ({ALL_VOICES.length})
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('app.close')}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-stone-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('voices.searchPlaceholder')}
              className="w-full rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 ps-10 pe-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[var(--voisax-accent)]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-stone-100 dark:bg-slate-900">
              {(['all', 'female', 'male'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGender(g)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    gender === g
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {g === 'all'
                    ? t('voices.genderAll')
                    : g === 'female'
                    ? t('voices.genderFemale')
                    : t('voices.genderMale')}
                </button>
              ))}
            </div>

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as 'all' | VoiceCategory)}
              aria-label={t('voices.catAll')}
              className="rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              <option value="all">{t('voices.catAll')}</option>
              <option value="calm">{t('voices.catCalm')}</option>
              <option value="intense">{t('voices.catIntense')}</option>
              <option value="comedic">{t('voices.catComedic')}</option>
              <option value="energetic">{t('voices.catEnergetic')}</option>
              <option value="professional">{t('voices.catProfessional')}</option>
              <option value="dramatic">{t('voices.catDramatic')}</option>
              <option value="young">{t('voices.catYoung')}</option>
            </select>

            <button
              type="button"
              onClick={() => setOnlyFavs((v) => !v)}
              className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                onlyFavs
                  ? 'border-[#E86A53] bg-[#E86A53]/10 text-[#E86A53]'
                  : 'border-stone-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Heart className="w-3.5 h-3.5" />
              <span>{t('voices.filterFavorites')}</span>
            </button>
          </div>

          {previewError && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{previewError}</p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filtered.map((voice) => {
            const isSelected = voice.id === selectedVoiceId;
            const isFav = favoriteVoiceIds.includes(voice.id);
            const isLocked = voice.tier === 'pro' && plan === 'free';
            const name = isArabic ? voice.nameAr : voice.nameEn;
            const mood = isArabic ? voice.moodAr : voice.moodEn;

            return (
              <div
                key={voice.id}
                className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border transition-colors ${
                  isSelected
                    ? 'border-[var(--voisax-accent)] bg-[var(--voisax-accent)]/5'
                    : 'border-stone-200 dark:border-slate-800 hover:bg-stone-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelect(voice);
                    onClose();
                  }}
                  className="flex items-center gap-3 min-w-0 flex-1 text-start"
                >
                  <PersonaAvatar persona={voice} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                        {name}
                      </span>
                      {voice.tier === 'pro' && (
                        <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                          {isLocked ? 'Pro' : 'Pro ✓'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {mood} · {voice.baseVoice}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => handlePreview(e, voice)}
                    aria-label={`${t('voices.preview')} ${name}`}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-stone-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800"
                  >
                    <Play className={`w-3.5 h-3.5 ${previewingId === voice.id ? 'animate-pulse text-[#E86A53]' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleFavoriteVoice(voice.id)}
                    aria-label={`Favorite ${name}`}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-[#E86A53]"
                  >
                    <Heart className={`w-4 h-4 ${isFav ? 'fill-[#E86A53] text-[#E86A53]' : ''}`} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
