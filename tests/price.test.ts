import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bestOffer,
  discountPercent,
  downsampleSeries,
  formatYuan,
  priceTone,
  round2,
} from '../packages/shared/src/price.ts';
import type { ListingOffer, PricePoint } from '../packages/shared/src/types.ts';

const baseOffer: ListingOffer = {
  goodsId: '1',
  title: '测试商品',
  listPrice: 300,
  finalPrice: 185,
  subsidy: true,
  verifiedSubsidy: true,
  couponText: '百亿补贴',
  source: 'activity',
  observedAt: '2026-12-23T14:40:00.000Z',
};

test('formatYuan keeps integer prices clean and rounds decimals', () => {
  assert.equal(formatYuan(185), '¥185');
  assert.equal(formatYuan(185.005), '¥185.01');
  assert.equal(formatYuan(null), '—');
  assert.equal(formatYuan(Number.NaN), '—');
});

test('discountPercent only reports real discounts', () => {
  assert.equal(discountPercent(300, 185), 38);
  assert.equal(discountPercent(100, 100), 0);
  assert.equal(discountPercent(100, 120), null);
  assert.equal(discountPercent(null, 100), null);
});

test('bestOffer picks the lowest verified final price, then the freshest', () => {
  const offers: ListingOffer[] = [
    { ...baseOffer, goodsId: 'a', finalPrice: 199, verifiedSubsidy: true, observedAt: '2026-12-23T10:00:00.000Z' },
    { ...baseOffer, goodsId: 'b', finalPrice: 185, verifiedSubsidy: true, observedAt: '2026-12-23T10:00:00.000Z' },
    { ...baseOffer, goodsId: 'c', finalPrice: 179, verifiedSubsidy: false, observedAt: '2026-12-23T11:00:00.000Z' },
    { ...baseOffer, goodsId: 'd', finalPrice: 185, verifiedSubsidy: true, observedAt: '2026-12-23T12:00:00.000Z' },
  ];
  assert.equal(bestOffer(offers)?.goodsId, 'd');
  assert.equal(bestOffer([]), null);
});

test('downsampleSeries preserves the low price per bucket', () => {
  const points: PricePoint[] = Array.from({ length: 240 }, (_, index) => ({
    t: `2026-${String(Math.floor(index / 28) + 1).padStart(2, '0')}-${String((index % 28) + 1).padStart(2, '0')}`,
    finalPrice: index === 150 ? 150 : 185 + (index % 5),
    listPrice: 300,
  }));
  const down = downsampleSeries(points);
  assert.ok(down.length <= 120);
  assert.equal(Math.min(...down.map((point) => point.finalPrice ?? Infinity)), 150);
});

test('priceTone buckets scores consistently', () => {
  assert.equal(priceTone(97), 'great');
  assert.equal(priceTone(75), 'good');
  assert.equal(priceTone(60), 'mixed');
  assert.equal(priceTone(null), 'none');
});

test('round2 handles floating point noise', () => {
  assert.equal(round2(185.005), 185.01);
  assert.equal(round2(1.004), 1);
});
