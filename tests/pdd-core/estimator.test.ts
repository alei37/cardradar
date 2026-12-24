import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ESTIMATE_DISCLAIMER,
  estimatePersonalizedPrice,
  walletFingerprint,
  type CouponItem,
  type PriceBaseline,
  type UserCouponWallet,
} from '../../packages/pdd-core/src/index.ts';

const NOW = new Date('2026-12-24T08:00:00.000Z');

const BASELINE: PriceBaseline = {
  listPrice: 299,
  subsidyPrice: 268,
  observedAt: '2026-12-24T07:00:00.000Z',
  source: 'brand_subsidy_activity',
  variantKey: '港版|标准版|ns1',
};

function coupon(overrides: Partial<CouponItem>): CouponItem {
  return {
    id: 'c1',
    type: 'platform_subsidy',
    title: '百亿消费券',
    discountKind: 'fixed_amount',
    amount: 20,
    percent: null,
    maxDiscount: null,
    threshold: 200,
    scope: 'all',
    scopeRefs: [],
    regionCode: null,
    shopId: null,
    validFrom: '2026-12-01T00:00:00.000Z',
    validTo: '2026-12-31T00:00:00.000Z',
    claimedAt: '2026-12-20T00:00:00.000Z',
    status: 'available',
    sourceEntry: 'brand_subsidy_activity',
    stackable: true,
    requiresVerify: false,
    ...overrides,
  };
}

function wallet(items: CouponItem[], updatedAt = '2026-12-24T07:30:00.000Z'): UserCouponWallet {
  const counts = {
    platform_subsidy: 0,
    promo_general: 0,
    regional: 0,
    checkin: 0,
    egg_smash: 0,
    shop: 0,
    payment_instant: 0,
  };
  for (const item of items) counts[item.type] += 1;
  return { accountLabel: 'pdd***01', updatedAt, items, countsByType: counts, expiringSoonIds: [] };
}

function estimate(over: Partial<Parameters<typeof estimatePersonalizedPrice>[0]> = {}) {
  return estimatePersonalizedPrice({
    gameId: 'g1',
    slug: 'zelda-totk',
    title: '塞尔达传说 王国之泪',
    baseline: BASELINE,
    wallet: wallet([coupon({})]),
    sessionState: 'LOGGED_IN',
    now: NOW,
    ...over,
  });
}

test('fixed-amount coupon reduces the subsidy price', () => {
  const result = estimate();
  assert.equal(result.blockedReason, null);
  assert.equal(result.isPersonalized, true);
  assert.equal(result.estimatedFinalPrice, 248);
  assert.equal(result.estimatedSavings, 20);
  assert.equal(result.applied.length, 1);
  assert.match(result.applied[0]!.reason, /满 200 减 20/);
  assert.equal(result.disclaimer, ESTIMATE_DISCLAIMER);
  assert.equal(result.baseline.subsidyPrice, 268, '公开基线价保持不变');
});

test('percent coupon respects the discount cap', () => {
  const result = estimate({
    wallet: wallet([coupon({ discountKind: 'percent', amount: null, percent: 10, maxDiscount: 20, threshold: 0 })]),
  });
  assert.equal(result.applied[0]!.discount, 20);
  assert.equal(result.estimatedFinalPrice, 248);
});

test('percent coupon without cap uses the raw percentage', () => {
  const result = estimate({
    wallet: wallet([coupon({ discountKind: 'percent', amount: null, percent: 5, maxDiscount: null, threshold: 0 })]),
  });
  assert.equal(result.applied[0]!.discount, 13.4);
  assert.equal(result.estimatedFinalPrice, 254.6);
});

test('stackable platform coupons apply together in priority order', () => {
  const result = estimate({
    wallet: wallet([
      coupon({ id: 'checkin-1', type: 'checkin', title: '签到红包', amount: 5, threshold: 0 }),
      coupon({ id: 'platform-1', type: 'platform_subsidy', title: '百亿消费券', amount: 20, threshold: 200 }),
    ]),
  });
  assert.equal(result.applied.length, 2);
  assert.equal(result.applied[0]!.type, 'platform_subsidy');
  assert.equal(result.applied[1]!.type, 'checkin');
  assert.equal(result.estimatedFinalPrice, 243);
  assert.equal(result.estimatedSavings, 25);
});

test('shop coupons and payment discounts are ignored (ADR-4)', () => {
  const result = estimate({
    wallet: wallet([
      coupon({ id: 'shop-1', type: 'shop', title: '店铺券', amount: 30, threshold: 0, scope: 'shop', shopId: 's1' }),
      coupon({ id: 'pay-1', type: 'payment_instant', title: '支付立减', amount: 10, threshold: 0 }),
    ]),
  });
  assert.equal(result.applied.length, 0);
  assert.equal(result.blockedReason, 'no_eligible_coupon');
  assert.equal(result.estimatedFinalPrice, 268);
  assert.equal(result.estimatedSavings, 0);
});

test('expired, used and future coupons are filtered out', () => {
  const result = estimate({
    wallet: wallet([
      coupon({ id: 'expired', validTo: '2026-12-01T00:00:00.000Z' }),
      coupon({ id: 'used', status: 'used' }),
      coupon({ id: 'future', validFrom: '2027-01-01T00:00:00.000Z' }),
    ]),
  });
  assert.equal(result.applied.length, 0);
  assert.equal(result.blockedReason, 'no_eligible_coupon');
});

test('coupon below threshold is not applied', () => {
  const result = estimate({ wallet: wallet([coupon({ threshold: 400 })]) });
  assert.equal(result.applied.length, 0);
  assert.equal(result.blockedReason, 'no_eligible_coupon');
});

test('missing baseline price blocks the estimate', () => {
  const result = estimate({ baseline: { ...BASELINE, subsidyPrice: null } });
  assert.equal(result.blockedReason, 'no_baseline_price');
  assert.equal(result.estimatedFinalPrice, null);
  assert.equal(result.applied.length, 0);
});

test('NEED_VERIFY session blocks the estimate', () => {
  const result = estimate({ sessionState: 'NEED_VERIFY' });
  assert.equal(result.blockedReason, 'session_need_verify');
  assert.equal(result.estimatedFinalPrice, null);
});

test('missing or empty wallet is reported as wallet_not_synced', () => {
  assert.equal(estimate({ wallet: null }).blockedReason, 'wallet_not_synced');
  assert.equal(estimate({ wallet: wallet([]) }).blockedReason, 'wallet_not_synced');
});

test('total discount never drops the price below one cent', () => {
  const result = estimate({
    wallet: wallet([
      coupon({ id: 'a', amount: 200, threshold: 0 }),
      coupon({ id: 'b', type: 'checkin', amount: 100, threshold: 0 }),
    ]),
  });
  assert.equal(result.estimatedFinalPrice, 0.01);
  assert.equal(result.estimatedSavings, 267.99);
});

test('wallet fingerprint tracks wallet changes', () => {
  const first = walletFingerprint(wallet([coupon({})]));
  const second = walletFingerprint(wallet([coupon({})]));
  const third = walletFingerprint(wallet([coupon({})], '2026-12-24T08:00:00.000Z'));
  assert.equal(first, second);
  assert.notEqual(first, third);
  assert.equal(walletFingerprint(null), 'empty');
});
