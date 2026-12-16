import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import voicesData from '../data/voices.json';
import type {
  AmbienceMode,
  AppTab,
  BatchQueueItem,
  DuoTurn,
  EmotionIntensity,
  GenerationRecord,
  OutputLanguageSelection,
  PitchTone,
  UserPlan,
  UserProfile,
  UserSettings,
  UserUsage,
  VoicePersona,
} from '../types/voisax';

export const ALL_VOICES: VoicePersona[] = voicesData as VoicePersona[];

export const DEFAULT_SETTINGS: UserSettings = {
  uiLanguage: 'ar',
  defaultOutputLanguage: 'auto',
  theme: 'light',
  accentColor: 'teal',
  fontSizeScale: 1,
  arabicFont: 'Cairo',
  defaultFormat: 'mp3',
  audioQuality: 'high',
  defaultSpeed: 1,
  autoPlayAfterGen: true,
  normalizeVolume: true,
  backgroundPlayback: true,
  defaultVoiceId: 'laila',
  defaultDuoPair: ['karim', 'laila'],
  autoSuggestVoices: true,
  autoDetectLanguage: true,
  autoArabicDiacritics: false,
  autoSplitLongText: true,
  autoDeleteDays: 0,
  notifyGenerationComplete: true,
  notifyNewVoices: true,
  notifyTips: true,
  analyticsOptOut: false,
  passcodeHash: null,
  highContrast: false,
  reduceMotion: false,
  screenReaderHints: true,
  hapticsEnabled: true,
};

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function monthKey() {
  return new Date().toISOString().slice(0, 7);
}

export function createDefaultUsage(): UserUsage {
  return {
    dailyCharsUsed: 0,
    dailyResetDate: todayKey(),
    monthlyCharsUsed: 0,
    monthlyResetMonth: monthKey(),
    totalGenerations: 0,
  };
}

interface VoisaxState {
  activeTab: AppTab;
  onboardingCompleted: boolean;
  isSettingsOpen: boolean;
  isAuthReady: boolean;
  user: UserProfile | null;
  isGuest: boolean;
  plan: UserPlan;
  usage: UserUsage;
  settings: UserSettings;
  favoriteVoiceIds: string[];

  // Studio state
  studioMode: 'single' | 'batch';
  studioText: string;
  studioVoiceId: string;
  studioLanguage: OutputLanguageSelection;
  studioSpeed: number;
  studioPitch: PitchTone;
  studioIntensity: EmotionIntensity;
  studioPauseMs: number;
  activePlayerRecord: GenerationRecord | null;

  // Batch queue state
  batchQueue: BatchQueueItem[];
  batchTransitionMs: number;

  // Duo state
  duoInput: string;
  duoScript: DuoTurn[];
  duoVoiceAId: string;
  duoVoiceBId: string;
  duoGapMs: number;
  duoOverlap: boolean;
  duoAmbience: AmbienceMode;
  duoPlayerRecord: GenerationRecord | null;

  // Library state
  library: GenerationRecord[];
  libraryUnlocked: boolean;

  // Actions
  setActiveTab: (tab: AppTab) => void;
  completeOnboarding: () => void;
  setSettingsOpen: (open: boolean) => void;
  setAuthState: (payload: {
    isAuthReady: boolean;
    user: UserProfile | null;
    isGuest?: boolean;
    plan?: UserPlan;
    usage?: UserUsage;
    settings?: Partial<UserSettings>;
    favorites?: string[];
  }) => void;
  continueAsGuest: () => void;
  updateSettings: (patch: Partial<UserSettings>) => void;
  setPlan: (plan: UserPlan) => void;
  toggleFavoriteVoice: (voiceId: string) => void;
  recordCharsUsage: (chars: number) => void;

  setStudioMode: (mode: 'single' | 'batch') => void;
  setStudioText: (text: string) => void;
  setStudioVoiceId: (id: string) => void;
  setStudioLanguage: (lang: OutputLanguageSelection) => void;
  setStudioControls: (
    patch: Partial<{
      studioSpeed: number;
      studioPitch: PitchTone;
      studioIntensity: EmotionIntensity;
      studioPauseMs: number;
    }>
  ) => void;
  setActivePlayerRecord: (record: GenerationRecord | null) => void;

  // Batch queue actions
  addBatchItem: (item?: Partial<Omit<BatchQueueItem, 'id' | 'status'>>) => void;
  updateBatchItem: (id: string, patch: Partial<BatchQueueItem>) => void;
  removeBatchItem: (id: string) => void;
  moveBatchItem: (id: string, dir: -1 | 1) => void;
  setBatchQueue: (items: BatchQueueItem[]) => void;
  setBatchTransitionMs: (ms: number) => void;

