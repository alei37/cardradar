#!/usr/bin/env node
/**
 * Incrementally expand `data/catalog.json` with the wider Switch / Switch 2
 * eShop catalogue.
 *
 * Data flow:
 *   TitleDB index  ->  candidate titles (base games only, popularity ranked)
 *   Nlib           ->  release date, publisher, genres, banner, icon, screenshots
 *   Metacritic     ->  box art (2:3), critic score, canonical slug
 *   sharp          ->  WebP media written to data/media (or --media-dir)
 *   catalog.json   ->  merged incrementally, hand-written fields never overwritten
 *
 * Usage:
 *   pnpm catalog:expand -- --limit=20
 *   pnpm catalog:expand -- --limit=10 --dry-run
 *   pnpm catalog:expand -- --platform=switch2 --title-ids=0100ABCD00123000
 *   pnpm catalog:expand -- --media-dir=/mnt/media/cardradar
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import type { Game, Platform } from '@cardradar/shared';
import { defaultCardTypeForPlatform } from '@cardradar/shared';
import { downloadImage, mapLimit, readJson, writeJson } from './media.js';
import { fetchNlibChineseName, fetchNlibGame } from './providers/nintendo.js';
import { fetchMetacriticGame } from './providers/metacritic.js';
import { searchMetacriticGame } from './providers/metacritic-search.js';
import {
  cleanTitle,
  loadTitleDbCandidates,
  loadTitleDbChineseNames,
  type CandidateTitle,
} from './providers/titledb.js';
import { POPULAR_TITLES } from './popular.js';
import { classifyParty, classifyPopularity } from './classify.js';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const DATA_DIR = path.join(ROOT, 'data');
const CATALOG_PATH = path.join(DATA_DIR, 'catalog.json');
const MEDIA_DIR = path.join(DATA_DIR, 'media');
const CACHE_DIR = path.join(DATA_DIR, '.cache');
const TITLEDB_CACHE = path.join(CACHE_DIR, 'titledb', 'US.en.json');
const TITLEDB_ZH_CACHE = path.join(CACHE_DIR, 'titledb', 'HK.zh.json');
const STATE_PATH = path.join(CACHE_DIR, 'expand-state.json');
const META_CACHE_DIR = path.join(CACHE_DIR, 'expand');
const MANUAL_ZH_PATH = path.join(DATA_DIR, 'catalog-zh.json');
const MANUAL_CANDIDATES_PATH = path.join(DATA_DIR, 'catalog-candidates.json');
const FAILURES_PATH = path.join(DATA_DIR, 'catalog-expand-failures.json');
const UNMATCHED_PATH = path.join(DATA_DIR, 'unmatched-candidates.json');

/** Titles that are not sellable cartridges, or that we never want in the shelf. */
const SKIP_PATTERNS =
  /\b(nintendo switch online|youtube|hulu|twitch|demo|trial version|soundtrack|art ?book|artbook|digital comic|guide ?book|manual|theme|avatar|mii|test|network test|beta|labo|media review|pre-launch online tournament|splatfest world premiere|global testfire|digital contents|special trial|friend's pass|kiosk)\b/i;

/** eShop lists every localisation of old ROM re-releases as its own entry. */
const LANGUAGE_PREFIX = /^\((english|spanish|french|german|italian|japanese|korean|chinese|dutch|portuguese|russian)\b/i;

/** Rough popularity signal: recognisable franchises first, then everything else. */
const POPULAR_FRANCHISES = [
  'mario', 'zelda', 'pokemon', 'pokémon', 'animal crossing', 'splatoon', 'kirby', 'metroid',
  'fire emblem', 'xenoblade', 'smash', 'pikmin', 'donkey kong', 'luigi', 'yoshi', 'bayonetta',
  'monster hunter', 'dragon quest', 'final fantasy', 'persona', 'shin megami', 'resident evil',
  'hollow knight', 'hades', 'stardew', 'minecraft', 'sonic', 'crash', 'rayman', 'doom',
  'skyrim', 'witcher', 'dark souls', 'elden ring', 'nier', 'octopath', 'bravely', 'tactics',
  'naruto', 'one piece', 'dragon ball', 'ace attorney', 'ring fit', 'just dance', 'cuphead',
  'celeste', 'ori ', 'undertale', 'terraria', 'mario + rabbids', 'hyrule warriors', 'atempo',
];

interface CliOptions {
  limit: number;
  dryRun: boolean;
  platform: 'switch' | 'switch2' | 'all';
  mediaDir: string;
  refresh: boolean;
  concurrency: number;
  sort: 'popular' | 'release' | 'name';
  titleIds: string[];
}

function parseArgs(argv: string[]): CliOptions {
  const get = (name: string): string | undefined => {
    const prefix = `--${name}=`;
    const hit = argv.find((value) => value.startsWith(prefix));
    return hit ? hit.slice(prefix.length) : undefined;
  };
  const platformRaw = (get('platform') ?? 'switch').toLowerCase();
  const platform = platformRaw === 'switch2' || platformRaw === 'all' ? platformRaw : 'switch';
  const sortRaw = (get('sort') ?? 'popular').toLowerCase();
  const sort = sortRaw === 'release' || sortRaw === 'name' ? sortRaw : 'popular';
  const limitRaw = Number(get('limit') ?? 20);
  const concurrencyRaw = Number(get('concurrency') ?? 3);
  return {
    limit: Number.isFinite(limitRaw) && limitRaw > 0 ? Math.floor(limitRaw) : 20,
    dryRun: argv.includes('--dry-run'),
    platform,
    mediaDir: get('media-dir') ? path.resolve(get('media-dir')!) : MEDIA_DIR,
    refresh: argv.includes('--refresh'),
    concurrency: Number.isFinite(concurrencyRaw) && concurrencyRaw > 0 ? Math.min(6, Math.floor(concurrencyRaw)) : 3,
    sort,
    titleIds: (get('title-ids') ?? '')
      .split(',')
      .map((value) => value.trim().toUpperCase())
      .filter(Boolean),
  };
}

function isSwitch2TitleId(titleId: string): boolean {
  return /^0400[0-9A-F]{12}$/i.test(titleId);
}

function slugify(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[™®©℠]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 60)
    .replace(/-+$/, '');
}

function uniqueSlug(base: string, titleId: string, taken: Set<string>): string {
  const fallback = `switch-${titleId.slice(-8).toLowerCase()}`;
  let slug = base || fallback;
  if (!taken.has(slug)) return slug;
  const suffix = titleId.slice(-4).toLowerCase();
  slug = `${slug}-${suffix}`;
  let index = 2;
  while (taken.has(slug)) {
    slug = `${base || fallback}-${suffix}-${index}`;
    index += 1;
  }
  return slug;
}

function buildAliases(titleOriginal: string, titleZh: string, nlibName?: string | null): string[] {
  const values = new Set<string>();
  for (const raw of [titleOriginal, titleZh, nlibName ?? '']) {
    const text = cleanTitle(raw);
    if (!text) continue;
    values.add(text);
    if (text.includes(':')) values.add(text.replace(/:/g, ''));
    if (text.includes(' - ')) values.add(text.replace(/ - /g, ': '));
    const noSubtitle = text.split(':')[0]?.trim();
    if (noSubtitle && noSubtitle.length >= 4 && noSubtitle !== text) values.add(noSubtitle);
  }
  return Array.from(values);
}

const POPULAR_INDEX = new Map(
  POPULAR_TITLES.map((title, index) => [title.toLowerCase().replace(/[™®©℠]/g, '').trim(), index]),
);

function curatedRank(name: string): number | undefined {
  const normalized = name.toLowerCase().replace(/[™®©℠]/g, '').trim();
  const exact = POPULAR_INDEX.get(normalized);
  if (exact != null) return exact;
  // Prefix match: "The Legend of Zelda: Breath of the Wild (Deluxe)" should
  // still resolve to the curated entry.
  for (const [title, index] of POPULAR_INDEX) {
    if (normalized.startsWith(title) || title.startsWith(normalized)) return index + 1000;
  }
  return undefined;
}

function popularityScore(candidate: CandidateTitle): number {
  const curated = curatedRank(candidate.name);
  if (curated != null) return 10_000 - curated;
  let score = 0;
  const name = candidate.name.toLowerCase();
  if (/^nintendo$/i.test(candidate.publisher ?? '')) score += 40;
  for (const franchise of POPULAR_FRANCHISES) {
    if (name.includes(franchise)) {
      score += 25;
      break;
    }
  }
  if (candidate.releaseDate) {
    const year = Number(candidate.releaseDate.slice(0, 4));
    if (Number.isFinite(year)) score += Math.max(0, year - 2016);
  }
  return score;
}

function sortCandidates(candidates: CandidateTitle[], sort: CliOptions['sort']): CandidateTitle[] {
  const list = [...candidates];
  if (sort === 'name') {
    return list.sort((a, b) => a.name.localeCompare(b.name, 'en'));
  }
  if (sort === 'release') {
    return list.sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? '') || a.name.localeCompare(b.name, 'en'));
  }
  return list.sort((a, b) => {
    const delta = popularityScore(b) - popularityScore(a);
    if (delta !== 0) return delta;
    return (b.releaseDate ?? '').localeCompare(a.releaseDate ?? '');
  });
}

