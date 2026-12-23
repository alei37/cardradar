import type { GamePriceSummary } from '@cardradar/shared';
import { discountPercent, formatYuan } from '@cardradar/shared';
import { cx } from '../utils';

interface PriceStickerProps {
  price?: GamePriceSummary;
  size?: 'sm' | 'md' | 'lg';
  emptyLabel?: string;
}

export function PriceSticker({ price, size = 'md', emptyLabel = '待采集' }: PriceStickerProps) {
  const finalPrice = price?.finalPrice;
  const listPrice = price?.listPrice;
  const percent = discountPercent(listPrice ?? null, finalPrice ?? null);
  const isEmpty = finalPrice == null;
  return (
    <span className={cx('price-sticker', `price-${size}`, isEmpty && 'is-empty')}>
      {isEmpty ? (
        <>
          <small>百亿补贴</small>
          <strong>{emptyLabel}</strong>
        </>
      ) : (
        <>
          <small>券后参考</small>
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
