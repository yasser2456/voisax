export type SupportedLanguageCode =
  | 'ar'
  | 'en'
  | 'fr'
  | 'es'
  | 'de'
  | 'tr'
  | 'hi'
  | 'ur'
  | 'fa'
  | 'id'
  | 'pt'
  | 'ru'
  | 'zh'
  | 'ja'
  | 'ko'
  | 'it';

export type OutputLanguageSelection = 'auto' | SupportedLanguageCode;

export type VoiceGender = 'female' | 'male';

export type VoiceCategory =
  | 'calm'
  | 'intense'
  | 'comedic'
  | 'energetic'
  | 'professional'
  | 'dramatic'
  | 'young';

export type EmotionIntensity = 'low' | 'medium' | 'high';
export type PitchTone = 'deep' | 'natural' | 'bright';
export type AmbienceMode = 'none' | 'cafe' | 'street' | 'room';
export type AudioFormat = 'mp3' | 'wav';
export type AudioQuality = 'standard' | 'high';
export type ThemeMode = 'light' | 'dark' | 'system';
export type AccentTheme = 'indigo' | 'teal' | 'coral';
export type ArabicFontFamily = 'Cairo' | 'Tajawal' | 'IBM Plex Arabic';
export type UserPlan = 'free' | 'pro';
export type AppTab = 'studio' | 'duo' | 'voices' | 'library';

export interface VoicePersona {
  id: string;
  nameAr: string;
  nameEn: string;
  gender: VoiceGender;
  category: VoiceCategory;
  moodAr: string;
  moodEn: string;
  bioAr: string;
  bioEn: string;
  baseVoice: string;
  styleDirective: string;
  sampleTextAr: string;
  sampleTextEn: string;
  languages: SupportedLanguageCode[];
  badge: 'popular' | 'new' | null;
  tier: UserPlan;
  palette: [string, string, string];
}

export interface DuoTurn {
  id: string;
  speaker: 'A' | 'B';
  name: string;
  text: string;
  emotion: string;
  language?: OutputLanguageSelection;
}

export interface BatchQueueItem {
  id: string;
  title: string;
  text: string;
  voiceId: string;
  language: OutputLanguageSelection;
  status: 'pending' | 'generating' | 'done' | 'error';
  errorMessage?: string;
}

export interface GenerationParams {
  speed: number;
  pitch: PitchTone;
  intensity: EmotionIntensity;
  pauseMs: number;
  ambience?: AmbienceMode;
  overlapFeel?: boolean;
  normalize?: boolean;
}

export interface GenerationRecord {
  id: string;
  uid: string;
  title: string;
  type: 'single' | 'duo' | 'batch';
  text: string;
  script?: DuoTurn[];
  voiceIds: string[];
  voiceNames: string[];
  language: string;
  params: GenerationParams;
  durationSec: number;
  format: AudioFormat;
  audioBase64?: string; // Cached locally in IndexedDB; optional small preview in cloud
  hasLocalAudio?: boolean;
  waveform: number[];
  createdAt: number;
  favorite: boolean;
}

export interface UserSettings {
  uiLanguage: SupportedLanguageCode;
  defaultOutputLanguage: OutputLanguageSelection;
  theme: ThemeMode;
  accentColor: AccentTheme;
  fontSizeScale: number; // 0.9 to 1.2
  arabicFont: ArabicFontFamily;
  defaultFormat: AudioFormat;
  audioQuality: AudioQuality;
  defaultSpeed: number;
  autoPlayAfterGen: boolean;
  normalizeVolume: boolean;
  backgroundPlayback: boolean;
  defaultVoiceId: string;
  defaultDuoPair: [string, string];
  autoSuggestVoices: boolean;
  autoDetectLanguage: boolean;
  autoArabicDiacritics: boolean;
  autoSplitLongText: boolean;
  autoDeleteDays: number; // 0 = never
  notifyGenerationComplete: boolean;
  notifyNewVoices: boolean;
  notifyTips: boolean;
  analyticsOptOut: boolean;
  passcodeHash: string | null;
  highContrast: boolean;
  reduceMotion: boolean;
  screenReaderHints: boolean;
  hapticsEnabled: boolean;
}

export interface UserUsage {
  dailyCharsUsed: number;
  dailyResetDate: string; // YYYY-MM-DD
  monthlyCharsUsed: number;
  monthlyResetMonth: string; // YYYY-MM
  totalGenerations: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  plan: UserPlan;
  createdAt: number;
}

export interface DraftData {
  studioText: string;
  duoInput: string;
  duoScript: DuoTurn[];
  updatedAt: number;
}

export interface QuotaStatus {
  plan: UserPlan;
  dailyLimit: number;
  dailyUsed: number;
  dailyRemaining: number;
  monthlyLimit: number;
  monthlyUsed: number;
  isExceeded: boolean;
  percentUsed: number;
}
