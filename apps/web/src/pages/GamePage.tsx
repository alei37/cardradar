import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  CalendarDays,
  ChevronRight,
  Clock3,
  ExternalLink,
  Gamepad2,
  Image as ImageIcon,
  Info,
  Play,
  Radar,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  X,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import type { GameWithPrice, ListingOffer } from '@cardradar/shared';
import { discountPercent, formatYuan } from '@cardradar/shared';
import { fetchGame, fetchGames, mediaUrl } from '../api';
import type { GameDetailResponse, GamesResponse } from '../api';
import { CartridgeStage } from '../components/CartridgeStage';
import { GameCard } from '../components/GameCard';
import { McScore } from '../components/McScore';
import { PriceChart } from '../components/PriceChart';
import { useDocumentTitle, useDominantColor } from '../hooks';
import {
  accentForSlug,
  cx,
  formatDate,
  formatDateTime,
  genreLabel,
  isHttpUrl,
  pddSearchUrl,
  relativeTime,
  sentimentLabel,
  yearOf,
} from '../utils';

function OfferCard({ offer, accent }: { offer: ListingOffer; accent: string }) {
  const percent = discountPercent(offer.listPrice, offer.finalPrice);
  const href = isHttpUrl(offer.url) ? offer.url : pddSearchUrl(offer.title);
  return (
    <article className="offer-card" style={{ '--offer-accent': accent } as CSSProperties}>
      <div className="offer-head">
        <span className="offer-verified">
          <BadgeCheck size={14} /> 百亿补贴已核实
        </span>
        <span className="offer-time">
          <Clock3 size={13} /> {relativeTime(offer.observedAt)}
        </span>
      </div>
      <h3 title={offer.title}>{offer.title}</h3>
      <div className="offer-shop">
        {offer.shopName ?? '拼多多店铺'}
        {offer.region ? ` · ${offer.region}` : ''}
        {offer.edition ? ` · ${offer.edition}` : ''}
      </div>
      <div className="offer-price-row">
        <div>
          <span className="offer-price-label">券后参考价</span>
          <strong className="offer-price">{formatYuan(offer.finalPrice)}</strong>
        </div>
        {offer.listPrice != null && offer.listPrice > (offer.finalPrice ?? 0) && (
          <div className="offer-list-price">
            <s>{formatYuan(offer.listPrice)}</s>
            {percent != null && <span>-{percent}%</span>}
          </div>
        )}
      </div>
      {offer.couponText && (
        <div className="offer-coupon">
          <Tag size={13} /> {offer.couponText}
        </div>
      )}
      <a className="offer-link" href={href} target="_blank" rel="noreferrer noopener">
        去拼多多看看 <ExternalLink size={14} />
      </a>
    </article>
  );
}

