import { useEffect, useState } from 'react';
import {
  AudioLines,
  Download,
  Library,
  Mic,
  User as UserIcon,
  Users,
  WifiOff,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OnboardingModal } from './components/OnboardingModal';
import { SettingsDrawer } from './components/SettingsDrawer';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { applyDocumentLanguage } from './i18n';
import { DuoPage } from './pages/DuoPage';
import { LibraryPage } from './pages/LibraryPage';
import { StudioPage } from './pages/StudioPage';
import { VoicesPage } from './pages/VoicesPage';
import {
  ensureUserDocument,
  fetchUserGenerations,
  loadDraftFromCloud,
  saveDraftToCloud,
  subscribeAuth,
} from './services/firebase';
import {
  createDefaultUsage,
  DEFAULT_SETTINGS,
  useVoisaxStore,
} from './store/useVoisaxStore';
import type { AppTab } from './types/voisax';

function VoisaxShell() {
  const { t, i18n } = useTranslation();
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);

  const activeTab = useVoisaxStore((s) => s.activeTab);
  const setActiveTab = useVoisaxStore((s) => s.setActiveTab);
  const setSettingsOpen = useVoisaxStore((s) => s.setSettingsOpen);
  const settings = useVoisaxStore((s) => s.settings);
  const user = useVoisaxStore((s) => s.user);
  const setAuthState = useVoisaxStore((s) => s.setAuthState);
  const setLibrary = useVoisaxStore((s) => s.setLibrary);
  const studioText = useVoisaxStore((s) => s.studioText);
  const duoInput = useVoisaxStore((s) => s.duoInput);
  const setStudioText = useVoisaxStore((s) => s.setStudioText);
  const setDuoInput = useVoisaxStore((s) => s.setDuoInput);

  // Sync i18n & RTL direction + theme + font preferences
  useEffect(() => {
    if (i18n.language !== settings.uiLanguage) {
      void i18n.changeLanguage(settings.uiLanguage);
    }
    applyDocumentLanguage(settings.uiLanguage);

    const root = document.documentElement;
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark =
      settings.theme === 'dark' || (settings.theme === 'system' && prefersDark);
    root.classList.toggle('dark', isDark);
    root.setAttribute('data-accent', settings.accentColor);
    root.classList.toggle('high-contrast', settings.highContrast);
    root.classList.toggle('reduce-motion', settings.reduceMotion);
    root.style.fontSize = `${Math.round(settings.fontSizeScale * 16)}px`;
    root.style.setProperty(
      '--font-arabic',
      `"${settings.arabicFont}", "Cairo", "Tajawal", sans-serif`
    );
  }, [settings, i18n]);

  // Firebase Auth & Cloud Sync Subscription
  useEffect(() => {
    const unsubscribe = subscribeAuth(async (fbUser) => {
      if (!fbUser) {
        setAuthState({ isAuthReady: true, user: null, isGuest: true });
        return;
      }

      try {
        const cloudDoc = await ensureUserDocument(
          fbUser,
          DEFAULT_SETTINGS,
          createDefaultUsage()
        );
        setAuthState({
          isAuthReady: true,
          user: cloudDoc.profile,
          isGuest: false,
          plan: cloudDoc.profile.plan,
          usage: cloudDoc.usage,
          settings: cloudDoc.settings,
          favorites: cloudDoc.favorites,
        });

        const [generations, draft] = await Promise.all([
          fetchUserGenerations(fbUser.uid).catch(() => []),
          loadDraftFromCloud(fbUser.uid).catch(() => null),
        ]);

        if (generations.length > 0) {
          setLibrary(generations);
        }
        if (draft) {
          if (!useVoisaxStore.getState().studioText && draft.studioText) {
            setStudioText(draft.studioText);
          }
          if (!useVoisaxStore.getState().duoInput && draft.duoInput) {
            setDuoInput(draft.duoInput);
          }
        }
      } catch {
        setAuthState({
          isAuthReady: true,
          user: {
            uid: fbUser.uid,
            displayName: fbUser.displayName || 'User',
            email: fbUser.email || '',
            photoURL: fbUser.photoURL || '',
            plan: 'free',
            createdAt: Date.now(),
          },
          isGuest: false,
        });
      }
    });

    return unsubscribe;
  }, [setAuthState, setLibrary, setStudioText, setDuoInput]);

  // Debounced autosave of Studio & Duo drafts (quota-safe 2.5s debounce)
  useEffect(() => {
    if (!user) return;
    if (!studioText && !duoInput) return;
    const timer = setTimeout(() => {
      void saveDraftToCloud(user.uid, studioText, duoInput).catch(() => {});
    }, 2500);
    return () => clearTimeout(timer);
  }, [user, studioText, duoInput]);

  const navItems: Array<{ id: AppTab; label: string; icon: typeof Mic }> = [
    { id: 'studio', label: t('nav.studio'), icon: Mic },
    { id: 'duo', label: t('nav.duo'), icon: Users },
    { id: 'voices', label: t('nav.voices'), icon: AudioLines },
    { id: 'library', label: t('nav.library'), icon: Library },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] dark:bg-[#0D1117] text-[#17191C] dark:text-[#F0F4F8]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-stone-200 dark:border-slate-800 bg-[#FAF8F5]/90 dark:bg-[#0D1117]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('studio');
            }}
            className="text-lg font-bold tracking-tight text-[var(--voisax-accent)] dark:text-teal-300 whitespace-nowrap shrink-0"
          >
            Voisax
          </a>

          {/* Zone 2: Desktop Single-Line Navigation Links */}
          <nav
            aria-label="Main navigation"
            className="hidden md:flex items-center gap-6 text-sm font-semibold"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    active
                      ? 'border-[var(--voisax-accent)] text-slate-900 dark:text-white'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary Action / Profile Avatar */}
          <div className="flex items-center gap-2 shrink-0">
            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={() => void install()}
                className="px-3 py-1.5 rounded-xl bg-[var(--voisax-accent)] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t('app.installApp')}</span>
              </button>
            )}

            {!isInstalled && !isInstallable && isIOS && (
              <button
                type="button"
                onClick={() => setShowIosGuide(true)}
                className="px-3 py-1.5 rounded-xl border border-stone-200 dark:border-slate-700 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                {t('app.installApp')}
              </button>
            )}

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label={t('nav.settings')}
              className="min-h-[40px] min-w-[40px] rounded-xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-[#151B23] flex items-center justify-center overflow-hidden hover:border-[var(--voisax-accent)] transition-colors"
            >
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <UserIcon className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Offline Banner */}
      {!isOnline && (
        <div
          role="status"
          className="bg-amber-500 text-white text-xs font-semibold px-4 py-2 flex items-center justify-center gap-2"
        >
          <WifiOff className="w-4 h-4" />
          <span>{t('app.offlineBanner')}</span>
        </div>
      )}

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 pb-24 md:pb-10">
        {activeTab === 'studio' && <StudioPage />}
        {activeTab === 'duo' && <DuoPage />}
        {activeTab === 'voices' && <VoicesPage />}
        {activeTab === 'library' && <LibraryPage />}
      </main>

      {/* Mobile Bottom 4-Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-stone-200 dark:border-slate-800 bg-white/95 dark:bg-[#151B23]/95 backdrop-blur-md"
      >
        <div className="grid grid-cols-4 h-16">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] text-[11px] font-semibold transition-colors ${
                  active
                    ? 'text-[var(--voisax-accent)] dark:text-teal-300'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-[72px]">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* iOS Install Guide Modal */}
      {showIosGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-sm w-full rounded-2xl bg-white dark:bg-[#151B23] p-6 space-y-4">
            <h3 className="text-base font-bold">{t('app.installIosTitle')}</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {t('app.installIosDesc')}
            </p>
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-[var(--voisax-accent)] text-white text-sm font-semibold"
            >
              {t('app.close')}
            </button>
          </div>
        </div>
      )}

      <OnboardingModal />
      <SettingsDrawer />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <VoisaxShell />
    </ErrorBoundary>
  );
}
