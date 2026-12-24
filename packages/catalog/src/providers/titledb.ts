import { Converter } from 'opencc-js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { readJson, sleep, writeJson } from '../media.js';

/**
 * TitleDB (https://github.com/blawar/titledb) is an open dump of the eShop
 * catalogue keyed by application id. We only use it as a *candidate index*:
 * the actual metadata still comes from Nlib (and Metacritic for box art).
 *
 * The dump is ~90 MB, so it is cached on disk and refreshed at most every
 * `maxAgeMs` unless `--refresh` is passed.
 */
export const DEFAULT_TITLEDB_URL = 'https://raw.githubusercontent.com/blawar/titledb/master/US.en.json';

export interface TitleDbEntry {
  id: string;
  name: string;
  publisher?: string | null;
  developer?: string | null;
  releaseDate?: number | string | null;
  category?: string[] | null;
  description?: string | null;
  intro?: string | null;
  nsuId?: number | string | null;
  iconUrl?: string | null;
  bannerUrl?: string | null;
  screenshots?: string[] | null;
  isDemo?: boolean;
  region?: string | null;
}

export interface CandidateTitle {
  titleId: string;
  name: string;
  publisher?: string;
  releaseDate?: string;
  genres: string[];
}

export interface TitleDbLoadOptions {
  cacheFile: string;
  url?: string;
  refresh?: boolean;
  maxAgeMs?: number;
}

function toIsoDate(value: number | string | null | undefined): string | undefined {
  if (value == null) return undefined;
  const text = String(value);
  if (/^\d{8}$/.test(text)) {
    return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  return undefined;
}

export function cleanTitle(name: string): string {
  return name
    .replace(/[™®©℠]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const DLC_PATTERNS = /\b(dlc|expansion pass|add-?on content|season pass|update data|pre-?order bonus)\b/i;

/** Base games only: TitleDB also indexes demos, DLC and update stubs. */
export function isBaseGame(entry: TitleDbEntry): boolean {
  if (!entry.id || !/^0100[0-9A-F]{12}$/i.test(entry.id)) return false;
  if (!entry.id.toUpperCase().endsWith('000')) return false;
  if (entry.isDemo) return false;
  const name = cleanTitle(entry.name ?? '');
  if (!name || name.length < 2) return false;
  if (DLC_PATTERNS.test(name)) return false;
  return true;
}

export function toCandidate(entry: TitleDbEntry): CandidateTitle {
  return {
    titleId: entry.id.toUpperCase(),
    name: cleanTitle(entry.name),
    publisher: entry.publisher ? cleanTitle(entry.publisher) : undefined,
    releaseDate: toIsoDate(entry.releaseDate),
    genres: (entry.category ?? []).filter((value): value is string => Boolean(value)),
  };
}

/**
 * Load (and cache) the TitleDB index and turn it into a flat candidate list.
 * Returns `entryCount` as well so the CLI can report what it actually scanned.
 */
export async function loadTitleDbCandidates(
  options: TitleDbLoadOptions,
): Promise<{ candidates: CandidateTitle[]; entryCount: number; fromCache: boolean }> {
  const url = options.url ?? DEFAULT_TITLEDB_URL;
  const maxAge = options.maxAgeMs ?? 7 * 24 * 60 * 60 * 1000;
  let fromCache = false;
  let usable = false;

  try {
    const stat = await fs.stat(options.cacheFile);
    usable = Date.now() - stat.mtimeMs < maxAge;
    fromCache = usable;
  } catch {
    usable = false;
  }

  if (!usable || options.refresh) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const response = await fetch(url, {
          headers: { 'user-agent': 'cardradar-catalog-expander' },
          signal: AbortSignal.timeout(180_000),
        });
        if (!response.ok) throw new Error(`TitleDB HTTP ${response.status}`);
        const body = await response.text();
        await fs.mkdir(path.dirname(options.cacheFile), { recursive: true });
        await fs.writeFile(options.cacheFile, body);
        fromCache = false;
        usable = true;
        break;
      } catch (error) {
        if (attempt === 2) {
          const cached = await readJson<Record<string, TitleDbEntry>>(options.cacheFile);
          if (!cached) throw error;
          console.warn(`[titledb] download failed, falling back to cached copy: ${(error as Error).message}`);
          usable = true;
        } else {
          await sleep(1500 * (attempt + 1));
        }
      }
    }
  }

  const raw = JSON.parse(await fs.readFile(options.cacheFile, 'utf8')) as Record<string, TitleDbEntry>;
  const seen = new Set<string>();
  const candidates: CandidateTitle[] = [];
  for (const entry of Object.values(raw)) {
    if (!isBaseGame(entry)) continue;
    const candidate = toCandidate(entry);
    if (seen.has(candidate.titleId)) continue;
    seen.add(candidate.titleId);
    candidates.push(candidate);
  }
  return { candidates, entryCount: Object.keys(raw).length, fromCache };
}