export function GamePage() {
  const { slug } = useParams();
  const [data, setData] = useState<GameDetailResponse | null>(null);
  const [allGames, setAllGames] = useState<GamesResponse | null>(null);
  const [error, setError] = useState('');
  const [activeShot, setActiveShot] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [descOpen, setDescOpen] = useState(false);

  const coverSmall = data?.game.media.coverSmall ?? data?.game.media.cover;
  const accent = useDominantColor(mediaUrl(coverSmall), accentForSlug(slug ?? 'game'));
  const title = data?.game.titleZh ?? '卡带详情';
  useDocumentTitle(`${title} · 价格与走势 · CardRadar`);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    setData(null);
    setAllGames(null);
    setActiveShot(null);
    setDescOpen(false);
    Promise.all([fetchGame(slug), fetchGames()])
      .then(([detail, games]) => {
        if (cancelled) return;
        setData(detail);
        setAllGames(games);
        setLoading(false);
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        setError(reason instanceof Error ? reason.message : '加载失败');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActiveShot(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const related = useMemo(() => {
    if (!data || !allGames) return [];
    const current = data.game;
    return [...allGames.games]
      .filter((game) => game.slug !== current.slug)
      .sort((a, b) => {
        const sharedA = a.genres.filter((item) => current.genres.includes(item)).length;
        const sharedB = b.genres.filter((item) => current.genres.includes(item)).length;
        return sharedB - sharedA || (b.metacritic?.score ?? 0) - (a.metacritic?.score ?? 0);
      })
      .slice(0, 4);
  }, [data, allGames]);

  if (loading && !data) {
    return (
      <div className="detail-loading">
        <div className="skeleton-detail-stage" />
        <div className="skeleton-detail-copy">
          <span className="skeleton-line short" />
          <span className="skeleton-line title" />
          <span className="skeleton-line" />
          <span className="skeleton-line" />
          <span className="skeleton-block" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="page-state page-state-error">
        <Radar size={42} />
        <h1>没有找到这张卡带</h1>
        <p>{error || '它可能还没被收录，或者链接已经失效。'}</p>
        <Link to="/catalog" className="button button-primary">
          回到卡带库
        </Link>
      </div>
    );
  }

  const game = data.game;
  const price = game.price;
  const hasPrice = price?.finalPrice != null;
  const bestOffer = data.offers[0];
  const bestHref = isHttpUrl(bestOffer?.url) ? bestOffer.url : pddSearchUrl(`${game.titleZh} switch 卡带`);
  const discount = discountPercent(price?.listPrice ?? null, price?.finalPrice ?? null);
  const cover = mediaUrl(game.media.cover ?? game.media.coverSmall);
  const screenshots = (game.media.screenshots ?? []).map(mediaUrl).filter(Boolean);
  const historyStart = data.history[0]?.t ?? null;
  const priceUpdated = price?.observedAt ?? null;
  const priceStale = Boolean(price?.stale);

  return (
    <div className="detail-page" style={{ '--accent': accent } as CSSProperties}>
      <div className="detail-topbar">
        <Link to="/catalog" className="back-link">
          <ArrowLeft size={16} /> 返回卡带库
        </Link>
        <div className="detail-crumbs">
          <Link to="/">首页</Link>
          <ChevronRight size={13} />
          <Link to="/catalog">卡带库</Link>
          <ChevronRight size={13} />
          <span>{game.titleZh}</span>
        </div>
      </div>

      <section className="detail-hero">
        <div className="detail-stage-column">
          <CartridgeStage game={game} variant="detail" />
        </div>
        <div className="detail-copy">
          <div className="detail-badges">
            <span className={cx('platform-pill platform-pill-large', game.platform === 'switch2' && 'is-switch2')}>
              {game.platform === 'switch2' ? 'Nintendo Switch 2' : 'Nintendo Switch'}
            </span>
            {hasPrice && (
              <span className="verified-pill">
                <ShieldCheck size={14} /> 百亿补贴已核实
              </span>
            )}
            {hasPrice && <span className="data-pill">数据更新 {relativeTime(priceUpdated)}</span>}
            {priceStale && <span className="data-pill stale-pill">可能已失效</span>}
          </div>
          <h1>{game.titleZh}</h1>
          <p className="detail-original">{game.titleOriginal}</p>
          <div className="detail-meta-line">
            {game.releaseDate && (
              <span>
                <CalendarDays size={14} /> {formatDate(game.releaseDate)}
              </span>
            )}
            {game.publisher && (
              <span>
                <Gamepad2 size={14} /> {game.publisher}
              </span>
            )}
            {game.genres?.[0] && (
              <span>
                <Sparkles size={14} /> {game.genres.map(genreLabel).join(' / ')}
              </span>
            )}
          </div>
          {game.descriptionZh && <p className="detail-summary">{game.descriptionZh}</p>}

          <div className="price-panel">
            {hasPrice ? (
              <>
                <div className="price-panel-top">
                  <div>
                    <span className="price-panel-kicker">百亿补贴 · 券后参考价</span>
                    <div className="price-panel-main">
                      <strong>{formatYuan(price?.finalPrice)}</strong>
                      {price?.listPrice != null && price.listPrice > (price.finalPrice ?? 0) && (
                        <span className="price-panel-list">
                          <s>券前 {formatYuan(price.listPrice)}</s>
                          {discount != null && <b>-{discount}%</b>}
                        </span>
                      )}
                    </div>
                  </div>
                  {bestOffer && (
                    <a className="button button-primary price-panel-button" href={bestHref} target="_blank" rel="noreferrer noopener">
                      去拼多多看看 <ArrowUpRight size={17} />
                    </a>
                  )}
                </div>
                <div className="price-panel-stats">
                  <span>
                    <Star size={14} /> 收录以来最低 <b>{formatYuan(price?.lowestFinal)}</b>
                  </span>
                  <span>
                    <Clock3 size={14} /> 最近核实 {relativeTime(priceUpdated)}
                  </span>
                  <span>
                    <BadgeCheck size={14} /> {price?.listingCount ?? 0} 个有效报价
                  </span>
                </div>
              </>
            ) : (
              <div className="price-panel-empty">
                <div>
                  <span className="price-panel-kicker">百亿补贴 · 价格采集</span>
                  <strong>暂无已核实报价</strong>
                  <p>只展示百亿补贴活动页或详情页确认过的商品；这张卡带还在等待首笔可核实的报价。</p>
                </div>
                <a className="button button-secondary" href={pddSearchUrl(`${game.titleZh} switch 卡带`)} target="_blank" rel="noreferrer noopener">
                  去拼多多搜索 <ExternalLink size={15} />
                </a>
              </div>
            )}
            <p className="price-disclaimer">
              <Info size={13} /> 到手参考价来自百亿补贴活动页 / 商品页展示价，实际以下单结算页为准；本站不提供支付、下单或代购。{priceStale ? ' 最近核实已超过 7 天，当前报价可能已失效。' : ''}
            </p>
          </div>

          <div className="detail-actions">
            <a className="button button-primary" href="#price-history">
              查看价格走势 <ArrowRight size={16} />
            </a>
            {game.trailerUrl && (
              <a className="button button-ghost" href={game.trailerUrl} target="_blank" rel="noreferrer noopener">
                <Play size={15} /> 官方宣传片
              </a>
            )}
            {game.metacritic?.url && (
              <a className="button button-ghost" href={game.metacritic.url} target="_blank" rel="noreferrer noopener">
                <Star size={15} /> Metacritic
              </a>
            )}
          </div>
        </div>
      </section>

      <section className="detail-section price-history-section" id="price-history">
        <div className="section-heading">
          <div>
            <span className="section-kicker">
              <Radar size={13} /> PRICE HISTORY
            </span>
            <h2>价格走势</h2>
            <p className="section-sub">
              {historyStart ? `记录起点 ${historyStart}，` : '数据从上线当天开始记录，'}
              按天取已核实报价的最低价；不补零，不猜过去。
            </p>
          </div>
          {hasPrice && (
            <div className="history-quick-stats">
              <div>
                <span>当前最低</span>
                <strong>{formatYuan(price?.finalPrice)}</strong>
              </div>
              <div>
                <span>收录以来最低</span>
                <strong>{formatYuan(price?.lowestFinal)}</strong>
              </div>
              <div>
                <span>券前价</span>
                <strong>{formatYuan(price?.listPrice)}</strong>
              </div>
            </div>
          )}
        </div>
        <PriceChart history={data.history} accent={accent} />
        <div className="price-history-note">
          <span>
            <ShieldCheck size={14} /> 只统计官方百亿补贴活动页 / 详情页核实的报价
          </span>
          <span>
            <Info size={14} /> “收录以来最低”不是历史全网最低
          </span>
        </div>
      </section>

      <section className="detail-section">
        <div className="section-heading">
          <div>
            <span className="section-kicker">
              <Tag size={13} /> VERIFIED OFFERS
            </span>
            <h2>在售报价</h2>
            <p className="section-sub">同一商品只保留最新一笔；按券后价从低到高排。</p>
          </div>
        </div>
        {data.offers.length > 0 ? (
          <div className="offer-grid">
            {data.offers.map((offer) => (
              <OfferCard key={offer.goodsId} offer={offer} accent={accent} />
            ))}
          </div>
        ) : (
          <div className="empty-offers">
            <div className="empty-icon">
              <ShieldCheck size={24} />
            </div>
            <div>
              <strong>还没有核实到的报价</strong>
              <p>
                采集器会读取官方百亿补贴活动页或商品详情页，核对“官方补贴 / 百亿补贴”标识后才会出现在这里。
                价格数据从上线当天开始积累。
              </p>
            </div>
          </div>
        )}
      </section>

      <section className="detail-section detail-content-grid">
        <div className="detail-prose">
          <span className="section-kicker">ABOUT THIS GAME</span>
          <h2>关于这张卡带</h2>
          {game.descriptionZh && <p className="prose-lead">{game.descriptionZh}</p>}
          {game.descriptionOriginal && (
            <>
              <button type="button" className="text-button" onClick={() => setDescOpen((open) => !open)}>
                {descOpen ? '收起原文简介' : '查看原文简介'} <ChevronRight size={14} className={cx(descOpen && 'rotate-90')} />
              </button>
              {descOpen && <p className="prose-original">{game.descriptionOriginal}</p>}
            </>
          )}
          <div className="source-note">
            <span>简介来源：{game.descriptionSource ?? 'Nintendo eShop via Nlib / 人工中文摘要'}</span>
            {game.metacritic && (
              <span>
                评分来源：Metacritic · {game.metacritic.platformName ?? 'Nintendo Switch'}
                {game.metacritic.reviewCount ? ` · ${game.metacritic.reviewCount} 家媒体` : ''}
              </span>
            )}
          </div>
        </div>
        <aside className="detail-facts">
          <div className="facts-card">
            <h3>卡带档案</h3>
            <dl>
              <div>
                <dt>平台</dt>
                <dd>{game.platform === 'switch2' ? 'Nintendo Switch 2' : 'Nintendo Switch'}</dd>
              </div>
              <div>
                <dt>发售日</dt>
                <dd>{formatDate(game.releaseDate)}</dd>
              </div>
              <div>
                <dt>发行商</dt>
                <dd>{game.publisher ?? '—'}</dd>
              </div>
              <div>
                <dt>开发商</dt>
                <dd>{game.developer ?? '—'}</dd>
              </div>
              <div>
                <dt>类型</dt>
                <dd>{game.genres?.map(genreLabel).join(' / ') || '—'}</dd>
              </div>
              <div>
                <dt>MC 评分</dt>
                <dd className="facts-score">
                  <McScore score={game.metacritic?.score} size="sm" />
                  {game.metacritic?.sentiment ? ` ${sentimentLabel(game.metacritic.sentiment)}` : ''}
                </dd>
              </div>
              {game.officialUrl && (
                <div>
                  <dt>任天堂官网</dt>
                  <dd>
                    <a href={game.officialUrl} target="_blank" rel="noreferrer noopener">
                      官网查找 <ExternalLink size={12} />
                    </a>
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </aside>
      </section>

      {screenshots.length > 0 && (
        <section className="detail-section">
          <div className="section-heading">
            <div>
              <span className="section-kicker">
                <ImageIcon size={13} /> SCREENSHOTS
              </span>
              <h2>游戏画面</h2>
            </div>
          </div>
          <div className="screenshot-row">
            {screenshots.map((src, index) => (
              <button
                key={src}
                type="button"
                className="screenshot-card"
                onClick={() => setActiveShot(src)}
                aria-label={`放大第 ${index + 1} 张游戏画面`}
              >
                <img src={src} alt={`${game.titleZh} 游戏画面 ${index + 1}`} loading="lazy" decoding="async" />
                <span className="screenshot-zoom">
                  <ImageIcon size={14} />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {game.trailerUrl && (
        <section className="detail-section">
          <div className="section-heading">
            <div>
              <span className="section-kicker">
                <Play size={13} /> OFFICIAL VIDEO
              </span>
              <h2>官方宣传片</h2>
            </div>
          </div>
          <a
            className="trailer-card"
            href={game.trailerUrl}
            target="_blank"
            rel="noreferrer noopener"
            style={{ backgroundImage: game.media.banner ? `url(${mediaUrl(game.media.banner)})` : undefined }}
          >
            <span className="trailer-overlay" />
            <span className="trailer-play">
              <Play size={26} fill="currentColor" />
            </span>
            <span className="trailer-copy">
              <small>{game.trailerSource ?? '官方视频'}</small>
              <strong>{game.trailerTitle ?? `${game.titleZh} 官方宣传片`}</strong>
              <em>
                在外部链接打开 <ExternalLink size={13} />
              </em>
            </span>
          </a>
          <p className="trailer-note">宣传片不在本站托管，点击会在新窗口打开来源页面；不使用视频流量拖慢网页。</p>
        </section>
      )}

      {related.length > 0 && (
        <section className="detail-section">
          <div className="section-heading">
            <div>
              <span className="section-kicker">KEEP EXPLORING</span>
              <h2>你可能也会喜欢</h2>
            </div>
            <Link to="/catalog" className="text-link">
              全部卡带 <ArrowRight size={14} />
            </Link>
          </div>
          <div className="game-grid related-grid">
            {related.map((item) => (
              <GameCard key={item.id} game={item} />
            ))}
          </div>
        </section>
      )}

      {activeShot && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label="查看游戏画面" onClick={() => setActiveShot(null)}>
          <button type="button" className="lightbox-close" onClick={() => setActiveShot(null)} aria-label="关闭图片">
            <X size={22} />
          </button>
          <img src={activeShot} alt={`${game.titleZh} 游戏画面`} onClick={(event) => event.stopPropagation()} />
        </div>
      )}
    </div>
  );
}
