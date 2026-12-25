import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  Clock3,
  ExternalLink,
  Gamepad2,
  Image as ImageIcon,
  Info,
  Play,
  X,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import type { CardType, EshopPrice, ListingOffer, VariantOption } from '@cardradar/shared';
import {
  bestOffer as pickBestOffer,
  cardTypeLabel,
  cardTypeShortLabel,
  defaultCardTypeForPlatform,
  discountPercent,
  formatYuan,
} from '@cardradar/shared';
import { fetchGame, fetchGames, mediaUrl } from '../api';
import type { GameDetailResponse, GamesResponse } from '../api';
import {
  ArchiveShelfIcon,
  CouponTicketIcon,
  GameTagIcon,
  KeyCardBadgeIcon,
  LowestPriceCrownIcon,
  MetacriticMedalIcon,
  Ns2CartridgeIcon,
  Ns2HybridIcon,
  NsCartridgeIcon,
  PriceRadarIcon,
  RadarCartridgeEmblem,
  SubsidyShieldIcon,
  Switch2ConsoleIcon,
  SwitchConsoleIcon,
  TrailerDirectIcon,
} from '../components/CardIcons';
import { CartridgeStage } from '../components/CartridgeStage';
import { CommunityHistory } from '../components/CommunityHistory';
import { EshopHistoryChart } from '../components/EshopHistoryChart';
import { GameCard } from '../components/GameCard';
import { McScore } from '../components/McScore';
import { PriceChart } from '../components/PriceChart';
import { useDocumentTitle, useDominantColor } from '../hooks';
import {
  accentForSlug,
  cx,
  formatDate,
  genreLabel,
  isHttpUrl,
  isPreorder,
  partyLabel,
  popularityLabel,
  pddSearchUrl,
  relativeTime,
  sentimentLabel,
} from '../utils';

function renderCardTypeIcon(cardType?: CardType, size = 13) {
  if (cardType === 'key_card') return <KeyCardBadgeIcon size={size} />;
  if (cardType === 'ns2_full') return <Ns2CartridgeIcon size={size} />;
  if (cardType === 'ns2_hybrid') return <Ns2HybridIcon size={size} />;
  return <NsCartridgeIcon size={size} />;
}

const ESHOP_COUNTRY_LABELS: Record<string, string> = {
  US: '美服',
  JP: '日服',
  GB: '英服',
  HK: '港服',
  TW: '台服',
  DE: '德服',
  FR: '法服',
  AU: '澳服',
  CA: '加服',
  KR: '韩服',
};

function eshopEffective(item: EshopPrice): number | null {
  return item.discountPrice != null && item.discountPrice > 0 ? item.discountPrice : item.regularPrice;
}

