import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { discountPercent } from '@cardradar/shared';
import { fetchGames, mediaUrl } from '../api';
import type { GamesResponse } from '../api';
import { RadarCartridgeEmblem } from '../components/CardIcons';
import { CartridgeStage } from '../components/CartridgeStage';
import { GameCard } from '../components/GameCard';
import { useDocumentTitle } from '../hooks';
import { cx, genreLabel, relativeTime } from '../utils';

export function HomePage() {
  useDocumentTitle('CardRadar 卡带雷达 · Switch 卡带价格追踪');
  const [data, setData] = useState<GamesResponse | null>(null);
  const [error, setError] = useState('');
  const [heroIndex, setHeroIndex] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetchGames()
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : '加载失败');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const games = data?.games ?? [];
  const stats = data?.stats;
  const heroGames = useMemo(() => {
    const featured = games.filter((game) => game.featured);
    if (featured.length === 0) return games.slice(0, 5);
    // 首页第一张卡固定给最新的第一方重磅作品（当前是《塞尔达传说 时之笛 重制版》），
    // 其余按发售日从新到旧排。
    return [...featured]
      .sort((a, b) => String(b.releaseDate ?? '').localeCompare(String(a.releaseDate ?? '')))
      .slice(0, 5);
  }, [games]);
  const safeHeroIndex = Math.min(heroIndex, Math.max(heroGames.length - 1, 0));
  const heroGame = heroGames[safeHeroIndex] ?? games[0];

  const dealPicks = useMemo(
    () =>
      [...games]
        .filter((game) => game.price?.finalPrice != null && !game.price.stale)
        .sort((a, b) => {
          const discounted = (game: (typeof games)[number]) =>
            discountPercent(game.price?.listPrice ?? null, game.price?.finalPrice ?? null) ?? -1;
          return (
            discounted(b) - discounted(a) ||
            Date.parse(b.price?.observedAt ?? '') - Date.parse(a.price?.observedAt ?? '')
          );
        })
        .slice(0, 4),
    [games],
  );
  const newPicks = useMemo(
    () =>
      [...games]
        .sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? ''))
        .slice(0, 4),
    [games],
  );
  const scoreLeaders = useMemo(
    () =>
      [...games]
        .sort((a, b) => (b.metacritic?.score ?? 0) - (a.metacritic?.score ?? 0))
        .slice(0, 4),
    [games],
  );

  if (error) {
    return (
      <div className="page-state page-state-error">
        <RadarCartridgeEmblem size={68} />
        <h1>雷达暂时没有回波</h1>
        <p>{error}</p>
        <button type="button" className="button button-primary" onClick={() => window.location.reload()}>
          重新加载
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="page-state">
        <span className="loader-orbit" aria-hidden="true" />
        <h1>正在校准雷达…</h1>
      </div>
    );
  }

  if (!heroGame) {
    return (
      <div className="page-state">
        <RadarCartridgeEmblem size={68} />
        <h1>目录里还没有卡带</h1>
      </div>
    );
  }

  const hasPrices = (stats?.listings ?? 0) > 0;

  return (
    <>
      <section className="hero-section">
        <div className="hero-grid">
          <div className="hero-copy">
            <div className="eyebrow">Switch 卡带价格雷达</div>
            <h1 className="hero-title">
              盯紧每一张
              <br />
              <span className="hero-highlight">卡带</span>的价格。
            </h1>
            <div className="hero-actions">
              <Link to="/catalog" className="button button-primary button-large">
                逛卡带库 <ArrowRight size={18} />
              </Link>
              <Link to="/about" className="button button-ghost button-large">
                看价格怎么算
              </Link>
            </div>
            <div className="hero-stats" aria-label="站点数据概览">
              <div>
                <strong>{stats?.games ?? 0}</strong>
                <span>收录卡带</span>
              </div>
              <div>
                <strong>{hasPrices ? stats?.listings : '—'}</strong>
                <span>已采集报价</span>
              </div>
              <div>
                <strong>{hasPrices ? stats?.observations : '—'}</strong>
                <span>价格记录</span>
              </div>
              <div>
                <strong className="hero-stats-date">
                  {stats?.lastObservedAt ? relativeTime(stats.lastObservedAt) : '待更新'}
                </strong>
                <span>最近更新</span>
              </div>
            </div>
          </div>

          <div className="hero-visual">
            <CartridgeStage game={heroGame} variant="hero" />
            <div className="hero-caption">
              <strong>{heroGame.titleZh}</strong>
              <Link to={`/games/${heroGame.slug}`} className="caption-link">
                查看档案 <ChevronRight size={15} />
              </Link>
            </div>
            <div className="hero-thumbs" role="tablist" aria-label="切换精选游戏">
              {heroGames.map((game, index) => (
                <button
                  key={game.id}
                  type="button"
                  role="tab"
                  aria-selected={index === safeHeroIndex}
                  aria-label={`切换到 ${game.titleZh}`}
                  className={cx('hero-thumb', index === safeHeroIndex && 'is-active')}
                  onClick={() => setHeroIndex(index)}
                >
                  <img src={mediaUrl(game.media.coverSmall)} alt="" loading="lazy" decoding="async" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="section-block recommend-section">
        <div className="section-heading">
          <h2>今日好价</h2>
          <Link to="/catalog?sort=price_asc" className="text-link">
            按价格看全部 <ArrowRight size={14} />
          </Link>
        </div>
        {dealPicks.length > 0 ? (
          <div className="shelf-row">
            {dealPicks.map((game, index) => (
              <div className="shelf-item" key={game.id}>
                <GameCard game={game} priority={index < 2} showLowest />
              </div>
            ))}
          </div>
        ) : (
          <div className="recommend-empty">价格采集进行中，稍后再来看看。</div>
        )}
      </section>

      <section className="section-block">
        <div className="section-heading">
          <h2>新出卡带推荐</h2>
          <Link to="/catalog?sort=newest" className="text-link">
            按发售日期 <ArrowRight size={14} />
          </Link>
        </div>
        <div className="shelf-row">
          {newPicks.map((game, index) => (
            <div className="shelf-item" key={game.id}>
              <GameCard game={game} priority={index < 2} showLowest />
            </div>
          ))}
        </div>
      </section>

      <section className="section-block">
        <div className="section-heading">
          <h2>高分卡带</h2>
          <Link to="/catalog?sort=score_desc" className="text-link">
            全部高分 <ArrowRight size={14} />
          </Link>
        </div>
        <div className="shelf-row">
          {scoreLeaders.map((game, index) => (
            <div className="shelf-item" key={game.id}>
              <GameCard game={game} priority={index < 2} showLowest />
            </div>
          ))}
        </div>
      </section>

      <section className="section-block genre-section">
        <div className="section-heading">
          <h2>按类型找卡带</h2>
        </div>
        <div className="genre-cloud">
          {Array.from(new Set(games.flatMap((game) => game.genres))).slice(0, 12).map((genre) => (
            <Link key={genre} to={`/catalog?genre=${encodeURIComponent(genre)}`} className="genre-chip">
              {genreLabel(genre)}
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
