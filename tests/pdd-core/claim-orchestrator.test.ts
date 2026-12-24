import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ClaimOrchestrator,
  type ClaimAdapter,
  type CouponClaimResult,
  type LocalNotification,
} from '../../packages/pdd-core/src/index.ts';

const POLICY = {
  dailyLimit: 10,
  minIntervalMs: 100,
  maxIntervalMs: 200,
  backoffBaseMs: 1_000,
  circuitBreakerThreshold: 3,
  circuitBreakerCooldownMs: 60_000,
};

function task(entry: Parameters<ClaimOrchestrator['enqueue']>[0]['entry'], priority = 0) {
  return {
    couponId: null,
    entry,
    gameSlug: null,
    scheduledAt: new Date('2026-12-24T08:00:00.000Z').toISOString(),
    priority,
    maxAttempts: 3,
  };
}

interface Harness {
  orchestrator: ClaimOrchestrator;
  calls: string[];
  sleeps: number[];
  notifications: LocalNotification[];
}

function harness(
  claim: ClaimAdapter['claimCoupon'],
  overrides: Partial<typeof POLICY> = {},
  options: { autoResumeAfterCooldown?: boolean; todayCount?: number } = {},
): Harness {
  const calls: string[] = [];
  const sleeps: number[] = [];
  const notifications: LocalNotification[] = [];
  const adapter: ClaimAdapter = {
    claimCoupon: async (entry, couponId) => {
      calls.push(`${entry}:${couponId}`);
      return claim(entry, couponId);
    },
    notify: async (payload) => {
      notifications.push(payload);
    },
  };
  const orchestrator = new ClaimOrchestrator({
    adapter,
    policy: { ...POLICY, ...overrides },
    now: () => new Date('2026-12-24T08:00:00.000Z'),
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    random: () => 0.5,
    autoResumeAfterCooldown: options.autoResumeAfterCooldown,
    todayCount: options.todayCount,
  });
  return { orchestrator, calls, sleeps, notifications };
}

function result(taskId: string, status: CouponClaimResult['status'], message = ''): { ok: true; value: CouponClaimResult } {
  return {
    ok: true,
    value: {
      taskId,
      status,
      coupon: null,
      message,
      durationMs: 5,
      finishedAt: new Date('2026-12-24T08:00:01.000Z').toISOString(),
    },
  };
}

test('tasks run serially in priority order with jittered gaps', async () => {
  const { orchestrator, calls, sleeps } = harness(async (entry) => result('t', 'claimed', `${entry} ok`));
  orchestrator.enqueue(task('coupon_center', 2));
  orchestrator.enqueue(task('brand_subsidy_activity', 1));
  orchestrator.enqueue(task('checkin_page', 3));

  const summary = await orchestrator.run();

  assert.deepEqual(calls, ['brand_subsidy_activity:', 'coupon_center:', 'checkin_page:']);
  assert.equal(summary.executed, 3);
  assert.equal(summary.claimed, 3);
  assert.equal(summary.stoppedBy, 'drained');
  // 任务之间的间隔 = min + round(random * span) = 100 + round(0.5 * 100)
  assert.deepEqual(sleeps, [150, 150]);
});

test('NEED_VERIFY halts the whole queue and notifies locally', async () => {
  const { orchestrator, calls, notifications } = harness(async (entry) =>
    entry === 'coupon_center' ? result('t', 'need_verify', '需要滑块验证') : result('t', 'claimed'),
  );
  orchestrator.enqueue(task('brand_subsidy_activity', 1));
  orchestrator.enqueue(task('coupon_center', 2));
  orchestrator.enqueue(task('checkin_page', 3));
  orchestrator.enqueue(task('egg_smash_page', 4));

  const summary = await orchestrator.run();

  assert.deepEqual(calls, ['brand_subsidy_activity:', 'coupon_center:']);
  assert.equal(summary.stoppedBy, 'need_verify');
  assert.equal(summary.claimed, 1);
  assert.equal(summary.skipped, 2, '剩余两个任务应被跳过');
  assert.equal(orchestrator.halted, true);
  assert.equal(orchestrator.queue.length, 0);
  assert.equal(notifications.at(-1)?.level, 'error');
  assert.match(notifications.at(-1)?.body ?? '', /人工完成/);
});

test('NEED_VERIFY raised as adapter error also halts', async () => {
  const { orchestrator, calls } = harness(async () => ({
    ok: false as const,
    error: { code: 'NEED_VERIFY' as const, message: '触发风控', retryable: false },
  }));
  orchestrator.enqueue(task('coupon_center', 1));
  orchestrator.enqueue(task('checkin_page', 2));

  const summary = await orchestrator.run();

  assert.deepEqual(calls, ['coupon_center:']);
  assert.equal(summary.stoppedBy, 'need_verify');
  assert.equal(summary.skipped, 1);
});

test('daily limit stops the run and marks the rest as rate_limited', async () => {
  const { orchestrator, calls } = harness(async () => result('t', 'claimed'), { dailyLimit: 1 });
  orchestrator.enqueue(task('coupon_center', 1));
  orchestrator.enqueue(task('checkin_page', 2));

  const summary = await orchestrator.run();

  assert.deepEqual(calls, ['coupon_center:']);
  assert.equal(summary.stoppedBy, 'daily_limit');
  assert.equal(summary.executed, 1);
  assert.equal(summary.skipped, 1);
  assert.equal(summary.results.at(-1)?.status, 'rate_limited');
});

test('retryable errors back off exponentially before succeeding', async () => {
  let attempt = 0;
  const { orchestrator, sleeps } = harness(async () => {
    attempt += 1;
    if (attempt < 3) {
      return { ok: false as const, error: { code: 'NETWORK' as const, message: '网络抖动', retryable: true } };
    }
    return result('t', 'claimed');
  });
  orchestrator.enqueue(task('coupon_center', 1));

  const summary = await orchestrator.run();

  assert.equal(summary.claimed, 1);
  assert.equal(summary.failed, 0, '重试中的失败不进入终态统计');
  assert.deepEqual(sleeps, [1_000, 2_000], '第 1 次退避 1s，第 2 次 2s');
  assert.equal(orchestrator.history.filter((item) => item.status === 'failed').length, 2);
});

test('non-retryable errors fail immediately without backoff', async () => {
  const { orchestrator, sleeps } = harness(async () => ({
    ok: false as const,
    error: { code: 'PAGE_SHAPE_CHANGED' as const, message: '页面结构变化', retryable: false },
  }));
  orchestrator.enqueue(task('coupon_center', 1));

  const summary = await orchestrator.run();

  assert.equal(summary.failed, 1);
  assert.deepEqual(sleeps, []);
});

test('circuit breaker opens after consecutive failures and stops the run', async () => {
  const { orchestrator, notifications } = harness(
    async () => ({ ok: false as const, error: { code: 'INTERNAL' as const, message: 'boom', retryable: false } }),
    { circuitBreakerThreshold: 2 },
    { autoResumeAfterCooldown: false },
  );
  orchestrator.enqueue(task('coupon_center', 1));
  orchestrator.enqueue(task('checkin_page', 2));
  orchestrator.enqueue(task('egg_smash_page', 3));

  const summary = await orchestrator.run();

  assert.equal(summary.stoppedBy, 'circuit_breaker');
  assert.equal(summary.failed, 2);
  assert.equal(notifications.some((n) => n.title.includes('熔断')), true);
});
