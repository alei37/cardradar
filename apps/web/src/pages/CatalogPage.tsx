import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, Filter, RotateCcw, Search } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import type { CardType, GameWithPrice } from '@cardradar/shared';
import { fetchGames } from '../api';
import type { GamesResponse } from '../api';
import {
  ArchiveShelfIcon,
  EmptyShelfIllustration,
  KeyCardBadgeIcon,
  Ns2CartridgeIcon,
  Ns2HybridIcon,
  NsCartridgeIcon,
  Switch2ConsoleIcon,
  SwitchConsoleIcon,
} from '../components/CardIcons';
import { GameCard } from '../components/GameCard';
import { useDocumentTitle } from '../hooks';
import { cx, genreLabel } from '../utils';

const PAGE_SIZE = 20;

const SORT_OPTIONS = [
  { value: 'featured', label: '推荐优先' },
  { value: 'score_desc', label: 'MC 评分从高到低' },
  { value: 'price_asc', label: '到手参考价从低到高' },
  { value: 'newest', label: '最新发售' },
  { value: 'name', label: '名称排序' },
];

const PLATFORM_OPTIONS = [
  { value: '', label: '全部平台' },
  { value: 'switch', label: 'Switch' },
  { value: 'switch2', label: 'Switch 2' },
];

const REGION_OPTIONS = [
  { value: '', label: '全部地区' },
  { value: '港版', label: '港版' },
  { value: '日版', label: '日版' },
  { value: '美版', label: '美版' },
  { value: '欧版', label: '欧版' },
  { value: '国行', label: '国行' },
];

const CARD_TYPE_OPTIONS: { value: '' | CardType; label: string }[] = [
  { value: '', label: '全部形态' },
  { value: 'ns1', label: 'Switch 1 实体卡带' },
  { value: 'ns2_full', label: 'Switch 2 完整卡带' },
  { value: 'ns2_hybrid', label: 'Switch 2 双兼容' },
  { value: 'key_card', label: 'Switch 2 钥匙卡' },
];

const PARTY_OPTIONS = [
  { value: '', label: '全部厂商' },
  { value: 'first_party', label: '任天堂第一方' },
  { value: 'third_party', label: '第三方' },
];

const POPULARITY_OPTIONS = [
  { value: '', label: '全部热度' },
  { value: 'hot', label: '热门' },
  { value: 'normal', label: '普通' },
  { value: 'niche', label: '小众' },
];

const SCORE_OPTIONS = [
  { value: '', label: '全部分数' },
  { value: '85', label: '85 分以上' },
  { value: '90', label: '90 分以上' },
];

const PRICE_OPTIONS = [
  { value: '', label: '全部价格' },
  { value: 'under100', label: '¥100 以下' },
  { value: '100-200', label: '¥100–200' },
  { value: '200-300', label: '¥200–300' },
  { value: '300plus', label: '¥300 以上' },
];

function cleanSearchText(value: string): string {
  return value.toLowerCase().replace(/[\s™®©\-_:：·]+/g, '');
}

function matchesPrice(game: GameWithPrice, range: string): boolean {
  if (!range) return true;
  const price = game.price?.finalPrice;
  if (price == null) return false;
  if (range === 'under100') return price < 100;
  if (range === '100-200') return price >= 100 && price < 200;
  if (range === '200-300') return price >= 200 && price < 300;
  if (range === '300plus') return price >= 300;
  return true;
}

function sortGames(games: GameWithPrice[], sort: string): GameWithPrice[] {
  const score = (game: GameWithPrice) => game.metacritic?.score ?? -1;
  const price = (game: GameWithPrice) => game.price?.finalPrice ?? Number.POSITIVE_INFINITY;
  return [...games].sort((a, b) => {
    switch (sort) {
      case 'price_asc':
        return price(a) - price(b) || score(b) - score(a);
      case 'score_desc':
        return score(b) - score(a) || a.titleZh.localeCompare(b.titleZh, 'zh-CN');
      case 'newest':
        return (b.releaseDate ?? '').localeCompare(a.releaseDate ?? '') || score(b) - score(a);
      case 'name':
        return a.titleZh.localeCompare(b.titleZh, 'zh-CN');
      case 'featured':
      default:
        return Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || score(b) - score(a);
    }
  });
}

function renderCardTypeOptionIcon(value: '' | CardType) {
  if (value === 'ns1') return <NsCartridgeIcon size={13} />;
  if (value === 'ns2_full') return <Ns2CartridgeIcon size={13} />;
  if (value === 'ns2_hybrid') return <Ns2HybridIcon size={13} />;
  if (value === 'key_card') return <KeyCardBadgeIcon size={13} />;
  return null;
}

