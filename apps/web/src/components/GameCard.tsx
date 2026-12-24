import type { CSSProperties } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { GameWithPrice } from '@cardradar/shared';
import { cardTypeShortLabel } from '@cardradar/shared';
import { mediaUrl } from '../api';
import { accentForSlug, cx, genreLabel, partyShortLabel, popularityLabel, yearOf } from '../utils';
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

export function GameCard({ game, priority = false, showLowest = false }: GameCardProps) {
  const accent = accentForSlug(game.slug);
  const coverSmall = mediaUrl(game.media.coverSmall ?? game.media.cover);
  const cover = mediaUrl(game.media.cover);
  const price = game.price;
  const isLowest =
    price?.finalPrice != null &&
    price.lowestFinal != null &&
    price.finalPrice <= price.lowestFinal + 0.005 &&
    Boolean(price.lowestAt && price.observedAt && price.lowestAt < price.observedAt);
  const isKeyCard = game.cardType === 'key_card' || Boolean(price?.hasKeyCard);
  const primaryRegion = price?.regions?.[0];

  return (
    <Link
      to={`/games/${game.slug}`}
      className="game-card"
      style={{ '--card-accent': accent } as CSSProperties}
      aria-label={`查看 ${game.titleZh} 详情`}
    >
      <div className="game-card-art">
        {coverSmall ? (
          <img
            src={coverSmall}
            srcSet={cover ? `${coverSmall} 380w, ${cover} 600w` : undefined}
            sizes="(max-width: 640px) 45vw, (max-width: 1024px) 30vw, 240px"
            alt={`${game.titleZh} 封面`}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'auto'}
            decoding="async"
          />
        ) : (
          <div className="cover-fallback">{game.titleZh}</div>
        )}
        <div className="game-card-art-top">
          <McScore score={game.metacritic?.score} size="sm" />
          <div className="game-card-top-flags">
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
          <PriceSticker price={price} size="sm" emptyLabel="待采集" />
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
