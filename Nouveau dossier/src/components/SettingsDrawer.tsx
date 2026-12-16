import React, { useEffect, useState } from 'react';
import {
  Crown,
  Download,
  LogOut,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { applyDocumentLanguage } from '../i18n';
import { SUPPORTED_LANGUAGES } from '../locales/languages';
import {
  deleteAllUserAccountData,
  signInWithGoogle,
  signOutUser,
  updateUserCloudField,
} from '../services/firebase';
import {
  clearAllCachedAudio,
  estimateCacheBytes,
} from '../services/offlineCache';
import { ALL_VOICES, useVoisaxStore } from '../store/useVoisaxStore';
import type {
  AccentTheme,
  ArabicFontFamily,
  AudioFormat,
  AudioQuality,
  OutputLanguageSelection,
  SupportedLanguageCode,
  ThemeMode,
  UserSettings,
} from '../types/voisax';
import { calculateQuotaStatus } from '../utils/textLogic';

export const SettingsDrawer: React.FC = () => {
  const { t, i18n } = useTranslation();
  const isArabicUi = i18n.language === 'ar';

  const isOpen = useVoisaxStore((s) => s.isSettingsOpen);
  const setOpen = useVoisaxStore((s) => s.setSettingsOpen);
  const user = useVoisaxStore((s) => s.user);
  const plan = useVoisaxStore((s) => s.plan);
  const setPlan = useVoisaxStore((s) => s.setPlan);
  const usage = useVoisaxStore((s) => s.usage);
  const settings = useVoisaxStore((s) => s.settings);
  const updateSettings = useVoisaxStore((s) => s.updateSettings);
  const library = useVoisaxStore((s) => s.library);
  const resetAllLocalData = useVoisaxStore((s) => s.resetAllLocalData);

  const [cacheBytes, setCacheBytes] = useState(0);
  const [passcodeDraft, setPasscodeDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [authMsg, setAuthMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      void estimateCacheBytes().then(setCacheBytes);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const quota = calculateQuotaStatus(plan, usage.dailyCharsUsed, usage.monthlyCharsUsed);

  const patchSetting = <K extends keyof UserSettings>(key: K, value: UserSettings[K]) => {
    updateSettings({ [key]: value } as Partial<UserSettings>);
    if (key === 'uiLanguage') {
      const code = value as SupportedLanguageCode;
      void i18n.changeLanguage(code);
      applyDocumentLanguage(code);
    }
    if (user) {
      const nextSettings = useVoisaxStore.getState().settings;
      void updateUserCloudField(user.uid, { settings: nextSettings }).catch(() => {});
    }
  };

  const handleTogglePlan = () => {
    const next = plan === 'pro' ? 'free' : 'pro';
    setPlan(next);
    if (user) {
      void updateUserCloudField(user.uid, { plan: next }).catch(() => {});
    }
  };

  const handleSignIn = async () => {
    setAuthMsg(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthMsg(err instanceof Error ? err.message : t('errors.generic'));
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
  };

  const handleClearCache = async () => {
    await clearAllCachedAudio();
    setCacheBytes(0);
  };

  const handleExportData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      profile: user,
      plan,
      usage,
      settings,
      library: library.map((item) => ({ ...item, audioBase64: undefined })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voisax-export-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteAccount = async () => {
    if (user) {
      try {
        await deleteAllUserAccountData(user.uid);
      } catch (err) {
        setAuthMsg(err instanceof Error ? err.message : t('errors.generic'));
        return;
      }
    }
    await clearAllCachedAudio();
    resetAllLocalData();
    setConfirmDelete(false);
    setOpen(false);
  };

  const cacheMb = (cacheBytes / (1024 * 1024)).toFixed(2);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={t('settings.title')}
    >
      <div className="w-full max-w-xl h-full bg-white dark:bg-[#151B23] border-s border-stone-200 dark:border-slate-800 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="p-5 border-b border-stone-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            {t('settings.title')}
          </h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={t('app.close')}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-stone-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-7">
          {/* Account Card */}
          <section className="rounded-2xl border border-stone-200 dark:border-slate-800 p-4 space-y-4">
            <div className="flex flex-wrap sm:flex-nowrap items-start sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                {user?.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-2xl object-cover shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-2xl bg-[var(--voisax-accent)]/10 text-[var(--voisax-accent)] dark:text-teal-300 flex items-center justify-center shrink-0">
                    <UserIcon className="w-6 h-6" />
                  </div>
                )}
                <div className="min-w-0">
                  <div className="font-bold text-sm text-slate-900 dark:text-slate-100">
                    {user ? user.displayName : t('app.guest')}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {user ? user.email : t('errors.guestLimit')}
                  </div>
                </div>
              </div>

              {user ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{t('app.signOut')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="px-3.5 py-2 rounded-xl bg-[var(--voisax-accent)] text-white text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  {t('app.signInGoogle')}
                </button>
              )}
            </div>

            {authMsg && <p className="text-xs text-rose-600">{authMsg}</p>}

            {/* Quota & Pro Plan Paywall Stub */}
            <div className="pt-3 border-t border-stone-100 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {t('settings.dailyUsage')}
                </span>
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {quota.dailyUsed} / {quota.dailyLimit}
                </span>
              </div>
              <div className="h-2 rounded-full bg-stone-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-[var(--voisax-accent)] transition-all"
                  style={{ width: `${quota.percentUsed}%` }}
                />
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{t('settings.monthlyUsage')}</span>
                <span className="font-mono tabular-nums">
                  {quota.monthlyUsed} / {quota.monthlyLimit}
                </span>
              </div>

              <button
                type="button"
                onClick={handleTogglePlan}
                className={`w-full min-h-[40px] rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
                  plan === 'pro'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-900'
                    : 'bg-[#E86A53] text-white hover:opacity-95'
                }`}
              >
                <Crown className="w-4 h-4" />
                <span>
                  {plan === 'pro' ? t('settings.proActive') : t('settings.upgradePro')}
                </span>
              </button>
            </div>
          </section>

          {/* 1. Language */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {t('settings.secLanguage')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="set-ui-lang" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {t('settings.uiLanguage')}
                </label>
                <select
                  id="set-ui-lang"
                  value={settings.uiLanguage}
                  onChange={(e) =>
                    patchSetting('uiLanguage', e.target.value as SupportedLanguageCode)
                  }
                  className="w-full rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.nativeName} ({l.englishName})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="set-out-lang" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {t('settings.defaultOutputLang')}
                </label>
                <select
                  id="set-out-lang"
                  value={settings.defaultOutputLanguage}
                  onChange={(e) =>
                    patchSetting(
                      'defaultOutputLanguage',
                      e.target.value as OutputLanguageSelection
                    )
                  }
                  className="w-full rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100"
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
          </section>

          {/* 2. Appearance */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {t('settings.secAppearance')}
            </h3>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-stone-100 dark:bg-slate-900">
              {(['light', 'dark', 'system'] as ThemeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => patchSetting('theme', mode)}
                  className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                    settings.theme === mode
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {mode === 'light'
                    ? t('settings.themeLight')
                    : mode === 'dark'
                    ? t('settings.themeDark')
                    : t('settings.themeSystem')}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {t('settings.accentColor')}
                </span>
                <div className="flex items-center gap-2">
                  {(
                    [
                      { id: 'teal', dot: '#0F4C5C', label: t('settings.accentTeal') },
                      { id: 'indigo', dot: '#4F46E5', label: t('settings.accentIndigo') },
                      { id: 'coral', dot: '#E86A53', label: t('settings.accentCoral') },
                    ] as { id: AccentTheme; dot: string; label: string }[]
                  ).map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => patchSetting('accentColor', acc.id)}
                      aria-label={`Accent ${acc.id}`}
                      className={`flex-1 py-2 px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 ${
                        settings.accentColor === acc.id
                          ? 'border-[var(--voisax-accent)] ring-2 ring-[var(--voisax-accent)]/30 text-slate-900 dark:text-white'
                          : 'border-stone-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: acc.dot }}
                      />
                      <span>{acc.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="set-ar-font" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {t('settings.arabicFont')}
                </label>
                <select
                  id="set-ar-font"
                  value={settings.arabicFont}
                  onChange={(e) =>
                    patchSetting('arabicFont', e.target.value as ArabicFontFamily)
                  }
                  className="w-full rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100"
                >
                  <option value="Cairo">Cairo</option>
                  <option value="Tajawal">Tajawal</option>
                  <option value="IBM Plex Arabic">IBM Plex Arabic</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <label htmlFor="set-font-scale" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {t('settings.fontSize')}
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="set-font-scale"
                  type="range"
                  min={0.9}
                  max={1.2}
                  step={0.05}
                  value={settings.fontSizeScale}
                  onChange={(e) => patchSetting('fontSizeScale', Number(e.target.value))}
                  className="accent-[var(--voisax-accent)]"
                />
                <span className="text-xs font-mono tabular-nums w-10 text-end">
                  {Math.round(settings.fontSizeScale * 100)}%
                </span>
              </div>
            </div>
          </section>

          {/* 3. Audio */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {t('settings.secAudio')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="set-export-fmt" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {t('settings.defaultFormat')}
                </label>
                <select
                  id="set-export-fmt"
                  value={settings.defaultFormat}
                  onChange={(e) => patchSetting('defaultFormat', e.target.value as AudioFormat)}
                  className="w-full rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100"
                >
                  <option value="mp3">MP3</option>
                  <option value="wav">WAV</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="set-audio-qual" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {t('settings.audioQuality')}
                </label>
                <select
                  id="set-audio-qual"
                  value={settings.audioQuality}
                  onChange={(e) => patchSetting('audioQuality', e.target.value as AudioQuality)}
                  className="w-full rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100"
                >
                  <option value="standard">{t('settings.qualityStandard')}</option>
                  <option value="high">{t('settings.qualityHigh')}</option>
                </select>
              </div>
            </div>
            {(
              [
                ['autoPlayAfterGen', t('settings.autoPlay')],
                ['normalizeVolume', t('settings.normalize')],
                ['backgroundPlayback', t('settings.backgroundPlay')],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={settings[k]}
                  onChange={(e) => patchSetting(k, e.target.checked)}
                  className="w-4 h-4 accent-[var(--voisax-accent)]"
                />
              </label>
            ))}
          </section>

          {/* 4. Voice Defaults & 5. Text */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {t('settings.secVoiceDefaults')} & {t('settings.secText')}
            </h3>
            <div className="space-y-1">
              <label htmlFor="set-def-voice" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {t('settings.defaultVoice')}
              </label>
              <select
                id="set-def-voice"
                value={settings.defaultVoiceId}
                onChange={(e) => patchSetting('defaultVoiceId', e.target.value)}
                className="w-full rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
              >
                {ALL_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {isArabicUi ? v.nameAr : v.nameEn} ({v.baseVoice})
                  </option>
                ))}
              </select>
            </div>
            {(
              [
                ['autoSuggestVoices', t('settings.autoSuggest')],
                ['autoDetectLanguage', t('settings.autoDetect')],
                ['autoArabicDiacritics', t('settings.autoTashkeel')],
                ['autoSplitLongText', t('settings.autoSplit')],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={settings[k]}
                  onChange={(e) => patchSetting(k, e.target.checked)}
                  className="w-4 h-4 accent-[var(--voisax-accent)]"
                />
              </label>
            ))}
          </section>

          {/* 6. Storage & Cache */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {t('settings.secStorage')}
            </h3>
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {t('settings.cacheSize')}
              </span>
              <span className="font-mono tabular-nums text-slate-500">{cacheMb} MB</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClearCache}
                className="px-3.5 py-2 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800"
              >
                {t('settings.clearCache')}
              </button>
              <select
                value={settings.autoDeleteDays}
                onChange={(e) => patchSetting('autoDeleteDays', Number(e.target.value))}
                aria-label={t('settings.autoDeleteDays')}
                className="flex-1 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
              >
                <option value={0}>{t('settings.autoDeleteDays')}: {t('settings.never')}</option>
                <option value={7}>7</option>
                <option value={30}>30</option>
                <option value={90}>90</option>
              </select>
            </div>
          </section>

          {/* 7. Notifications & 9. Accessibility */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {t('settings.secNotifications')} & {t('settings.secAccessibility')}
            </h3>
            {(
              [
                ['notifyGenerationComplete', t('settings.notifyGen')],
                ['notifyNewVoices', t('settings.notifyVoices')],
                ['notifyTips', t('settings.notifyTips')],
                ['highContrast', t('settings.highContrast')],
                ['reduceMotion', t('settings.reduceMotion')],
                ['screenReaderHints', t('settings.screenReader')],
                ['hapticsEnabled', t('settings.haptics')],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={settings[k]}
                  onChange={(e) => patchSetting(k, e.target.checked)}
                  className="w-4 h-4 accent-[var(--voisax-accent)]"
                />
              </label>
            ))}
          </section>

          {/* 8. Privacy & Security */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              {t('settings.secPrivacy')}
            </h3>
            <label className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
              <span>{t('settings.analyticsOptOut')}</span>
              <input
                type="checkbox"
                checked={settings.analyticsOptOut}
                onChange={(e) => patchSetting('analyticsOptOut', e.target.checked)}
                className="w-4 h-4 accent-[var(--voisax-accent)]"
              />
            </label>

            <div className="flex items-center gap-2">
              <input
                type="password"
                value={passcodeDraft}
                onChange={(e) => setPasscodeDraft(e.target.value)}
                placeholder={t('settings.passcodeLock')}
                className="flex-1 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  patchSetting('passcodeHash', passcodeDraft ? btoa(passcodeDraft) : null);
                  setPasscodeDraft('');
                }}
                className="px-3 py-2 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold"
              >
                {settings.passcodeHash ? t('app.delete') : t('app.save')}
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportData}
                className="px-3.5 py-2 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t('settings.exportData')}</span>
              </button>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900 text-xs font-semibold text-rose-600 flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t('settings.deleteAccount')}</span>
                </button>
              ) : (
                <div className="w-full rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-900 p-3 space-y-2">
                  <p className="text-xs text-rose-700 dark:text-rose-200">
                    {t('settings.deleteConfirm')}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDeleteAccount}
                      className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                    >
                      {t('app.delete')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-semibold"
                    >
                      {t('app.cancel')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* 10. Help & About */}
          <section className="space-y-2 pt-3 border-t border-stone-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            <h3 className="font-bold text-slate-800 dark:text-slate-200">
              {t('settings.secAbout')}
            </h3>
            <p className="leading-relaxed">{t('settings.faqBody')}</p>
            <p>{t('settings.privacyPolicy')}</p>
            <p>{t('settings.terms')}</p>
            <p className="font-mono">{t('settings.version')}</p>
          </section>
        </div>
      </div>
    </div>
  );
};
