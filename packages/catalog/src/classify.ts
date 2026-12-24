/**
 * 游戏分级工具：厂商（任天堂第一方 / 第三方）与热度（热门 / 普通 / 小众）。
 * 热度以 `popular.ts` 的人工排序为主，未收录的游戏按发行商与系列关键词降级。
 */
import type { PopularityTier, PublisherParty } from '@cardradar/shared';
import { POPULAR_TITLES } from './popular.js';

/** 归一化标题：去掉商标符号与标点，统一大小写与全角空格，便于中英文列表匹配。 */
export function normalizeTitleKey(input: string): string {
  return input
    .toLowerCase()
    .replace(/[™®©℠]/g, '')
    .replace(/[’‘`]/g, "'")
    .replace(/[–—−]/g, '-')
    .replace(/&/g, ' and ')
    .replace(/[：:]/g, ' ')
    .replace(/[^a-z0-9\u3400-\u9fff]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const POPULAR_KEYS = POPULAR_TITLES.map((title) => normalizeTitleKey(title));

/**
 * 返回该游戏在人工热度清单里的排序（越小越热门）。
 * 先精确匹配；否则做前缀匹配并排在精确匹配之后。
 */
export function curatedRank(name: string): number | undefined {
  const key = normalizeTitleKey(name);
  if (!key) return undefined;
  const exact = POPULAR_KEYS.indexOf(key);
  if (exact >= 0) return exact;
  if (key.length < 6) return undefined;
  const prefix = POPULAR_KEYS.findIndex((entry) => entry.length > 6 && (key.startsWith(entry) || entry.startsWith(key)));
  return prefix >= 0 ? 1000 + prefix : undefined;
}

const THIRD_PARTY_BIG = /\b(capcom|square enix|sega|atlus|bandai namco|konami|ea|ubisoft|activision|blizzard|take-two|2k|rockstar|cd projekt|team cherry|supergiant|devolver|annapurna|thq nordic|koei tecmo|marvelous|level-5|falcom|natsume|nisa|nippon ichi|spike chunsoft|arc system works|snk|warner|disney|pokémon|the pokémon company)\b/i;

export function classifyParty(publisher?: string | null, developer?: string | null): PublisherParty {
  const combined = `${publisher ?? ''} ${developer ?? ''}`;
  if (/\bnintendo\b/i.test(combined)) return 'first_party';
  return 'third_party';
}

export function classifyPopularity(name: string, publisher?: string | null, developer?: string | null): PopularityTier {
  let rank = curatedRank(name);
  if (rank != null) {
    // 1000+ 是前缀匹配结果，用基准排名分段，避免把「Hades (Deluxe)」误判为小众。
    if (rank >= 1000) rank -= 1000;
    if (rank < 80) return 'hot';
    if (rank < 220) return 'normal';
    return 'niche';
  }
  const party = classifyParty(publisher, developer);
  if (party === 'first_party') return 'hot';
  if (THIRD_PARTY_BIG.test(`${publisher ?? ''} ${developer ?? ''}`)) return 'normal';
  return 'niche';
}
