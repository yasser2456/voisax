import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from './locales/ar.json';
import en from './locales/en.json';
import { getLanguageDir } from './locales/languages';
import type { SupportedLanguageCode } from './types/voisax';

const scaffoldedNav: Record<string, { nav: Record<string, string> }> = {
  fr: { nav: { studio: 'Studio', duo: 'Duo Voix', voices: 'Voix', library: 'Bibliothèque', settings: 'Paramètres' } },
  es: { nav: { studio: 'Estudio', duo: 'Voz Dúo', voices: 'Voces', library: 'Biblioteca', settings: 'Ajustes' } },
  de: { nav: { studio: 'Studio', duo: 'Duo-Stimme', voices: 'Stimmen', library: 'Bibliothek', settings: 'Einstellungen' } },
  tr: { nav: { studio: 'Stüdyo', duo: 'İkili Ses', voices: 'Sesler', library: 'Kitaplık', settings: 'Ayarlar' } },
  hi: { nav: { studio: 'स्टूडियो', duo: 'डुओ वॉइस', voices: 'आवाज़ें', library: 'लाइब्रेरी', settings: 'सेटिंग्स' } },
  ur: { nav: { studio: 'اسٹوڈیو', duo: 'ڈوئو وائس', voices: 'آوازیں', library: 'لائبریری', settings: 'ترتیبات' } },
  fa: { nav: { studio: 'استودیو', duo: 'صدای دونفره', voices: 'صداها', library: 'کتابخانه', settings: 'تنظیمات' } },
  id: { nav: { studio: 'Studio', duo: 'Suara Duo', voices: 'Suara', library: 'Pustaka', settings: 'Setelan' } },
  pt: { nav: { studio: 'Estúdio', duo: 'Voz Duo', voices: 'Vozes', library: 'Biblioteca', settings: 'Ajustes' } },
  ru: { nav: { studio: 'Студия', duo: 'Дуэт', voices: 'Голоса', library: 'Библиотека', settings: 'Настройки' } },
  zh: { nav: { studio: '工作室', duo: '双人配音', voices: '音色库', library: '音频库', settings: '设置' } },
  ja: { nav: { studio: 'スタジオ', duo: 'デュオ音声', voices: 'ボイス', library: 'ライブラリ', settings: '設定' } },
  ko: { nav: { studio: '스튜디오', duo: '듀오 보이스', voices: '음성', library: '라이브러리', settings: '설정' } },
  it: { nav: { studio: 'Studio', duo: 'Voce Duo', voices: 'Voci', library: 'Libreria', settings: 'Impostazioni' } },
};

const resources: Record<string, { translation: Record<string, unknown> }> = {
  ar: { translation: ar },
  en: { translation: en },
};

for (const [code, override] of Object.entries(scaffoldedNav)) {
  resources[code] = {
    translation: {
      ...en,
      nav: { ...en.nav, ...override.nav },
    },
  };
}

i18n.use(initReactI18next).init({
  resources,
  lng: 'ar',
  fallbackLng: ['en', 'ar'],
  interpolation: { escapeValue: false },
});

export function applyDocumentLanguage(code: SupportedLanguageCode) {
  if (typeof document === 'undefined') return;
  const dir = getLanguageDir(code);
  document.documentElement.lang = code;
  document.documentElement.dir = dir;
}

export default i18n;