export function CatalogPage() {
  useDocumentTitle('卡带库 · CardRadar 卡带雷达');
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState<GamesResponse | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const deferredQuery = useDeferredValue(query);
  const qParam = searchParams.get('q') ?? '';
  const sort = searchParams.get('sort') ?? 'featured';
  const platform = searchParams.get('platform') ?? '';
  const region = searchParams.get('region') ?? '';
  const cardType = (searchParams.get('cardType') ?? '') as '' | CardType;
  const excludeKeyCard = searchParams.get('excludeKeyCard') === '1';
  const party = searchParams.get('party') ?? '';
  const popularity = searchParams.get('popularity') ?? '';
  const genre = searchParams.get('genre') ?? '';
  const score = searchParams.get('score') ?? '';
  const priceRange = searchParams.get('price') ?? '';

  useEffect(() => {
    let cancelled = false;
    fetchGames({
      region: region || undefined,
      cardType: cardType || undefined,
      excludeKeyCard,
    })
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : '加载失败');
      });
    return () => {
      cancelled = true;
    };
  }, [region, cardType, excludeKeyCard]);

  useEffect(() => {
    setQuery(qParam);
  }, [qParam]);

  // Debounce URL query sync so typing stays instant without router thrashing
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed === qParam) return;
    const timer = window.setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      if (trimmed) next.set('q', trimmed);
      else next.delete('q');
      setSearchParams(next, { replace: true });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [query, qParam, searchParams, setSearchParams]);

  // Reset pagination when filters change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [deferredQuery, sort, platform, region, cardType, excludeKeyCard, party, popularity, genre, score, priceRange]);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === 'cardType' && value === 'key_card') next.delete('excludeKeyCard');
    if (key === 'excludeKeyCard' && value === '1' && next.get('cardType') === 'key_card') {
      next.delete('cardType');
    }
    setSearchParams(next, { replace: true });
  };

  const clearFilters = () => {
    setQuery('');
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const games = data?.games ?? [];

  // Precompute normalized search haystack once per dataset load
  const indexedGames = useMemo(
    () =>
      games.map((game) => ({
        game,
        haystack: cleanSearchText([game.slug, game.titleZh, game.titleOriginal, ...(game.aliases ?? [])].join(' ')),
      })),
    [games],
  );

  const filtered = useMemo(() => {
    const needle = cleanSearchText(deferredQuery);
    let list = needle
      ? indexedGames.filter((item) => item.haystack.includes(needle)).map((item) => item.game)
      : games;
    if (platform) list = list.filter((game) => game.platform === platform);
    if (genre) {
      const target = genre.toLowerCase();
      list = list.filter((game) => game.genres.some((item) => item.toLowerCase() === target));
    }
    const minScore = Number(score);
    if (score && Number.isFinite(minScore)) list = list.filter((game) => (game.metacritic?.score ?? -1) >= minScore);
    list = list.filter((game) => matchesPrice(game, priceRange));
    if (party) list = list.filter((game) => game.party === party);
    if (popularity) list = list.filter((game) => game.popularity === popularity);
    return sortGames(list, sort);
  }, [indexedGames, games, deferredQuery, platform, genre, score, priceRange, sort, party, popularity]);

  const visibleGames = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);
  const remainingCount = Math.max(0, filtered.length - visibleGames.length);

  const genres = useMemo(() => {
    const counts = new Map<string, number>();
    for (const game of games) {
      for (const item of game.genres) counts.set(item, (counts.get(item) ?? 0) + 1);
    }
    const result = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([value]) => value);
    if (genre && !result.includes(genre)) {
      const selected = games.flatMap((game) => game.genres).find((item) => item.toLowerCase() === genre.toLowerCase());
      if (selected) result.unshift(selected);
    }
    return result;
  }, [games, genre]);

  const hasFilters = Boolean(
    query.trim() || sort !== 'featured' || platform || region || cardType || excludeKeyCard || genre || score || priceRange ||
    party || popularity,
  );
  const pricedCount = games.filter((game) => game.price?.finalPrice != null).length;

  return (
    <div className="catalog-page">
      <div className="page-heading">
        <div>
          <span className="section-kicker">
            <ArchiveShelfIcon size={14} /> CARTRIDGE LIBRARY
          </span>
          <h1>卡带库</h1>
          <p>
            共收录 {games.length} 款卡带，其中 {pricedCount} 款已有参考报价。支持按平台、厂商（第一方/第三方）、热度（热门/普通/小众）、地区版本、卡带形态（含钥匙卡屏蔽）与评分筛选。
          </p>
        </div>
        <div className="catalog-count">
          <strong>{filtered.length}</strong>
          <span>款符合条件</span>
        </div>
      </div>

      <div className="filter-panel">
        <div className="filter-search">
          <Search size={19} aria-hidden="true" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索：塞尔达、马力欧、RPG…"
            aria-label="搜索卡带库"
          />
          {query && (
            <button type="button" className="clear-input" onClick={() => setQuery('')} aria-label="清空搜索">
              ×
            </button>
          )}
        </div>
        <div className="filter-sort">
          <label htmlFor="catalog-sort">
            <ArrowUpDown size={15} /> 排序
          </label>
          <select id="catalog-sort" value={sort} onChange={(event) => updateParam('sort', event.target.value)}>
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="filter-groups">
        <div className="filter-row">
          <span className="filter-label">
            <Filter size={13} /> 平台
          </span>
          <div className="filter-pills">
            {PLATFORM_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={cx('filter-pill', platform === option.value && 'is-active')}
                onClick={() => updateParam('platform', option.value)}
              >
                {option.value === 'switch' && <SwitchConsoleIcon size={13} />}
                {option.value === 'switch2' && <Switch2ConsoleIcon size={13} />}
                {option.label}
              </button>
            ))}
            <button
              type="button"
              className={cx('filter-pill filter-pill-keycard', excludeKeyCard && 'is-active')}
              onClick={() => updateParam('excludeKeyCard', excludeKeyCard ? '' : '1')}
              aria-pressed={excludeKeyCard}
            >
              <KeyCardBadgeIcon size={13} /> {excludeKeyCard ? '已隐藏钥匙卡' : '隐藏钥匙卡'}
            </button>
          </div>
        </div>
        <div className="filter-row">
          <span className="filter-label">版本</span>
          <div className="filter-pills">
            {REGION_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={cx('filter-pill', region === option.value && 'is-active')}
                onClick={() => updateParam('region', option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="filter-row">
          <span className="filter-label">形态</span>
          <div className="filter-pills">
            {CARD_TYPE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={cx('filter-pill', cardType === option.value && 'is-active')}
                onClick={() => updateParam('cardType', option.value)}
              >
                {renderCardTypeOptionIcon(option.value)}
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="filter-row">
          <span className="filter-label">厂商</span>
          <div className="filter-pills">
            {PARTY_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={cx('filter-pill', party === option.value && 'is-active')}
                onClick={() => updateParam('party', option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="filter-row">
          <span className="filter-label">热度</span>
          <div className="filter-pills">
            {POPULARITY_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={cx('filter-pill', popularity === option.value && 'is-active')}
                onClick={() => updateParam('popularity', option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="filter-row">
          <span className="filter-label">评分</span>
          <div className="filter-pills">
            {SCORE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={cx('filter-pill', score === option.value && 'is-active')}
                onClick={() => updateParam('score', option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="filter-row">
          <span className="filter-label">价格</span>
          <div className="filter-pills">
            {PRICE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={cx('filter-pill', priceRange === option.value && 'is-active')}
                onClick={() => updateParam('price', option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        {genres.length > 0 && (
          <div className="filter-row">
            <span className="filter-label">类型</span>
            <div className="filter-pills">
              <button
                type="button"
                className={cx('filter-pill', !genre && 'is-active')}
                onClick={() => updateParam('genre', '')}
              >
                全部
              </button>
              {genres.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={cx('filter-pill', genre === item && 'is-active')}
                  onClick={() => updateParam('genre', genre === item ? '' : item)}
                >
                  {genreLabel(item)}
                </button>
              ))}
            </div>
          </div>
        )}
        {hasFilters && (
          <button type="button" className="clear-filters" onClick={clearFilters}>
            <RotateCcw size={14} /> 清除筛选
          </button>
        )}
      </div>

      {error && (
        <div className="inline-error">
          <strong>加载失败：</strong> {error}
          <button type="button" onClick={() => window.location.reload()}>
            重试
          </button>
        </div>
      )}

      {!data && !error ? (
        <div className="game-grid skeleton-grid">
          {Array.from({ length: 8 }, (_, index) => (
            <div className="skeleton-card" key={index}>
              <span className="skeleton-art" />
              <span className="skeleton-line" />
              <span className="skeleton-line short" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <EmptyShelfIllustration size={42} />
          </div>
          <h2>这盒卡带还没上架</h2>
          <p>换一个关键词，或者把筛选条件放松一点。</p>
          <button type="button" className="button button-primary" onClick={clearFilters}>
            清除筛选
          </button>
        </div>
      ) : (
        <>
          <div className="game-grid">
            {visibleGames.map((game, index) => (
              <GameCard key={game.id} game={game} priority={index < 4} showLowest />
            ))}
          </div>
          {remainingCount > 0 && (
            <div className="catalog-load-more">
              <button
                type="button"
                className="button button-ghost"
                onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
              >
                加载更多（剩余 {remainingCount} 款）
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
