import type { GamePriceSummary } from '@cardradar/shared';
import { discountPercent, formatYuan } from '@cardradar/shared';
import { cx } from '../utils';

interface PriceStickerProps {
  price?: Pick<GamePriceSummary, 'finalPrice' | 'listPrice'>;
  size?: 'sm' | 'md' | 'lg';
  emptyLabel?: string;
  /** 价格来源/形态说明，例如“NS1 卡带 券后”。 */
  label?: string;
}

export function PriceSticker({
  price,
  size = 'md',
  emptyLabel = '待采集',
  label,
}: PriceStickerProps) {
  const finalPrice = price?.finalPrice;
  const listPrice = price?.listPrice;
  const percent = discountPercent(listPrice ?? null, finalPrice ?? null);
  const isEmpty = finalPrice == null;
  return (
    <span className={cx('price-sticker', `price-${size}`, isEmpty && 'is-empty')}>
      {isEmpty ? (
        <>
          <small>{label ?? '百亿补贴'}</small>
          <strong>{emptyLabel}</strong>
        </>
      ) : (
        <>
          <small>{label ?? '券后参考'}</small>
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
