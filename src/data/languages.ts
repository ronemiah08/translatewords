export interface WorldLanguage {
  code: string;
  name: string;
  nativeName: string;
  countryFlag: string;
  speechCode: string;
  region: string;
  rtl?: boolean;
}

export const AUTO_DETECT_LANG: WorldLanguage = {
  code: 'auto',
  name: 'Auto-Detect Language',
  nativeName: 'Any Language / Banglish',
  countryFlag: '✨',
  speechCode: 'en-US',
  region: 'Global',
};

export const WORLD_LANGUAGES: WorldLanguage[] = [
  // Primary / Most Popular
  { code: 'en', name: 'English', nativeName: 'English', countryFlag: '🇺🇸', speechCode: 'en-US', region: 'Global' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', countryFlag: '🇧🇩', speechCode: 'bn-BD', region: 'South Asia' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', countryFlag: '🇮🇳', speechCode: 'hi-IN', region: 'South Asia' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', countryFlag: '🇵🇰', speechCode: 'ur-PK', region: 'South Asia', rtl: true },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', countryFlag: '🇸🇦', speechCode: 'ar-SA', region: 'Middle East', rtl: true },
  { code: 'es', name: 'Spanish', nativeName: 'Español', countryFlag: '🇪🇸', speechCode: 'es-ES', region: 'Europe & Americas' },
  { code: 'fr', name: 'French', nativeName: 'Français', countryFlag: '🇫🇷', speechCode: 'fr-FR', region: 'Europe' },
  { code: 'de', name: 'German', nativeName: 'Deutsch', countryFlag: '🇩🇪', speechCode: 'de-DE', region: 'Europe' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', countryFlag: '🇧🇷', speechCode: 'pt-BR', region: 'Europe & Americas' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', countryFlag: '🇷🇺', speechCode: 'ru-RU', region: 'Europe & Eurasia' },
  { code: 'zh', name: 'Chinese (Simplified)', nativeName: '简体中文', countryFlag: '🇨🇳', speechCode: 'zh-CN', region: 'East Asia' },
  { code: 'zh-TW', name: 'Chinese (Traditional)', nativeName: '繁體中文', countryFlag: '🇹🇼', speechCode: 'zh-TW', region: 'East Asia' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', countryFlag: '🇯🇵', speechCode: 'ja-JP', region: 'East Asia' },
  { code: 'ko', name: 'Korean', nativeName: '한국어', countryFlag: '🇰🇷', speechCode: 'ko-KR', region: 'East Asia' },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe', countryFlag: '🇹🇷', speechCode: 'tr-TR', region: 'Middle East & Europe' },
  { code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia', countryFlag: '🇮🇩', speechCode: 'id-ID', region: 'Southeast Asia' },
  { code: 'ms', name: 'Malay', nativeName: 'Bahasa Melayu', countryFlag: '🇲🇾', speechCode: 'ms-MY', region: 'Southeast Asia' },
  { code: 'th', name: 'Thai', nativeName: 'ไทย', countryFlag: '🇹🇭', speechCode: 'th-TH', region: 'Southeast Asia' },
  { code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', countryFlag: '🇻🇳', speechCode: 'vi-VN', region: 'Southeast Asia' },
  { code: 'it', name: 'Italian', nativeName: 'Italiano', countryFlag: '🇮🇹', speechCode: 'it-IT', region: 'Europe' },
  { code: 'nl', name: 'Dutch', nativeName: 'Nederlands', countryFlag: '🇳🇱', speechCode: 'nl-NL', region: 'Europe' },
  { code: 'pl', name: 'Polish', nativeName: 'Polski', countryFlag: '🇵🇱', speechCode: 'pl-PL', region: 'Europe' },
  { code: 'sv', name: 'Swedish', nativeName: 'Svenska', countryFlag: '🇸🇪', speechCode: 'sv-SE', region: 'Europe' },
  { code: 'no', name: 'Norwegian', nativeName: 'Norsk', countryFlag: '🇳🇴', speechCode: 'nb-NO', region: 'Europe' },
  { code: 'da', name: 'Danish', nativeName: 'Dansk', countryFlag: '🇩🇰', speechCode: 'da-DK', region: 'Europe' },
  { code: 'fi', name: 'Finnish', nativeName: 'Suomi', countryFlag: '🇫🇮', speechCode: 'fi-FI', region: 'Europe' },
  { code: 'el', name: 'Greek', nativeName: 'Ελληνικά', countryFlag: '🇬🇷', speechCode: 'el-GR', region: 'Europe' },
  { code: 'he', name: 'Hebrew', nativeName: 'עברית', countryFlag: '🇮🇱', speechCode: 'he-IL', region: 'Middle East', rtl: true },
  { code: 'fa', name: 'Persian (Farsi)', nativeName: 'فارسی', countryFlag: '🇮🇷', speechCode: 'fa-IR', region: 'Middle East', rtl: true },
  { code: 'sw', name: 'Swahili', nativeName: 'Kiswahili', countryFlag: '🇰🇪', speechCode: 'sw-KE', region: 'Africa' },

  // South Asia
  { code: 'ne', name: 'Nepali', nativeName: 'नेपाली', countryFlag: '🇳🇵', speechCode: 'ne-NP', region: 'South Asia' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', countryFlag: '🇮🇳', speechCode: 'ta-IN', region: 'South Asia' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', countryFlag: '🇮🇳', speechCode: 'te-IN', region: 'South Asia' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', countryFlag: '🇮🇳', speechCode: 'mr-IN', region: 'South Asia' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', countryFlag: '🇮🇳', speechCode: 'gu-IN', region: 'South Asia' },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', countryFlag: '🇮🇳', speechCode: 'pa-IN', region: 'South Asia' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', countryFlag: '🇮🇳', speechCode: 'kn-IN', region: 'South Asia' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', countryFlag: '🇮🇳', speechCode: 'ml-IN', region: 'South Asia' },
  { code: 'or', name: 'Odia', nativeName: 'ଓଡ଼ିଆ', countryFlag: '🇮🇳', speechCode: 'or-IN', region: 'South Asia' },
  { code: 'as', name: 'Assamese', nativeName: 'অসমীয়া', countryFlag: '🇮🇳', speechCode: 'as-IN', region: 'South Asia' },
  { code: 'si', name: 'Sinhala', nativeName: 'සිංහල', countryFlag: '🇱🇰', speechCode: 'si-LK', region: 'South Asia' },
  { code: 'sd', name: 'Sindhi', nativeName: 'سنڌي', countryFlag: '🇵🇰', speechCode: 'sd-PK', region: 'South Asia', rtl: true },
  { code: 'ps', name: 'Pashto', nativeName: 'پښتو', countryFlag: '🇦🇫', speechCode: 'ps-AF', region: 'South Asia', rtl: true },
  { code: 'dv', name: 'Dhivehi', nativeName: 'ދިވެހި', countryFlag: '🇲🇻', speechCode: 'dv-MV', region: 'South Asia', rtl: true },

  // Southeast & East Asia
  { code: 'my', name: 'Burmese', nativeName: 'မြန်မာဘာသာ', countryFlag: '🇲🇲', speechCode: 'my-MM', region: 'Southeast Asia' },
  { code: 'km', name: 'Khmer', nativeName: 'ភាសាខ្មែរ', countryFlag: '🇰🇭', speechCode: 'km-KH', region: 'Southeast Asia' },
  { code: 'lo', name: 'Lao', nativeName: 'ລາວ', countryFlag: '🇱🇦', speechCode: 'lo-LA', region: 'Southeast Asia' },
  { code: 'tl', name: 'Filipino (Tagalog)', nativeName: 'Tagalog', countryFlag: '🇵🇭', speechCode: 'fil-PH', region: 'Southeast Asia' },
  { code: 'ceb', name: 'Cebuano', nativeName: 'Cebuano', countryFlag: '🇵🇭', speechCode: 'ceb-PH', region: 'Southeast Asia' },
  { code: 'jv', name: 'Javanese', nativeName: 'Basa Jawa', countryFlag: '🇮🇩', speechCode: 'jv-ID', region: 'Southeast Asia' },
  { code: 'su', name: 'Sundanese', nativeName: 'Basa Sunda', countryFlag: '🇮🇩', speechCode: 'su-ID', region: 'Southeast Asia' },
  { code: 'mn', name: 'Mongolian', nativeName: 'Монгол', countryFlag: '🇲🇳', speechCode: 'mn-MN', region: 'East Asia' },
  { code: 'yue', name: 'Cantonese', nativeName: '廣東話', countryFlag: '🇭🇰', speechCode: 'zh-HK', region: 'East Asia' },

  // Europe
  { code: 'uk', name: 'Ukrainian', nativeName: 'Українська', countryFlag: '🇺🇦', speechCode: 'uk-UA', region: 'Europe' },
  { code: 'cs', name: 'Czech', nativeName: 'Čeština', countryFlag: '🇨🇿', speechCode: 'cs-CZ', region: 'Europe' },
  { code: 'ro', name: 'Romanian', nativeName: 'Română', countryFlag: '🇷🇴', speechCode: 'ro-RO', region: 'Europe' },
  { code: 'hu', name: 'Hungarian', nativeName: 'Magyar', countryFlag: '🇭🇺', speechCode: 'hu-HU', region: 'Europe' },
  { code: 'bg', name: 'Bulgarian', nativeName: 'Български', countryFlag: '🇧🇬', speechCode: 'bg-BG', region: 'Europe' },
  { code: 'hr', name: 'Croatian', nativeName: 'Hrvatski', countryFlag: '🇭🇷', speechCode: 'hr-HR', region: 'Europe' },
  { code: 'sr', name: 'Serbian', nativeName: 'Српски', countryFlag: '🇷🇸', speechCode: 'sr-RS', region: 'Europe' },
  { code: 'sk', name: 'Slovak', nativeName: 'Slovenčina', countryFlag: '🇸🇰', speechCode: 'sk-SK', region: 'Europe' },
  { code: 'sl', name: 'Slovenian', nativeName: 'Slovenščina', countryFlag: '🇸🇮', speechCode: 'sl-SI', region: 'Europe' },
  { code: 'lt', name: 'Lithuanian', nativeName: 'Lietuvių', countryFlag: '🇱🇹', speechCode: 'lt-LT', region: 'Europe' },
  { code: 'lv', name: 'Latvian', nativeName: 'Latviešu', countryFlag: '🇱🇻', speechCode: 'lv-LV', region: 'Europe' },
  { code: 'et', name: 'Estonian', nativeName: 'Eesti', countryFlag: '🇪🇪', speechCode: 'et-EE', region: 'Europe' },
  { code: 'is', name: 'Icelandic', nativeName: 'Íslenska', countryFlag: '🇮🇸', speechCode: 'is-IS', region: 'Europe' },
  { code: 'ga', name: 'Irish', nativeName: 'Gaeilge', countryFlag: '🇮🇪', speechCode: 'ga-IE', region: 'Europe' },
  { code: 'cy', name: 'Welsh', nativeName: 'Cymraeg', countryFlag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿', speechCode: 'cy-GB', region: 'Europe' },
  { code: 'gd', name: 'Scottish Gaelic', nativeName: 'Gàidhlig', countryFlag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', speechCode: 'gd-GB', region: 'Europe' },
  { code: 'ca', name: 'Catalan', nativeName: 'Català', countryFlag: '🇪🇸', speechCode: 'ca-ES', region: 'Europe' },
  { code: 'eu', name: 'Basque', nativeName: 'Euskara', countryFlag: '🇪🇸', speechCode: 'eu-ES', region: 'Europe' },
  { code: 'gl', name: 'Galician', nativeName: 'Galego', countryFlag: '🇪🇸', speechCode: 'gl-ES', region: 'Europe' },
  { code: 'sq', name: 'Albanian', nativeName: 'Shqip', countryFlag: '🇦🇱', speechCode: 'sq-AL', region: 'Europe' },
  { code: 'mk', name: 'Macedonian', nativeName: 'Македонски', countryFlag: '🇲🇰', speechCode: 'mk-MK', region: 'Europe' },
  { code: 'bs', name: 'Bosnian', nativeName: 'Bosanski', countryFlag: '🇧🇦', speechCode: 'bs-BA', region: 'Europe' },
  { code: 'be', name: 'Belarusian', nativeName: 'Беларуская', countryFlag: '🇧🇾', speechCode: 'be-BY', region: 'Europe' },
  { code: 'mt', name: 'Maltese', nativeName: 'Malti', countryFlag: '🇲🇹', speechCode: 'mt-MT', region: 'Europe' },
  { code: 'lb', name: 'Luxembourgish', nativeName: 'Lëtzebuergesch', countryFlag: '🇱🇺', speechCode: 'lb-LU', region: 'Europe' },
  { code: 'la', name: 'Latin', nativeName: 'Latina', countryFlag: '🇻🇦', speechCode: 'la', region: 'Europe' },

  // Central Asia & Caucasus
  { code: 'ka', name: 'Georgian', nativeName: 'ქართული', countryFlag: '🇬🇪', speechCode: 'ka-GE', region: 'Caucasus' },
  { code: 'hy', name: 'Armenian', nativeName: 'Հայերեն', countryFlag: '🇦🇲', speechCode: 'hy-AM', region: 'Caucasus' },
  { code: 'az', name: 'Azerbaijani', nativeName: 'Azərbaycan', countryFlag: '🇦🇿', speechCode: 'az-AZ', region: 'Caucasus' },
  { code: 'kk', name: 'Kazakh', nativeName: 'Қазақ тілі', countryFlag: '🇰🇿', speechCode: 'kk-KZ', region: 'Central Asia' },
  { code: 'uz', name: 'Uzbek', nativeName: 'Oʻzbekcha', countryFlag: '🇺🇿', speechCode: 'uz-UZ', region: 'Central Asia' },
  { code: 'ky', name: 'Kyrgyz', nativeName: 'Кыргызча', countryFlag: '🇰🇬', speechCode: 'ky-KG', region: 'Central Asia' },
  { code: 'tg', name: 'Tajik', nativeName: 'Тоҷикӣ', countryFlag: '🇹🇯', speechCode: 'tg-TJ', region: 'Central Asia' },
  { code: 'tk', name: 'Turkmen', nativeName: 'Türkmençe', countryFlag: '🇹🇲', speechCode: 'tk-TM', region: 'Central Asia' },
  { code: 'ku', name: 'Kurdish (Kurmanji)', nativeName: 'Kurdî', countryFlag: '🇮🇶', speechCode: 'ku-TR', region: 'Middle East' },
  { code: 'ckb', name: 'Kurdish (Sorani)', nativeName: 'سۆرانی', countryFlag: '🇮🇶', speechCode: 'ckb-IQ', region: 'Middle East', rtl: true },
  { code: 'yi', name: 'Yiddish', nativeName: 'ייִדיש', countryFlag: '🌍', speechCode: 'yi', region: 'Europe', rtl: true },

  // Africa
  { code: 'am', name: 'Amharic', nativeName: 'አማርኛ', countryFlag: '🇪🇹', speechCode: 'am-ET', region: 'Africa' },
  { code: 'ha', name: 'Hausa', nativeName: 'Hausa', countryFlag: '🇳🇬', speechCode: 'ha-NG', region: 'Africa' },
  { code: 'yo', name: 'Yoruba', nativeName: 'Yorùbá', countryFlag: '🇳🇬', speechCode: 'yo-NG', region: 'Africa' },
  { code: 'ig', name: 'Igbo', nativeName: 'Asụsụ Igbo', countryFlag: '🇳🇬', speechCode: 'ig-NG', region: 'Africa' },
  { code: 'zu', name: 'Zulu', nativeName: 'isiZulu', countryFlag: '🇿🇦', speechCode: 'zu-ZA', region: 'Africa' },
  { code: 'xh', name: 'Xhosa', nativeName: 'isiXhosa', countryFlag: '🇿🇦', speechCode: 'xh-ZA', region: 'Africa' },
  { code: 'af', name: 'Afrikaans', nativeName: 'Afrikaans', countryFlag: '🇿🇦', speechCode: 'af-ZA', region: 'Africa' },
  { code: 'so', name: 'Somali', nativeName: 'Soomaali', countryFlag: '🇸🇴', speechCode: 'so-SO', region: 'Africa' },
  { code: 'rw', name: 'Kinyarwanda', nativeName: 'Ikinyarwanda', countryFlag: '🇷🇼', speechCode: 'rw-RW', region: 'Africa' },
  { code: 'mg', name: 'Malagasy', nativeName: 'Malagasy', countryFlag: '🇲🇬', speechCode: 'mg-MG', region: 'Africa' },
  { code: 'sn', name: 'Shona', nativeName: 'chiShona', countryFlag: '🇿🇼', speechCode: 'sn-ZW', region: 'Africa' },
  { code: 'ny', name: 'Chichewa', nativeName: 'Chichewa', countryFlag: '🇲🇼', speechCode: 'ny-MW', region: 'Africa' },
  { code: 'om', name: 'Oromo', nativeName: 'Afaan Oromoo', countryFlag: '🇪🇹', speechCode: 'om-ET', region: 'Africa' },
  { code: 'ti', name: 'Tigrinya', nativeName: 'ትግርኛ', countryFlag: '🇪🇷', speechCode: 'ti-ER', region: 'Africa' },
  { code: 'lg', name: 'Luganda', nativeName: 'Luganda', countryFlag: '🇺🇬', speechCode: 'lg-UG', region: 'Africa' },
  { code: 'wo', name: 'Wolof', nativeName: 'Wolof', countryFlag: '🇸🇳', speechCode: 'wo-SN', region: 'Africa' },

  // Americas & Pacific
  { code: 'ht', name: 'Haitian Creole', nativeName: 'Kreyòl Ayisyen', countryFlag: '🇭🇹', speechCode: 'ht-HT', region: 'Americas' },
  { code: 'qu', name: 'Quechua', nativeName: 'Runa Simi', countryFlag: '🇵🇪', speechCode: 'qu-PE', region: 'Americas' },
  { code: 'gn', name: 'Guarani', nativeName: 'Avañeʼẽ', countryFlag: '🇵🇾', speechCode: 'gn-PY', region: 'Americas' },
  { code: 'mi', name: 'Maori', nativeName: 'Te Reo Māori', countryFlag: '🇳🇿', speechCode: 'mi-NZ', region: 'Pacific' },
  { code: 'sm', name: 'Samoan', nativeName: 'Gagana Sāmoa', countryFlag: '🇼🇸', speechCode: 'sm-WS', region: 'Pacific' },
  { code: 'haw', name: 'Hawaiian', nativeName: 'ʻŌlelo Hawaiʻi', countryFlag: '🇺🇸', speechCode: 'haw-US', region: 'Pacific' },
  { code: 'fj', name: 'Fijian', nativeName: 'Vosa Vakaviti', countryFlag: '🇫🇯', speechCode: 'fj-FJ', region: 'Pacific' },
  { code: 'eo', name: 'Esperanto', nativeName: 'Esperanto', countryFlag: '🌐', speechCode: 'eo', region: 'Global' },
];

export const ALL_SOURCE_LANGUAGES: WorldLanguage[] = [AUTO_DETECT_LANG, ...WORLD_LANGUAGES];

const LANG_MAP = new Map<string, WorldLanguage>(
  ALL_SOURCE_LANGUAGES.map((lang) => [lang.code.toLowerCase(), lang])
);

export function getLanguageByCode(code?: string): WorldLanguage {
  if (!code) return AUTO_DETECT_LANG;
  const exact = LANG_MAP.get(code.toLowerCase());
  if (exact) return exact;
  const base = code.split('-')[0].toLowerCase();
  return LANG_MAP.get(base) || {
    code,
    name: code.toUpperCase(),
    nativeName: code,
    countryFlag: '🌐',
    speechCode: code,
    region: 'Global',
  };
}

export function isRtlLanguage(code?: string): boolean {
  if (!code) return false;
  return Boolean(getLanguageByCode(code).rtl);
}

export function getSpeechCodeForLang(code?: string): string {
  if (!code || code === 'auto') return 'en-US';
  if (code.includes('-') && code.length >= 5) return code;
  return getLanguageByCode(code).speechCode;
}
