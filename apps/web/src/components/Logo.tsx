import { Link } from 'react-router-dom';

export function Logo() {
  return (
    <Link to="/" className="brand" aria-label="卡带雷达首页">
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 48 48" role="presentation">
          <rect x="4" y="4" width="40" height="40" rx="12" fill="currentColor" />
          <path d="M13 16h22a3 3 0 0 1 3 3v16a3 3 0 0 1-3 3H13a3 3 0 0 1-3-3V19a3 3 0 0 1 3-3Z" fill="#fff7e8" stroke="#171512" strokeWidth="3" />
          <path d="M10 21h28" stroke="#171512" strokeWidth="3" />
          <circle cx="24" cy="29" r="4.5" fill="none" stroke="#171512" strokeWidth="3" />
          <path d="M35 4a14 14 0 0 1 9 9" fill="none" stroke="#ffd43b" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M38 10a8 8 0 0 1 4 4" fill="none" stroke="#ffd43b" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      </span>
      <span className="brand-copy">
        <strong>卡带雷达</strong>
        <small>CARD RADAR</small>
      </span>
    </Link>
  );
}
