import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  defaultCardTypeForPlatform,
  formatVariantLabel,
  normalizeRegion,
  parseListingVariant,
  type CardType,
  type CommunityPricePoint,
  type EshopPrice,
  type Game,
  type GamePriceSummary,
  type GameWithPrice,
  type VariantPriceSummary,
  type ListingOffer,
  type PriceObservation,
  type PriceObservationInput,
  type PricePoint,
  type VariantOption,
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
  card_type TEXT,
  card_types TEXT,
  party TEXT,
  popularity TEXT,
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
  card_type TEXT,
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
  card_type TEXT,
  observed_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_obs_goods_time ON price_observations (goods_id, observed_at);
CREATE INDEX IF NOT EXISTS idx_obs_game_time ON price_observations (game_id, observed_at);

CREATE TABLE IF NOT EXISTS community_prices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id TEXT NOT NULL,
  day TEXT NOT NULL,
  title TEXT,
  region TEXT,
  edition TEXT,
  card_type TEXT,
  price REAL NOT NULL,
  price_condition TEXT,
  source_name TEXT,
  source_url TEXT,
  post_url TEXT,
  mirror_url TEXT,
  post_title TEXT,
  raw_line TEXT,
  note TEXT,
  retrieved_at TEXT,
  UNIQUE (game_id, day, region, edition, card_type, price, raw_line)
);
CREATE INDEX IF NOT EXISTS idx_community_game_day ON community_prices (game_id, day);

CREATE TABLE IF NOT EXISTS daily_best (
  game_id TEXT NOT NULL,
  region_key TEXT NOT NULL DEFAULT '',
  edition_key TEXT NOT NULL DEFAULT '标准版',
  card_type_key TEXT NOT NULL DEFAULT 'ns1',
  day TEXT NOT NULL,
  list_price REAL,
  final_price REAL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (game_id, region_key, edition_key, card_type_key, day)
);

