#!/usr/bin/env node
/**
 * 把目录里的「官方宣传片」统一改为哔哩哔哩来源。
 *
 * 当前策略：默认跳到 B 站视频搜索页（关键词「<中文名> 官方宣传片」），
 * 避免写死某个可能下架或转区的视频 ID；后续如果人工确认了某个 BV 号，
 * 只需在 data/trailers.json 对应条目上补 "bvid" 即可（url 优先用 bvid）。
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const catalogPath = path.join(ROOT, 'data', 'catalog.json');
const trailerPath = path.join(ROOT, 'data', 'trailers.json');

const catalog = JSON.parse(await fs.readFile(catalogPath, 'utf8'));
let manual = {};
try {
  manual = JSON.parse(await fs.readFile(trailerPath, 'utf8'));
} catch {
  manual = {};
}

const trailers = {};
for (const game of catalog.games) {
  const existing = manual[game.slug] ?? {};
  const keyword = `${game.titleZh} 官方宣传片`;
  const bvid = existing.bvid;
  const url = bvid
    ? `https://www.bilibili.com/video/${bvid}/`
    : `https://search.bilibili.com/video?keyword=${encodeURIComponent(keyword)}`;
  const entry = bvid
    ? {
        provider: 'bilibili',
        url,
        bvid,
        title: existing.title ?? keyword,
        channel: existing.channel ?? '哔哩哔哩',
      }
    : {
        provider: 'bilibili',
        url,
        title: keyword,
        channel: '哔哩哔哩',
      };
  trailers[game.slug] = entry;
  game.trailerUrl = entry.url;
  game.trailerTitle = entry.title;
  game.trailerSource = entry.channel;
  console.log(`${game.slug}: ${entry.provider}${entry.bvid ? ` (${entry.bvid})` : ' (search)'} | ${entry.title}`);
}

await fs.writeFile(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`);
await fs.writeFile(trailerPath, `${JSON.stringify(trailers, null, 2)}\n`);
console.log(`[trailer] applied ${Object.keys(trailers).length} Bilibili trailer link(s)`);
