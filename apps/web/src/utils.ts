const GENRE_LABELS: Record<string, string> = {
  Action: '动作',
  Adventure: '冒险',
  RPG: '角色扮演',
  Other: '其他',
  Platformer: '平台跳跃',
  Fighting: '格斗',
  Racing: '竞速',
  Shooter: '射击',
  Simulation: '模拟',
  Sports: '体育',
  Strategy: '策略',
  Puzzle: '益智',
  Party: '派对',
  Music: '音乐',
  'Open-World Action': '开放世界动作',
  'Role-Playing': '角色扮演',
  'Card & Board': '卡牌桌游',
  Multiplayer: '多人',
};

export function genreLabel(genre: string): string {
  return GENRE_LABELS[genre] ?? genre;
}

export const ACCENTS = ['#E60012', '#FF8A00', '#2D7FF9', '#11A36A', '#8D55E8', '#EE4B8D', '#F0B429', '#00A6B2'];

export function accentForSlug(slug: string): string {
  let hash = 0;
  for (let index = 0; index < slug.length; index += 1) {
    hash = (hash * 31 + slug.charCodeAt(index)) >>> 0;
  }
  return ACCENTS[hash % ACCENTS.length] ?? '#E60012';
}

export function formatDate(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'numeric', day: 'numeric' }).format(date);
}

export function formatShortDate(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric' }).format(date);
}

export function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function relativeTime(value?: string | null): string {
  if (!value) return '暂未更新';
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return '暂未更新';
  const diff = Date.now() - time;
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return '刚刚更新';
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} 天前`;
  return formatDate(value);
}

export function yearOf(value?: string | null): string {
  if (!value) return '';
  return value.slice(0, 4);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

export function pddSearchUrl(query: string): string {
  return `https://mobile.yangkeduo.com/search_result.html?search_key=${encodeURIComponent(query)}`;
}

export function sentimentLabel(value?: string): string {
  switch (value) {
    case 'Universal acclaim':
      return '普遍赞誉';
    case 'Generally favorable':
      return '普遍好评';
    case 'Mixed or average':
      return '褒贬不一';
    case 'Generally unfavorable':
      return '普遍差评';
    case 'Overwhelming dislike':
      return '强烈差评';
    default:
      return value ?? '';
  }
}

export function isHttpUrl(value?: string | null): value is string {
  return Boolean(value && /^https?:\/\//i.test(value));
}


export function partyLabel(value?: string): string {
  if (value === 'first_party') return '任天堂第一方';
  if (value === 'third_party') return '第三方';
  return '';
}

export function partyShortLabel(value?: string): string {
  if (value === 'first_party') return '第一方';
  if (value === 'third_party') return '第三方';
  return '';
}

export function popularityLabel(value?: string): string {
  if (value === 'hot') return '热门';
  if (value === 'normal') return '普通';
  if (value === 'niche') return '小众';
  return '';
}

/** 发售日期晚于今天（Asia/Shanghai）视为预售。 */
export function isPreorder(releaseDate?: string | null): boolean {
  if (!releaseDate) return false;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(releaseDate);
  if (!match) return false;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date());
  return match[1]! > today;
}
