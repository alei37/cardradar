import assert from 'node:assert/strict';
import test from 'node:test';
import {
  OBSERVATION_FIELD_WHITELIST,
  buildObservationBatch,
  findForbiddenKeys,
  pushObservationBatch,
  sanitizeObservation,
  type ObservationReport,
} from '../../packages/pdd-core/src/index.ts';

const NOW = new Date('2026-12-24T08:00:00.000Z');

function observation(overrides: Partial<ObservationReport> = {}): ObservationReport {
  return {
    goodsId: 'g-1',
    gameId: 'g1',
    title: '塞尔达传说 王国之泪 港版',
    listPrice: 299,
    finalPrice: 268,
    subsidy: true,
    verifiedSubsidy: true,
    source: 'activity',
    observedAt: '2026-12-24T07:55:00.000Z',
    region: '港版',
    cardType: 'ns1',
    ...overrides,
  };
}

test('sanitize keeps only whitelisted fields', () => {
  const dirty = {
    ...observation(),
    cookie: 'BDUSS=secret',
    profilePath: '/home/user/.cardradar/profile',
    accountPhone: '13800000000',
    machineId: 'abc123',
  } as unknown as ObservationReport;

  assert.deepEqual(findForbiddenKeys(dirty as unknown as Record<string, unknown>).sort(), [
    'accountPhone',
    'cookie',
    'machineId',
    'profilePath',
  ]);

  const clean = sanitizeObservation(dirty);
  const keys = Object.keys(clean);
  for (const key of keys) {
    assert.ok(
      (OBSERVATION_FIELD_WHITELIST as readonly string[]).includes(key),
      `${key} 不在白名单内，不应上报`,
    );
  }
  assert.equal(keys.includes('cookie'), false);
  assert.equal(JSON.stringify(clean).match(/cookie|profilePath|accountPhone|machineId/i), null);
});

test('non-finite prices are normalised to null', () => {
  const clean = sanitizeObservation(observation({ finalPrice: Number.NaN, listPrice: Number.POSITIVE_INFINITY }));
  assert.equal(clean.finalPrice, null);
  assert.equal(clean.listPrice, null);
});

test('batch carries producer, generated id, timestamp and sanitised rows', () => {
  const batch = buildObservationBatch(
    [observation(), { ...observation({ goodsId: 'g-2' }), cookie: 'x' } as unknown as ObservationReport],
    { producer: 'dsh-cardradar@0.1.0', now: () => NOW, batchId: 'fixed-batch' },
  );

  assert.equal(batch.batchId, 'fixed-batch');
  assert.equal(batch.producer, 'dsh-cardradar@0.1.0');
  assert.equal(batch.createdAt, NOW.toISOString());
  assert.equal(batch.observations.length, 2);
  assert.equal(batch.observations[1]?.goodsId, 'g-2');
  assert.equal(JSON.stringify(batch).includes('cookie'), false);
});

test('generated batch ids are unique', () => {
  const a = buildObservationBatch([observation()], { producer: 'cli' });
  const b = buildObservationBatch([observation()], { producer: 'cli' });
  assert.notEqual(a.batchId, b.batchId);
});

function fakeFetch(responses: Array<{ status: number; body?: string } | Error>) {
  const calls: string[] = [];
  const fetchImpl = async (_url: string, _init: { method: string; headers: Record<string, string>; body: string }) => {
    calls.push(_init.body);
    const next = responses.shift();
    if (!next) throw new Error('no more responses');
    if (next instanceof Error) throw next;
    return { ok: next.status >= 200 && next.status < 300, status: next.status, text: async () => next.body ?? '' };
  };
  return { fetchImpl, calls };
}

test('5xx responses are retried with exponential backoff', async () => {
  const { fetchImpl, calls } = fakeFetch([{ status: 500 }, { status: 503 }, { status: 200, body: '{"ok":true}' }]);
  const sleeps: number[] = [];
  const batch = buildObservationBatch([observation()], { producer: 'cli' });

  const result = await pushObservationBatch('https://example.test/api/ingest/observations', batch, {
    token: 'tok',
    fetchImpl,
    sleep: async (ms) => {
      sleeps.push(ms);
    },
  });

  assert.equal(result.ok, true);
  assert.equal(result.attempts, 3);
  assert.equal(calls.length, 3);
  assert.deepEqual(sleeps, [1_000, 2_000]);
});

test('4xx responses fail immediately without retry', async () => {
  const { fetchImpl, calls } = fakeFetch([{ status: 401, body: 'invalid token' }]);
  const batch = buildObservationBatch([observation()], { producer: 'cli' });
  const result = await pushObservationBatch('https://example.test/api/ingest/observations', batch, {
    fetchImpl,
    sleep: async () => {
      throw new Error('不应重试');
    },
  });

  assert.equal(result.ok, false);
  assert.equal(result.status, 401);
  assert.equal(result.attempts, 1);
  assert.equal(calls.length, 1);
  assert.match(result.error ?? '', /invalid token/);
});

test('network errors exhaust attempts and report the last error', async () => {
  const { fetchImpl, calls } = fakeFetch([new Error('ECONNRESET'), new Error('ETIMEDOUT')]);
  const batch = buildObservationBatch([observation()], { producer: 'cli' });
  const result = await pushObservationBatch('https://example.test/api/ingest/observations', batch, {
    fetchImpl,
    maxAttempts: 2,
    sleep: async () => undefined,
  });

  assert.equal(result.ok, false);
  assert.equal(result.attempts, 2);
  assert.equal(calls.length, 2);
  assert.equal(result.error, 'ETIMEDOUT');
});

test('authorization header is only added when a token is provided', async () => {
  const seen: Record<string, string>[] = [];
  const fetchImpl = async (_url: string, init: { headers: Record<string, string> }) => {
    seen.push(init.headers);
    return { ok: true, status: 200, text: async () => '' };
  };
  const batch = buildObservationBatch([observation()], { producer: 'cli' });
  await pushObservationBatch('https://example.test/api/ingest/observations', batch, { fetchImpl });
  await pushObservationBatch('https://example.test/api/ingest/observations', batch, { fetchImpl, token: 'tok' });

  assert.equal(seen[0]?.authorization, undefined);
  assert.equal(seen[1]?.authorization, 'Bearer tok');
});