interface CandidateMetadata {
  titleId: string;
  slug: string;
  titleOriginal: string;
  titleZh: string;
  nlib?: Awaited<ReturnType<typeof fetchNlibGame>>;
  mcSlug?: string;
  coverUrl?: string;
  score?: number | null;
  reviewCount?: number;
  sentiment?: string;
  platformName?: string;
  mcUrl?: string;
}

async function resolveCandidate(
  candidate: CandidateTitle,
  options: CliOptions,
  manualZh: Record<string, string>,
  zhNames: Map<string, string>,
): Promise<CandidateMetadata> {
  const cacheFile = path.join(META_CACHE_DIR, `${candidate.titleId}.json`);
  const cached = options.refresh ? null : await readJson<CandidateMetadata>(cacheFile);
  if (cached?.slug) return cached;

  const nlib = await fetchNlibGame(candidate.titleId).catch((error: unknown) => {
    console.warn(`[nlib] ${candidate.titleId} failed: ${(error as Error).message}`);
    return null;
  });

  const titleOriginal = cleanTitle(nlib?.name ?? candidate.name);
  // 中文名优先级：人工映射 > 港服中文索引 > Nlib 中文接口 > 英文原名
  const nlibZh = zhNames.has(candidate.titleId) ? null : await fetchNlibChineseName(candidate.titleId);
  const titleZh =
    manualZh[candidate.titleId] ??
    manualZh[titleOriginal] ??
    zhNames.get(candidate.titleId) ??
    nlibZh ??
    titleOriginal;

  const search = await searchMetacriticGame(titleOriginal);
  let score: number | null = null;
  let reviewCount: number | undefined;
  let sentiment: string | undefined;
  let platformName: string | undefined;
  let mcUrl: string | undefined;
  let coverUrl = search?.coverUrl;
  let mcSlug = search?.slug;

  if (search?.slug) {
    const detail = await fetchMetacriticGame(search.slug).catch(() => null);
    if (detail) {
      score = detail.score;
      reviewCount = detail.reviewCount;
      sentiment = detail.sentiment;
      platformName = detail.platformName;
      mcUrl = detail.url;
      coverUrl = detail.coverUrl ?? coverUrl;
      mcSlug = detail.slug;
    }
  }

  const metadata: CandidateMetadata = {
    titleId: candidate.titleId,
    slug: slugify(titleOriginal),
    titleOriginal,
    titleZh,
    nlib: nlib ?? undefined,
    mcSlug,
    coverUrl,
    score,
    reviewCount,
    sentiment,
    platformName,
    mcUrl,
  };
  if (!options.dryRun) await writeJson(cacheFile, metadata);
  return metadata;
}

