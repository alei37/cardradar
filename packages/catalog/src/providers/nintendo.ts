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