function formatEshopPrice(value: number | null, currency: string | null): string {
  if (value == null) return '—';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
      maximumFractionDigits: value % 1 === 0 ? 0 : 2,
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency ?? ''}`.trim();
  }
}

function OfferCard({ offer, accent }: { offer: ListingOffer; accent: string }) {
  const percent = discountPercent(offer.listPrice, offer.finalPrice);
  const href = isHttpUrl(offer.url) ? offer.url : pddSearchUrl(offer.title);
  const isKeyCard = offer.cardType === 'key_card';
  return (
    <article className={cx('offer-card', isKeyCard && 'is-keycard')} style={{ '--offer-accent': accent } as CSSProperties}>
      <div className="offer-head">
        {offer.verifiedSubsidy ? (
          <span className="offer-verified">
            <SubsidyShieldIcon size={14} /> 百亿补贴已核实
          </span>
        ) : (
          <span className="offer-regular">普通店铺报价</span>
        )}
        <span className="offer-time">
          <Clock3 size={13} /> {relativeTime(offer.observedAt)}
        </span>
      </div>
      <div className="offer-tags">
        {offer.region && <span className="region-pill">{offer.region}</span>}
        {offer.edition && offer.edition !== '标准版' && <span className="edition-pill">{offer.edition}</span>}
        <span className={cx('cardtype-pill', isKeyCard && 'is-keycard')}>
          {renderCardTypeIcon(offer.cardType, 12)}
          {cardTypeShortLabel(offer.cardType)}
        </span>
      </div>
      <h3 title={offer.title}>{offer.title}</h3>
      <div className="offer-shop">{offer.shopName ?? '拼多多店铺'}</div>
      <div className="offer-price-row">
        <div>
          <span className="offer-price-label">{offer.verifiedSubsidy ? '到手参考价' : '店铺展示价'}</span>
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
          <CouponTicketIcon size={14} /> {offer.couponText}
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
  const [selectedVariant, setSelectedVariant] = useState<VariantOption | null>(null);
  const [error, setError] = useState('');
  const [activeShot, setActiveShot] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [descOpen, setDescOpen] = useState(false);
  const [historyScope, setHistoryScope] = useState<'verified' | 'all'>('verified');

  const coverSmall = data?.game.media.coverSmall ?? data?.game.media.cover;
  const accent = useDominantColor(mediaUrl(coverSmall), accentForSlug(slug ?? 'game'));
  const title = data?.game.titleZh ?? '卡带详情';
  useDocumentTitle(`${title} · 价格与走势 · CardRadar`);

  useEffect(() => {
    setSelectedVariant(null);
    setData(null);
    setError('');
    setHistoryScope('verified');
  }, [slug]);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    if (!data) setLoading(true);
    setError('');
    const variantQuery = selectedVariant
      ? {
          region: selectedVariant.region !== '未标注' ? selectedVariant.region : undefined,
          edition: selectedVariant.edition,
          cardType: selectedVariant.cardType,
        }
      : undefined;

    Promise.all([
      fetchGame(slug, variantQuery),
      allGames ? Promise.resolve(allGames) : fetchGames().catch(() => null),
    ])
      .then(([detail, games]) => {
        if (cancelled) return;
        setData(detail);
        if (games) setAllGames(games);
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
  }, [slug, selectedVariant]);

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

  // NS2 优先：同一款游戏只要有 Switch 2 版本，默认就展示 NS2 的价格与实体卡带，
  // 而不是「全部版本最低价」（那个价通常来自 NS1 版本，容易误导）。
  const ns2Variant = useMemo(() => {
    const list = (data?.variants ?? []).filter((variant) => variant.finalPrice != null);
    const rank = (type: CardType) => (type === 'ns2_full' ? 0 : type === 'ns2_hybrid' ? 1 : type === 'key_card' ? 2 : 9);
    const candidates = list.filter((variant) => rank(variant.cardType) < 9);
    if (candidates.length === 0) return null;
    return [...candidates].sort(
      (a, b) => rank(a.cardType) - rank(b.cardType) || (a.finalPrice ?? Infinity) - (b.finalPrice ?? Infinity),
    )[0];
  }, [data?.variants]);

  const autoNs2Slug = useRef<string | null>(null);
  useEffect(() => {
    if (!ns2Variant || selectedVariant) return;
    if (autoNs2Slug.current === (slug ?? null)) return;
    autoNs2Slug.current = slug ?? null;
    setSelectedVariant(ns2Variant);
  }, [ns2Variant, selectedVariant, slug]);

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
        <RadarCartridgeEmblem size={68} />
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
  const bestOffer = pickBestOffer(data.offers);
  const bestHref = isHttpUrl(bestOffer?.url) ? bestOffer.url : pddSearchUrl(`${game.titleZh} switch 卡带`);
  const discount = discountPercent(price?.listPrice ?? null, price?.finalPrice ?? null);
  const screenshots = (game.media.screenshots ?? []).map(mediaUrl).filter(Boolean);
  const historyPoints = historyScope === 'all' ? data.historyAll ?? [] : data.history;
  const historyStart = historyPoints[0]?.t ?? null;
  const priceUpdated = price?.observedAt ?? null;
  const priceStale = Boolean(price?.stale);
  const variants = data.variants ?? [];
  const eshopPrices = data.game.eshopPrices ?? [];
  const eshopSummary = game.eshopSummary;
  const eshopRegions = eshopSummary?.regions ?? eshopPrices;
  const lowestEshop = eshopSummary?.lowest ?? eshopRegions.find((item) => item.isLowest) ?? null;
  const hongKongEshop = eshopSummary?.hongKong ?? eshopRegions.find((item) => item.country === 'HK') ?? null;

  const activeCardType: CardType =
    selectedVariant?.cardType ??
    bestOffer?.cardType ??
    game.cardType ??
    defaultCardTypeForPlatform(game.platform);
  const showKeyCardAlert =
    activeCardType === 'key_card' || game.cardType === 'key_card' || Boolean(price?.hasKeyCard);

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
          <CartridgeStage
              game={game}
              variant="detail"
              activeCardType={activeCardType}
              extraCardTypes={variants.map((variant) => variant.cardType)}
            />
        </div>
        <div className="detail-copy">
          <div className="detail-badges">
            <span className={cx('platform-pill platform-pill-large', game.platform === 'switch2' && 'is-switch2')}>
              {game.platform === 'switch2' ? <Switch2ConsoleIcon size={13} /> : <SwitchConsoleIcon size={13} />}
              {game.platform === 'switch2' ? 'Nintendo Switch 2' : 'Nintendo Switch'}
            </span>
            <span className={cx('cardtype-pill cardtype-pill-large', activeCardType === 'key_card' && 'is-keycard')}>
              {renderCardTypeIcon(activeCardType, 13)}
              {cardTypeLabel(activeCardType)}
            </span>
            {game.party && (
              <span className={cx('party-pill party-pill-large', game.party === 'first_party' && 'is-first')}>
                {partyLabel(game.party)}
              </span>
            )}
            {game.popularity && (
              <span className={cx('tier-pill tier-pill-large', `is-${game.popularity}`)}>
                {popularityLabel(game.popularity)}
              </span>
            )}
            {hasPrice && (
              price?.subsidyVerified === false ? (
                <span className="regular-pill">普通店铺报价</span>
              ) : (
                <span className="verified-pill">
                  <SubsidyShieldIcon size={14} /> 百亿补贴已核实
                </span>
              )
            )}
            {isPreorder(game.releaseDate) && (
              <span className="preorder-flag">
                <CalendarDays size={13} /> 预售 · {formatDate(game.releaseDate)}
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
                <GameTagIcon size={14} /> {game.genres.map(genreLabel).join(' / ')}
              </span>
            )}
          </div>
          {game.descriptionZh && <p className="detail-summary">{game.descriptionZh}</p>}

          {showKeyCardAlert && (
            <div className="keycard-callout" role="note">
              <AlertTriangle size={18} />
              <div>
                <strong>包含钥匙卡（Game-Key Card · LP 开头）版本提示</strong>
                <p>
                  钥匙卡内置下载凭证而非完整游戏数据，首次游玩需联网下载至机身存储；游玩时仍需插卡，但不绑定任天堂账号，可正常二手转卖。购买前请核对商品版本。
                </p>
              </div>
            </div>
          )}

          {variants.length > 0 && (
            <div className="variant-switcher" role="tablist" aria-label="切换卡带版本与形态">
              <button
                type="button"
                role="tab"
                aria-selected={selectedVariant === null}
                className={cx('variant-tab', selectedVariant === null && 'is-active')}
                onClick={() => setSelectedVariant(null)}
              >
                全部版本
              </button>
              {variants.map((variant) => {
                const active = selectedVariant?.key === variant.key;
                return (
                  <button
                    key={variant.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={cx('variant-tab', active && 'is-active', variant.cardType === 'key_card' && 'is-keycard')}
                    onClick={() => setSelectedVariant(variant)}
                  >
                    {renderCardTypeIcon(variant.cardType, 12)}
                    <span>{variant.label}</span>
                    {variant.finalPrice != null && <em>{formatYuan(variant.finalPrice)}</em>}
                  </button>
                );
              })}
            </div>
          )}

          <div className="price-panel">
            {hasPrice ? (
              <>
                <div className="price-panel-top">
                  <div>
                    <span className="price-panel-kicker">
                      {price?.subsidyVerified === false ? '普通店铺' : '百亿补贴'} ·{' '}
                      {selectedVariant ? selectedVariant.label : '全部版本最低价'} · 到手参考价
                    </span>
                    <div className="price-panel-main">
                      <strong>{formatYuan(price?.finalPrice)}</strong>
                      {price?.listPrice != null && price.listPrice > (price.finalPrice ?? 0) && (
                        <span className="price-panel-list">
                          <s>页面标价 {formatYuan(price.listPrice)}</s>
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
                    <LowestPriceCrownIcon size={14} /> 收录以来最低 <b>{formatYuan(price?.lowestFinal)}</b>
                  </span>
                  <span>
                    <Clock3 size={14} /> 最近核实 {relativeTime(priceUpdated)}
                  </span>
                  <span>
                    <SubsidyShieldIcon size={14} /> {price?.listingCount ?? 0} 个有效报价
                  </span>
                </div>
              </>
            ) : (
              <div className="price-panel-empty">
                <div>
                  <span className="price-panel-kicker">价格采集</span>
                  <strong>暂无报价</strong>
                  <p>有百亿补贴核实价时优先展示；没有百亿补贴报价时，展示普通店铺价并标明来源。</p>
                  {game.communitySummary && (
                    <p>
                      社区历史最低 {formatYuan(game.communitySummary.lowest)}（
                      {game.communitySummary.count} 条记录，最近 {game.communitySummary.latestDate}）；社区价仅作历史参考，不代表当前可购买。
                    </p>
                  )}
                </div>
                <a className="button button-secondary" href={pddSearchUrl(`${game.titleZh} switch 卡带`)} target="_blank" rel="noreferrer noopener">
                  去拼多多搜索 <ExternalLink size={15} />
                </a>
              </div>
            )}
            <p className="price-disclaimer">
              <Info size={13} /> 到手参考价：百亿补贴价为页面标价叠加页面可领取的最高优惠后的参考值，普通店铺为页面展示价；两者均不保证人人可得，最终以拼多多结算页为准。本站不提供支付、下单或代购。{priceStale ? ' 最近核实已超过 7 天，当前报价可能已失效。' : ''}
            </p>
          </div>

          {eshopRegions.length > 0 && (
            <div className="eshop-panel">
              <div className="eshop-panel-head">
                <span className="price-panel-kicker">数字版 · Nintendo eShop</span>
                <span className="eshop-panel-note">官方标价，人民币为估算</span>
              </div>
              <div className="eshop-highlights">
                <div className="eshop-highlight is-lowest">
                  <span className="eshop-highlight-label">最低价区</span>
                  {lowestEshop ? (
                    <>
                      <strong>
                        {ESHOP_COUNTRY_LABELS[lowestEshop.country] ?? lowestEshop.country} ·{' '}
                        {formatEshopPrice(eshopEffective(lowestEshop), lowestEshop.currency)}
                      </strong>
                      {lowestEshop.cnyPrice != null && <small>约 {formatYuan(lowestEshop.cnyPrice)}</small>}
                    </>
                  ) : (
                    <strong>暂无数据</strong>
                  )}
                </div>
                <div className="eshop-highlight">
                  <span className="eshop-highlight-label">港服</span>
                  {hongKongEshop ? (
                    <>
                      <strong>{formatEshopPrice(eshopEffective(hongKongEshop), hongKongEshop.currency)}</strong>
                      {hongKongEshop.cnyPrice != null && <small>约 {formatYuan(hongKongEshop.cnyPrice)}</small>}
                    </>
                  ) : (
                    <strong>暂无港服价格</strong>
                  )}
                </div>
              </div>
              {eshopRegions.map((item) => {
                const hasDiscount =
                  item.discountPrice != null &&
                  item.regularPrice != null &&
                  item.discountPrice < item.regularPrice;
                const off = hasDiscount
                  ? Math.round((1 - item.discountPrice! / item.regularPrice!) * 100)
                  : null;
                return (
                  <div className="eshop-row" key={item.country}>
                    <span className="eshop-country">
                      {ESHOP_COUNTRY_LABELS[item.country] ?? item.country}
                      {(item.isLowest || item.country === lowestEshop?.country) && <em>最低</em>}
                      {item.country === 'HK' && <em>港服</em>}
                    </span>
                    <div className="eshop-price-block">
                      <strong>
                        {formatEshopPrice(hasDiscount ? item.discountPrice : item.regularPrice, item.currency)}
                      </strong>
                      {hasDiscount && (
                        <span className="eshop-regular">
                          <s>{formatEshopPrice(item.regularPrice, item.currency)}</s>
                          {off != null && <b>-{off}%</b>}
                        </span>
                      )}
                      {item.cnyPrice != null && (
                        <span className="eshop-cny">约 {formatYuan(item.cnyPrice)}</span>
                      )}
                    </div>
                    <span className="eshop-meta">
                      {item.discountEnd
                        ? `优惠至 ${formatDate(item.discountEnd)}`
                        : item.salesStatus === 'onsale'
                          ? '在售'
                          : item.salesStatus}
                    </span>
                  </div>
                );
              })}
              <span className="eshop-footnote">
                价格按当地币种展示；人民币金额按采集时汇率估算，仅用于跨区比较，实际以 eShop 结算页为准。
                {eshopSummary?.updatedAt ? ` 更新于 ${relativeTime(eshopSummary.updatedAt)}。` : ''}
              </span>
            </div>
          )}
          {eshopRegions.length > 0 && data.eshopHistory && (
            <div className="eshop-history">
              <div className="eshop-history-head">
                <span className="price-panel-kicker">数字版历史价格</span>
                <span>最低价区与港服，人民币估算</span>
              </div>
              <EshopHistoryChart history={data.eshopHistory} />
            </div>
          )}

          <div className="detail-actions">
            <a className="button button-primary" href="#price-history">
              查看价格走势 <ArrowRight size={16} />
            </a>
            {game.trailerUrl && (
              <a className="button button-ghost" href={game.trailerUrl} target="_blank" rel="noreferrer noopener">
                <TrailerDirectIcon size={15} /> 官方宣传片
              </a>
            )}
            {game.metacritic?.url && (
              <a className="button button-ghost" href={game.metacritic.url} target="_blank" rel="noreferrer noopener">
                <MetacriticMedalIcon size={15} /> Metacritic
              </a>
            )}
          </div>
        </div>
      </section>

      <section className="detail-section price-history-section" id="price-history">
        <div className="section-heading">
          <div>
            <span className="section-kicker">
              <PriceRadarIcon size={14} /> PRICE HISTORY
            </span>
            <h2>价格走势{selectedVariant ? ` · ${selectedVariant.label}` : ''}</h2>
            <p className="section-sub">
              {historyStart ? `记录起点 ${historyStart}，` : '数据从收录当天开始记录，'}
              {historyScope === 'all'
                ? '按版本与卡带形态独立统计每日最低到手参考价（含百亿补贴与普通店铺）；不补零，不混算。'
                : '按版本与卡带形态独立统计每日最低百亿补贴已核实到手参考价；不补零，不混算。'}
            </p>
            <div className="history-scope-toggle" role="group" aria-label="历史价格口径">
              <button
                type="button"
                className={cx(historyScope === 'verified' && 'is-active')}
                aria-pressed={historyScope === 'verified'}
                onClick={() => setHistoryScope('verified')}
              >
                百亿补贴
              </button>
              <button
                type="button"
                className={cx(historyScope === 'all' && 'is-active')}
                aria-pressed={historyScope === 'all'}
                onClick={() => setHistoryScope('all')}
              >
                全部报价
              </button>
            </div>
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
                <span>页面标价</span>
                <strong>{formatYuan(price?.listPrice)}</strong>
              </div>
            </div>
          )}
        </div>
        <PriceChart history={historyPoints} accent={accent} />
        <div className="price-history-note">
          <span>
            <SubsidyShieldIcon size={14} />{' '}
            {historyScope === 'all'
              ? '走势包含百亿补贴核实价与普通店铺价，取每日最低'
              : '走势只统计百亿补贴核实报价，未包含普通店铺'}
          </span>
          <span>
            <Info size={14} /> “收录以来最低”不是历史全网最低
          </span>
        </div>
      </section>

      {data.communityHistory && data.communityHistory.length > 0 && (
        <CommunityHistory points={data.communityHistory} />
      )}

      <section className="detail-section">
        <div className="section-heading">
          <div>
            <span className="section-kicker">
              <CouponTicketIcon size={14} /> PRICE OFFERS
            </span>
            <h2>在售报价</h2>
            <p className="section-sub">百亿补贴核实价优先；普通店铺报价单独标注，不与补贴价混在一起。</p>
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
              <SubsidyShieldIcon size={28} />
            </div>
            <div>
              <strong>还没有采集到报价</strong>
              <p>
                采集器会优先核实百亿补贴商品；普通店铺报价也会保留并标注，具体是否可领券/可下单以页面为准。
              </p>
            </div>
          </div>
        )}
      </section>

      <section className="detail-section detail-content-grid">
        <div className="detail-prose">
          <span className="section-kicker">
            <ArchiveShelfIcon size={14} /> ABOUT THIS GAME
          </span>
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
                <dt>卡带形态</dt>
                <dd>{cardTypeLabel(activeCardType)}</dd>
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
                <TrailerDirectIcon size={14} /> OFFICIAL VIDEO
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
          <p className="trailer-note">宣传片默认打开哔哩哔哩来源，不在本站托管，也不会用视频流量拖慢网页。</p>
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
