import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import { compress } from 'hono/compress';
import { cors } from 'hono/cors';
import { etag } from 'hono/etag';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { z } from 'zod';
import { normalizeRegion, type CardType } from '@cardradar/shared';
import {
  getCommunityHistory,
  getEshopHistory,
  getGameWithPrice,
  getHistory,
  getOfferHistory,
  getObservations,
  getOffers,
  getPriceSummaries,
  getStats,
  getVariants,
  ingestEshopPrices,
  ingestObservations,
  DATA_DIR,
  listGamesWithPrice,
  openDb,
  findGame,
  ROOT,
  seedCommunityPrices,
  seedFromCatalog,
  type DB,
  type VariantFilter,
} from './db.js';

const db: DB = openDb();
const seeded = seedFromCatalog(db);
if (seeded > 0) console.log(`[seed] synced ${seeded} games from data/catalog.json`);
const communitySeeded = seedCommunityPrices(db);
if (communitySeeded > 0) console.log(`[seed] imported ${communitySeeded} community price points`);

const app = new Hono();
const WEB_DIST = path.join(ROOT, 'apps', 'web', 'dist');

app.use('*', cors({ origin: '*', allowMethods: ['GET', 'POST', 'OPTIONS'], allowHeaders: ['Content-Type', 'Authorization'] }));
// Gzip/Brotli compression for API JSON & JS/CSS/HTML assets (critical for low-bandwidth VPS)
app.use('*', compress());
app.use('/api/*', etag());

app.get('/api/health', (c) =>
  c.json({
    ok: true,
    service: 'cardradar',
    time: new Date().toISOString(),
    games: (db.prepare('SELECT COUNT(*) AS c FROM games').get() as { c: number }).c,
  }),
);

app.get('/api/stats', (c) => {
  c.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  return c.json(getStats(db));
});

function normalize(value: string): string {
  return value.toLowerCase().replace(/[\s™®©\-_:：·]/g, '');
}

function parseCardTypeQuery(value?: string): CardType | undefined {
  if (value === 'ns1' || value === 'ns2_full' || value === 'ns2_hybrid' || value === 'key_card') {
    return value;
  }
  return undefined;
}

function sortGames(games: ReturnType<typeof listGamesWithPrice>, sort: string) {
  const byScore = (a: (typeof games)[number], b: (typeof games)[number]) =>
    (b.metacritic?.score ?? -1) - (a.metacritic?.score ?? -1);
  const price = (game: (typeof games)[number]) => game.price?.finalPrice ?? Number.POSITIVE_INFINITY;
  return [...games].sort((a, b) => {
    switch (sort) {
      case 'price_asc':
        return price(a) - price(b) || byScore(a, b);
      case 'price_desc':
        return (b.price?.finalPrice ?? -1) - (a.price?.finalPrice ?? -1) || byScore(a, b);
      case 'score_desc':
        return byScore(a, b);
      case 'newest':
        return (b.releaseDate ?? '').localeCompare(a.releaseDate ?? '') || byScore(a, b);
      case 'name':
        return a.titleZh.localeCompare(b.titleZh, 'zh-CN');
      case 'featured':
      default:
        return Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || byScore(a, b);
    }
  });
}

function queryNumber(value: string | undefined): number | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

