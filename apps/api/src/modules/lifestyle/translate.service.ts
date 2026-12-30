export interface TranslateResult {
  translated_text: string;
  source_lang: string;
  target_lang: string;
  matches: Array<{ source: string; target: string }>;
}

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const translateCache = new Map<string, { expiresAt: number; data: TranslateResult }>();

const SUPPORTED_LANG_CODES = new Set([
  'pt',
  'en',
  'es',
  'fr',
  'de',
  'it',
  'ja',
  'ko',
  'zh',
  'ru',
  'nl',
  'ar',
]);

export function normalizeLangCode(code: string): string {
  const clean = code.trim().toLowerCase().slice(0, 2);
  return SUPPORTED_LANG_CODES.has(clean) ? clean : 'en';
}

interface MyMemoryMatch {
  segment?: string;
  translation?: string;
  quality?: number | string;
}

interface MyMemoryResponse {
  responseStatus?: number;
  responseData?: {
    translatedText?: string;
  };
  matches?: MyMemoryMatch[];
}

export async function translateText(
  text: string,
  sourceLang: string,
  targetLang: string
): Promise<TranslateResult> {
  const trimmed = text.trim();
  const src = normalizeLangCode(sourceLang);
  const tgt = normalizeLangCode(targetLang);

  if (!trimmed || src === tgt) {
    return {
      translated_text: trimmed,
      source_lang: src,
      target_lang: tgt,
      matches: [],
    };
  }

  const cacheKey = `${src}|${tgt}|${trimmed.toLowerCase()}`;
  const isTest = process.env.NODE_ENV === 'test';
  if (!isTest) {
    const cached = translateCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }
  }

  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
    trimmed
  )}&langpair=${encodeURIComponent(`${src}|${tgt}`)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error('Serviço de tradução temporariamente indisponível.');
    }
    const payload = (await res.json()) as MyMemoryResponse;
    const translated = payload.responseData?.translatedText?.trim();
    if (!translated) {
      throw new Error('Não foi possível obter tradução para este trecho.');
    }

    const matches: Array<{ source: string; target: string }> = [];
    const seen = new Set<string>([translated.toLowerCase()]);
    for (const m of payload.matches ?? []) {
      const s = m.segment?.trim();
      const t = m.translation?.trim();
      if (!s || !t) continue;
      const key = t.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      matches.push({ source: s, target: t });
      if (matches.length >= 3) break;
    }

    const result: TranslateResult = {
      translated_text: translated,
      source_lang: src,
      target_lang: tgt,
      matches,
    };

    if (!isTest) {
      if (translateCache.size > 400) {
        translateCache.clear();
      }
      translateCache.set(cacheKey, {
        expiresAt: Date.now() + CACHE_TTL_MS,
        data: result,
      });
    }

    return result;
  } finally {
    clearTimeout(timer);
  }
}