export async function writeCandidateCache(file: string, candidates: CandidateTitle[]): Promise<void> {
  await writeJson(file, { generatedAt: new Date().toISOString(), candidates });
}

/**
 * 港服中文索引（TitleDB `HK.zh.json`，约 50 MB）只用来补中文名：
 * 键是应用 id，值是官方繁体/简体中文标题。命中后再走人工 `data/catalog-zh.json` 覆盖。
 */
export const DEFAULT_TITLEDB_ZH_URL = 'https://raw.githubusercontent.com/blawar/titledb/master/HK.zh.json';

const CJK_PATTERN = /[\u3400-\u9fff]/;

/** 港服索引是繁体中文，转成大陆简体；同时把任天堂官方译名里的常见差异统一。 */
const toSimplified = Converter({ from: 'hk', to: 'cn' });
const ZH_TERM_REPLACEMENTS: Array<[RegExp, string]> = [
  [/玛利欧/g, '马力欧'],
  [/玛利奥/g, '马力欧'],
  [/马力欧赛车/g, '马力欧卡丁车'],
  [/创作家/g, '创作家'],
  [/萨尔达/g, '塞尔达'],
];

export function localizeZhTitle(name: string): string {
  let result = toSimplified(name);
  for (const [pattern, replacement] of ZH_TERM_REPLACEMENTS) result = result.replace(pattern, replacement);
  return result;
}

/**
 * 港服索引里混着多种命名：`超級瑪利歐RPG`、`Super Mario Maker 2（超級瑪利歐創作家 2）`、
 * `《瑪利歐 + 瘋狂兔子 王國之戰》- 英中版`。这里只保留真正的中文标题。
 */
export function normalizeZhTitle(raw: string | null | undefined): string | null {
  let name = cleanTitle(raw ?? '');
  if (!name) return null;
  // 先去掉地区 / 语言后缀，避免把「（美版）」误当成标题。
  name = name
    .replace(/[（(]\s*(美版|日版|港版|欧版|国行|亚洲版|欧洲版)\s*[）)]/g, '')
    .replace(/[-–—]\s*(英中|中英|中文|英文)版?\s*$/g, '')
    .trim();
  const paren = name.match(/[（(]([^）)]*)[）)]\s*$/);
  const outside = name.replace(/[（(][^）)]*[）)]/g, '');
  if (paren?.[1] && CJK_PATTERN.test(paren[1]) && !CJK_PATTERN.test(outside)) {
    name = paren[1].trim();
  }
  name = name.replace(/[《》]/g, '').trim();
  if (!name || !CJK_PATTERN.test(name)) return null;
  const cjkCount = (name.match(/[\u3400-\u9fff]/g) ?? []).length;
  if (cjkCount / name.length < 0.3) return null;
  return localizeZhTitle(name);
}

export async function loadTitleDbChineseNames(options: {
  cacheFile: string;
  url?: string;
  refresh?: boolean;
  maxAgeMs?: number;
}): Promise<Map<string, string>> {
  const url = options.url ?? DEFAULT_TITLEDB_ZH_URL;
  const maxAge = options.maxAgeMs ?? 7 * 24 * 60 * 60 * 1000;
  let usable = false;
  try {
    const stat = await fs.stat(options.cacheFile);
    usable = Date.now() - stat.mtimeMs < maxAge;
  } catch {
    usable = false;
  }

  if (!usable || options.refresh) {
    try {
      const response = await fetch(url, {
        headers: { 'user-agent': 'cardradar-catalog-expander' },
        signal: AbortSignal.timeout(180_000),
      });
      if (!response.ok) throw new Error(`TitleDB zh HTTP ${response.status}`);
      await fs.mkdir(path.dirname(options.cacheFile), { recursive: true });
      await fs.writeFile(options.cacheFile, await response.text());
    } catch (error) {
      console.warn(`[titledb] 中文索引下载失败，使用本地缓存：${(error as Error).message}`);
    }
  }

  let raw: Record<string, TitleDbEntry>;
  try {
    raw = JSON.parse(await fs.readFile(options.cacheFile, 'utf8')) as Record<string, TitleDbEntry>;
  } catch {
    return new Map();
  }

  const names = new Map<string, string>();
  for (const entry of Object.values(raw) as Array<TitleDbEntry | null>) {
    if (!entry?.id) continue;
    const name = normalizeZhTitle(entry.name);
    if (!name) continue;
    names.set(entry.id.toUpperCase(), name);
  }
  return names;
}