app.get('/api/games', (c) => {
  const q = c.req.query('q')?.trim() ?? '';
  const platform = c.req.query('platform');
  const genre = c.req.query('genre')?.trim() ?? '';
  const region = c.req.query('region')?.trim() ?? '';
  const cardType = parseCardTypeQuery(c.req.query('cardType'));
  const excludeKeyCard = c.req.query('excludeKeyCard') === '1' || c.req.query('excludeKeyCard') === 'true';
  const partyRaw = c.req.query('party') ?? '';
  const party = partyRaw === 'first_party' || partyRaw === 'third_party' ? partyRaw : '';
  const popularityRaw = c.req.query('popularity') ?? '';
  const popularity =
    popularityRaw === 'hot' || popularityRaw === 'normal' || popularityRaw === 'niche' ? popularityRaw : '';
  const featured = c.req.query('featured') === '1';
  const compact = c.req.query('compact') === '1';
  const minScore = queryNumber(c.req.query('minScore'));
  const maxScore = queryNumber(c.req.query('maxScore'));
  const minPrice = queryNumber(c.req.query('minPrice'));
  const maxPrice = queryNumber(c.req.query('maxPrice'));
  const sort = c.req.query('sort') ?? 'featured';

  const variantFilter: VariantFilter | undefined =
    region || cardType || excludeKeyCard
      ? { region: region || undefined, cardType, excludeKeyCard }
      : undefined;

  const allGames = listGamesWithPrice(db, variantFilter);
  let games = allGames;
  if (q) {
    const needle = normalize(q);
    games = games.filter((game) =>
      normalize([game.slug, game.titleZh, game.titleOriginal, ...(game.aliases ?? [])].join(' ')).includes(needle),
    );
  }
  if (platform) games = games.filter((game) => game.platform === platform);
  if (genre) {
    const g = genre.toLowerCase();
    games = games.filter((game) => game.genres.some((item) => item.toLowerCase() === g));
  }
  if (region) {
    const normalizedRegion = normalizeRegion(region) ?? region;
    games = games.filter((game) => game.price?.regions?.includes(normalizedRegion));
  }
  if (cardType) {
    games = games.filter((game) => game.cardType === cardType || game.price?.cardTypes?.includes(cardType));
  }
  if (excludeKeyCard) {
    games = games.filter((game) => game.cardType !== 'key_card');
  }
  if (party) games = games.filter((game) => game.party === party);
  if (popularity) games = games.filter((game) => game.popularity === popularity);
  if (featured) games = games.filter((game) => game.featured);
  if (minScore != null) games = games.filter((game) => (game.metacritic?.score ?? -1) >= minScore);
  if (maxScore != null) games = games.filter((game) => (game.metacritic?.score ?? 101) <= maxScore);
  if (minPrice != null) games = games.filter((game) => (game.price?.finalPrice ?? -1) >= minPrice);
  if (maxPrice != null) games = games.filter((game) => (game.price?.finalPrice ?? Infinity) <= maxPrice);

  games = sortGames(games, sort);

  // Compact mode strips long descriptions & screenshot arrays to cut catalog JSON payload by ~60%
  const payloadGames = compact
    ? games.map(({ descriptionOriginal: _do, descriptionSource: _ds, trailerTitle: _tt, media, ...rest }) => ({
        ...rest,
        media: {
          cover: media.cover,
          coverSmall: media.coverSmall,
          icon: media.icon,
        },
      }))
    : games;

  c.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  return c.json({
    games: payloadGames,
    stats: getStats(db),
    filters: {
      platforms: Array.from(new Set(allGames.map((game) => game.platform))),
      genres: Array.from(new Set(allGames.flatMap((game) => game.genres))).sort(),
      regions: Array.from(new Set(allGames.flatMap((game) => game.price?.regions ?? []))),
      cardTypes: Array.from(
        new Set(allGames.flatMap((game) => [game.cardType, ...(game.price?.cardTypes ?? [])]).filter(Boolean)),
      ),
      parties: ['first_party', 'third_party'],
      popularities: ['hot', 'normal', 'niche'],
    },
  });
});

app.get('/api/games/:slug', (c) => {
  const game = findGame(db, c.req.param('slug'));
  if (!game) return c.json({ error: 'NOT_FOUND', message: '游戏不存在' }, 404);
  const region = c.req.query('region')?.trim() || undefined;
  const edition = c.req.query('edition')?.trim() || undefined;
  const cardType = parseCardTypeQuery(c.req.query('cardType'));
  const excludeKeyCard = c.req.query('excludeKeyCard') === '1' || c.req.query('excludeKeyCard') === 'true';
  const filter: VariantFilter | undefined =
    region || edition || cardType || excludeKeyCard ? { region, edition, cardType, excludeKeyCard } : undefined;
  const summary = getPriceSummaries(db, filter).get(game.id) ?? null;
  c.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  return c.json({
    game: getGameWithPrice(db, game, summary),
    offers: getOffers(db, game.id, 30, filter),
    history: getHistory(db, game.id, filter),
    historyAll: getOfferHistory(db, game.id, filter),
    communityHistory: getCommunityHistory(db, game.id),
    eshopHistory: getEshopHistory(db, game.id),
    variants: getVariants(db, game.id),
    observations: getObservations(db, game.id, 40),
    stats: getStats(db),
  });
});

const externalUrl = z
  .string()
  .max(2000)
  .refine((value) => /^https?:\/\//i.test(value), { message: '只接受 http(s) 地址' });

const observationSchema = z
  .object({
    goodsId: z.string().min(2).max(80),
    gameId: z.string().max(120).optional(),
    title: z.string().min(1).max(500),
    shopName: z.string().max(200).optional(),
    url: externalUrl.optional(),
    imageUrl: externalUrl.optional(),
    listPrice: z.number().finite().nonnegative().nullable().optional(),
    finalPrice: z.number().finite().nonnegative().nullable().optional(),
    subsidy: z.boolean().optional(),
    verifiedSubsidy: z.boolean().optional(),
    couponText: z.string().max(500).optional(),
    source: z.enum(['search', 'detail', 'activity']).optional(),
    observedAt: z.string().max(50).optional(),
    region: z.string().max(40).optional(),
    edition: z.string().max(120).optional(),
    cardType: z.enum(['ns1', 'ns2_full', 'ns2_hybrid', 'key_card']).optional(),
  })
  .refine((value) => value.listPrice != null || value.finalPrice != null, {
    message: 'listPrice 和 finalPrice 至少需要一个',
  });

const ingestSchema = z.object({
  observations: z.array(observationSchema).min(1).max(1000),
});

app.post('/api/ingest/observations', async (c) => {
  const token = process.env.INGEST_TOKEN;
  if (token) {
    const auth = c.req.header('authorization') ?? '';
    const supplied = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
    if (supplied !== token) return c.json({ error: 'UNAUTHORIZED', message: 'invalid ingest token' }, 401);
  } else if (process.env.NODE_ENV === 'production') {
    return c.json({ error: 'INGEST_DISABLED', message: 'INGEST_TOKEN is not configured' }, 503);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = ingestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: 'INVALID_BODY', message: '请求格式不正确', issues: parsed.error.issues.slice(0, 10) },
      400,
    );
  }
  const result = ingestObservations(db, parsed.data.observations);
  return c.json(result);
});

