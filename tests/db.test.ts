import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import {
  getCommunityHistory,
  getHistory,
  getOffers,
  getPriceSummaries,
  getVariants,
  ingestObservations,
  listGames,
  openDb,
  seedCommunityPrices,
  seedFromCatalog,
} from '../apps/server/src/db.ts';

function makeDb() {
  const db = openDb(':memory:');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO games (id, slug, title_zh, title_original, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run('g1', 'test-game', '测试游戏', 'Test Game', now, now);
  return db;
}

function observation(overrides: Record<string, unknown>) {
  return {
    goodsId: 'goods-1',
    gameId: 'test-game',
    title: '测试商品 港版 中文',
    finalPrice: 200,
    verifiedSubsidy: true,
    source: 'activity' as const,
    observedAt: new Date().toISOString(),
    ...overrides,
  };
}

test('latest offer follows observed_at, not insertion order', () => {
  const db = makeDb();
  try {
    const later = new Date(Date.now() - 5 * 86_400_000).toISOString();
    const earlier = new Date(Date.now() - 6 * 86_400_000).toISOString();
    ingestObservations(db, [observation({ observedAt: later, finalPrice: 200 })]);
    ingestObservations(db, [observation({ observedAt: earlier, finalPrice: 180 })]);

    const offers = getOffers(db, 'g1');
    assert.equal(offers.length, 1);
    assert.equal(offers[0]?.finalPrice, 200);
    assert.equal(offers[0]?.observedAt, later);

    const summary = getPriceSummaries(db).get('g1');
    assert.equal(summary?.finalPrice, 200);
    assert.equal(summary?.lowestFinal, 180);
    assert.equal(summary?.observedAt, later);
    assert.equal(summary?.stale, false);
  } finally {
    db.close();
  }
});

test('an unverified newer observation does not hide the latest verified offer', () => {
  const db = makeDb();
  try {
    const verifiedAt = new Date(Date.now() - 5 * 86_400_000).toISOString();
    const unverifiedAt = new Date(Date.now() - 4 * 86_400_000).toISOString();
    ingestObservations(db, [observation({ observedAt: verifiedAt, finalPrice: 200 })]);
    ingestObservations(db, [
      observation({ goodsId: 'goods-1', observedAt: unverifiedAt, finalPrice: 150, verifiedSubsidy: false, source: 'search' }),
    ]);

    const offers = getOffers(db, 'g1');
    assert.equal(offers.length, 1);
    assert.equal(offers[0]?.finalPrice, 200);
    assert.equal(getPriceSummaries(db).get('g1')?.finalPrice, 200);
  } finally {
    db.close();
  }
});

test('stale summary flags offers older than seven days', () => {
  const db = makeDb();
  try {
    const old = new Date(Date.now() - 10 * 86_400_000).toISOString();
    ingestObservations(db, [observation({ observedAt: old, finalPrice: 200 })]);
    assert.equal(getPriceSummaries(db).get('g1')?.stale, true);
  } finally {
    db.close();
  }
});

test('invalid observedAt is counted as invalid and not inserted as now', () => {
  const db = makeDb();
  try {
    const result = ingestObservations(db, [observation({ observedAt: 'not-a-date' })]);
    assert.equal(result.invalid, 1);
    assert.equal(result.inserted, 0);
    const count = (db.prepare('SELECT COUNT(*) AS c FROM price_observations').get() as { c: number }).c;
    assert.equal(count, 0);
  } finally {
    db.close();
  }
});

test('variant and key_card observations are isolated in history, summaries, and variants', () => {
  const db = makeDb();
  try {
    const now = new Date().toISOString();
    ingestObservations(db, [
      observation({
        goodsId: 'goods-hk-ns1',
        title: '任天堂香港直邮 测试游戏 Switch 港版 中文 标准版',
        finalPrice: 268,
        observedAt: now,
      }),
      observation({
        goodsId: 'goods-jp-dlc',
        title: '测试游戏 日版 含DLC完整版 Switch 卡带',
        finalPrice: 320,
        observedAt: now,
      }),
      observation({
        goodsId: 'goods-keycard',
        title: '测试游戏 Switch 2 港版 钥匙卡 Game-Key Card LP-H-12345',
        finalPrice: 199,
        observedAt: now,
      }),
    ]);

    const variants = getVariants(db, 'g1');
    assert.equal(variants.length, 3);
    assert.ok(variants.some((v) => v.cardType === 'key_card' && v.finalPrice === 199));
    assert.ok(variants.some((v) => v.region === '日版' && v.edition === '含DLC完整版'));

    // Excluding key cards keeps the lowest price at ¥268 (not ¥199).
    const noKeySummary = getPriceSummaries(db, { excludeKeyCard: true }).get('g1');
    assert.equal(noKeySummary?.finalPrice, 268);
    assert.equal(noKeySummary?.hasKeyCard, true);

    const noKeyHistory = getHistory(db, 'g1', { excludeKeyCard: true });
    assert.equal(noKeyHistory.length, 1);
    assert.equal(noKeyHistory[0]?.finalPrice, 268);

    const jpHistory = getHistory(db, 'g1', { region: '日版' });
    assert.equal(jpHistory[0]?.finalPrice, 320);

    const keyCardHistory = getHistory(db, 'g1', { cardType: 'key_card' });
    assert.equal(keyCardHistory[0]?.finalPrice, 199);
  } finally {
    db.close();
  }
});

test('region and key-card prices stay isolated', () => {
  const db = makeDb();
  try {
    const day = new Date(Date.now() - 60_000).toISOString();
    const hk = ingestObservations(db, [
      observation({
        goodsId: 'hk-268',
        title: '塞尔达传说 王国之泪 港版 实体卡',
        finalPrice: 268,
        region: '港版',
        cardType: 'ns1',
        observedAt: day,
      }),
      observation({
        goodsId: 'key-199',
        title: '塞尔达传说 王国之泪 港版 钥匙卡 Game-Key Card',
        finalPrice: 199,
        region: '港版',
        cardType: 'key_card',
        observedAt: day,
      }),
    ]);
    assert.equal(hk.inserted, 2);
    assert.deepEqual(hk.gameIds, ['g1']);

    const unfiltered = getPriceSummaries(db).get('g1');
    assert.equal(unfiltered?.lowestFinal, 199);
    assert.equal(unfiltered?.finalPrice, 199);
    assert.deepEqual(unfiltered?.cardTypes?.sort(), ['key_card', 'ns1']);
    assert.equal(unfiltered?.hasKeyCard, true);

    const physicalOnly = getPriceSummaries(db, { excludeKeyCard: true }).get('g1');
    assert.equal(physicalOnly?.finalPrice, 268);
    assert.equal(physicalOnly?.lowestFinal, 268);
    assert.equal(physicalOnly?.listingCount, 1);

    const physicalHistory = getHistory(db, 'g1', { excludeKeyCard: true });
    assert.deepEqual(physicalHistory.map((point) => point.finalPrice), [268]);
    const allHistory = getHistory(db, 'g1');
    assert.deepEqual(allHistory.map((point) => point.finalPrice), [199]);

    const keyOffers = getOffers(db, 'g1', 10, { cardType: 'key_card' });
    assert.equal(keyOffers.length, 1);
    assert.equal(keyOffers[0]?.finalPrice, 199);
    const physicalOffers = getOffers(db, 'g1', 10, { excludeKeyCard: true });
    assert.equal(physicalOffers.length, 1);
    assert.equal(physicalOffers[0]?.finalPrice, 268);

    const variants = getVariants(db, 'g1');
    assert.equal(variants.length, 2);
    assert.deepEqual(
      variants.map((variant) => [variant.cardType, variant.finalPrice]),
      [
        ['key_card', 199],
        ['ns1', 268],
      ],
    );

    const hkOnly = getPriceSummaries(db, { region: '港版' }).get('g1');
    assert.equal(hkOnly?.lowestFinal, 199);
    const jpOnly = getPriceSummaries(db, { region: '日版' }).get('g1');
    assert.equal(jpOnly, undefined);
  } finally {
    db.close();
  }
});

test('ingest fills region / edition / cardType from the listing title', () => {
  const db = makeDb();
  try {
    ingestObservations(db, [
      observation({
        goodsId: 'auto-variant',
        title: '塞尔达传说 王国之泪 日版 含DLC完整版 实体卡',
        finalPrice: 320,
      }),
    ]);
    const row = db
      .prepare('SELECT region, edition, card_type FROM price_observations WHERE goods_id = ?')
      .get('auto-variant') as { region: string; edition: string; card_type: string };
    assert.equal(row.region, '日版');
    assert.equal(row.edition, '含DLC完整版');
    assert.equal(row.card_type, 'ns1');
  } finally {
    db.close();
  }
});

test('legacy databases are migrated in place without losing data', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cardradar-migrate-'));
  const legacyPath = path.join(dir, 'legacy.db');
  const legacy = new DatabaseSync(legacyPath);
  legacy.exec(`
    CREATE TABLE games (
      id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, title_zh TEXT NOT NULL,
      title_original TEXT NOT NULL, aliases TEXT NOT NULL DEFAULT '[]',
      platform TEXT NOT NULL DEFAULT 'switch', release_date TEXT, developer TEXT,
      publisher TEXT, genres TEXT NOT NULL DEFAULT '[]', description_zh TEXT,
      description_original TEXT, description_source TEXT, media TEXT NOT NULL DEFAULT '{}',
      trailer_url TEXT, trailer_title TEXT, trailer_source TEXT, official_url TEXT,
      metacritic TEXT, title_id TEXT, nsu_id TEXT, featured INTEGER NOT NULL DEFAULT 0,
      tracked INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE listings (
      id INTEGER PRIMARY KEY AUTOINCREMENT, goods_id TEXT UNIQUE NOT NULL, game_id TEXT,
      title TEXT NOT NULL, shop_name TEXT, url TEXT, image_url TEXT, region TEXT, edition TEXT,
      first_seen_at TEXT NOT NULL, last_seen_at TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE price_observations (
      id INTEGER PRIMARY KEY AUTOINCREMENT, goods_id TEXT NOT NULL, game_id TEXT,
      title TEXT NOT NULL, shop_name TEXT, url TEXT, image_url TEXT, list_price REAL,
      final_price REAL, subsidy INTEGER NOT NULL DEFAULT 0,
      verified_subsidy INTEGER NOT NULL DEFAULT 0, coupon_text TEXT,
      source TEXT NOT NULL DEFAULT 'search', region TEXT, edition TEXT,
      observed_at TEXT NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE daily_best (
      game_id TEXT NOT NULL, day TEXT NOT NULL, list_price REAL, final_price REAL,
      updated_at TEXT NOT NULL, PRIMARY KEY (game_id, day)
    );
  `);
  const now = new Date().toISOString();
  legacy
    .prepare(
      `INSERT INTO games (id, slug, title_zh, title_original, created_at, updated_at)
       VALUES ('legacy-1', 'legacy-game', '老库游戏', 'Legacy Game', ?, ?)`,
    )
    .run(now, now);
  legacy
    .prepare(
      `INSERT INTO price_observations
        (goods_id, game_id, title, final_price, verified_subsidy, source, region, observed_at, created_at)
       VALUES ('legacy-goods', 'legacy-1', '老库游戏 港版', 188, 1, 'activity', '港版', ?, ?)`,
    )
    .run(now, now);
  legacy.prepare('INSERT INTO daily_best (game_id, day, final_price, updated_at) VALUES (?, ?, ?, ?)').run(
    'legacy-1',
    '2026-12-01',
    188,
    now,
  );
  legacy.close();

  const migrated = openDb(legacyPath);
  try {
    const columns = (migrated.prepare('PRAGMA table_info(daily_best)').all() as { name: string }[]).map((row) => row.name);
    assert.ok(columns.includes('region_key'));
    assert.ok(columns.includes('edition_key'));
    assert.ok(columns.includes('card_type_key'));
    const gameCols = (migrated.prepare('PRAGMA table_info(games)').all() as { name: string }[]).map((row) => row.name);
    assert.ok(gameCols.includes('card_type'));

    const games = (migrated.prepare('SELECT COUNT(*) AS c FROM games').get() as { c: number }).c;
    const observations = (migrated.prepare('SELECT COUNT(*) AS c FROM price_observations').get() as { c: number }).c;
    assert.equal(games, 1);
    assert.equal(observations, 1);

    // daily_best is rebuilt from observations, now keyed by the full variant.
    const history = getHistory(migrated, 'legacy-1');
    assert.equal(history.length, 1);
    assert.equal(history[0]?.finalPrice, 188);
    const summary = getPriceSummaries(migrated).get('legacy-1');
    assert.equal(summary?.lowestFinal, 188);
    assert.deepEqual(summary?.regions, ['港版']);
  } finally {
    migrated.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('catalog cardTypes round-trip through games table and migration', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cardradar-cardtypes-'));
  const catalogPath = path.join(dir, 'catalog.json');
  fs.writeFileSync(
    catalogPath,
    JSON.stringify({
      games: [
        {
          id: 'ct-1',
          slug: 'only-ns1',
          titleZh: '只有黑卡',
          titleOriginal: 'Only NS1',
          aliases: [],
          platform: 'switch',
          cardType: 'ns1',
          cardTypes: ['ns1'],
          genres: [],
          media: {},
        },
        {
          id: 'ct-2',
          slug: 'both-forms',
          titleZh: '黑卡和红卡',
          titleOriginal: 'Both Forms',
          aliases: [],
          platform: 'switch',
          cardType: 'ns1',
          cardTypes: ['ns1', 'ns2_full'],
          genres: [],
          media: {},
        },
      ],
    }),
  );
  const db = openDb(path.join(dir, 'test.db'));
  try {
    seedFromCatalog(db, catalogPath);
    const games = listGames(db);
    const onlyNs1 = games.find((game) => game.slug === 'only-ns1');
    const both = games.find((game) => game.slug === 'both-forms');
    assert.deepEqual(onlyNs1?.cardTypes, ['ns1']);
    assert.deepEqual(both?.cardTypes, ['ns1', 'ns2_full']);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});


test('community community history imports, maps slug and stays idempotent', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cardradar-community-'));
  const catalogPath = path.join(dir, 'catalog.json');
  const historyPath = path.join(dir, 'community-price-history.json');
  fs.writeFileSync(
    catalogPath,
    JSON.stringify({
      games: [
        {
          id: 'ct-1',
          slug: 'only-ns1',
          titleZh: '只有黑卡',
          titleOriginal: 'Only NS1',
          aliases: [],
          platform: 'switch',
          genres: [],
          media: {},
        },
      ],
    }),
  );
  fs.writeFileSync(
    historyPath,
    JSON.stringify([
      {
        date: '2026-03-14',
        title: '只有黑卡',
        region: '日版',
        edition: '标准版',
        cardType: 'ns1',
        price: 204,
        priceCondition: '积分券/V3专享价',
        catalogSlug: 'only-ns1',
        sourceName: '小黑盒 @笼中雀sama',
        rawLine: '1.《只有黑卡》204',
      },
      {
        date: '2026-03-15',
        title: '只有黑卡',
        region: '港版',
        cardType: 'ns2_full',
        price: 239,
        catalogSlug: 'only-ns1',
      },
    ]),
  );
  const db = openDb(path.join(dir, 'test.db'));
  try {
    seedFromCatalog(db, catalogPath);
    assert.equal(seedCommunityPrices(db, historyPath), 2);
    assert.equal(seedCommunityPrices(db, historyPath), 0);
    const history = getCommunityHistory(db, 'ct-1');
    assert.equal(history.length, 2);
    assert.equal(history[0]?.price, 204);
    assert.equal(history[0]?.cardType, 'ns1');
    assert.equal(history[1]?.cardType, 'ns2_full');
    // 形态/价格修正不应制造重复行：按同日同 rawLine 原地更新。
    const points = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
    points[1].cardType = 'key_card';
    points[1].price = 239.5;
    fs.writeFileSync(historyPath, JSON.stringify(points));
    assert.equal(seedCommunityPrices(db, historyPath), 0);
    const corrected = getCommunityHistory(db, 'ct-1');
    assert.equal(corrected.length, 2);
    assert.equal(corrected[1]?.cardType, 'key_card');
    assert.equal(corrected[1]?.price, 239.5);
  } finally {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
