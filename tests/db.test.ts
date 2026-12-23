import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getOffers,
  getPriceSummaries,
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
    title: '测试商品',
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