CREATE TABLE IF NOT EXISTS eshop_prices (
  game_id TEXT NOT NULL,
  country TEXT NOT NULL,
  nsuid TEXT,
  sales_status TEXT NOT NULL,
  regular_price REAL,
  discount_price REAL,
  currency TEXT,
  discount_start TEXT,
  discount_end TEXT,
  observed_at TEXT NOT NULL,
  PRIMARY KEY (game_id, country)
);
`;

function tableColumns(db: DB, table: string): Set<string> {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  return new Set(rows.map((r) => r.name));
}

function migrateSchema(db: DB): void {
  if (!tableColumns(db, 'games').has('card_type')) {
    db.exec('ALTER TABLE games ADD COLUMN card_type TEXT');
  }
  if (!tableColumns(db, 'games').has('card_types')) {
    db.exec('ALTER TABLE games ADD COLUMN card_types TEXT');
  }
  if (!tableColumns(db, 'games').has('party')) {
    db.exec('ALTER TABLE games ADD COLUMN party TEXT');
  }
  if (!tableColumns(db, 'games').has('popularity')) {
    db.exec('ALTER TABLE games ADD COLUMN popularity TEXT');
  }
  if (!tableColumns(db, 'listings').has('card_type')) {
    db.exec('ALTER TABLE listings ADD COLUMN card_type TEXT');
  }
  if (!tableColumns(db, 'price_observations').has('card_type')) {
    db.exec('ALTER TABLE price_observations ADD COLUMN card_type TEXT');
  }
  const dailyCols = tableColumns(db, 'daily_best');
  if (!dailyCols.has('card_type_key') || !dailyCols.has('region_key') || !dailyCols.has('edition_key')) {
    db.exec(`
      DROP TABLE IF EXISTS daily_best;
      CREATE TABLE daily_best (
        game_id TEXT NOT NULL,
        region_key TEXT NOT NULL DEFAULT '',
        edition_key TEXT NOT NULL DEFAULT '标准版',
        card_type_key TEXT NOT NULL DEFAULT 'ns1',
        day TEXT NOT NULL,
        list_price REAL,
        final_price REAL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (game_id, region_key, edition_key, card_type_key, day)
      );
    `);
    const gameRows = db
      .prepare('SELECT DISTINCT game_id FROM price_observations WHERE game_id IS NOT NULL AND verified_subsidy = 1')
      .all() as { game_id: string }[];
    for (const row of gameRows) {
      refreshDailyBest(db, row.game_id);
    }
  }
}

export function openDb(dbPath = DB_PATH): DB {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(SCHEMA);
  migrateSchema(db);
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

function normalizeCardType(value: unknown, fallback: CardType = 'ns1'): CardType {
  if (value === 'ns1' || value === 'ns2_full' || value === 'ns2_hybrid' || value === 'key_card') {
    return value;
  }
  return fallback;
}

function gameFromRow(row: Record<string, unknown>): Game {
  const platform = row.platform === 'switch2' ? 'switch2' : 'switch';
  const defaultCard = defaultCardTypeForPlatform(platform);
  const cardType = normalizeCardType(row.card_type, defaultCard);
  const storedCardTypes = parseJson<unknown>(row.card_types, []);
  const cardTypes = Array.isArray(storedCardTypes)
    ? Array.from(
        new Set(
          storedCardTypes
            .filter((value): value is CardType => value === 'ns1' || value === 'ns2_full' || value === 'ns2_hybrid' || value === 'key_card'),
        ),
      )
    : [];
  return {
    id: String(row.id),
    slug: String(row.slug),
    titleZh: String(row.title_zh),
    titleOriginal: String(row.title_original),
    aliases: parseJson<string[]>(row.aliases, []),
    platform,
    cardType,
    cardTypes: cardTypes.length > 0 ? cardTypes : [cardType],
    party: row.party === 'first_party' || row.party === 'third_party' ? row.party : undefined,
    popularity: row.popularity === 'hot' || row.popularity === 'normal' || row.popularity === 'niche' ? row.popularity : undefined,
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
      id, slug, title_zh, title_original, aliases, platform, card_type, card_types, party, popularity,
      release_date, developer, publisher,
      genres, description_zh, description_original, description_source, media, trailer_url,
      trailer_title, trailer_source, official_url, metacritic, title_id, nsu_id, featured,
      tracked, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      slug = excluded.slug,
      title_zh = excluded.title_zh,
      title_original = excluded.title_original,
      aliases = excluded.aliases,
      platform = excluded.platform,
      card_type = excluded.card_type,
      card_types = excluded.card_types,
      party = excluded.party,
      popularity = excluded.popularity,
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
      const cardType = normalizeCardType(game.cardType, defaultCardTypeForPlatform(game.platform));
      const cardTypes = Array.from(
        new Set(
          (game.cardTypes ?? [])
            .filter((value): value is CardType => value === 'ns1' || value === 'ns2_full' || value === 'ns2_hybrid' || value === 'key_card'),
        ),
      );
      if (cardTypes.length === 0) cardTypes.push(cardType);
      statement.run(
        game.id,
        game.slug,
        game.titleZh,
        game.titleOriginal,
        JSON.stringify(Array.from(new Set([game.titleZh, game.titleOriginal, ...(game.aliases ?? [])]))),
        game.platform,
        cardType,
        JSON.stringify(cardTypes),
        game.party ?? null,
        game.popularity ?? null,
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
  '裸卡', '无盒', '散卡',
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
      `SELECT observed_at, list_price, final_price, region, edition, card_type
       FROM price_observations
       WHERE game_id = ? AND verified_subsidy = 1
       ORDER BY observed_at ASC`,
    )
    .all(gameId) as {
    observed_at: string;
    list_price: number | null;
    final_price: number | null;
    region: string | null;
    edition: string | null;
    card_type: string | null;
  }[];
  const buckets = new Map<
    string,
    { regionKey: string; editionKey: string; cardTypeKey: string; day: string; listPrice: number | null; finalPrice: number | null }
  >();
  for (const row of rows) {
    const day = dayKey(toDate(row.observed_at));
    const regionKey = normalizeRegion(row.region) ?? '';
    const editionKey = row.edition?.trim() || '标准版';
    const cardTypeKey = normalizeCardType(row.card_type, 'ns1');
    const bucketKey = `${regionKey}|${editionKey}|${cardTypeKey}|${day}`;
    const current = buckets.get(bucketKey) ?? {
      regionKey,
      editionKey,
      cardTypeKey,
      day,
      listPrice: null,
      finalPrice: null,
    };
    if (row.final_price != null && (current.finalPrice == null || row.final_price < current.finalPrice)) {
      current.finalPrice = row.final_price;
    }
    if (row.list_price != null && (current.listPrice == null || row.list_price < current.listPrice)) {
      current.listPrice = row.list_price;
    }
    buckets.set(bucketKey, current);
  }
  db.prepare('DELETE FROM daily_best WHERE game_id = ?').run(gameId);
  const insert = db.prepare(
    `INSERT INTO daily_best (game_id, region_key, edition_key, card_type_key, day, list_price, final_price, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const now = new Date().toISOString();
  for (const value of buckets.values()) {
    insert.run(
      gameId,
      value.regionKey,
      value.editionKey,
      value.cardTypeKey,
      value.day,
      value.listPrice,
      value.finalPrice,
      now,
    );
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
    INSERT INTO listings (goods_id, game_id, title, shop_name, url, image_url, region, edition, card_type, first_seen_at, last_seen_at, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    ON CONFLICT(goods_id) DO UPDATE SET
      game_id = COALESCE(excluded.game_id, listings.game_id),
      title = excluded.title,
      shop_name = excluded.shop_name,
      url = COALESCE(excluded.url, listings.url),
      image_url = COALESCE(excluded.image_url, listings.image_url),
      region = COALESCE(excluded.region, listings.region),
      edition = COALESCE(excluded.edition, listings.edition),
      card_type = COALESCE(excluded.card_type, listings.card_type),
      last_seen_at = excluded.last_seen_at,
      active = 1
  `);
  const listingGameStmt = db.prepare('SELECT game_id FROM listings WHERE goods_id = ?');
  const insertStmt = db.prepare(`
    INSERT INTO price_observations (
      goods_id, game_id, title, shop_name, url, image_url, list_price, final_price,
      subsidy, verified_subsidy, coupon_text, source, region, edition, card_type, observed_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
      const matchedGame = gameId ? findGame(db, gameId) : null;
      const parsed = parseListingVariant(input.title, matchedGame?.platform ?? 'switch');
      const region = normalizeRegion(input.region) ?? parsed.region ?? null;
      const edition = input.edition?.trim() || parsed.edition || '标准版';
      const cardType = input.cardType
        ? normalizeCardType(input.cardType, parsed.cardType)
        : parsed.cardType;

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
        region,
        edition,
        cardType,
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
        region,
        edition,
        cardType,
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
  card_type: string | null;
  observed_at: string;
}

function latestOffers(db: DB): LatestObservationRow[] {
  return db
    .prepare(
      `SELECT po.*
       FROM price_observations po
       WHERE po.final_price IS NOT NULL
         AND po.id = (
           SELECT p2.id
           FROM price_observations p2
           WHERE p2.goods_id = po.goods_id
             AND p2.final_price IS NOT NULL
           ORDER BY p2.verified_subsidy DESC, p2.observed_at DESC, p2.id DESC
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
    region: normalizeRegion(row.region) ?? row.region ?? undefined,
    edition: row.edition ?? undefined,
    cardType: normalizeCardType(row.card_type, 'ns1'),
  };
}

export interface VariantFilter {
  region?: string;
  edition?: string;
  cardType?: CardType;
  excludeKeyCard?: boolean;
}

function matchesVariantRow(
  row: { region?: string | null; edition?: string | null; card_type?: string | null },
  filter?: VariantFilter,
): boolean {
  if (!filter) return true;
  const rowRegion = normalizeRegion(row.region) ?? '';
  const rowEdition = row.edition?.trim() || '标准版';
  const rowCardType = normalizeCardType(row.card_type, 'ns1');
  if (filter.excludeKeyCard && rowCardType === 'key_card') return false;
  if (filter.region && rowRegion !== normalizeRegion(filter.region) && rowRegion !== filter.region) return false;
  if (filter.edition && rowEdition !== filter.edition) return false;
  if (filter.cardType && rowCardType !== filter.cardType) return false;
  return true;
}

export function getPriceSummaries(db: DB, filter?: VariantFilter): Map<string, GamePriceSummary> {
  const latest = latestOffers(db);
  const groupedAll = new Map<string, LatestObservationRow[]>();
  const groupedFiltered = new Map<string, LatestObservationRow[]>();
  for (const row of latest) {
    if (!row.game_id || row.final_price == null) continue;
    const allList = groupedAll.get(row.game_id) ?? [];
    allList.push(row);
    groupedAll.set(row.game_id, allList);
    if (matchesVariantRow(row, filter)) {
      const list = groupedFiltered.get(row.game_id) ?? [];
      list.push(row);
      groupedFiltered.set(row.game_id, list);
    }
  }

  const result = new Map<string, GamePriceSummary>();
  for (const [gameId, rows] of groupedFiltered) {
    const verifiedRows = rows.filter((row) => row.verified_subsidy === 1);
    const sourceRows = verifiedRows.length > 0 ? verifiedRows : rows;
    const sorted = [...sourceRows].sort((a, b) => (a.final_price ?? Infinity) - (b.final_price ?? Infinity));
    const best = sorted[0];
    const allRowsForGame = groupedAll.get(gameId) ?? rows;
    const history = getHistory(db, gameId, filter);
    let lowestFinal: number | null = null;
    let lowestList: number | null = null;
    let lowestAt: string | null = null;
    for (const pt of history) {
      if (pt.finalPrice != null && (lowestFinal == null || pt.finalPrice < lowestFinal)) {
        lowestFinal = pt.finalPrice;
        lowestAt = `${pt.t}T00:00:00.000Z`;
      }
      if (pt.listPrice != null && (lowestList == null || pt.listPrice < lowestList)) {
        lowestList = pt.listPrice;
      }
    }
    const observedAt = sourceRows.reduce(
      (latestAt, row) => (row.observed_at > latestAt ? row.observed_at : latestAt),
      '',
    );
    const observedTime = Date.parse(observedAt);
    const regions = Array.from(
      new Set(allRowsForGame.map((r) => normalizeRegion(r.region)).filter((v): v is string => Boolean(v))),
    );
    const cardTypes = Array.from(
      new Set(allRowsForGame.map((r) => normalizeCardType(r.card_type, 'ns1'))),
    );
    result.set(gameId, {
      finalPrice: best?.final_price ?? null,
      listPrice: best?.list_price ?? null,
      lowestFinal,
      lowestList,
      lowestAt,
      observedAt: observedAt || null,
      listingCount: sourceRows.length,
      stale: Number.isFinite(observedTime) && Date.now() - observedTime > 7 * 24 * 60 * 60 * 1000,
      regions,
      cardTypes,
      hasKeyCard: cardTypes.includes('key_card'),
      subsidyVerified: verifiedRows.length > 0,
    });
  }
  return result;
}

export function getGameWithPrice(
  db: DB,
  game: Game,
  summary?: GamePriceSummary | null,
): GameWithPrice {
  const price =
    summary === undefined ? getPriceSummaries(db).get(game.id) : summary ?? undefined;
  return {
    ...game,
    price,
    variantPrices: getVariantPriceSummaries(db).get(game.id),
    eshopPrices: getEshopPrices(db, game.id),
  };
}

export interface EshopPriceInput {
  gameId: string;
  country: string;
  nsuid?: string | null;
  salesStatus: string;
  regularPrice?: number | null;
  discountPrice?: number | null;
  currency?: string | null;
  discountStart?: string | null;
  discountEnd?: string | null;
  observedAt?: string;
}

export function ingestEshopPrices(db: DB, inputs: EshopPriceInput[]): { upserted: number } {
  const now = new Date().toISOString();
  const statement = db.prepare(`
    INSERT INTO eshop_prices (
      game_id, country, nsuid, sales_status, regular_price, discount_price,
      currency, discount_start, discount_end, observed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(game_id, country) DO UPDATE SET
      nsuid = excluded.nsuid,
      sales_status = excluded.sales_status,
      regular_price = excluded.regular_price,
      discount_price = excluded.discount_price,
      currency = excluded.currency,
      discount_start = excluded.discount_start,
      discount_end = excluded.discount_end,
      observed_at = excluded.observed_at
  `);
  let upserted = 0;
  db.exec('BEGIN');
  try {
    for (const input of inputs) {
      statement.run(
        input.gameId,
        input.country.toUpperCase(),
        input.nsuid ?? null,
        input.salesStatus,
        input.regularPrice ?? null,
        input.discountPrice ?? null,
        input.currency ?? null,
        input.discountStart ?? null,
        input.discountEnd ?? null,
        input.observedAt ?? now,
      );
      upserted += 1;
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return { upserted };
}

export function getEshopPrices(db: DB, gameId: string): EshopPrice[] {
  const rows = db
    .prepare('SELECT * FROM eshop_prices WHERE game_id = ? ORDER BY country')
    .all(gameId) as Array<{
    country: string;
    nsuid: string | null;
    sales_status: string;
    regular_price: number | null;
    discount_price: number | null;
    currency: string | null;
    discount_start: string | null;
    discount_end: string | null;
    observed_at: string;
  }>;
  return rows.map((row) => ({
    country: row.country,
    nsuid: row.nsuid,
    salesStatus: row.sales_status,
    regularPrice: row.regular_price,
    discountPrice: row.discount_price,
    currency: row.currency,
    discountStart: row.discount_start,
    discountEnd: row.discount_end,
    observedAt: row.observed_at,
  }));
}

export function listGamesWithPrice(db: DB, filter?: VariantFilter): GameWithPrice[] {
  const summaries = getPriceSummaries(db, filter);
  const variantSummaries = getVariantPriceSummaries(db);
  return listGames(db).map((game) => ({
    ...game,
    price: summaries.get(game.id),
    variantPrices: variantSummaries.get(game.id),
  }));
}

/** 按 game + cardType 聚合每张卡带形态的当前核实价，避免详情/列表把 NS1 与 NS2 价格揉在一起。 */
export function getVariantPriceSummaries(
  db: DB,
): Map<string, Partial<Record<CardType, VariantPriceSummary>>> {
  const grouped = new Map<string, Map<CardType, LatestObservationRow[]>>();
  for (const row of latestOffers(db)) {
    if (!row.game_id || row.final_price == null) continue;
    const cardType = normalizeCardType(row.card_type, 'ns1');
    const byType = grouped.get(row.game_id) ?? new Map<CardType, LatestObservationRow[]>();
    const list = byType.get(cardType) ?? [];
    list.push(row);
    byType.set(cardType, list);
    grouped.set(row.game_id, byType);
  }

  const result = new Map<string, Partial<Record<CardType, VariantPriceSummary>>>();
  for (const [gameId, byType] of grouped) {
    const out: Partial<Record<CardType, VariantPriceSummary>> = {};
    for (const [cardType, rows] of byType) {
      const verifiedRows = rows.filter((row) => row.verified_subsidy === 1);
      const sourceRows = verifiedRows.length > 0 ? verifiedRows : rows;
      const sorted = [...sourceRows].sort(
        (a, b) =>
          (a.final_price ?? Infinity) - (b.final_price ?? Infinity) ||
          Date.parse(b.observed_at) - Date.parse(a.observed_at),
      );
      const best = sorted[0];
      const observedAt = sourceRows.reduce(
        (latest, row) => (row.observed_at > latest ? row.observed_at : latest),
        '',
      );
      const observedTime = Date.parse(observedAt);
      out[cardType] = {
        finalPrice: best?.final_price ?? null,
        listPrice: best?.list_price ?? null,
        observedAt: observedAt || null,
        listingCount: sourceRows.length,
        stale:
          Number.isFinite(observedTime) && Date.now() - observedTime > 7 * 24 * 60 * 60 * 1000,
        regions: Array.from(
          new Set(
            sourceRows
              .map((row) => normalizeRegion(row.region))
              .filter((value): value is string => Boolean(value)),
          ),
        ),
        subsidyVerified: verifiedRows.length > 0,
      };
    }
    result.set(gameId, out);
  }
  return result;
}

export function getOffers(db: DB, gameId: string, limit = 20, filter?: VariantFilter): ListingOffer[] {
  return latestOffers(db)
    .filter((row) => row.game_id === gameId && row.final_price != null && matchesVariantRow(row, filter))
    .slice(0, limit)
    .map(offerFromRow);
}

export function getVariants(db: DB, gameId: string): VariantOption[] {
  const rows = latestOffers(db).filter((row) => row.game_id === gameId && row.final_price != null);
  const map = new Map<string, VariantOption>();
  for (const row of rows) {
    const region = normalizeRegion(row.region) ?? '未标注';
    const edition = row.edition?.trim() || '标准版';
    const cardType = normalizeCardType(row.card_type, 'ns1');
    const key = `${region}|${edition}|${cardType}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        key,
        region,
        edition,
        cardType,
        label: formatVariantLabel(region, edition, cardType),
        finalPrice: row.final_price,
        listPrice: row.list_price,
        listingCount: 1,
      });
    } else {
      existing.listingCount += 1;
      if (row.final_price != null && (existing.finalPrice == null || row.final_price < existing.finalPrice)) {
        existing.finalPrice = row.final_price;
        existing.listPrice = row.list_price;
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => (a.finalPrice ?? Infinity) - (b.finalPrice ?? Infinity));
}

export function getHistory(db: DB, gameId: string, filter?: VariantFilter): PricePoint[] {
  const clauses = ['game_id = ?'];
  const params: (string | number)[] = [gameId];
  if (filter?.region) {
    clauses.push('region_key = ?');
    params.push(normalizeRegion(filter.region) ?? filter.region);
  }
  if (filter?.edition) {
    clauses.push('edition_key = ?');
    params.push(filter.edition);
  }
  if (filter?.cardType) {
    clauses.push('card_type_key = ?');
    params.push(filter.cardType);
  }
  if (filter?.excludeKeyCard) {
    clauses.push("card_type_key != 'key_card'");
  }
  const rows = db
    .prepare(
      `SELECT day, MIN(list_price) AS list_price, MIN(final_price) AS final_price
       FROM daily_best
       WHERE ${clauses.join(' AND ')}
       GROUP BY day
       ORDER BY day ASC`,
    )
    .all(...params) as { day: string; list_price: number | null; final_price: number | null }[];
  return rows.map((row) => ({ t: row.day, listPrice: row.list_price, finalPrice: row.final_price }));
}

export function seedCommunityPrices(
  db: DB,
  filePath = path.join(DATA_DIR, 'community-price-history.json'),
): number {
  if (!fs.existsSync(filePath)) return 0;
  let rows: Array<Record<string, unknown>>;
  try {
    rows = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Array<Record<string, unknown>>;
  } catch (error) {
    console.warn(`[community] failed to read ${filePath}: ${(error as Error).message}`);
    return 0;
  }
  if (!Array.isArray(rows) || rows.length === 0) return 0;
  const gameRows = db.prepare('SELECT id, slug, title_zh FROM games').all() as Array<{
    id: string;
    slug: string;
    title_zh: string;
  }>;
  const bySlug = new Map(gameRows.map((row) => [row.slug, row.id]));
  const byTitle = new Map(gameRows.map((row) => [row.title_zh, row.id]));
  const insert = db.prepare(`
    INSERT OR IGNORE INTO community_prices (
      game_id, day, title, region, edition, card_type, price, price_condition,
      source_name, source_url, post_url, mirror_url, post_title, raw_line, note, retrieved_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const exists = db.prepare(`
    SELECT rowid AS id, card_type, price FROM community_prices
    WHERE game_id = ? AND day = ? AND region IS ? AND edition IS ? AND raw_line IS ?
    LIMIT 1
  `);
  const update = db.prepare('UPDATE community_prices SET card_type = ?, price = ? WHERE rowid = ?');
  let inserted = 0;
  db.exec('BEGIN');
  try {
    for (const row of rows) {
      const slug = typeof row.catalogSlug === 'string' ? row.catalogSlug : '';
      const gameId = bySlug.get(slug) ?? byTitle.get(String(row.title ?? '')) ?? null;
      if (!gameId) continue;
      const price = Number(row.price);
      if (!Number.isFinite(price) || price <= 0) continue;
      const cardType = normalizeCardType(row.cardType, 'ns1');
      const day = String(row.date ?? '');
      const region = row.region != null ? String(row.region) : null;
      const edition = row.edition != null ? String(row.edition) : null;
      const rawLine = row.rawLine != null ? String(row.rawLine) : null;
      const existing = exists.get(gameId, day, region, edition, rawLine) as
        | { id: number; card_type: string | null; price: number }
        | undefined;
      if (existing) {
        if (existing.card_type !== cardType || Number(existing.price) !== price) {
          update.run(cardType, price, existing.id);
        }
        continue;
      }
      const result = insert.run(
        gameId,
        day,
        row.title != null ? String(row.title) : null,
        region,
        edition,
        cardType,
        price,
        row.priceCondition != null ? String(row.priceCondition) : null,
        row.sourceName != null ? String(row.sourceName) : null,
        row.sourceUrl != null ? String(row.sourceUrl) : null,
        row.postUrl != null ? String(row.postUrl) : null,
        row.mirrorUrl != null ? String(row.mirrorUrl) : null,
        row.postTitle != null ? String(row.postTitle) : null,
        rawLine,
        row.note != null ? String(row.note) : null,
        row.retrievedAt != null ? String(row.retrievedAt) : null,
      );
      inserted += Number(result.changes ?? 0);
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return inserted;
}

export function getCommunityHistory(db: DB, gameId: string, limit = 1200): CommunityPricePoint[] {
  const rows = db
    .prepare('SELECT * FROM community_prices WHERE game_id = ? ORDER BY day ASC LIMIT ?')
    .all(gameId, limit) as Array<Record<string, unknown>>;
  return rows.map((row) => ({
    date: String(row.day),
    title: String(row.title ?? ''),
    region: row.region ? String(row.region) : undefined,
    edition: row.edition ? String(row.edition) : undefined,
    cardType: row.card_type ? normalizeCardType(row.card_type, 'ns1') : undefined,
    price: Number(row.price),
    priceCondition: row.price_condition ? String(row.price_condition) : undefined,
    sourceName: row.source_name ? String(row.source_name) : undefined,
    sourceUrl: row.source_url ? String(row.source_url) : undefined,
    postUrl: row.post_url ? String(row.post_url) : undefined,
    mirrorUrl: row.mirror_url ? String(row.mirror_url) : undefined,
    postTitle: row.post_title ? String(row.post_title) : undefined,
    rawLine: row.raw_line ? String(row.raw_line) : undefined,
    note: row.note ? String(row.note) : undefined,
    retrievedAt: row.retrieved_at ? String(row.retrieved_at) : undefined,
  }));
}

export function getObservations(db: DB, gameId: string, limit = 200): PriceObservation[] {
  const rows = db
    .prepare(
      `SELECT * FROM price_observations WHERE game_id = ? AND verified_subsidy = 1
       ORDER BY observed_at DESC LIMIT ?`,
    )
    .all(gameId, limit) as unknown as LatestObservationRow[];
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
    region: normalizeRegion(row.region) ?? row.region ?? undefined,
    edition: row.edition ?? undefined,
    cardType: normalizeCardType(row.card_type, 'ns1'),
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
    db.prepare('SELECT COUNT(DISTINCT goods_id) AS c FROM price_observations WHERE final_price IS NOT NULL').get() as {
      c: number;
    }
  ).c;
  const observations = (db.prepare('SELECT COUNT(*) AS c FROM price_observations').get() as { c: number }).c;
  const last = db
    .prepare('SELECT MAX(observed_at) AS last FROM price_observations WHERE final_price IS NOT NULL')
    .get() as { last: string | null };
  return { games, tracked, listings, observations, lastObservedAt: last.last ?? null };
}
