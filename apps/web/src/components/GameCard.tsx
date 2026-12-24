import type { CSSProperties } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { CardType, GameWithPrice } from '@cardradar/shared';
import { cardTypeShortLabel, formatYuan } from '@cardradar/shared';
import { mediaUrl } from '../api';
import {
  accentForSlug,
  cx,
  genreLabel,
  isPreorder,
  partyShortLabel,
  popularityLabel,
  yearOf,
} from '../utils';
import {
  GameTagIcon,
  KeyCardBadgeIcon,
  LowestPriceCrownIcon,
  Ns2CartridgeIcon,
  Ns2HybridIcon,
  Switch2ConsoleIcon,
  SwitchConsoleIcon,
} from './CardIcons';
import { McScore } from './McScore';
import { PriceSticker } from './PriceSticker';

interface GameCardProps {
  game: GameWithPrice;
  priority?: boolean;
  showLowest?: boolean;
}

const VARIANT_ORDER: CardType[] = ['ns1', 'ns2_full', 'ns2_hybrid', 'key_card'];

export function GameCard({ game, priority = false, showLowest = false }: GameCardProps) {
  const accent = accentForSlug(game.slug);
  // Always load coverSmall in grid cards so Retina screens don't download 150KB+ full covers
  const coverThumb = mediaUrl(game.media.coverSmall ?? game.media.cover);
  const price = game.price;
  const isLowest =
    price?.finalPrice != null &&
    price.lowestFinal != null &&
    price.finalPrice <= price.lowestFinal + 0.005 &&
    Boolean(price.lowestAt && price.observedAt && price.lowestAt < price.observedAt);
  const isKeyCard = game.cardType === 'key_card' || Boolean(price?.hasKeyCard);
  const primaryRegion = price?.regions?.[0];
  const preorder = isPreorder(game.releaseDate);
  const variantTypes = VARIANT_ORDER.filter(
    (type) => game.cardTypes?.includes(type) || game.cardType === type || game.variantPrices?.[type],
  );
  const variants = variantTypes.length > 0 ? variantTypes : [game.cardType ?? 'ns1'];
  const hasVariantBreakdown = variants.length > 1;
  const singleType = variants[0] ?? game.cardType ?? 'ns1';
  const singleSourceLabel = price?.finalPrice != null
    ? `${price.subsidyVerified === false ? '普通店铺' : '百亿补贴'} · ${cardTypeShortLabel(singleType)}`
    : cardTypeShortLabel(singleType);

  return (
    <Link
      to={`/games/${game.slug}`}
      className="game-card"
      style={{ '--card-accent': accent } as CSSProperties}
      aria-label={`查看 ${game.titleZh} 详情`}
    >
      <div className="game-card-art">
        {coverThumb ? (
          <img
            src={coverThumb}
            alt={`${game.titleZh} 封面`}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'low'}
            decoding="async"
          />
        ) : (
          <div className="cover-fallback">{game.titleZh}</div>
        )}
        <div className="game-card-art-top">
          <McScore score={game.metacritic?.score} size="sm" />
          <div className="game-card-top-flags">
            {preorder && <span className="preorder-flag">预售</span>}
            {isKeyCard && (
              <span className="keycard-flag" title="钥匙卡：不含游戏本体，首次需联网下载">
                <KeyCardBadgeIcon size={12} /> 钥匙卡
              </span>
            )}
            {game.featured && (
              <span className="mini-flag">
                <GameTagIcon size={11} /> 精选
              </span>
            )}
          </div>
        </div>
        <div className="game-card-art-bottom">
          {price?.stale ? (
            <span className="stale-flag">可能失效</span>
          ) : (
            isLowest && showLowest && price?.lowestFinal != null && (
              <span className="lowest-flag">
                <LowestPriceCrownIcon size={11} /> 收录以来最低
              </span>
            )
          )}
          {hasVariantBreakdown ? (
            <div className="card-variant-stack">
              {variants.map((type) => {
                const variantPrice =
                  game.variantPrices?.[type] ??
                  (!game.variantPrices && type === game.cardType ? price : undefined);
                const value = variantPrice?.finalPrice ?? null;
                const listValue = variantPrice?.listPrice ?? null;
                return (
                  <div
                    key={type}
                    className={cx('card-variant-row', value == null && 'is-empty')}
                  >
                    <span>{cardTypeShortLabel(type)}</span>
                    {value != null && variantPrice?.subsidyVerified === false && (
                      <em className="variant-source">普通店铺</em>
                    )}
                    <strong>{value == null ? '暂无报价' : formatYuan(value)}</strong>
                    {value != null && listValue != null && listValue > value && (
                      <s>{formatYuan(listValue)}</s>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <PriceSticker
              price={price}
              size="sm"
              label={singleSourceLabel}
              emptyLabel="暂无报价"
              reference={
                game.communitySummary
                  ? { label: '社区历史最低', price: game.communitySummary.lowest }
                  : null
              }
            />
          )}
        </div>
      </div>
      <div className="game-card-body">
        <div className="game-card-meta">
          <span className={cx('platform-pill', game.platform === 'switch2' && 'is-switch2')}>
            {game.platform === 'switch2' ? <Switch2ConsoleIcon size={11} /> : <SwitchConsoleIcon size={11} />}
            {game.platform === 'switch2' ? 'Switch 2' : 'Switch'}
          </span>
          {primaryRegion && <span className="region-pill">{primaryRegion}</span>}
          {game.cardType && game.cardType !== 'ns1' && (
            <span className={cx('cardtype-pill', game.cardType === 'key_card' && 'is-keycard')}>
              {game.cardType === 'key_card' ? (
                <KeyCardBadgeIcon size={11} />
              ) : game.cardType === 'ns2_hybrid' ? (
                <Ns2HybridIcon size={11} />
              ) : (
                <Ns2CartridgeIcon size={11} />
              )}
              {cardTypeShortLabel(game.cardType)}
            </span>
          )}
          {game.party && <span className={cx('party-pill', game.party === 'first_party' && 'is-first')}>{partyShortLabel(game.party)}</span>}
          {game.popularity && <span className={cx('tier-pill', `is-${game.popularity}`)}>{popularityLabel(game.popularity)}</span>}
          {game.releaseDate && <span>{yearOf(game.releaseDate)}</span>}
          {game.genres?.[0] && <span>{genreLabel(game.genres[0])}</span>}
        </div>
        <h3>{game.titleZh}</h3>
        <div className="game-card-foot">
          <span className="game-card-original">{game.titleOriginal}</span>
          <span className="game-card-arrow" aria-hidden="true">
            <ArrowUpRight size={15} />
          </span>
        </div>
      </div>
    </Link>
  );
}
