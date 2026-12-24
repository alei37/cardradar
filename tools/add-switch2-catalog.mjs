#!/usr/bin/env node
/**
 * 把 Switch 2 独占卡带加入目录。
 *
 * 元数据来源：
 *   Nintendo of Europe eShop 搜索接口（发布日 / 发行商 / 类型 / 简介 / eShop 图）
 *   Metacritic finder（封面、评分）
 * 媒体文件写入 --media-dir（默认 data/media），与 catalog 增量合并。
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { downloadImage } from '../packages/catalog/dist/media.js';
import { searchMetacriticGame } from '../packages/catalog/dist/providers/metacritic-search.js';
import { classifyParty, classifyPopularity } from '../packages/catalog/dist/classify.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const CATALOG_PATH = path.join(ROOT, 'data', 'catalog.json');
const MEDIA_DIR = process.env.CARD_RADAR_MEDIA_DIR
  ? path.resolve(process.env.CARD_RADAR_MEDIA_DIR)
  : path.join(ROOT, 'data', 'media');
const UA =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';

const TARGETS = [
  { id: '0400C3F00006E000', query: 'Mario Kart World', titleZh: '马力欧卡丁车 世界', aliases: ['马里奥赛车世界', '马车9'], cardType: 'ns2_full' },
  { id: '040074A01BF12000', query: 'Donkey Kong Bananza', titleZh: '咚奇刚 蕉力全开', aliases: [], cardType: 'ns2_full' },
  { id: '040077201BE50000', query: 'Kirby Air Riders', titleZh: '卡比的驭天飞行者', aliases: ['星之卡比 赛车'], cardType: 'ns2_full' },
  { id: '04007EF01F8AE000', query: "Fire Emblem Fortune's Weave", titleZh: '火焰纹章 万缕千丝', aliases: ['火焰纹章 万紫千红'], cardType: 'ns2_full' },
  { id: '0400A3A01EE4C000', query: 'Pokemon Pokopia', titleZh: '宝可梦 Pokopia', aliases: ['Pokopia'], cardType: 'ns2_full' },
  { id: '0400486024DEC000', query: 'The Legend of Zelda Ocarina of Time', titleZh: '塞尔达传说 时之笛 重制版', aliases: ['塞尔达传说 时之笛'], cardType: 'ns2_full' },
  { id: '0400245021D2C000', query: 'Yoshi and the Mysterious Book', titleZh: '耀西与不可思议的图鉴', aliases: [], cardType: 'ns2_full' },
  { id: '0400E88025B1A000', query: 'Star Fox', titleZh: '星际火狐', aliases: ['Star Fox'], cardType: 'ns2_full' },
  { id: '04003560233AE000', query: 'Professor Layton and the New World of Steam', titleZh: '雷顿教授与蒸汽新世界', aliases: [], cardType: 'ns2_full' },
  { id: '0400A02022D2A000', query: 'Two Point Museum', titleZh: '双点博物馆 探索者版', aliases: ['双点博物馆'], cardType: 'ns2_full' },
  { id: '0400D1E0237CC000', query: 'Monster Hunter Stories 3 Twisted Reflection', titleZh: '怪物猎人物语3 命运双龙', aliases: [], cardType: 'ns2_full' },
  { id: '0400DDB020648000', query: 'Cyberpunk 2077 Ultimate Edition', titleZh: '赛博朋克2077 终极版', aliases: [], cardType: 'ns2_full' },
  { id: '040078001CCF6000', query: 'Street Fighter 6', titleZh: '街头霸王6', aliases: [], cardType: 'ns2_full' },
  { id: '040091C0232EE000', query: 'Persona 3 Reload', titleZh: '女神异闻录3 Reload', aliases: [], cardType: 'ns2_full' },
  { id: '040032B023CA4000', query: 'ORBITALS', titleZh: '轨道双子星', aliases: ['ORBITALS'], cardType: 'ns2_full' },
  { id: '04003F40232DE000', query: 'Hyrule Warriors Age of Imprisonment', titleZh: '塞尔达无双 封印战纪', aliases: [], cardType: 'ns2_full' },
  { id: '0400617024E42000', query: 'DYNASTY WARRIORS ORIGINS', titleZh: '真三国无双 起源', aliases: [], cardType: 'key_card' },
  { id: '0400D4201C6EA000', query: 'Mario Tennis Fever', titleZh: '马力欧网球 狂热', aliases: [], cardType: 'ns2_full' },
];

function slugify(title) {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[™®©℠]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 60)
    .replace(/-+$/, '');
}

function uniqueSlug(base, id, taken) {
  let slug = base || `switch2-${id.slice(-6).toLowerCase()}`;
  let index = 2;
  while (taken.has(slug)) slug = `${base || 'switch2'}-${id.slice(-6).toLowerCase()}-${index++}`;
  return slug;
}

async function fetchEshop(query, id) {
  const url = `https://search.nintendo-europe.com/en/select?q=${encodeURIComponent(query)}&fq=type:GAME&rows=10&wt=json`;
  const response = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) return undefined;
  const payload = await response.json();
  const docs = payload.response?.docs ?? [];
  return docs.find((doc) => String(doc.application_id_s ?? '').toUpperCase() === id) ?? docs.find((doc) => String(doc.application_id_s ?? '').toUpperCase() === id);
}

const catalog = JSON.parse(await fs.readFile(CATALOG_PATH, 'utf8'));
const existingIds = new Set(catalog.games.map((game) => game.id.toUpperCase()));
const takenSlugs = new Set(catalog.games.map((game) => game.slug));
const deps = { sharp, mediaDir: MEDIA_DIR, skipIfExists: true };
let added = 0;

for (const target of TARGETS) {
  const id = target.id.toUpperCase();
  if (existingIds.has(id)) {
    console.log(`[switch2] skip ${id} (already in catalog)`);
    continue;
  }
  const eshop = await fetchEshop(target.query, id);
  const titleOriginal = (eshop?.title ?? target.query).replace(/\s+/g, ' ').trim();
  const mc = await searchMetacriticGame(target.query).catch(() => null);
  const coverUrl = mc?.coverUrl;
  if (!coverUrl) {
    console.warn(`[switch2] ${id} no cover from Metacritic, skip`);
    continue;
  }
  const slug = uniqueSlug(slugify(titleOriginal), id, takenSlugs);
  const base = slug;
  const [cover, coverSmall, banner, icon, screen1] = await Promise.all([
    downloadImage(deps, coverUrl, `${base}-cover`, { width: 600, height: 900, fit: 'cover', quality: 80 }),
    downloadImage(deps, coverUrl, `${base}-cover-small`, { width: 380, height: 570, fit: 'cover', quality: 76 }),
    downloadImage(deps, eshop?.image_url_h2x1_s, `${base}-banner`, { width: 1280, height: 720, fit: 'cover', quality: 76 }),
    downloadImage(deps, eshop?.image_url_sq_s, `${base}-icon`, { width: 256, height: 256, fit: 'cover', quality: 80 }),
    downloadImage(deps, eshop?.image_url_h16x9_s, `${base}-screen-1`, { width: 960, fit: 'inside', quality: 76 }),
  ]);
  if (!cover) {
    console.warn(`[switch2] ${id} cover download failed, skip`);
    continue;
  }
  const releaseDate = eshop?.dates_released_dts?.[0]?.slice(0, 10);
  const game = {
    id,
    slug,
    titleZh: target.titleZh,
    titleOriginal,
    aliases: Array.from(new Set([titleOriginal, target.titleZh, ...(target.aliases ?? [])])),
    platform: 'switch2',
    cardType: target.cardType,
    cardTypes: [target.cardType],
    party: classifyParty(eshop?.publisher, undefined),
    popularity: classifyPopularity(titleOriginal, eshop?.publisher),
    releaseDate,
    publisher: eshop?.publisher,
    genres: eshop?.pretty_game_categories_txt ?? [],
    descriptionOriginal: eshop?.excerpt ?? undefined,
    descriptionSource: 'Nintendo eShop (Europe) + Metacritic',
    media: {
      cover,
      coverSmall: coverSmall ?? cover,
      banner,
      icon,
      screenshots: [screen1].filter(Boolean),
    },
    officialUrl: eshop?.url
      ? `https://www.nintendo.com${eshop.url}`
      : `https://www.nintendo.com/us/search/?q=${encodeURIComponent(titleOriginal)}`,
    metacritic: mc
      ? {
          score: mc.score ?? null,
          url: `https://www.metacritic.com/game/${mc.slug}/`,
          source: 'metacritic',
          fetchedAt: new Date().toISOString(),
          platformName: 'Nintendo Switch 2',
        }
      : undefined,
    titleId: id,
    nsuId: eshop?.nsuid_txt?.[0] ? String(eshop.nsuid_txt[0]) : undefined,
    featured: false,
    tracked: true,
  };
  catalog.games.push(game);
  existingIds.add(id);
  takenSlugs.add(slug);
  added += 1;
  console.log(`[switch2] added ${game.titleZh} (${titleOriginal}) · ${slug}${mc ? ` · MC ${mc.score ?? '-'}` : ''}`);
}

await fs.writeFile(CATALOG_PATH, `${JSON.stringify(catalog, null, 2)}\n`);
console.log(`[switch2] total added ${added}, catalog now ${catalog.games.length} games`);
