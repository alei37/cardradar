import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  Game,
  GamePriceSummary,
  GameWithPrice,
  ListingOffer,
  PriceObservation,
  PriceObservationInput,
  PricePoint,
} from '@cardradar/shared';

export const ROOT = path.resolve(import.meta.dirname, '../../..');
try {
  process.loadEnvFile(path.join(ROOT, '.env'));
} catch {
  // No local env file is fine.
}
export const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, 'data');
export const DB_PATH = process.env.DB_PATH ? path.resolve(process.env.DB_PATH) : path.join(DATA_DIR, 'cardradar.db');
export const CATALOG_PATH = path.join(DATA_DIR, 'catalog.json');
export const MEDIA_DIR = path.join(DATA_DIR, 'media');

export type DB = DatabaseSync;

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  title_zh TEXT NOT NULL,
  title_original TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '[]',
  platform TEXT NOT NULL DEFAULT 'switch',
  release_date TEXT,
  developer TEXT,
  publisher TEXT,
  genres TEXT NOT NULL DEFAULT '[]',
  description_zh TEXT,
  description_original TEXT,
  description_source TEXT,
  media TEXT NOT NULL DEFAULT '{}',
  trailer_url TEXT,
  trailer_title TEXT,
  trailer_source TEXT,
  official_url TEXT,
  metacritic TEXT,
  title_id TEXT,
  nsu_id TEXT,
  featured INTEGER NOT NULL DEFAULT 0,
  tracked INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS listings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  goods_id TEXT UNIQUE NOT NULL,
  game_id TEXT,
  title TEXT NOT NULL,
  shop_name TEXT,
  url TEXT,
  image_url TEXT,
  region TEXT,
  edition TEXT,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  FOREIGN KEY (game_id) REFERENCES games(id)
);

CREATE TABLE IF NOT EXISTS price_observations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  goods_id TEXT NOT NULL,
  game_id TEXT,
  title TEXT NOT NULL,
  shop_name TEXT,
  url TEXT,
  image_url TEXT,
  list_price REAL,
  final_price REAL,
  subsidy INTEGER NOT NULL DEFAULT 0,
  verified_subsidy INTEGER NOT NULL DEFAULT 0,
  coupon_text TEXT,
  source TEXT NOT NULL DEFAULT 'search',
  region TEXT,
  edition TEXT,
  observed_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_obs_goods_time ON price_observations (goods_id, observed_at);
CREATE INDEX IF NOT EXISTS idx_obs_game_time ON price_observations (game_id, observed_at);

