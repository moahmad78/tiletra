import { useState, useEffect, useRef } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useI18nStore } from "../store/i18nStore";
import { apiClient } from "../api/client";

// In-memory cache for 0ms instantaneous lookups
const memoryCache: Record<string, Record<string, string>> = {};

/**
 * Loads cached translations from persistent storage into memory
 */
async function getCachedMap(lang: string): Promise<Record<string, string>> {
  if (memoryCache[lang]) return memoryCache[lang];

  try {
    const raw = await AsyncStorage.getItem(`intrihub_dyn_trans_${lang}`);
    if (raw) {
      memoryCache[lang] = JSON.parse(raw);
      return memoryCache[lang];
    }
  } catch {}

  memoryCache[lang] = {};
  return memoryCache[lang];
}

/**
 * Persists translated entries into storage
 */
async function persistTranslations(lang: string, newEntries: Record<string, string>) {
  if (!memoryCache[lang]) memoryCache[lang] = {};
  Object.assign(memoryCache[lang], newEntries);

  try {
    await AsyncStorage.setItem(
      `intrihub_dyn_trans_${lang}`,
      JSON.stringify(memoryCache[lang])
    );
  } catch {}
}


// ---- Request batching ----
// A list screen mounts many cards at once. One request per card hits the server's
// per-IP rate limit (shared by everyone on a mobile carrier's IP), and then names stay
// in English. Texts asked for within a short window go out as one request instead.
const BATCH_WINDOW_MS = 60;
const MAX_BATCH = 50;
type Waiter = (value: string | null) => void;
const pending: Record<string, Map<string, Waiter[]>> = {};
const timers: Record<string, ReturnType<typeof setTimeout> | undefined> = {};

async function fetchTranslations(lang: string, texts: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (let i = 0; i < texts.length; i += MAX_BATCH) {
    const chunk = texts.slice(i, i + MAX_BATCH);
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await apiClient.post<{ success: boolean; translations: Record<string, string> }>(
          "/api/translate/dynamic",
          { texts: chunk, targetLang: lang },
          {
            headers: {
              "x-intrihub-app": "mobile",
              "x-intrihub-client-verification": "intrihub-expo-app-v1",
            },
          }
        );
        if (res.data?.success && res.data.translations) {
          Object.assign(out, res.data.translations);
          break;
        }
      } catch (err: any) {
        // Rate limited: wait once and retry, otherwise give up (text stays in English).
        if (err?.response?.status === 429 && attempt === 0) {
          await new Promise((r) => setTimeout(r, 2500));
          continue;
        }
        break;
      }
    }
  }
  if (Object.keys(out).length) await persistTranslations(lang, out);
  return out;
}

async function flush(lang: string) {
  timers[lang] = undefined;
  const queue = pending[lang];
  if (!queue || queue.size === 0) return;
  pending[lang] = new Map();
  const texts = Array.from(queue.keys());
  let result: Record<string, string> = {};
  try {
    result = await fetchTranslations(lang, texts);
  } catch {}
  for (const [text, waiters] of queue) {
    const value = result[text] ?? null;
    for (const w of waiters) w(value);
  }
}

function requestTranslation(lang: string, text: string): Promise<string | null> {
  return new Promise((resolve) => {
    if (!pending[lang]) pending[lang] = new Map();
    const list = pending[lang].get(text);
    if (list) list.push(resolve);
    else pending[lang].set(text, [resolve]);
    if (!timers[lang]) timers[lang] = setTimeout(() => flush(lang), BATCH_WINDOW_MS);
  });
}

/**
 * Translate dynamic backend strings with fast fallback to original text while loading,
 * and persistent device-level caching for full offline capability.
 */
export function useTranslatedText(sourceText?: string | null): string {
  const currentLang = useI18nStore((s) => s.language);
  const [translated, setTranslated] = useState<string>(sourceText || "");
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!sourceText || typeof sourceText !== "string" || !sourceText.trim()) {
      setTranslated(sourceText || "");
      return;
    }

    // 1. English is original source text
    if (currentLang === "en") {
      setTranslated(sourceText);
      return;
    }

    const clean = sourceText.trim();

    // 2. Immediate check in memory cache
    if (memoryCache[currentLang]?.[clean]) {
      setTranslated(memoryCache[currentLang][clean]);
      return;
    }

    // 3. Fast fallback: keep showing original text while checking storage or fetching
    setTranslated(sourceText);

    let isCurrent = true;

    async function loadOrFetch() {
      // Check device storage
      const cache = await getCachedMap(currentLang);
      if (cache[clean]) {
        if (isCurrent && isMountedRef.current) {
          setTranslated(cache[clean]);
        }
        return;
      }

      // Fetch from backend (batched with other cards on screen)
      const trans = await requestTranslation(currentLang, clean);
      if (trans && isCurrent && isMountedRef.current) {
        setTranslated(trans);
      }
    }

    loadOrFetch();

    return () => {
      isCurrent = false;
    };
  }, [sourceText, currentLang]);

  return translated;
}

/**
 * Batch translation hook for multiple dynamic items
 */
export function useTranslatedTexts(texts: string[]): Record<string, string> {
  const currentLang = useI18nStore((s) => s.language);
  const [translations, setTranslations] = useState<Record<string, string>>(() => {
    const initMap: Record<string, string> = {};
    for (const t of texts) initMap[t] = t;
    return initMap;
  });

  useEffect(() => {
    if (!texts || texts.length === 0 || currentLang === "en") {
      const map: Record<string, string> = {};
      for (const t of texts) map[t] = t;
      setTranslations(map);
      return;
    }

    let isCurrent = true;

    async function resolveAll() {
      const cache = await getCachedMap(currentLang);
      const resultMap: Record<string, string> = {};
      const missing: string[] = [];

      for (const t of texts) {
        if (!t) continue;
        const clean = t.trim();
        if (cache[clean]) {
          resultMap[t] = cache[clean];
        } else {
          resultMap[t] = t; // fallback
          missing.push(clean);
        }
      }

      setTranslations(resultMap);

      if (missing.length > 0) {
        const fetched = await fetchTranslations(currentLang, missing);
        if (isCurrent && Object.keys(fetched).length) {
          setTranslations((prev) => {
            const next = { ...prev };
            for (const t of texts) {
              const v = t && fetched[t.trim()];
              if (v) next[t] = v;
            }
            return next;
          });
        }
      }
    }

    resolveAll();

    return () => {
      isCurrent = false;
    };
  }, [texts.join("||"), currentLang]);

  return translations;
}
