import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getHistory,
  getOffers,
  getPriceSummaries,
  getVariants,
  ingestObservations,
  openDb,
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
