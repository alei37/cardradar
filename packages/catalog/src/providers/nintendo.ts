const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';

export interface NlibGame {
  id: string;
  name: string;
  publisher?: string | null;
  developer?: string | null;
  releaseDate?: string | null;
  category?: string[] | null;
  description?: string | null;
  intro?: string | null;
  nsuId?: string | number | null;
  icon?: string | null;
  banner?: string | null;
  screens?: { count?: number; screenshots?: string[] } | null;
  languages?: string[] | null;
}

const cache = new Map<string, NlibGame>();
const zhCache = new Map<string, string | null>();

const CJK = /[\u3400-\u9fff]/;

export async function fetchNlibGame(tid: string, attempts = 3): Promise<NlibGame> {
  const cached = cache.get(tid);
  if (cached) return cached;
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(`https://api.nlib.cc/nx/${tid}?lang=en`, {
        headers: { 'user-agent': UA, accept: 'application/json' },
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new Error(`Nlib ${tid}: HTTP ${response.status}`);
      const data = (await response.json()) as NlibGame;
      if (!data?.name) throw new Error(`Nlib ${tid}: empty payload`);
      cache.set(tid, data);
      return data;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`Nlib ${tid}: unknown error`);
}

/**
 * 取 Nlib 的中文名（`?lang=zh`）。英文区标题往往没有中文资源，
 * 因此返回 `null` 表示「没有中文名」，由调用方回退到其它来源。
 */
export async function fetchNlibChineseName(tid: string): Promise<string | null> {
  if (zhCache.has(tid)) return zhCache.get(tid) ?? null;
  try {
    const response = await fetch(`https://api.nlib.cc/nx/${tid}?lang=zh`, {
      headers: { 'user-agent': UA, accept: 'application/json' },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = (await response.json()) as { name?: string | null };
    const name = data?.name?.trim() ?? '';
    const value = CJK.test(name) ? name : null;
    zhCache.set(tid, value);
    return value;
  } catch {
    zhCache.set(tid, null);
    return null;
  }
}