interface BuildResult {
  game?: Game;
  reason?: string;
}

async function buildGame(
  candidate: CandidateTitle,
  metadata: CandidateMetadata,
  options: CliOptions,
  takenSlugs: Set<string>,
): Promise<BuildResult> {
  const nlib = metadata.nlib;
  const slug = uniqueSlug(metadata.slug, candidate.titleId, takenSlugs);
  const platform: Platform =
    options.platform === 'switch2' || isSwitch2TitleId(candidate.titleId) ? 'switch2' : 'switch';
  // `outputBase` is a bare file prefix: downloadImage joins it onto mediaDir.
  const base = slug;

  // Box art is the only media we insist on: without it the shelf card looks broken.
  if (!metadata.coverUrl && options.dryRun) {
    return { reason: 'no-cover' };
  }

  const deps = { sharp, mediaDir: options.mediaDir, skipIfExists: true };
  const [cover, coverSmall, banner, icon, screen1, screen2] = options.dryRun
    ? [undefined, undefined, undefined, undefined, undefined, undefined]
    : await Promise.all([
        downloadImage(deps, metadata.coverUrl, `${base}-cover`, { width: 600, height: 900, fit: 'cover', quality: 80 }),
        downloadImage(deps, metadata.coverUrl, `${base}-cover-small`, { width: 380, height: 570, fit: 'cover', quality: 76 }),
        downloadImage(deps, nlib?.banner, `${base}-banner`, { width: 1280, height: 720, fit: 'cover', quality: 76 }),
        downloadImage(deps, nlib?.icon, `${base}-icon`, { width: 256, height: 256, fit: 'cover', quality: 80 }),
        downloadImage(deps, nlib?.screens?.screenshots?.[0], `${base}-screen-1`, { width: 960, fit: 'inside', quality: 76 }),
        downloadImage(deps, nlib?.screens?.screenshots?.[1], `${base}-screen-2`, { width: 960, fit: 'inside', quality: 76 }),
      ]);

  if (!options.dryRun && !cover) {
    return { reason: 'cover-download-failed' };
  }

  const game: Game = {
    id: candidate.titleId,
    slug,
    titleZh: metadata.titleZh,
    titleOriginal: metadata.titleOriginal,
    aliases: buildAliases(metadata.titleOriginal, metadata.titleZh, nlib?.name),
    platform,
    cardType: defaultCardTypeForPlatform(platform),
    cardTypes: [defaultCardTypeForPlatform(platform)],
    party: classifyParty(nlib?.publisher ?? candidate.publisher, nlib?.developer),
    popularity: classifyPopularity(
      metadata.titleOriginal,
      nlib?.publisher ?? candidate.publisher,
      nlib?.developer,
    ),
    releaseDate: nlib?.releaseDate ?? candidate.releaseDate,
    developer: nlib?.developer ?? undefined,
    publisher: nlib?.publisher ?? candidate.publisher,
    genres: nlib?.category?.length ? nlib.category : candidate.genres,
    descriptionOriginal: nlib?.description ?? undefined,
    descriptionSource: nlib ? 'Nintendo eShop via Nlib' : 'TitleDB',
    media: {
      cover,
      coverSmall: coverSmall ?? cover,
      banner: banner ?? undefined,
      icon: icon ?? undefined,
      screenshots: [screen1, screen2].filter((value): value is string => Boolean(value)),
    },
    officialUrl: nlib?.nsuId
      ? `https://www.nintendo.com/us/store/products/${slug}/`
      : `https://www.nintendo.com/us/search/?q=${encodeURIComponent(metadata.titleOriginal)}`,
    metacritic: metadata.mcSlug
      ? {
          score: metadata.score ?? null,
          url: metadata.mcUrl ?? `https://www.metacritic.com/game/${metadata.mcSlug}/`,
          reviewCount: metadata.reviewCount,
          sentiment: metadata.sentiment,
          source: 'metacritic',
          fetchedAt: new Date().toISOString(),
          platformName: metadata.platformName ?? 'Nintendo Switch',
        }
      : undefined,
    titleId: candidate.titleId,
    nsuId: nlib?.nsuId != null ? String(nlib.nsuId) : undefined,
    featured: false,
    tracked: true,
  };
  return { game };
}