CREATE TABLE IF NOT EXISTS daily_best (
  game_id TEXT NOT NULL,
  day TEXT NOT NULL,
  list_price REAL,
  final_price REAL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (game_id, day)
);
`;

export function openDb(dbPath = DB_PATH): DB {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA);
  return db;
}

function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string' || !value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function gameFromRow(row: Record<string, unknown>): Game {
  return {
    id: String(row.id),
    slug: String(row.slug),
    titleZh: String(row.title_zh),
    titleOriginal: String(row.title_original),
    aliases: parseJson<string[]>(row.aliases, []),
    platform: row.platform === 'switch2' ? 'switch2' : 'switch',
    releaseDate: row.release_date ? String(row.release_date) : undefined,
    developer: row.developer ? String(row.developer) : undefined,
    publisher: row.publisher ? String(row.publisher) : undefined,
    genres: parseJson<string[]>(row.genres, []),
    descriptionZh: row.description_zh ? String(row.description_zh) : undefined,
    descriptionOriginal: row.description_original ? String(row.description_original) : undefined,
    descriptionSource: row.description_source ? String(row.description_source) : undefined,
    media: parseJson<Game['media']>(row.media, {}),
    trailerUrl: row.trailer_url ? String(row.trailer_url) : undefined,
    trailerTitle: row.trailer_title ? String(row.trailer_title) : undefined,
    trailerSource: row.trailer_source ? String(row.trailer_source) : undefined,
    officialUrl: row.official_url ? String(row.official_url) : undefined,
    metacritic: parseJson<Game['metacritic']>(row.metacritic, undefined),
    titleId: row.title_id ? String(row.title_id) : undefined,
    nsuId: row.nsu_id ? String(row.nsu_id) : undefined,
    featured: Boolean(row.featured),
    tracked: Boolean(row.tracked),
  };
}

export function seedFromCatalog(db: DB, catalogPath = CATALOG_PATH): number {
  if (!fs.existsSync(catalogPath)) return 0;
  const payload = JSON.parse(fs.readFileSync(catalogPath, 'utf8')) as { games?: Game[] };
  const games = payload.games ?? [];
  const now = new Date().toISOString();
  const statement = db.prepare(`
    INSERT INTO games (
      id, slug, title_zh, title_original, aliases, platform, release_date, developer, publisher,
      genres, description_zh, description_original, description_source, media, trailer_url,
      trailer_title, trailer_source, official_url, metacritic, title_id, nsu_id, featured,
      tracked, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      slug = excluded.slug,
      title_zh = excluded.title_zh,
      title_original = excluded.title_original,
      aliases = excluded.aliases,
      platform = excluded.platform,
      release_date = excluded.release_date,
      developer = excluded.developer,
      publisher = excluded.publisher,
      genres = excluded.genres,
      description_zh = excluded.description_zh,
      description_original = excluded.description_original,
      description_source = excluded.description_source,
      media = excluded.media,
      trailer_url = excluded.trailer_url,
      trailer_title = excluded.trailer_title,
      trailer_source = excluded.trailer_source,
      official_url = excluded.official_url,
      metacritic = excluded.metacritic,
      title_id = excluded.title_id,
      nsu_id = excluded.nsu_id,
      featured = excluded.featured,
      tracked = excluded.tracked,
      updated_at = excluded.updated_at
  `);
  db.exec('BEGIN');
  try {
    for (const game of games) {
      statement.run(
        game.id,
        game.slug,
        game.titleZh,
        game.titleOriginal,
        JSON.stringify(Array.from(new Set([game.titleZh, game.titleOriginal, ...(game.aliases ?? [])]))),
        game.platform,
        game.releaseDate ?? null,
        game.developer ?? null,
        game.publisher ?? null,
        JSON.stringify(game.genres ?? []),
        game.descriptionZh ?? null,
        game.descriptionOriginal ?? null,
        game.descriptionSource ?? null,
        JSON.stringify(game.media ?? {}),
        game.trailerUrl ?? null,
        game.trailerTitle ?? null,
        game.trailerSource ?? null,
        game.officialUrl ?? null,
        game.metacritic ? JSON.stringify(game.metacritic) : null,
        game.titleId ?? null,
        game.nsuId ?? null,
        game.featured ? 1 : 0,
        game.tracked === false ? 0 : 1,
        now,
        now,
      );
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return games.length;
}

export function listGames(db: DB): Game[] {
  const rows = db.prepare('SELECT * FROM games ORDER BY featured DESC, title_zh ASC').all() as Record<string, unknown>[];
  return rows.map(gameFromRow);
}

export function findGame(db: DB, ref: string): Game | null {
  const row = db
    .prepare('SELECT * FROM games WHERE id = ? OR slug = ? OR lower(title_zh) = lower(?) OR lower(title_original) = lower(?) LIMIT 1')
    .get(ref, ref, ref, ref) as Record<string, unknown> | undefined;
  return row ? gameFromRow(row) : null;
}

const EXCLUDE_WORDS = [
  '保护壳', '保护套', '收纳包', '收纳盒', '钢化膜', '贴膜', '摇杆', '手柄', '充电', '底座', '配件',
  '二手', '数字版', '兑换码', '下载码', '账号', '卡盒', '壳', '包', '贴纸', '挂件', '钥匙扣',
  'amiibo', '收纳', 'pro手柄', 'joy-con', 'joycon', '掌机', 'switch 2 主机', 'switch2 主机',
];

export function normalizeTitle(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u2122\u00ae\u00a9\u2120]/g, '')
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '');
}

export function resolveGameId(db: DB, ref: string | null | undefined, title?: string): string | null {
  if (ref) {
    const found = findGame(db, ref);
    if (found) return found.id;
  }
  if (!title) return null;
  const normalized = normalizeTitle(title);
  if (!normalized) return null;
  if (EXCLUDE_WORDS.some((word) => title.toLowerCase().includes(word))) return null;
  let best: { id: string; length: number } | null = null;
  for (const game of listGames(db)) {
    const candidates = [game.titleZh, game.titleOriginal, ...(game.aliases ?? [])];
    for (const candidate of candidates) {
      const needle = normalizeTitle(candidate);
      if (needle.length >= 4 && normalized.includes(needle)) {
        if (!best || needle.length > best.length) best = { id: game.id, length: needle.length };
      }
    }
  }
  return best?.id ?? null;
}

export function dayKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(date);
}

function toDate(value: string): Date {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export interface IngestResult {
  received: number;
  inserted: number;
  duplicates: number;
  unmatched: number;
  invalid: number;
  gameIds: string[];
}

function refreshDailyBest(db: DB, gameId: string): void {
  const rows = db
    .prepare(
      `SELECT observed_at, list_price, final_price
       FROM price_observations
       WHERE game_id = ? AND verified_subsidy = 1
       ORDER BY observed_at ASC`,
    )
    .all(gameId) as { observed_at: string; list_price: number | null; final_price: number | null }[];
  const days = new Map<string, { listPrice: number | null; finalPrice: number | null }>();
  for (const row of rows) {
    const key = dayKey(toDate(row.observed_at));
    const current = days.get(key) ?? { listPrice: null, finalPrice: null };
    if (row.final_price != null && (current.finalPrice == null || row.final_price < current.finalPrice)) {
      current.finalPrice = row.final_price;
    }
    if (row.list_price != null && (current.listPrice == null || row.list_price < current.listPrice)) {
      current.listPrice = row.list_price;
    }
    days.set(key, current);
  }
  db.prepare('DELETE FROM daily_best WHERE game_id = ?').run(gameId);
  const insert = db.prepare(
    'INSERT INTO daily_best (game_id, day, list_price, final_price, updated_at) VALUES (?, ?, ?, ?, ?)',
  );
  const now = new Date().toISOString();
  for (const [day, value] of days) {
    insert.run(gameId, day, value.listPrice, value.finalPrice, now);
  }
}

export function ingestObservations(db: DB, inputs: PriceObservationInput[]): IngestResult {
  const result: IngestResult = { received: inputs.length, inserted: 0, duplicates: 0, unmatched: 0, invalid: 0, gameIds: [] };
  const affected = new Set<string>();
  const now = new Date().toISOString();
  const duplicateStmt = db.prepare(
    `SELECT id FROM price_observations
     WHERE goods_id = ? AND observed_at = ? AND source = ?
       AND COALESCE(final_price, -1) = COALESCE(?, -1)
       AND COALESCE(list_price, -1) = COALESCE(?, -1)
     LIMIT 1`,
  );
  const listingStmt = db.prepare(`
    INSERT INTO listings (goods_id, game_id, title, shop_name, url, image_url, region, edition, first_seen_at, last_seen_at, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    ON CONFLICT(goods_id) DO UPDATE SET
      game_id = COALESCE(excluded.game_id, listings.game_id),
      title = excluded.title,
      shop_name = excluded.shop_name,
      url = COALESCE(excluded.url, listings.url),
      image_url = COALESCE(excluded.image_url, listings.image_url),
      region = COALESCE(excluded.region, listings.region),
      edition = COALESCE(excluded.edition, listings.edition),
      last_seen_at = excluded.last_seen_at,
      active = 1
  `);
  const listingGameStmt = db.prepare('SELECT game_id FROM listings WHERE goods_id = ?');
  const insertStmt = db.prepare(`
    INSERT INTO price_observations (
      goods_id, game_id, title, shop_name, url, image_url, list_price, final_price,
      subsidy, verified_subsidy, coupon_text, source, region, edition, observed_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN');
  try {
    for (const input of inputs) {
      const observedDate = input.observedAt ? new Date(input.observedAt) : new Date(now);
      if (Number.isNaN(observedDate.getTime())) {
        result.invalid += 1;
        continue;
      }
      const observedAt = observedDate.toISOString();
      const resolvedBefore = resolveGameId(db, input.gameId, input.title);
      const existingListing = db.prepare('SELECT game_id FROM listings WHERE goods_id = ?').get(input.goodsId) as
        | { game_id: string | null }
        | undefined;
      const gameId = resolvedBefore ?? existingListing?.game_id ?? null;

      const duplicate = duplicateStmt.get(
        input.goodsId,
        observedAt,
        input.source ?? 'search',
        input.finalPrice ?? null,
        input.listPrice ?? null,
      );
      if (duplicate) {
        result.duplicates += 1;
        continue;
      }

      listingStmt.run(
        input.goodsId,
        gameId,
        input.title,
        input.shopName ?? null,
        input.url ?? null,
        input.imageUrl ?? null,
        input.region ?? null,
        input.edition ?? null,
        observedAt,
        observedAt,
      );
      const listingGame = listingGameStmt.get(input.goodsId) as { game_id: string | null } | undefined;
      const finalGameId = listingGame?.game_id ?? gameId;
      if (!finalGameId) result.unmatched += 1;
      insertStmt.run(
        input.goodsId,
        finalGameId,
        input.title,
        input.shopName ?? null,
        input.url ?? null,
        input.imageUrl ?? null,
        input.listPrice ?? null,
        input.finalPrice ?? null,
        input.subsidy ? 1 : 0,
        input.verifiedSubsidy ? 1 : 0,
        input.couponText ?? null,
        input.source ?? 'search',
        input.region ?? null,
        input.edition ?? null,
        observedAt,
        now,
      );
      result.inserted += 1;
      if (finalGameId) affected.add(finalGameId);
    }
    for (const gameId of affected) refreshDailyBest(db, gameId);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  result.gameIds = Array.from(affected);
  return result;
}

interface LatestObservationRow {
  id: number;
  goods_id: string;
  game_id: string | null;
  title: string;
  shop_name: string | null;
  url: string | null;
  image_url: string | null;
  list_price: number | null;
  final_price: number | null;
  subsidy: number;
  verified_subsidy: number;
  coupon_text: string | null;
  source: string;
  region: string | null;
  edition: string | null;
  observed_at: string;
}

function latestOffers(db: DB): LatestObservationRow[] {
  return db
    .prepare(
      `SELECT po.*
       FROM price_observations po
       WHERE po.verified_subsidy = 1
         AND po.final_price IS NOT NULL
         AND po.id = (
           SELECT p2.id
           FROM price_observations p2
           WHERE p2.goods_id = po.goods_id
             AND p2.verified_subsidy = 1
             AND p2.final_price IS NOT NULL
           ORDER BY p2.observed_at DESC, p2.id DESC
           LIMIT 1
         )
       ORDER BY po.final_price ASC, po.observed_at DESC`,
    )
    .all() as unknown as LatestObservationRow[];
}

function offerFromRow(row: LatestObservationRow): ListingOffer {
  return {
    id: row.id,
    goodsId: row.goods_id,
    gameId: row.game_id ?? undefined,
    title: row.title,
    shopName: row.shop_name ?? undefined,
    url: row.url ?? undefined,
    imageUrl: row.image_url ?? undefined,
    subsidy: Boolean(row.subsidy),
    verifiedSubsidy: Boolean(row.verified_subsidy),
    listPrice: row.list_price,
    finalPrice: row.final_price,
    couponText: row.coupon_text ?? undefined,
    observedAt: row.observed_at,
    source: row.source === 'activity' ? 'activity' : row.source === 'detail' ? 'detail' : 'search',
    region: row.region ?? undefined,
    edition: row.edition ?? undefined,
  };
}

export function getPriceSummaries(db: DB): Map<string, GamePriceSummary> {
  const latest = latestOffers(db);
  const grouped = new Map<string, LatestObservationRow[]>();
  for (const row of latest) {
    if (!row.game_id || row.final_price == null) continue;
    const list = grouped.get(row.game_id) ?? [];
    list.push(row);
    grouped.set(row.game_id, list);
  }

  const lowFinalStmt = db.prepare(
    `SELECT final_price, observed_at FROM price_observations
     WHERE game_id = ? AND verified_subsidy = 1 AND final_price IS NOT NULL
     ORDER BY final_price ASC, observed_at ASC LIMIT 1`,
  );
  const lowListStmt = db.prepare(
    `SELECT MIN(list_price) AS low FROM price_observations
     WHERE game_id = ? AND verified_subsidy = 1 AND list_price IS NOT NULL`,
  );
  const result = new Map<string, GamePriceSummary>();
  for (const [gameId, rows] of grouped) {
    const sorted = [...rows].sort((a, b) => (a.final_price ?? Infinity) - (b.final_price ?? Infinity));
    const best = sorted[0];
    const lowFinal = lowFinalStmt.get(gameId) as { final_price: number; observed_at: string } | undefined;
    const lowList = lowListStmt.get(gameId) as { low: number | null } | undefined;
    const observedAt = rows.reduce((latestAt, row) => (row.observed_at > latestAt ? row.observed_at : latestAt), '');
    const observedTime = Date.parse(observedAt);
    result.set(gameId, {
      finalPrice: best?.final_price ?? null,
      listPrice: best?.list_price ?? null,
      lowestFinal: lowFinal?.final_price ?? null,
      lowestList: lowList?.low ?? null,
      lowestAt: lowFinal?.observed_at ?? null,
      observedAt: observedAt || null,
      listingCount: rows.length,
      stale: Number.isFinite(observedTime) && Date.now() - observedTime > 7 * 24 * 60 * 60 * 1000,
    });
  }
  return result;
}

export function getGameWithPrice(db: DB, game: Game, summary?: GamePriceSummary): GameWithPrice {
  const summaries = summary ? null : getPriceSummaries(db);
  return { ...game, price: summary ?? summaries?.get(game.id) };
}

export function listGamesWithPrice(db: DB): GameWithPrice[] {
  const summaries = getPriceSummaries(db);
  return listGames(db).map((game) => ({ ...game, price: summaries.get(game.id) }));
}

export function getOffers(db: DB, gameId: string, limit = 20): ListingOffer[] {
  return latestOffers(db)
    .filter((row) => row.game_id === gameId && row.final_price != null)
    .slice(0, limit)
    .map(offerFromRow);
}

export function getHistory(db: DB, gameId: string): PricePoint[] {
  const rows = db
    .prepare('SELECT day, list_price, final_price FROM daily_best WHERE game_id = ? ORDER BY day ASC')
    .all(gameId) as { day: string; list_price: number | null; final_price: number | null }[];
  return rows.map((row) => ({ t: row.day, listPrice: row.list_price, finalPrice: row.final_price }));
}

export function getObservations(db: DB, gameId: string, limit = 200): PriceObservation[] {
  const rows = db
    .prepare(
      `SELECT * FROM price_observations WHERE game_id = ? AND verified_subsidy = 1
       ORDER BY observed_at DESC LIMIT ?`,
    )
    .all(gameId, limit) as unknown as {
    id: number;
    goods_id: string;
    game_id: string | null;
    title: string;
    shop_name: string | null;
    url: string | null;
    image_url: string | null;
    list_price: number | null;
    final_price: number | null;
    subsidy: number;
    verified_subsidy: number;
    coupon_text: string | null;
    source: string;
    region: string | null;
    edition: string | null;
    observed_at: string;
  }[];
  return rows.map((row) => ({
    id: row.id,
    goodsId: row.goods_id,
    gameId: row.game_id ?? undefined,
    title: row.title,
    shopName: row.shop_name ?? undefined,
    url: row.url ?? undefined,
    imageUrl: row.image_url ?? undefined,
    listPrice: row.list_price,
    finalPrice: row.final_price,
    subsidy: Boolean(row.subsidy),
    verifiedSubsidy: Boolean(row.verified_subsidy),
    couponText: row.coupon_text ?? undefined,
    source: row.source === 'activity' ? 'activity' : row.source === 'detail' ? 'detail' : 'search',
    observedAt: row.observed_at,
    region: row.region ?? undefined,
    edition: row.edition ?? undefined,
  }));
}

export interface Stats {
  games: number;
  tracked: number;
  listings: number;
  observations: number;
  lastObservedAt: string | null;
}

export function getStats(db: DB): Stats {
  const games = (db.prepare('SELECT COUNT(*) AS c FROM games').get() as { c: number }).c;
  const tracked = (db.prepare('SELECT COUNT(*) AS c FROM games WHERE tracked = 1').get() as { c: number }).c;
  const listings = (
    db.prepare('SELECT COUNT(DISTINCT goods_id) AS c FROM price_observations WHERE verified_subsidy = 1').get() as {
      c: number;
    }
  ).c;
  const observations = (db.prepare('SELECT COUNT(*) AS c FROM price_observations').get() as { c: number }).c;
  const last = db
    .prepare('SELECT MAX(observed_at) AS last FROM price_observations WHERE verified_subsidy = 1')
    .get() as { last: string | null };
  return { games, tracked, listings, observations, lastObservedAt: last.last ?? null };
}
