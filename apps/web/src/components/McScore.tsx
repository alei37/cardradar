import { priceTone } from '@cardradar/shared';
import { cx } from '../utils';

interface McScoreProps {
  score?: number | null;
  size?: 'sm' | 'md' | 'lg';
  label?: string;
}

export function McScore({ score, size = 'md', label = 'MC' }: McScoreProps) {
  if (score == null) return null;
  return (
    <span className={cx('mc-badge', `mc-${size}`, `tone-${priceTone(score)}`)} title="Metacritic 媒体均分">
      <span className="mc-label">{label}</span>
      <strong>{score}</strong>
    </span>
  );
}