/**
 * Merge freshly built games into the catalogue.
 *
 * Rules that protect hand-made data:
 *   - an existing title id always wins; we only fill *missing* fields
 *   - `titleZh`, `descriptionZh`, `trailerUrl`, `featured` and existing media
 *     are never overwritten
 *   - existing entries keep their order, new ones are appended newest-first
 */
export function mergeCatalog(existing: Game[], incoming: Game[]): { games: Game[]; added: Game[] } {
  const byId = new Map(existing.map((game) => [game.id, { ...game }]));
  const takenSlugs = new Set(existing.map((game) => game.slug));
  const added: Game[] = [];

  for (const game of incoming) {
    const current = byId.get(game.id);
    if (current) {
      const merged: Game = { ...current };
      if (!merged.cardType) merged.cardType = game.cardType;
      if (!merged.cardTypes?.length) merged.cardTypes = game.cardTypes;
      if (!merged.party) merged.party = game.party;
      if (!merged.popularity) merged.popularity = game.popularity;
      if (!merged.releaseDate) merged.releaseDate = game.releaseDate;
      if (!merged.publisher) merged.publisher = game.publisher;
      if (!merged.developer) merged.developer = game.developer;
      if (!merged.genres?.length) merged.genres = game.genres;
      if (!merged.media?.cover && game.media?.cover) merged.media = game.media;
      if (!merged.metacritic && game.metacritic) merged.metacritic = game.metacritic;
      byId.set(game.id, merged);
      continue;
    }
    const slug = takenSlugs.has(game.slug) ? uniqueSlug(game.slug, game.id, takenSlugs) : game.slug;
    const next = { ...game, slug };
    takenSlugs.add(slug);
    byId.set(game.id, next);
    added.push(next);
  }

  const keptExisting = existing.map((game) => byId.get(game.id)!).filter(Boolean);
  const fresh = added
    .slice()
    .sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? '') || a.titleOriginal.localeCompare(b.titleOriginal));
  return { games: [...keptExisting, ...fresh], added };
}

