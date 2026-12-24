/**
 * 个人叠券预估计算器（纯函数，无副作用、无网络）。
 *
 * 两套口径严格分开：
 * - `baseline` 来自云端公开观测，全员一致，`subsidyPrice` 是叠券基数；
 * - `wallet` 是用户本机券包，只在本地参与计算，结果绝不回传云端。
 *
 * M2.1 / M2.2 只处理平台级券（`platform_subsidy` / `promo_general` / `regional` /
 * `checkin` / `egg_smash`），按 ADR-4 **忽略店铺券 `shop`**；
 * `payment_instant`（支付立减）只提示、不参与扣减。
 */
import { createHash } from 'node:crypto';
import type {
  AppliedCoupon,
  CouponItem,
  CouponType,
  PersonalizedPriceEstimate,
  PriceBaseline,
  SessionState,
  UserCouponWallet,
} from './contracts.js';

export const ESTIMATE_DISCLAIMER =
  '此价格按你本机券包估算，实际以拼多多结算页为准；CardRadar 不代下单、不代支付。';

/** 参与计算的平台级券类型（按抵扣优先级排序）。 */
export const PLATFORM_COUPON_ORDER: CouponType[] = [
  'platform_subsidy',
  'promo_general',
  'regional',
  'checkin',
  'egg_smash',
];

/** M2.1/M2.2 明确不参与计算的券类型。 */
export const EXCLUDED_COUPON_TYPES: CouponType[] = ['shop', 'payment_instant'];

export interface EstimateInput {
  gameId: string;
  slug: string;
  title: string;
  baseline: PriceBaseline;
  wallet: UserCouponWallet | null;
  sessionState: SessionState;
  /** 计算时间，默认 `new Date()`。 */
  now?: Date;
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** 券包指纹：`updatedAt` + 券 id 排序后哈希，用于判断预估价是否过期。 */
export function walletFingerprint(wallet: UserCouponWallet | null): string {
  if (!wallet) return 'empty';
  const ids = wallet.items.map((item) => item.id).sort();
  return createHash('sha256').update(`${wallet.updatedAt}|${ids.join(',')}`).digest('hex').slice(0, 16);
}

function isUsable(item: CouponItem, now: Date): boolean {
  if (item.status !== 'available') return false;
  const from = Date.parse(item.validFrom);
  const to = Date.parse(item.validTo);
  if (Number.isFinite(from) && now.getTime() < from) return false;
  if (Number.isFinite(to) && now.getTime() > to) return false;
  return true;
}

/** 单张券在给定基数下的抵扣金额。 */
export function couponDiscount(item: CouponItem, base: number): number {
  if (item.threshold > base) return 0;
  if (item.discountKind === 'fixed_amount') {
    return Math.max(0, item.amount ?? 0);
  }
  const percent = Math.max(0, Math.min(100, item.percent ?? 0));
  const raw = (base * percent) / 100;
  const capped = item.maxDiscount == null ? raw : Math.min(raw, item.maxDiscount);
  return Math.max(0, capped);
}

function describe(item: CouponItem, discount: number, base: number): string {
  const thresholdText = item.threshold > 0 ? `满 ${item.threshold} 减 ` : '无门槛立减 ';
  const baseText =
    item.discountKind === 'percent'
      ? `${thresholdText}${item.percent ?? 0}%（本次减 ${round2(discount)}，上限 ${
          item.maxDiscount == null ? '无' : item.maxDiscount
        }）`
      : `${thresholdText}${item.amount ?? 0}`;
  return `${item.title}：${baseText}，按基数 ${round2(base)} 计算`;
}

/**
 * 择优组合：按类型优先级 → 抵扣金额倒序贪心，同类型只取一张；
 * 非 `stackable` 的类型命中后不再尝试同类第二张。
 */
function selectCoupons(items: CouponItem[], base: number): AppliedCoupon[] {
  const candidates = items
    .filter((item) => PLATFORM_COUPON_ORDER.includes(item.type))
    .map((item) => ({ item, discount: couponDiscount(item, base) }))
    .filter((entry) => entry.discount > 0);

  const rank = (type: CouponType): number => PLATFORM_COUPON_ORDER.indexOf(type);
  candidates.sort((a, b) => rank(a.item.type) - rank(b.item.type) || b.discount - a.discount);

  const usedTypes = new Set<CouponType>();
  const applied: AppliedCoupon[] = [];
  let total = 0;
  for (const { item, discount } of candidates) {
    if (usedTypes.has(item.type)) continue;
    const remainingBudget = round2(base - total);
    if (remainingBudget <= 0.01) break;
    const effective = Math.min(discount, remainingBudget - 0.01);
    if (effective <= 0) continue;
    usedTypes.add(item.type);
    total = round2(total + effective);
    applied.push({
      couponId: item.id,
      type: item.type,
      title: item.title,
      discount: round2(effective),
      threshold: item.threshold,
      thresholdSatisfied: true,
      reason: describe(item, effective, base),
    });
  }
  return applied;
}

/** 纯函数：把公开基线与本机券包合并成个人预估价。 */
export function estimatePersonalizedPrice(input: EstimateInput): PersonalizedPriceEstimate {
  const now = input.now ?? new Date();
  const { baseline, wallet } = input;
  const fingerprint = walletFingerprint(wallet);
  const base: PersonalizedPriceEstimate = {
    gameId: input.gameId,
    slug: input.slug,
    title: input.title,
    baseline,
    walletFingerprint: fingerprint,
    applied: [],
    estimatedFinalPrice: null,
    estimatedSavings: 0,
    isPersonalized: true,
    blockedReason: null,
    disclaimer: ESTIMATE_DISCLAIMER,
    computedAt: now.toISOString(),
  };

  if (baseline.subsidyPrice == null || !Number.isFinite(baseline.subsidyPrice)) {
    return { ...base, blockedReason: 'no_baseline_price' };
  }
  if (input.sessionState === 'NEED_VERIFY') {
    return { ...base, blockedReason: 'session_need_verify' };
  }
  if (!wallet || !wallet.updatedAt || wallet.items.length === 0) {
    return { ...base, blockedReason: 'wallet_not_synced' };
  }

  const usable = wallet.items
    .filter((item) => !EXCLUDED_COUPON_TYPES.includes(item.type))
    .filter((item) => isUsable(item, now));
  const applied = selectCoupons(usable, baseline.subsidyPrice);

  if (applied.length === 0) {
    return {
      ...base,
      blockedReason: 'no_eligible_coupon',
      estimatedFinalPrice: round2(baseline.subsidyPrice),
      estimatedSavings: 0,
    };
  }

  const totalDiscount = applied.reduce((sum, entry) => sum + entry.discount, 0);
  const finalPrice = round2(Math.max(baseline.subsidyPrice - totalDiscount, 0.01));
  return {
    ...base,
    applied,
    estimatedFinalPrice: finalPrice,
    estimatedSavings: round2(Math.max(baseline.subsidyPrice - finalPrice, 0)),
    blockedReason: null,
  };
}