  // Duo actions
  setDuoInput: (input: string) => void;
  setDuoScript: (turns: DuoTurn[]) => void;
  setDuoVoices: (voiceAId: string, voiceBId: string) => void;
  setDuoSettings: (
    patch: Partial<{
      duoGapMs: number;
      duoOverlap: boolean;
      duoAmbience: AmbienceMode;
    }>
  ) => void;
  setDuoPlayerRecord: (record: GenerationRecord | null) => void;

  // Library actions
  setLibrary: (records: GenerationRecord[]) => void;
  addLibraryRecord: (record: GenerationRecord) => void;
  updateLibraryRecord: (id: string, patch: Partial<GenerationRecord>) => void;
  removeLibraryRecords: (ids: string[]) => void;
  setLibraryUnlocked: (unlocked: boolean) => void;
  resetAllLocalData: () => void;
}

export const useVoisaxStore = create<VoisaxState>()(
  persist(
    (set, get) => ({
      activeTab: 'studio',
      onboardingCompleted: false,
      isSettingsOpen: false,
      isAuthReady: false,
      user: null,
      isGuest: true,
      plan: 'free',
      usage: createDefaultUsage(),
      settings: DEFAULT_SETTINGS,
      favoriteVoiceIds: ['laila', 'omar', 'karim'],

      studioMode: 'single',
      studioText: '',
      studioVoiceId: 'laila',
      studioLanguage: 'auto',
      studioSpeed: 1,
      studioPitch: 'natural',
      studioIntensity: 'medium',
      studioPauseMs: 250,
      activePlayerRecord: null,

      batchQueue: [
        {
          id: 'batch_seed_1',
          title: 'المقدمة الترحيبية',
          text: 'أهلاً بكم في نشرة الصباح الصوتية من فويساكس، نبدأ يومنا بأهم العناوين.',
          voiceId: 'amira',
          language: 'ar',
          status: 'pending',
        },
        {
          id: 'batch_seed_2',
          title: 'الفقرة التحليلية',
          text: 'تشهد التقنيات الصوتية تطوراً متسارعاً يجعل السرد الرقمي أكثر دفئاً وواقعية.',
          voiceId: 'omar',
          language: 'ar',
          status: 'pending',
        },
      ],
      batchTransitionMs: 450,

      duoInput: '',
      duoScript: [],
      duoVoiceAId: 'karim',
      duoVoiceBId: 'laila',
      duoGapMs: 320,
      duoOverlap: false,
      duoAmbience: 'none',
      duoPlayerRecord: null,

      library: [],
      libraryUnlocked: true,

      setActiveTab: (activeTab) => set({ activeTab }),
      completeOnboarding: () => set({ onboardingCompleted: true }),
      setSettingsOpen: (isSettingsOpen) => set({ isSettingsOpen }),
      setAuthState: (payload) =>
        set((state) => ({
          isAuthReady: payload.isAuthReady,
          user: payload.user,
          isGuest: payload.isGuest ?? !payload.user,
          plan: payload.plan ?? state.plan,
          usage: payload.usage ?? state.usage,
          settings: payload.settings ? { ...state.settings, ...payload.settings } : state.settings,
          favoriteVoiceIds: payload.favorites ?? state.favoriteVoiceIds,
        })),
      continueAsGuest: () => set({ isGuest: true, onboardingCompleted: true }),
      updateSettings: (patch) =>
        set((state) => ({
          settings: { ...state.settings, ...patch },
          libraryUnlocked:
            patch.passcodeHash !== undefined ? !patch.passcodeHash : state.libraryUnlocked,
        })),
      setPlan: (plan) => set({ plan }),
      toggleFavoriteVoice: (voiceId) =>
        set((state) => {
          const exists = state.favoriteVoiceIds.includes(voiceId);
          return {
            favoriteVoiceIds: exists
              ? state.favoriteVoiceIds.filter((id) => id !== voiceId)
              : [...state.favoriteVoiceIds, voiceId],
          };
        }),
      recordCharsUsage: (chars) =>
        set((state) => {
          const today = todayKey();
          const month = monthKey();
          const daily = state.usage.dailyResetDate === today ? state.usage.dailyCharsUsed : 0;
          const monthly =
            state.usage.monthlyResetMonth === month ? state.usage.monthlyCharsUsed : 0;
          return {
            usage: {
              dailyCharsUsed: daily + chars,
              dailyResetDate: today,
              monthlyCharsUsed: monthly + chars,
              monthlyResetMonth: month,
              totalGenerations: state.usage.totalGenerations + 1,
            },
          };
        }),

      setStudioMode: (studioMode) => set({ studioMode }),
      setStudioText: (studioText) => set({ studioText }),
      setStudioVoiceId: (studioVoiceId) => set({ studioVoiceId }),
      setStudioLanguage: (studioLanguage) => set({ studioLanguage }),
      setStudioControls: (patch) => set((state) => ({ ...state, ...patch })),
      setActivePlayerRecord: (activePlayerRecord) => set({ activePlayerRecord }),

      addBatchItem: (item) =>
        set((state) => ({
          batchQueue: [
            ...state.batchQueue,
            {
              id: `batch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              title: item?.title || `مقطع ${state.batchQueue.length + 1}`,
              text: item?.text || '',
              voiceId: item?.voiceId || state.studioVoiceId,
              language: item?.language || state.studioLanguage,
              status: 'pending',
            },
          ],
        })),
      updateBatchItem: (id, patch) =>
        set((state) => ({
          batchQueue: state.batchQueue.map((b) => (b.id === id ? { ...b, ...patch } : b)),
        })),
      removeBatchItem: (id) =>
        set((state) => ({
          batchQueue: state.batchQueue.filter((b) => b.id !== id),
        })),
      moveBatchItem: (id, dir) =>
        set((state) => {
          const idx = state.batchQueue.findIndex((b) => b.id === id);
          if (idx < 0) return state;
          const target = idx + dir;
          if (target < 0 || target >= state.batchQueue.length) return state;
          const next = [...state.batchQueue];
          const [moved] = next.splice(idx, 1);
          next.splice(target, 0, moved);
          return { batchQueue: next };
        }),
      setBatchQueue: (batchQueue) => set({ batchQueue }),
      setBatchTransitionMs: (batchTransitionMs) => set({ batchTransitionMs }),

      setDuoInput: (duoInput) => set({ duoInput }),
      setDuoScript: (duoScript) => set({ duoScript }),
      setDuoVoices: (duoVoiceAId, duoVoiceBId) => set({ duoVoiceAId, duoVoiceBId }),
      setDuoSettings: (patch) => set((state) => ({ ...state, ...patch })),
      setDuoPlayerRecord: (duoPlayerRecord) => set({ duoPlayerRecord }),

      setLibrary: (library) => set({ library }),
      addLibraryRecord: (record) =>
        set((state) => ({
          library: [record, ...state.library.filter((r) => r.id !== record.id)],
        })),
      updateLibraryRecord: (id, patch) =>
        set((state) => ({
          library: state.library.map((r) => (r.id === id ? { ...r, ...patch } : r)),
        })),
      removeLibraryRecords: (ids) =>
        set((state) => ({
          library: state.library.filter((r) => !ids.includes(r.id)),
        })),
      setLibraryUnlocked: (libraryUnlocked) => set({ libraryUnlocked }),
      resetAllLocalData: () => {
        const currentSettings = get().settings;
        set({
          user: null,
          isGuest: true,
          plan: 'free',
          usage: createDefaultUsage(),
          settings: { ...DEFAULT_SETTINGS, uiLanguage: currentSettings.uiLanguage },
          favoriteVoiceIds: [],
          studioText: '',
          duoInput: '',
          duoScript: [],
          library: [],
          activePlayerRecord: null,
          duoPlayerRecord: null,
        });
      },
    }),
    {
      name: 'voisax_store_v1',
      partialize: (state) => ({
        onboardingCompleted: state.onboardingCompleted,
        plan: state.plan,
        usage: state.usage,
        settings: state.settings,
        favoriteVoiceIds: state.favoriteVoiceIds,
        studioMode: state.studioMode,
        studioText: state.studioText,
        studioVoiceId: state.studioVoiceId,
        studioLanguage: state.studioLanguage,
        studioSpeed: state.studioSpeed,
        studioPitch: state.studioPitch,
        studioIntensity: state.studioIntensity,
        studioPauseMs: state.studioPauseMs,
        batchQueue: state.batchQueue,
        batchTransitionMs: state.batchTransitionMs,
        duoInput: state.duoInput,
        duoScript: state.duoScript,
        duoVoiceAId: state.duoVoiceAId,
        duoVoiceBId: state.duoVoiceBId,
        duoGapMs: state.duoGapMs,
        duoOverlap: state.duoOverlap,
        duoAmbience: state.duoAmbience,
        library: state.library.map((item) => ({
          ...item,
          audioBase64: undefined, // Stored in IndexedDB, never bloat localStorage!
        })),
      }),
    }
  )
);
