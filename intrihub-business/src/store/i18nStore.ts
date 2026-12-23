import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";

import en from "../../locales/en.json";
import hi from "../../locales/hi.json";
import kn from "../../locales/kn.json";
import ta from "../../locales/ta.json";
import te from "../../locales/te.json";
import ml from "../../locales/ml.json";
import mr from "../../locales/mr.json";
import bn from "../../locales/bn.json";
import gu from "../../locales/gu.json";
import pa from "../../locales/pa.json";
import ur from "../../locales/ur.json";
import or from "../../locales/or.json";

export type SupportedLanguage =
  | "en"
  | "hi"
  | "kn"
  | "ta"
  | "te"
  | "ml"
  | "mr"
  | "bn"
  | "gu"
  | "pa"
  | "ur"
  | "or";

export interface LanguageInfo {
  code: SupportedLanguage;
  name: string;
  nativeName: string;
  isRTL?: boolean;
}

export const SUPPORTED_LANGUAGES: LanguageInfo[] = [
  { code: "en", name: "English", nativeName: "English" },
  { code: "hi", name: "Hindi", nativeName: "हिन्दी" },
  { code: "kn", name: "Kannada", nativeName: "ಕನ್ನಡ" },
  { code: "ta", name: "Tamil", nativeName: "தமிழ்" },
  { code: "te", name: "Telugu", nativeName: "తెలుగు" },
  { code: "ml", name: "Malayalam", nativeName: "മലയാളം" },
  { code: "mr", name: "Marathi", nativeName: "मराठी" },
  { code: "bn", name: "Bengali", nativeName: "বাংলা" },
  { code: "gu", name: "Gujarati", nativeName: "ગુજરાતી" },
  { code: "pa", name: "Punjabi", nativeName: "ਪੰਜਾਬੀ" },
  { code: "ur", name: "Urdu", nativeName: "اردو", isRTL: true },
  { code: "or", name: "Odia", nativeName: "ଓଡ଼ିଆ" },
];

const translations: Record<SupportedLanguage, any> = {
  en,
  hi,
  kn,
  ta,
  te,
  ml,
  mr,
  bn,
  gu,
  pa,
  ur,
  or,
};

function getNestedValue(obj: any, path: string): string | undefined {
  if (!obj) return undefined;
  const parts = path.split(".");
  let current = obj;
  for (const part of parts) {
    if (current && typeof current === "object" && part in current) {
      current = current[part];
    } else {
      return undefined;
    }
  }
  return typeof current === "string" ? current : undefined;
}

function translatePhrase(lang: SupportedLanguage, text: string): string {
  if (!text || lang === "en") return text;
  const trimmed = text.trim();
  if (!trimmed) return text;
  const translated = translations[lang]?.phrases?.[trimmed];
  if (!translated || typeof translated !== "string") return text;
  const leading = text.slice(0, text.length - text.trimStart().length);
  const trailing = text.slice(text.trimEnd().length);
  return `${leading}${translated}${trailing}`;
}

interface I18nState {
  language: SupportedLanguage;
  isReady: boolean;
  hasSelectedLanguage: boolean;
  initLanguage: () => Promise<void>;
  setLanguage: (lang: SupportedLanguage, syncBackend?: boolean) => Promise<void>;
  t: (key: string, params?: Record<string, string | number>) => string;
  tText: (text: string) => string;
}

const STORAGE_KEY = "intrihub_business_language";
const HAS_SELECTED_KEY = "intrihub_business_has_selected_lang";

// Bumped on every user selection; guards against stale async writes.
let languageChangeSeq = 0;

export const useI18nStore = create<I18nState>((set, get) => ({
  language: "en",
  isReady: false,
  hasSelectedLanguage: false,

  initLanguage: async () => {
    const seqAtStart = languageChangeSeq;
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      const hasSelected = await AsyncStorage.getItem(HAS_SELECTED_KEY);
      // The user picked a language while storage was loading: keep their choice.
      if (languageChangeSeq !== seqAtStart) {
        set({ isReady: true });
        return;
      }

      const validCodes = SUPPORTED_LANGUAGES.map((l) => l.code);
      const resolved = (
        stored && validCodes.includes(stored as SupportedLanguage)
      )
        ? (stored as SupportedLanguage)
        : "en";

      set({
        language: resolved,
        isReady: true,
        hasSelectedLanguage: hasSelected === "true",
      });
    } catch {
      set({ language: "en", isReady: true, hasSelectedLanguage: false });
    }
  },

  setLanguage: async (newLang: SupportedLanguage, syncBackend = true) => {
    if (!SUPPORTED_LANGUAGES.some((l) => l.code === newLang)) return;

    languageChangeSeq++;
    set({ language: newLang, hasSelectedLanguage: true });
    try {
      await AsyncStorage.setItem(STORAGE_KEY, newLang);
      await AsyncStorage.setItem(HAS_SELECTED_KEY, "true");
    } catch {}

    if (syncBackend) {
      syncLanguageToAccount(newLang).catch(() => {});
    }
  },

  t: (key: string, params?: Record<string, string | number>): string => {
    const currentLang = get().language || "en";
    let text = getNestedValue(translations[currentLang], key);

    if (!text && currentLang !== "en") {
      text = getNestedValue(translations.en, key);
    }

    if (!text) {
      text = key;
    }

    if (params) {
      for (const [paramKey, paramVal] of Object.entries(params)) {
        text = text.replace(new RegExp(`{{\\s*${paramKey}\\s*}}`, "g"), String(paramVal));
      }
    }

    return text;
  },

  tText: (text: string): string => {
    const currentLang = get().language || "en";
    return translatePhrase(currentLang, text);
  },
}));

/**
 * Save the chosen language to the signed-in account, so order, refund and cart
 * notifications go out in it. The server keeps en / hi / kn; other languages get English.
 */
export async function syncLanguageToAccount(lang?: SupportedLanguage): Promise<void> {
  if (!lang) {
    // Wait for the saved language to load; never overwrite the account with a default.
    for (let i = 0; i < 20 && !useI18nStore.getState().isReady; i++) {
      await new Promise((r) => setTimeout(r, 250));
    }
    const st = useI18nStore.getState();
    if (!st.isReady || !st.hasSelectedLanguage) return;
  }
  const chosen = lang || useI18nStore.getState().language;
  const serverLang = chosen === "hi" || chosen === "kn" ? chosen : "en";
  try {
    const { apiClient, getStoredAccessToken } = await import("../api/client");
    if (!(await getStoredAccessToken())) return;
    await apiClient.post("/api/user/language", { language: serverLang });
  } catch {}
}

export function useTranslation() {
  const language = useI18nStore((s) => s.language);
  const setLanguage = useI18nStore((s) => s.setLanguage);
  const hasSelectedLanguage = useI18nStore((s) => s.hasSelectedLanguage);

  // Reactive t function directly reading active language from hook subscription
  const t = (key: string, params?: Record<string, string | number>): string => {
    let text = getNestedValue(translations[language], key);
    if (!text && language !== "en") {
      text = getNestedValue(translations.en, key);
    }
    if (!text) {
      text = key;
    }
    if (params) {
      for (const [paramKey, paramVal] of Object.entries(params)) {
        text = text.replace(new RegExp(`{{\\s*${paramKey}\\s*}}`, "g"), String(paramVal));
      }
    }
    return text;
  };

  const tText = (text: string): string => translatePhrase(language, text);

  return {
    t,
    tText,
    language,
    setLanguage,
    languages: SUPPORTED_LANGUAGES,
    hasSelectedLanguage,
  };
}
