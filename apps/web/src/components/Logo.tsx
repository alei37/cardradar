import { Link } from 'react-router-dom';

export function Logo() {
  return (
    <Link to="/" className="brand" aria-label="卡带雷达首页">
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 48 48" fill="none" role="presentation">
          <defs>
            <linearGradient id="cr-logo-bg" x1="4" y1="3" x2="44" y2="45" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ff2436" />
              <stop offset="100%" stopColor="#d40011" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="44" height="44" rx="12" fill="url(#cr-logo-bg)" />
          <circle cx="33.5" cy="14.5" r="10.5" stroke="#ffffff" strokeOpacity="0.28" strokeWidth="1.6" strokeDasharray="3 2.5" />
          <circle cx="33.5" cy="14.5" r="6.5" stroke="#ffffff" strokeOpacity="0.58" strokeWidth="1.6" />
          <circle cx="33.5" cy="14.5" r="2.2" fill="#ffffff" />
          <path
            d="M13.5 11.2C13.5 9.7 14.7 8.5 16.2 8.5H28.8C29.6 8.5 30.35 8.9 30.8 9.55L33.9 13.9C34.28 14.42 34.5 15.05 34.5 15.7V17.4H33.2V19.6H34.5V36.8C34.5 38.3 33.3 39.5 31.8 39.5H16.2C14.7 39.5 13.5 38.3 13.5 36.8V11.2Z"
            fill="#ffffff"
          />
          <rect x="16.5" y="12.2" width="15" height="20" rx="2.2" fill="#f3f4f6" stroke="#e60012" strokeOpacity="0.16" strokeWidth="1.2" />
          <path d="M21.8 34.8H26.2L24 37.3L21.8 34.8Z" fill="#e60012" />
        </svg>
      </span>
      <span className="brand-copy">
        <strong>卡带雷达</strong>
        <small>CARD RADAR</small>
      </span>
    </Link>
  );
}
