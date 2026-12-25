import { Link, Route, Routes } from 'react-router-dom';
import { RadarCartridgeEmblem } from './components/CardIcons';
import { Layout } from './components/Layout';
import { AboutPage } from './pages/AboutPage';
import { CatalogPage } from './pages/CatalogPage';
import { CouponGuidePage } from './pages/CouponGuidePage';
import { GamePage } from './pages/GamePage';
import { HomePage } from './pages/HomePage';

function NotFoundPage() {
  return (
    <div className="page-state">
      <RadarCartridgeEmblem size={68} />
      <h1>信号丢失了</h1>
      <p>这个地址没有对应的卡带，也许它被收进了别的收藏柜。</p>
      <Link to="/catalog" className="button button-primary">
        回到卡带库
      </Link>
    </div>
  );
}

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="catalog" element={<CatalogPage />} />
        <Route path="games/:slug" element={<GamePage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="coupon-guide" element={<CouponGuidePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
