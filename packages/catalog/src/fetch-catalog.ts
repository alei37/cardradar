import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import type { Game } from '@cardradar/shared';
import { SEED_GAMES, type SeedGame } from './seed.js';
import { fetchNlibGame, type NlibGame } from './providers/nintendo.js';
import { fetchMetacriticGame, type MetacriticGame } from './providers/metacritic.js';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const DATA_DIR = path.join(ROOT, 'data');
const MEDIA_DIR = path.join(DATA_DIR, 'media');
const CACHE_DIR = path.join(DATA_DIR, '.cache', 'meta');
const FORCE = process.argv.includes('--refresh');
const CUSTOM_COVER_SLUGS = new Set(['persona-5-royal', 'hades', 'stardew-valley']);
let TRAILER_MAP: Record<string, { provider?: string; url?: string; bvid?: string; title?: string; channel?: string }> = {};

async function mapLimit<T, R>(items: T[], limit: number, task: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  async function worker(): Promise<void> {
    while (true) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) return;
      results[index] = await task(items[index]!, index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return results;
}

async function getJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8')) as T;
  } catch {
    return null;
  }
}

async function getNlib(seed: SeedGame): Promise<NlibGame> {
  const cacheFile = path.join(CACHE_DIR, `nlib-${seed.slug}.json`);
  if (!FORCE) {
    const cached = await getJson<NlibGame>(cacheFile);
    if (cached?.name) return cached;
  }
  const data = await fetchNlibGame(seed.tid);
  await fs.mkdir(CACHE_DIR, { recursive: true });
  await fs.writeFile(cacheFile, JSON.stringify(data));
  return data;
}

async function getMetacritic(seed: SeedGame): Promise<MetacriticGame> {
  const cacheFile = path.join(CACHE_DIR, `mc-${seed.slug}.json`);
  if (!FORCE) {
    const cached = await getJson<MetacriticGame>(cacheFile);
    if (cached?.slug) return cached;
  }
  const data = await fetchMetacriticGame(seed.mcSlug);
  await fs.mkdir(CACHE_DIR, { recursive: true });
  await fs.writeFile(cacheFile, JSON.stringify(data));
  return data;
}