interface ExpandState {
  done: Record<string, { status: 'added' | 'skipped' | 'failed'; slug?: string; reason?: string; at: string }>;
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  const startedAt = Date.now();
  console.log(
    `[expand] platform=${options.platform} limit=${options.limit} sort=${options.sort} dryRun=${options.dryRun} media=${options.mediaDir}`,
  );

  const catalogFile = (await readJson<{ games?: Game[] }>(CATALOG_PATH)) ?? { games: [] };
  const existing = catalogFile.games ?? [];
  const existingIds = new Set(existing.map((game) => game.id.toUpperCase()));
  const existingSlugs = new Set(existing.map((game) => game.slug));
  const manualZh = (await readJson<Record<string, string>>(MANUAL_ZH_PATH)) ?? {};
  const zhNames = await loadTitleDbChineseNames({ cacheFile: TITLEDB_ZH_CACHE, refresh: options.refresh });
  if (zhNames.size > 0) console.log(`[expand] 港服中文索引命中 ${zhNames.size} 条可用的中文标题`);
  const state: ExpandState = (await readJson<ExpandState>(STATE_PATH)) ?? { done: {} };

  let candidates: CandidateTitle[];
  let source: string;
  if (options.titleIds.length > 0) {
    candidates = options.titleIds.map((titleId) => ({ titleId, name: titleId, genres: [] }));
    source = 'title-ids';
  } else {
    const manual = await readJson<{ candidates?: CandidateTitle[] }>(MANUAL_CANDIDATES_PATH);
    if (manual?.candidates?.length) {
      candidates = manual.candidates;
      source = 'data/catalog-candidates.json';
    } else {
      const loaded = await loadTitleDbCandidates({
        cacheFile: TITLEDB_CACHE,
        refresh: options.refresh,
      });
      candidates = loaded.candidates;
      source = `TitleDB${loaded.fromCache ? '（本地缓存）' : '（刚下载）'} · ${loaded.entryCount} 条原始记录`;
    }
  }
  console.log(`[expand] source: ${source} · ${candidates.length} 个候选底座`);