const eshopIngestSchema = z.object({
  fxRates: z
    .record(
      z.string().regex(/^[A-Z]{3}$/),
      z.number().finite().positive().max(100_000),
    )
    .optional(),
  prices: z
    .array(
      z.object({
        gameId: z.string().min(1).max(120),
        country: z.string().regex(/^[A-Za-z]{2}$/),
        nsuid: z.string().max(30).nullable().optional(),
        salesStatus: z.string().min(1).max(40),
        regularPrice: z.number().finite().nonnegative().nullable().optional(),
        discountPrice: z.number().finite().nonnegative().nullable().optional(),
        currency: z.string().max(8).nullable().optional(),
        discountStart: z.string().max(50).nullable().optional(),
        discountEnd: z.string().max(50).nullable().optional(),
        observedAt: z.string().max(50).optional(),
      }),
    )
    .min(1)
    .max(1000),
});

app.post('/api/ingest/eshop-prices', async (c) => {
  const token = process.env.INGEST_TOKEN;
  if (token) {
    const auth = c.req.header('authorization') ?? '';
    const supplied = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
    if (supplied !== token) return c.json({ error: 'UNAUTHORIZED', message: 'invalid ingest token' }, 401);
  } else if (process.env.NODE_ENV === 'production') {
    return c.json({ error: 'INGEST_DISABLED', message: 'INGEST_TOKEN is not configured' }, 503);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = eshopIngestSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: 'INVALID_BODY', message: '请求格式不正确', issues: parsed.error.issues.slice(0, 10) },
      400,
    );
  }
  return c.json(ingestEshopPrices(db, parsed.data.prices, parsed.data.fxRates));
});

app.use('/media/*', async (c, next) => {
  await next();
  if (c.res.status === 200 && !(c.res.headers.get('content-type') ?? '').includes('text/html')) {
    c.header('Cache-Control', 'public, max-age=2592000, immutable');
  }
});
app.use('/assets/*', async (c, next) => {
  await next();
  if (c.res.status === 200 && !(c.res.headers.get('content-type') ?? '').includes('text/html')) {
    c.header('Cache-Control', 'public, max-age=31536000, immutable');
  }
});
app.use('/media/*', serveStatic({ root: DATA_DIR }));
app.use('*', async (c, next) => {
  await next();
  const pathname = c.req.path;
  if ((pathname === '/' || pathname === '/index.html') && c.res.status === 200) {
    c.header('Cache-Control', 'no-cache');
  }
});
app.use('/*', serveStatic({ root: WEB_DIST }));

app.notFound((c) => {
  const pathname = c.req.path;
  const isApi = pathname === '/api' || pathname.startsWith('/api/');
  const isStatic =
    pathname === '/media' ||
    pathname.startsWith('/media/') ||
    pathname === '/assets' ||
    pathname.startsWith('/assets/') ||
    /\.[a-z0-9]+$/i.test(pathname);
  if (isApi) return c.json({ error: 'NOT_FOUND' }, 404);
  if (isStatic) return c.text('Not found', 404);
  if (fs.existsSync(path.join(WEB_DIST, 'index.html'))) {
    return c.body(fs.readFileSync(path.join(WEB_DIST, 'index.html'), 'utf8'), 200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-cache',
    });
  }
  return c.text('CardRadar API is running. Web UI is not built yet.', 404);
});

app.onError((error, c) => {
  console.error('[server]', error);
  return c.json({ error: 'INTERNAL_ERROR', message: '服务器开小差了，请稍后再试' }, 500);
});

const port = Number(process.env.PORT ?? 8787);
const hostname = process.env.CARD_RADAR_HOST ?? '0.0.0.0';
serve({ fetch: app.fetch, port, hostname }, (info) => {
  console.log(`[cardradar] API + web on http://${hostname}:${info.port}`);
});
