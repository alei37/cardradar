import type { GamePriceSummary } from '@cardradar/shared';
import { discountPercent, formatYuan } from '@cardradar/shared';
import { cx } from '../utils';

interface PriceStickerProps {
  price?: Pick<GamePriceSummary, 'finalPrice' | 'listPrice'>;
  size?: 'sm' | 'md' | 'lg';
  emptyLabel?: string;
  /** 价格来源/形态说明，例如“Switch 1 实体卡带 到手参考价”。 */
  label?: string;
  /** 没有当前报价时的历史参考价（例如社区历史最低），会明确标注口径。 */
  reference?: { label: string; price: number } | null;
}

export function PriceSticker({
  price,
  size = 'md',
  emptyLabel = '暂无报价',
  label,
  reference,
}: PriceStickerProps) {
  const finalPrice = price?.finalPrice;
  const listPrice = price?.listPrice;
  const percent = discountPercent(listPrice ?? null, finalPrice ?? null);
  const isEmpty = finalPrice == null;
  return (
    <span className={cx('price-sticker', `price-${size}`, isEmpty && 'is-empty')}>
      {isEmpty && reference ? (
        <>
          <small>{reference.label}</small>
          <strong>{formatYuan(reference.price)}</strong>
        </>
      ) : isEmpty ? (
        <>
          <small>{label ?? '百亿补贴'}</small>
          <strong>{emptyLabel}</strong>
        </>
      ) : (
        <>
          <small>{label ?? '到手参考价'}</small>
          <strong>{formatYuan(finalPrice)}</strong>
          {listPrice != null && listPrice > (finalPrice ?? 0) && (
            <em>
              <s>{formatYuan(listPrice)}</s>
              {percent != null && <i>-{percent}%</i>}
            </em>
          )}
        </>
      )}
    </span>
  );
}