  const filtered = candidates.filter((candidate) => {
    if (existingIds.has(candidate.titleId)) return false;
    if (SKIP_PATTERNS.test(candidate.name)) return false;
    if (LANGUAGE_PREFIX.test(candidate.name)) return false;
    if (options.titleIds.length === 0) {
      if (options.platform === 'switch2') return isSwitch2TitleId(candidate.titleId);
      if (options.platform === 'switch' && isSwitch2TitleId(candidate.titleId)) return false;
    }
    return true;
  });
  const ordered = sortCandidates(filtered, options.sort);
  const resumeSkipped = options.refresh ? 0 : ordered.filter((candidate) => state.done[candidate.titleId]?.status === 'added').length;
  const pending = ordered.filter((candidate) => options.refresh || state.done[candidate.titleId]?.status !== 'added');
  const picked = pending.slice(0, options.limit);

  console.log(
    `[expand] ${filtered.length} 个候选未在目录中（已跳过 ${resumeSkipped} 个历史成功项），本轮处理 ${picked.length} 个`,
  );

  if (picked.length === 0) {
    console.log('[expand] nothing to do');
    return;
  }

  const takenSlugs = new Set([...existingSlugs]);
  const built: Game[] = [];
  const failures: { titleId: string; name: string; reason: string }[] = [];
  let index = 0;

  await mapLimit(picked, options.concurrency, async (candidate) => {
    index += 1;
    const position = index;
    try {
      const metadata = await resolveCandidate(candidate, options, manualZh, zhNames);
      const result = await buildGame(candidate, metadata, options, takenSlugs);
      if (!result.game) {
        failures.push({ titleId: candidate.titleId, name: candidate.name, reason: result.reason ?? 'unknown' });
        console.log(`[expand] ${position}/${picked.length} ✗ ${candidate.name} (${result.reason})`);
        state.done[candidate.titleId] = { status: 'failed', reason: result.reason, at: new Date().toISOString() };
        return;
      }
      built.push(result.game);
      state.done[candidate.titleId] = {
        status: 'added',
        slug: result.game.slug,
        at: new Date().toISOString(),
      };
      console.log(
        `[expand] ${position}/${picked.length} ✓ ${result.game.titleZh} · ${result.game.slug}` +
          (result.game.metacritic?.score ? ` · MC ${result.game.metacritic.score}` : ''),
      );
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      failures.push({ titleId: candidate.titleId, name: candidate.name, reason });
      state.done[candidate.titleId] = { status: 'failed', reason, at: new Date().toISOString() };
      console.log(`[expand] ${position}/${picked.length} ✗ ${candidate.name} (${reason})`);
    }
  });

  const { games, added } = mergeCatalog(existing, built);

  const unmatched = await readJson<{ normalizedTitle?: string; title?: string; count?: number }[]>(UNMATCHED_PATH);
  const unmatchedCount = Array.isArray(unmatched) ? unmatched.length : 0;

  console.log(
    [
      '',
      '[expand] summary',
      `  已有目录        ${existing.length}`,
      `  本轮新增        ${added.length}`,
      `  合并后总数      ${games.length}`,
      `  失败            ${failures.length}`,
      `  未匹配候选池    ${unmatchedCount}`,
      `  耗时            ${((Date.now() - startedAt) / 1000).toFixed(1)}s`,
    ].join('\n'),
  );

  if (options.dryRun) {
    console.log('[expand] --dry-run：不写入 catalog.json / 图片 / 状态文件');
    if (added.length > 0) {
      console.log('[expand] 会新增：');
      for (const game of added) {
        console.log(`  - ${game.titleZh} (${game.titleOriginal}) · ${game.slug}`);
      }
    }
    return;
  }

  await writeJson(CATALOG_PATH, {
    fetchedAt: new Date().toISOString(),
    games,
  });
  await writeJson(STATE_PATH, state);
  if (failures.length > 0) {
    const previous = (await readJson<{ titleId: string; name?: string; reason?: string; at?: string }[]>(FAILURES_PATH)) ?? [];
    const merged = new Map(previous.map((entry) => [entry.titleId, entry]));
    for (const failure of failures) merged.set(failure.titleId, { ...failure, at: new Date().toISOString() });
    await writeJson(FAILURES_PATH, Array.from(merged.values()));
  }
  console.log(`[expand] wrote ${games.length} games to ${path.relative(ROOT, CATALOG_PATH)}`);
}

const isEntryPoint = process.argv[1] ? path.resolve(process.argv[1]) === path.resolve(import.meta.filename) : false;
if (isEntryPoint) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
