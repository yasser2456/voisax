import React, { useState } from 'react';
import { AudioLines, Globe2, UserCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { applyDocumentLanguage } from '../i18n';
import { SUPPORTED_LANGUAGES } from '../locales/languages';
import { signInWithGoogle } from '../services/firebase';
import { useVoisaxStore } from '../store/useVoisaxStore';
import type { SupportedLanguageCode } from '../types/voisax';

export const OnboardingModal: React.FC = () => {
  const { t, i18n } = useTranslation();
  const onboardingCompleted = useVoisaxStore((s) => s.onboardingCompleted);
  const completeOnboarding = useVoisaxStore((s) => s.completeOnboarding);
  const continueAsGuest = useVoisaxStore((s) => s.continueAsGuest);
  const updateSettings = useVoisaxStore((s) => s.updateSettings);
  const currentLang = useVoisaxStore((s) => s.settings.uiLanguage);

  const [step, setStep] = useState(0);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const urlParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  if (onboardingCompleted || urlParams?.get('autostart') === '1') {
    return null;
  }

  const handleLanguagePick = (code: SupportedLanguageCode) => {
    i18n.changeLanguage(code);
    applyDocumentLanguage(code);
    updateSettings({ uiLanguage: code });
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithGoogle();
      completeOnboarding();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : t('errors.generic'));
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Onboarding"
    >
      <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#151B23] border border-stone-200 dark:border-slate-800 p-7 shadow-2xl space-y-6">
        <div className="flex items-center justify-between">
          <span className="text-base font-bold text-[#0F4C5C] dark:text-teal-300">
            Voisax
          </span>
          <button
            type="button"
            onClick={continueAsGuest}
            className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white px-2 py-1"
          >
            {t('onboarding.skip')}
          </button>
        </div>

        {/* Step progress bars */}
        <div className="grid grid-cols-3 gap-2">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full transition-colors ${
                idx <= step ? 'bg-[#0F4C5C] dark:bg-teal-400' : 'bg-stone-200 dark:bg-slate-800'
              }`}
            />
          ))}
        </div>

        {step === 0 && (
          <div className="space-y-4 py-2">
            <div className="w-12 h-12 rounded-2xl bg-[#0F4C5C]/10 dark:bg-teal-950/60 text-[#0F4C5C] dark:text-teal-300 flex items-center justify-center">
              <AudioLines className="w-6 h-6" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 headline-balance">
              {t('onboarding.step1Title')}
            </h2>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {t('onboarding.step1Desc')}
            </p>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4 py-2">
            <div className="w-12 h-12 rounded-2xl bg-[#E86A53]/10 text-[#E86A53] flex items-center justify-center">
              <Globe2 className="w-6 h-6" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 headline-balance">
              {t('onboarding.step2Title')}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {t('onboarding.step2Desc')}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto pe-1">
              {SUPPORTED_LANGUAGES.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => handleLanguagePick(lang.code)}
                  className={`px-3 py-2.5 rounded-xl border text-start text-xs font-semibold transition-colors ${
                    currentLang === lang.code
                      ? 'border-[var(--voisax-accent)] bg-[var(--voisax-accent)] text-white'
                      : 'border-stone-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-stone-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="truncate">{lang.nativeName}</div>
                  <div className="text-[11px] opacity-75 truncate">{lang.englishName}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4 py-2">
            <div className="w-12 h-12 rounded-2xl bg-[#0F4C5C]/10 dark:bg-teal-950/60 text-[#0F4C5C] dark:text-teal-300 flex items-center justify-center">
              <UserCheck className="w-6 h-6" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 headline-balance">
              {t('onboarding.step3Title')}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {t('onboarding.step3Desc')}
            </p>
            {authError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{authError}</p>
            )}
            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={authLoading}
                className="w-full min-h-[46px] rounded-xl bg-[var(--voisax-accent)] text-white text-sm font-semibold hover:opacity-95 transition-opacity disabled:opacity-50"
              >
                {authLoading ? '...' : t('app.signInGoogle')}
              </button>
              <button
                type="button"
                onClick={continueAsGuest}
                className="w-full min-h-[44px] rounded-xl border border-stone-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold hover:bg-stone-50 dark:hover:bg-slate-800"
              >
                {t('app.guest')}
              </button>
            </div>
          </div>
        )}

        {step < 2 && (
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="min-h-[44px] px-6 rounded-xl bg-[var(--voisax-accent)] text-white text-sm font-semibold hover:opacity-95 transition-opacity"
            >
              {t('onboarding.next')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
