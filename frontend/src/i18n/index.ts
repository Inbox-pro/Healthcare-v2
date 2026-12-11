import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en.json';

// Each translation file is about 180 KB. Only English (also the fallback) is bundled; German
// and Dutch are fetched when chosen, instead of every visitor downloading all three.
const lazyLocales: Record<string, () => Promise<{ default: Record<string, unknown> }>> = {
  de: () => import('./locales/de.json'),
  nl: () => import('./locales/nl.json'),
};

export type SupportedLanguage = 'en' | 'de' | 'nl';

export interface LanguageOption {
  code: SupportedLanguage;
  label: string;
  name: string;
  flag: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', label: '🇬🇧 ENG', name: 'English', flag: '🇬🇧' },
  { code: 'de', label: '🇩🇪 GER', name: 'Deutsch', flag: '🇩🇪' },
  { code: 'nl', label: '🇳🇱 DUT', name: 'Nederlands', flag: '🇳🇱' },
];

export const LANGUAGE_OPTIONS = SUPPORTED_LANGUAGES;
export const SUPPORTED_LANG_CODES: SupportedLanguage[] = ['en', 'de', 'nl'];
export const DEFAULT_LANGUAGE: SupportedLanguage = 'en';
export const STORAGE_LANG_KEY = 'inbox_hms_lang';
export const STORAGE_KEY = STORAGE_LANG_KEY;

// Retrieve stored language or fallback to default English ('en')
const getStoredLanguage = (): SupportedLanguage => {
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem(STORAGE_LANG_KEY) || localStorage.getItem('i18nextLng');
    if (stored === 'de' || stored === 'nl' || stored === 'en') {
      return stored;
    }
  }
  return 'en';
};

const initialLanguage = getStoredLanguage();

/** Resolves once the starting language's translations are loaded (at once for English). */
export const i18nReady: Promise<unknown> = i18n
  .use({
    type: 'backend' as const,
    init() {},
    read(language: string, _namespace: string, callback: (err: unknown, data: any) => void) {
      const load = lazyLocales[language];
      if (!load) {
        callback(null, {});
        return;
      }
      load()
        .then((m) => callback(null, m.default))
        .catch((err) => callback(err, false));
    },
  })
  .use(initReactI18next)
  .init({
    resources: {
      en: { translation: en },
    },
    // English is bundled; other languages are read through the backend above.
    partialBundledLanguages: true,
    lng: initialLanguage,
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false, // React already escapes values
    },
  });

// Wrap i18n.t to support automatic fallback into phrases, statuses, roles, priorities, modules, common
const nativeT = i18n.t.bind(i18n);
i18n.t = ((key: any, options?: any) => {
  if (typeof key !== 'string') return nativeT(key, options);
  const trimmed = key.trim();
  if (!trimmed) return key;

  const res = nativeT(trimmed, options);
  if (res && res !== trimmed) return res;

  for (const prefix of ['phrases', 'statuses', 'roles', 'priorities', 'modules', 'common']) {
    const sub = nativeT(`${prefix}.${trimmed}`, options);
    if (sub && sub !== `${prefix}.${trimmed}`) return sub;
    const subLower = nativeT(`${prefix}.${trimmed.toLowerCase()}`, options);
    if (subLower && subLower !== `${prefix}.${trimmed.toLowerCase()}`) return subLower;
  }

  return res || key;
}) as any;

// Change language safely and synchronously persist to localStorage
export const changeLanguage = async (lang: SupportedLanguage): Promise<void> => {
  if (!['en', 'de', 'nl'].includes(lang)) {
    console.warn(`[i18n] Unsupported language requested: ${lang}. Defaulting to 'en'.`);
    lang = 'en';
  }
  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_LANG_KEY, lang);
    localStorage.setItem('i18nextLng', lang);
  }
  await i18n.changeLanguage(lang);
};

export const tText = (keyOrText: string, options?: any): string => {
  return (i18n.t(keyOrText, options) ?? keyOrText) as string;
};

// Safe translation helpers that do NOT mutate underlying DB/API identifiers

/**
 * Translates a system role identifier (e.g. 'super_admin', 'doctor') to current locale display string.
 */
export const tRole = (role: string | undefined | null): string => {
  if (!role) return '';
  const key = `roles.${role}`;
  const translated = i18n.t(key, { defaultValue: role });
  return translated !== key ? translated : role;
};

/**
 * Translates a system role description.
 */
export const tRoleDesc = (role: string | undefined | null): string => {
  if (!role) return '';
  const key = `roles.${role}_desc`;
  const translated = i18n.t(key, { defaultValue: '' });
  return translated !== key ? translated : '';
};

/**
 * Translates a system status (e.g. 'Active', 'Pending', 'Admitted') without changing the DB string.
 */
export const tStatus = (status: string | undefined | null): string => {
  if (!status) return '';
  const key = `statuses.${status}`;
  const translated = i18n.t(key, { defaultValue: status });
  return translated !== key ? translated : status;
};

/**
 * Translates a priority level (e.g. 'Critical', 'High', 'Routine').
 */
export const tPriority = (priority: string | undefined | null): string => {
  if (!priority) return '';
  const key = `priorities.${priority}`;
  const translated = i18n.t(key, { defaultValue: priority });
  return translated !== key ? translated : priority;
};

/**
 * Translates a module ID (e.g. 'dashboard', 'patients', 'lab') to human display name.
 */
export const tModule = (moduleId: string | undefined | null): string => {
  if (!moduleId) return '';
  const clean = moduleId.toLowerCase().replace(/[^a-z]/g, '');
  const keyMap: Record<string, string> = {
    dashboard: 'dashboard',
    patients: 'patients',
    doctors: 'doctors',
    departments: 'departments',
    department: 'departments',
    appointments: 'appointments',
    consultation: 'consultation',
    opd: 'opd',
    ipd: 'ipd',
    emergency: 'emergency',
    nursing: 'nursing',
    beds: 'beds',
    pharmacy: 'pharmacy',
    prescriptions: 'prescriptions',
    lab: 'lab',
    laboratory: 'lab',
    radiology: 'radiology',
    bloodbank: 'bloodbank',
    ambulance: 'ambulance',
    ot: 'ot',
    billing: 'billing',
    insurance: 'insurance',
    claims: 'insurance',
    insuranceclaims: 'insurance',
    reports: 'reports',
    audit: 'audit',
    auditlogs: 'audit',
    staff: 'staff',
    staffhr: 'staff',
    settings: 'settings',
    patientportal: 'patientPortal',
  };
  const mapped = keyMap[clean] || clean;
  const key = `modules.${mapped}`;
  const translated = i18n.t(key, { defaultValue: moduleId });
  return translated !== key ? translated : moduleId;
};

export default i18n;