async function downloadAndProcess(
  url: string | undefined | null,
  outputBase: string,
  options: { width: number; height?: number; quality?: number; fit?: 'cover' | 'inside'; preserveExisting?: boolean },
): Promise<string | undefined> {
  if (!url) return undefined;
  const outputFile = `${outputBase}.webp`;
  if (options.preserveExisting || !FORCE) {
    try {
      await fs.access(outputFile);
      return `/media/${path.basename(outputFile)}`;
    } catch {
      // not cached yet
    }
  }
  try {
    const response = await fetch(url, {
      headers: {
        'user-agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',
      },
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const buffer = Buffer.from(await response.arrayBuffer());
    await sharp(buffer)
      .rotate()
      .resize({
        width: options.width,
        height: options.height,
        fit: options.fit ?? 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: options.quality ?? 78 })
      .toFile(outputFile);
    return `/media/${path.basename(outputFile)}`;
  } catch (error) {
    console.warn(`[media] failed ${url}: ${(error as Error).message}`);
    return undefined;
  }
}

async function buildGame(seed: SeedGame): Promise<Game> {
  const [nlib, mc] = await Promise.all([getNlib(seed), getMetacritic(seed)]);
  const base = path.join(MEDIA_DIR, seed.slug);

  const [cover, coverSmall, banner, icon, screen1, screen2] = await Promise.all([
    downloadAndProcess(mc.coverUrl, `${base}-cover`, { width: 600, height: 900, fit: 'cover', quality: 80, preserveExisting: CUSTOM_COVER_SLUGS.has(seed.slug) }),
    downloadAndProcess(mc.coverUrl, `${base}-cover-small`, { width: 380, height: 570, fit: 'cover', quality: 76, preserveExisting: CUSTOM_COVER_SLUGS.has(seed.slug) }),
    downloadAndProcess(nlib.banner, `${base}-banner`, { width: 1280, height: 720, fit: 'cover', quality: 76 }),
    downloadAndProcess(nlib.icon, `${base}-icon`, { width: 256, height: 256, fit: 'cover', quality: 80 }),
    downloadAndProcess(nlib.screens?.screenshots?.[0], `${base}-screen-1`, { width: 960, fit: 'inside', quality: 76 }),
    downloadAndProcess(nlib.screens?.screenshots?.[1], `${base}-screen-2`, { width: 960, fit: 'inside', quality: 76 }),
  ]);

  const trailer = TRAILER_MAP[seed.slug];
  return {
    id: seed.tid,
    slug: seed.slug,
    titleZh: seed.titleZh,
    titleOriginal: seed.titleOriginal,
    aliases: [seed.titleOriginal, nlib.name].filter(Boolean),
    platform: 'switch',
    releaseDate: nlib.releaseDate ?? mc.publicationDate ?? seed.releaseDate,
    developer: nlib.developer ?? mc.developer,
    publisher: nlib.publisher ?? mc.publisher,
    genres: nlib.category?.length ? nlib.category : mc.genres,
    descriptionZh: seed.descriptionZh,
    descriptionOriginal: nlib.description || mc.description,
    descriptionSource: 'Nintendo eShop via Nlib + 人工中文摘要',
    media: {
      cover: cover ?? mc.coverUrl,
      coverSmall: coverSmall ?? cover ?? mc.coverUrl,
      banner: banner ?? nlib.banner ?? undefined,
      icon: icon ?? nlib.icon ?? undefined,
      screenshots: [screen1, screen2].filter((value): value is string => Boolean(value)),
    },
    trailerUrl: trailer?.url,
    trailerTitle: trailer?.title,
    trailerSource: trailer?.channel,
    officialUrl: `https://www.nintendo.com/us/search/?q=${encodeURIComponent(seed.titleOriginal)}`,
    metacritic: {
      score: mc.score,
      url: mc.url,
      reviewCount: mc.reviewCount,
      sentiment: mc.sentiment,
      source: 'metacritic',
      fetchedAt: new Date().toISOString(),
      platformName: mc.platformName ?? 'Nintendo Switch',
    },
    titleId: seed.tid,
    nsuId: nlib.nsuId != null ? String(nlib.nsuId) : undefined,
    featured: seed.featured ?? false,
    tracked: true,
  };
}

async function main(): Promise<void> {
  TRAILER_MAP = (await getJson<Record<string, { provider?: string; url?: string; bvid?: string; title?: string; channel?: string }>>(path.join(DATA_DIR, 'trailers.json'))) ?? {};
  await fs.mkdir(MEDIA_DIR, { recursive: true });
  await fs.mkdir(CACHE_DIR, { recursive: true });
  console.log(`Fetching ${SEED_GAMES.length} games...`);
  let completed = 0;
  const games = await mapLimit(SEED_GAMES, 4, async (seed) => {
    try {
      const game = await buildGame(seed);
      completed += 1;
      console.log(`[${completed}/${SEED_GAMES.length}] ${seed.titleZh}`);
      return game;
    } catch (error) {
      console.error(`[catalog] ${seed.slug} failed:`, error);
      return null;
    }
  });

  const valid = games.filter((game): game is Game => Boolean(game));
  const catalogPath = path.join(DATA_DIR, 'catalog.json');
  let existingCount = 0;
  try {
    const existing = JSON.parse(await fs.readFile(catalogPath, 'utf8')) as { games?: unknown[] };
    existingCount = Array.isArray(existing.games) ? existing.games.length : 0;
  } catch {
    // No existing catalog is fine; this is a first-time bootstrap.
  }
  if (valid.length < existingCount && !process.argv.includes('--force')) {
    console.error(
      `[catalog] Refusing to overwrite ${existingCount}-game catalog with ${valid.length} fetched games; pass --force to rebuild intentionally.`,
    );
    process.exitCode = 1;
    return;
  }
  const payload = {
    fetchedAt: new Date().toISOString(),
    games: valid,
  };
  await fs.writeFile(catalogPath, `${JSON.stringify(payload, null, 2)}\n`);
  console.log(`Wrote ${valid.length} games to data/catalog.json`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
