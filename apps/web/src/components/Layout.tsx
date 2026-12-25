import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ExternalLink, Menu, Moon, Search, Sun, X } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTheme, useScrollTopOnRoute } from '../hooks';
import { cx } from '../utils';
import { ArchiveShelfIcon, PriceRadarIcon, SubsidyShieldIcon } from './CardIcons';
import { Logo } from './Logo';

const NAV_ITEMS = [
  { to: '/', label: '首页', end: true, Icon: PriceRadarIcon },
  { to: '/catalog', label: '卡带库', end: false, Icon: ArchiveShelfIcon },
  { to: '/about', label: '价格说明', end: false, Icon: SubsidyShieldIcon },
];

export function Layout() {
  const [theme, toggleTheme] = useTheme();
  const [query, setQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  useScrollTopOnRoute(location.pathname);

  useEffect(() => {
    if (location.pathname === '/catalog') {
      const q = new URLSearchParams(location.search).get('q') ?? '';
      setQuery(q);
    }
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    navigate(trimmed ? `/catalog?q=${encodeURIComponent(trimmed)}` : '/catalog');
    setMenuOpen(false);
  };

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="site-header-inner">
          <Logo />
          <nav className="desktop-nav" aria-label="主导航">
            {NAV_ITEMS.map(({ to, label, end, Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => cx('nav-link', isActive && 'is-active')}
              >
                <Icon size={15} />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
          <form className="header-search" onSubmit={onSubmit} role="search">
            <Search size={17} aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索游戏名 / 系列…"
              aria-label="搜索游戏"
            />
            <button type="submit">搜索</button>
          </form>
          <div className="header-actions">
            <button
              type="button"
              className="icon-button theme-toggle"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
              title={theme === 'dark' ? '浅色模式' : '深色模式'}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button
              type="button"
              className="icon-button mobile-menu-button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-label={menuOpen ? '关闭菜单' : '打开菜单'}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <div className="mobile-menu">
            <nav aria-label="移动端导航">
              {NAV_ITEMS.map(({ to, label, end, Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) => cx('mobile-nav-link', isActive && 'is-active')}
                >
                  <Icon size={16} />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
            <form className="header-search mobile-search" onSubmit={onSubmit} role="search">
              <Search size={17} aria-hidden="true" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索游戏名 / 系列…"
                aria-label="搜索游戏"
              />
              <button type="submit">搜索</button>
            </form>
          </div>
        )}
      </header>

      <main className="site-main">
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <div className="footer-brand">
            <Logo />
            <p>盯紧每一张 Switch 卡带的价格。</p>
          </div>
          <div className="footer-col">
            <strong>浏览</strong>
            <Link to="/catalog">全部卡带</Link>
            <Link to="/catalog?sort=score_desc">高分精选</Link>
            <Link to="/about">价格口径</Link>
          </div>
          <div className="footer-col">
            <strong>数据说明</strong>
            <span>价格来自拼多多百亿补贴 / 普通店铺</span>
            <span>优先百亿补贴核实价，普通店铺价单独标注</span>
            <span>历史最低 = 收录以来最低，非全网历史最低</span>
            <Link to="/coupon-guide">领券说明</Link>
          </div>
          <div className="footer-col">
            <strong>声明</strong>
            <span>不提供支付 / 下单 / 代购</span>
            <span>与拼多多、任天堂无隶属关系</span>
            <span>价格以结算页为准</span>
          </div>
          <div className="footer-col">
            <strong>开源</strong>
            <a href="https://github.com/alei37/cardradar" target="_blank" rel="noreferrer noopener">
              GitHub 仓库 · 点个 star
              <ExternalLink size={11} />
            </a>
            <span>代码 MIT 开源</span>
            <a href="mailto:alei37@qq.com">侵权联系 alei37@qq.com</a>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} CardRadar · 开源项目（MIT）</span>
          <span>
            游戏封面、简介与评分版权归各自权利人所有 · 数据来源 Nintendo eShop / Nlib / Metacritic · 如有侵权请邮件联系{' '}
            <a href="mailto:alei37@qq.com">alei37@qq.com</a>，我们会尽快处理
          </span>
        </div>
      </footer>
    </div>
  );
}
