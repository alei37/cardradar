import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChevronRight, History, TrendingDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import { fetchGames, mediaUrl } from '../api';
import type { GamesResponse } from '../api';
import {
  ArchiveShelfIcon,
  CouponTicketIcon,
  GameTagIcon,
  LowestPriceCrownIcon,
  MetacriticMedalIcon,
  PriceRadarIcon,
  RadarCartridgeEmblem,
  SubsidyShieldIcon,
} from '../components/CardIcons';
import { CartridgeStage } from '../components/CartridgeStage';
import { GameCard } from '../components/GameCard';
import { useDocumentTitle } from '../hooks';
import { cx, formatDateTime, genreLabel, relativeTime } from '../utils';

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
    return (featured.length > 0 ? featured : games).slice(0, 5);
  }, [games]);
  const safeHeroIndex = Math.min(heroIndex, Math.max(heroGames.length - 1, 0));
  const heroGame = heroGames[safeHeroIndex] ?? games[0];
  const scoreLeaders = useMemo(
    () => [...games].sort((a, b) => (b.metacritic?.score ?? 0) - (a.metacritic?.score ?? 0)).slice(0, 8),
    [games],
  );
  const freshPicks = useMemo(
    () => [...games].sort((a, b) => (b.releaseDate ?? '').localeCompare(a.releaseDate ?? '')).slice(0, 4),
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

  if (!data || !heroGame) {
    return (
      <div className="page-state">
        <span className="loader-orbit" aria-hidden="true" />
        <h1>正在校准雷达…</h1>
        <p>给卡带价格一点时间。</p>
      </div>
    );
  }

  const firstObservation = stats?.lastObservedAt ? formatDateTime(stats.lastObservedAt) : '等待首批核实报价';
  const hasPrices = (stats?.listings ?? 0) > 0;

  return (
    <>
      <section className="hero-section">
        <div className="hero-grid">
          <div className="hero-copy">
            <div className="eyebrow">
              <span className="eyebrow-dot" />
              PRICE RADAR · SWITCH CARTRIDGES
            </div>
            <h1 className="hero-title">
              盯紧每一张
              <br />
              <span className="hero-highlight">卡带</span>的价格。
            </h1>
            <p className="hero-lede">
              百亿补贴的券前价、券后参考价，一本会自己长大的卡带价格账。
              <br className="desktop-only" />
              评分、简介、宣传片和 3D 收藏柜，都放在同一张卡带旁边。
            </p>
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
                <span>已核实报价</span>
              </div>
              <div>
                <strong>{hasPrices ? stats?.observations : '—'}</strong>
                <span>价格快照</span>
              </div>
              <div>
                <strong className="hero-stats-date">{stats?.lastObservedAt ? relativeTime(stats.lastObservedAt) : '待启动'}</strong>
                <span>最近更新</span>
              </div>
            </div>
          </div>

          <div className="hero-visual">
            <CartridgeStage game={heroGame} variant="hero" />
            <div className="hero-caption">
              <div>
                <span className="caption-kicker">本期主角</span>
                <strong>{heroGame.titleZh}</strong>
              </div>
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

        <div className="hero-marquee" aria-hidden="true">
          <div className="marquee-track">
            {[...games, ...games].slice(0, 18).map((game, index) => (
              <span key={`${game.id}-${index}`}>
                <i>✦</i> {game.titleZh}
              </span>
            ))}
          </div>
        </div>
      </section>

      {!hasPrices && (
        <div className="data-banner">
          <div className="data-banner-icon">
            <SubsidyShieldIcon size={22} />
          </div>
          <div>
            <strong>首批百亿补贴报价正在核实</strong>
            <p>
              价格只会展示官方百亿补贴活动页 / 商品详情页确认过的商品；还未核实到的卡带会如实显示“待采集”，不会用估算数字填充。
              收录从上线当天开始，报价和走势会随采集逐步长出来。
            </p>
          </div>
          <Link to="/about" className="text-link">
            价格口径 <ArrowRight size={14} />
          </Link>
        </div>
      )}

      <section className="section-block">
        <div className="section-heading">
          <div>
            <span className="section-kicker">
              <MetacriticMedalIcon size={14} /> EDITOR'S SHELF
            </span>
            <h2>高分卡带，先挑这几张</h2>
          </div>
          <Link to="/catalog?sort=score_desc" className="text-link">
            全部高分 <ArrowRight size={14} />
          </Link>
        </div>
        <div className="shelf-row">
          {scoreLeaders.map((game, index) => (
            <div className="shelf-item" key={game.id}>
              <GameCard game={game} priority={index < 3} showLowest />
            </div>
          ))}
        </div>
      </section>

      <section className="section-block radar-section">
        <div className="radar-panel">
          <div className="radar-left">
            <span className="section-kicker">
              <PriceRadarIcon size={14} /> LIVE RADAR
            </span>
            <h2>价格雷达，<br />只追踪真实发生的变化。</h2>
            <p>
              每一笔报价都会带上采集时间、券前 / 券后和核实状态。跌破“收录以来最低”时才标记新低，
              超过 7 天没再见到报价的商品会被标注为可能失效。
            </p>
            <div className="radar-meta">
              <span>
                <SubsidyShieldIcon size={15} /> 活动页 / 详情页核实百亿补贴
              </span>
              <span>
                <History size={15} /> 历史从上线日开始
              </span>
              <span>
                <TrendingDown size={15} /> 不猜测、不补零
              </span>
            </div>
            <div className="radar-status">
              <span className={cx('status-dot', hasPrices ? 'is-live' : 'is-waiting')} />
              <span>{hasPrices ? `最近采集：${firstObservation}` : '等待首批采集：需要完成拼多多登录态与安全验证'}</span>
            </div>
          </div>
          <div className="radar-right" aria-hidden="true">
            <div className="radar-screen">
              <span className="radar-ring r1" />
              <span className="radar-ring r2" />
              <span className="radar-ring r3" />
              <span className="radar-sweep" />
              <span className="radar-target t1">
                <b>MC 96</b>
              </span>
              <span className="radar-target t2">
                <b>¥?</b>
              </span>
              <span className="radar-target t3">
                <b>NEW</b>
              </span>
              <div className="radar-screen-label">
                <span>SCANNING</span>
                <strong>卡带雷达</strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <span className="section-kicker">
              <ArchiveShelfIcon size={14} /> ALL CARTRIDGES
            </span>
            <h2>卡带库，慢慢逛</h2>
          </div>
          <Link to="/catalog" className="text-link">
            查看全部 {stats?.games ?? 0} 款 <ArrowRight size={14} />
          </Link>
        </div>
        <div className="game-grid">
          {freshPicks.map((game, index) => (
            <GameCard key={game.id} game={game} priority={index < 2} />
          ))}
        </div>
      </section>

      <section className="section-block" id="how-it-works">
        <div className="section-heading">
          <div>
            <span className="section-kicker">
              <GameTagIcon size={14} /> HOW TO READ
            </span>
            <h2>把价格看明白</h2>
          </div>
        </div>
        <div className="method-grid">
          <article className="method-card">
            <div className="method-card-top">
              <span className="method-number">01</span>
              <CouponTicketIcon size={22} className="method-card-icon" />
            </div>
            <h3>券前价 ≠ 券后价</h3>
            <p>
              券前是商品页标价，券后是叠加页面展示优惠后的参考价。两个数字分开展示；缺一个就留空，不拿别的券硬算。
            </p>
          </article>
          <article className="method-card method-card-red">
            <div className="method-card-top">
              <span className="method-number">02</span>
              <SubsidyShieldIcon size={22} className="method-card-icon" />
            </div>
            <h3>只认核实过的百亿补贴</h3>
            <p>
              搜索页只会产生候选商品；只有官方百亿补贴活动页 / 详情页明确标注“官方补贴 / 百亿补贴”后，才会进入公开报价。
            </p>
          </article>
          <article className="method-card method-card-yellow">
            <div className="method-card-top">
              <span className="method-number">03</span>
              <LowestPriceCrownIcon size={22} className="method-card-icon" />
            </div>
            <h3>历史最低 = 收录以来最低</h3>
            <p>不伪造过去的价格，不把别的平台价格混进来。页面会标出记录起点，走势图只画真实采样。</p>
          </article>
        </div>
        <div className="how-foot">
          <Link to="/about" className="text-link">
            <SubsidyShieldIcon size={15} /> 阅读完整价格与数据说明
          </Link>
          <span>本站不提供支付、下单、代购或优惠券兑换服务</span>
        </div>
      </section>

      <section className="section-block genre-section">
        <div className="section-heading">
          <div>
            <span className="section-kicker">QUICK FILTER</span>
            <h2>按口味找卡带</h2>
          </div>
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
