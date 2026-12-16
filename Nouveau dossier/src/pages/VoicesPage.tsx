import React, { useMemo, useState } from 'react';
import { Check, Heart, Play, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PersonaAvatar } from '../components/PersonaAvatar';
import { generateSingleSpeech } from '../services/ai';
import { updateUserCloudField } from '../services/firebase';
import { ALL_VOICES, useVoisaxStore } from '../store/useVoisaxStore';
import type { VoiceCategory, VoiceGender, VoicePersona } from '../types/voisax';

export const VoicesPage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const isArabicUi = i18n.language === 'ar';

  const favoriteVoiceIds = useVoisaxStore((s) => s.favoriteVoiceIds);
  const toggleFavoriteVoice = useVoisaxStore((s) => s.toggleFavoriteVoice);
  const studioVoiceId = useVoisaxStore((s) => s.studioVoiceId);
  const setStudioVoiceId = useVoisaxStore((s) => s.setStudioVoiceId);
  const setActiveTab = useVoisaxStore((s) => s.setActiveTab);
  const plan = useVoisaxStore((s) => s.plan);
  const user = useVoisaxStore((s) => s.user);

  const [section, setSection] = useState<'all' | 'popular' | 'new' | 'favorites'>('all');
  const [gender, setGender] = useState<'all' | VoiceGender>('all');
  const [category, setCategory] = useState<'all' | VoiceCategory>('all');
  const [query, setQuery] = useState('');
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_VOICES.filter((v) => {
      if (section === 'popular' && v.badge !== 'popular') return false;
      if (section === 'new' && v.badge !== 'new') return false;
      if (section === 'favorites' && !favoriteVoiceIds.includes(v.id)) return false;
      if (gender !== 'all' && v.gender !== gender) return false;
      if (category !== 'all' && v.category !== category) return false;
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
  }, [section, gender, category, query, favoriteVoiceIds]);

  const handleToggleFav = (id: string) => {
    toggleFavoriteVoice(id);
    if (user) {
      const nextFavs = useVoisaxStore.getState().favoriteVoiceIds;
      void updateUserCloudField(user.uid, { favorites: nextFavs }).catch(() => {});
    }
  };

  const handlePreview = async (voice: VoicePersona) => {
    setPreviewError(null);
    setPreviewingId(voice.id);
    try {
      const sample = isArabicUi ? voice.sampleTextAr : voice.sampleTextEn;
      const res = await generateSingleSpeech({
        text: sample,
        persona: voice,
        language: isArabicUi ? 'ar' : 'en',
        speed: 1,
        pitch: 'natural',
        intensity: 'medium',
        pauseMs: 120,
        normalize: true,
      });
      const audio = new Audio(`data:audio/wav;base64,${res.wavBase64}`);
      await audio.play();
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setPreviewingId(null);
    }
  };

  const handleUseVoice = (voice: VoicePersona) => {
    setStudioVoiceId(voice.id);
    setActiveTab('studio');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            {t('voices.title')} ({ALL_VOICES.length})
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {t('voices.subtitle')}
          </p>
        </div>

        {/* Section Tabs */}
        <div className="inline-flex items-center p-1 rounded-xl bg-stone-200/70 dark:bg-slate-800/80 self-start">
          {(['all', 'popular', 'new', 'favorites'] as const).map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setSection(sec)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                section === sec
                  ? 'bg-white dark:bg-[#151B23] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {sec === 'all'
                ? t('voices.filterAll')
                : sec === 'popular'
                ? t('voices.filterPopular')
                : sec === 'new'
                ? t('voices.filterNew')
                : t('voices.filterFavorites')}
            </button>
          ))}
        </div>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('voices.searchPlaceholder')}
            className="w-full rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#151B23] ps-10 pe-4 py-2.5 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-stone-200/70 dark:bg-slate-800/80">
          {(['all', 'female', 'male'] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGender(g)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
                gender === g
                  ? 'bg-white dark:bg-[#151B23] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300'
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
          className="rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#151B23] px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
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
      </div>

      {previewError && (
        <p className="text-xs text-rose-600 dark:text-rose-400">{previewError}</p>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 dark:border-slate-700 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          {section === 'favorites' ? t('voices.emptyFavorites') : t('voices.searchPlaceholder')}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((voice) => {
            const isFav = favoriteVoiceIds.includes(voice.id);
            const isSelected = studioVoiceId === voice.id;
            const name = isArabicUi ? voice.nameAr : voice.nameEn;
            const mood = isArabicUi ? voice.moodAr : voice.moodEn;
            const bio = isArabicUi ? voice.bioAr : voice.bioEn;
            const catLabel = t(
              `voices.cat${voice.category.charAt(0).toUpperCase()}${voice.category.slice(1)}`
            );

            return (
              <div
                key={voice.id}
                className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#151B23] p-5 flex flex-col justify-between gap-4 transition-transform duration-150 hover:-translate-y-0.5"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <PersonaAvatar persona={voice} size="lg" />
                      <div className="min-w-0">
                        <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 truncate">
                          {name}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          <span>{mood}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{catLabel}</span>
                          {voice.tier === 'pro' && (
                            <>
                              <span className="mx-1.5" aria-hidden="true">·</span>
                              <span className="font-semibold text-amber-600 dark:text-amber-400">
                                {plan === 'pro' ? 'Pro ✓' : 'Pro'}
                              </span>
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleFav(voice.id)}
                      aria-label={`Favorite ${name}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-[#E86A53]"
                    >
                      <Heart
                        className={`w-4 h-4 ${isFav ? 'fill-[#E86A53] text-[#E86A53]' : ''}`}
                      />
                    </button>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 whitespace-pre-line">
                    {bio}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-stone-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => handlePreview(voice)}
                    disabled={previewingId === voice.id}
                    className="min-h-[40px] px-3.5 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Play
                      className={`w-3.5 h-3.5 ${
                        previewingId === voice.id ? 'animate-pulse text-[#E86A53]' : ''
                      }`}
                    />
                    <span>{t('voices.preview')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleUseVoice(voice)}
                    className={`flex-1 min-h-[40px] px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[var(--voisax-accent)] text-white hover:opacity-95'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5" />}
                    <span>{t('voices.useVoice')}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
