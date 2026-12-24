#!/usr/bin/env node
/**
 * Resolve catalog trailers to direct Bilibili video links.
 *
 * Uses the public Bilibili search page in a headless browser (the JSON search
 * endpoint starts returning HTTP 412 after just a few requests), scores the
 * matching uploads, and writes direct BV links into data/trailers.json and
 * data/catalog.json. Existing BV links are kept unless --force is passed.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { Converter } from '../packages/catalog/node_modules/opencc-js/dist/esm/full.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const CATALOG_PATH = path.join(ROOT, 'data', 'catalog.json');
const TRAILERS_PATH = path.join(ROOT, 'data', 'trailers.json');
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    if (!arg.startsWith('--')) return [arg, true];
    const [key, ...rest] = arg.slice(2).split('=');
    return [key, rest.length ? rest.join('=') : true];
  }),
);
const limit = Math.max(1, Number(args.limit) || 30);
const force = Boolean(args.force);
const onlyMissing = Boolean(args['only-missing']);
const onlySlugs = typeof args.slug === 'string' ? new Set(args.slug.split(',').map((value) => value.trim())) : null;
const delayMs = Math.max(600, Number(args.delay) || 1600);
const fallbackMode = typeof args.fallback === 'string' ? args.fallback : null;
const toSimplified = Converter({ from: 'hk', to: 'cn' });
const toTraditional = Converter({ from: 'cn', to: 'hk' });

const OFFICIAL_AUTHOR = /任天堂|Nintendo|宝可梦|寶可夢|Pokémon|Pokemon|The Pokemon Company|Devolver|CAPCOM|卡普空|Square Enix|SEGA|世嘉|Bandai|万代|UBISOFT|育碧|EA|PlayStation|Xbox/i;
const TRAILER_WORDS =
  /官方宣传片|宣传片|宣传影片|宣传|预告片|预告|首曝|首支|PV|Trailer|上市宣传|最终预告|介绍影片|概述影片|玩法介绍|游戏介绍|发布视频|官方视频/i;
const BAD_TITLE =
  /攻略|实况|解说|评测|测评|开箱|合集|混剪|OST|音乐|原声|BGM|手机版|模拟器|PC版|修改|同人|自制|修复|4K|60帧|高画质|移植|教程|下载|安装|排行|盘点|剧情|流程|速通|直播|录播|反应|reaction|吐槽|值得买|入手|购买|推荐|列表|对比|画质|帧率|帧数|金手指|存档|外挂|汉化|补丁|配音|国语|广告|商业|TV|CM|主题曲|演唱会|音乐会|翻唱|鬼畜|二创|切片|机翻|高能|整活|梗|表情包|壁纸|图标|3D打印|晒单|购物|实机|试玩|游玩|通关|全收集|无伤|开荒|结局|挑战|EP\d|第\d+集|血管|彩鸽|性能|FPS|性能测试|显卡|GTX|RTX|RX|Steam\s*Deck|掌机|模拟器|游戏实况|walkthrough|playthrough|gameplay|review|benchmark|三大经典|逃生关卡|游戏铁盒|铁壳/i;
const PAIR_GAME_PATTERNS = [
  /朱紫|朱[/／、和与]紫|紫[/／、和与]朱/,
  /晶灿钻石.*明亮珍珠|明亮珍珠.*晶灿钻石|珍珠钻石复刻|钻石珍珠复刻/,
  /皮卡丘.*伊布|伊布.*皮卡丘/,
  /星际火狐[：:\s]*零|星际火狐.*护卫队|star\s*fox\s*zero|star\s*fox\s*guard/i,
];

function canonical(value) {
  return toSimplified(String(value ?? ''))
    .normalize('NFKC')
    .toLowerCase()
    .replace(/瑪利歐|瑪利奧|馬里奧|馬力歐|马里奥|玛利欧|玛利奥|马力奥/g, '马力欧')
    .replace(/薩爾達|萨尔达/g, '塞尔达')
    .replace(/寶可夢|寵物小精靈/g, '宝可梦')
    .replace(/動物森友會/g, '动物森友会')
    .replace(/超級/g, '超级')
    .replace(/遊戲/g, '游戏')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function titleVariants(game) {
  const raw = [game.titleZh, ...(game.aliases ?? [])].filter((value) => typeof value === 'string');
  const variants = new Set();
  for (const value of raw) {
    variants.add(canonical(value));
    variants.add(
      canonical(
        value
          .replace(/^(集合啦|集合拉|新超级|超级|新)[！!：:\s]*/i, '')
          .replace(/[（(].*?[）)]/g, ' '),
      ),
    );
  }
  return [...variants].filter((value) => value.length >= 2);
}

function scoreCandidate(candidate, game) {
  const title = canonical(candidate.title);
  const variants = titleVariants(game);
  let score = 0;
  if (!TRAILER_WORDS.test(title)) return -Infinity;
  if (BAD_TITLE.test(canonical(candidate.title))) return -Infinity;
  const ownTitle = `${game.titleZh} ${game.titleOriginal ?? ''}`;
  if (PAIR_GAME_PATTERNS.some((pattern) => pattern.test(candidate.title) && !pattern.test(ownTitle))) {
    return -Infinity;
  }
  const matched = variants.some((variant) => {
    if (title.includes(variant)) {
      score += 42;
      return true;
    }
    return false;
  });
  if (!matched) return -Infinity;
  if (/\u5b98\u65b9|官方/.test(candidate.title)) score += 22;
  if (/宣传片|预告片|预告|PV|Trailer|上市|首支|最终|发布/i.test(candidate.title)) score += 14;
  if (OFFICIAL_AUTHOR.test(candidate.author)) score += 65;
  if (/动画|电影|剧场版|短片/i.test(candidate.title)) score -= 25;
  if (Number.isFinite(candidate.play) && candidate.play > 0) {
    score += Math.min(8, Math.log10(candidate.play) * 2);
  }
  return score;
}

async function readJson(filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

async function writeJsonAtomic(filePath, value) {
  const tmp = `${filePath}.${process.pid}.tmp`;
  await fs.writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`);
  await fs.rename(tmp, filePath);
}

function parsePlay(text) {
  if (!text) return 0;
  const match = text.match(/([\d.]+)\s*([万k])?/i);
  if (!match) return 0;
  const value = Number(match[1]);
  if (match[2] === '万') return value * 10000;
  if (match[2]?.toLowerCase() === 'k') return value * 1000;
  return value;
}

async function extractCards(page) {
  return page.evaluate(() => {
    const cards = [];
    for (const card of document.querySelectorAll('.bili-video-card')) {
      const link = card.querySelector('a[href*="/video/BV"]');
      if (!link) continue;
      const href = link.href || link.getAttribute('href') || '';
      const bvid = href.match(/BV[0-9A-Za-z]+/)?.[0];
      if (!bvid) continue;
      const title =
        card.querySelector('.bili-video-card__info--tit')?.textContent?.trim() ||
        card.querySelector('.title')?.textContent?.trim() ||
        link.getAttribute('title') ||
        '';
      const author =
        card.querySelector('.bili-video-card__info--author')?.textContent?.trim() ||
        card.querySelector('.up-name')?.textContent?.trim() ||
        '';
      const stats = card.querySelector('.bili-video-card__stats')?.textContent?.trim() || '';
      const duration = card.querySelector('.bili-video-card__stats--duration')?.textContent?.trim() || '';
      cards.push({ bvid, href, title, author, stats, duration });
    }
    return cards;
  });
}

async function main() {
  const catalog = await readJson(CATALOG_PATH, { games: [] });
  const trailers = await readJson(TRAILERS_PATH, {});
  const games = catalog.games ?? [];
  const pending = games.filter((game) => {
    if (onlySlugs && !onlySlugs.has(game.slug)) return false;
    const current = trailers[game.slug];
    return force || !current?.bvid;
  });
  const selected = pending.slice(0, limit);
  if (selected.length === 0) {
    console.log('[bili-trailer] 没有待解析的条目');
    return;
  }
  console.log(`[bili-trailer] 待解析 ${pending.length} 条，本轮 ${selected.length} 条`);

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage();
  await page.setUserAgent(
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  );
  await page.setExtraHTTPHeaders({ 'accept-language': 'zh-CN,zh;q=0.9' });
  let resolved = 0;
  let failed = 0;
  let checked = 0;
  const usedBvids = new Set(
    Object.values(trailers)
      .map((entry) => entry?.bvid)
      .filter((bvid) => typeof bvid === 'string' && bvid),
  );
  try {
    for (const game of selected) {
      checked += 1;
      let query = `${game.titleZh} 官方宣传片`;
      if (fallbackMode) {
        const hasCjk = /[\u3400-\u9fff]/.test(game.titleZh || '');
        if (hasCjk && fallbackMode !== 'original') {
          query = `${toTraditional(game.titleZh)} 官方宣傳影片`;
        } else {
          query = `${game.titleOriginal || game.titleZh} trailer`;
        }
      }
      const url = `https://search.bilibili.com/video?keyword=${encodeURIComponent(query)}&order=totalrank`;
      let cards = [];
      try {
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
        await page
          .waitForSelector('.bili-video-card, .search-no-result, .bili-video-card__info--tit', { timeout: 12_000 })
          .catch(() => {});
        await new Promise((resolve) => setTimeout(resolve, 900));
        const bodyText = await page.evaluate(() => document.body.innerText.slice(0, 5000));
        if (/安全验证|访问频率|稍后再试|服务器繁忙/.test(bodyText)) {
          console.warn(`[bili-trailer] ${game.slug}: B 站限流提示，暂停 20s`);
          await new Promise((resolve) => setTimeout(resolve, 20_000));
          await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 }).catch(() => {});
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
        cards = await extractCards(page);
      } catch (error) {
        console.warn(`[bili-trailer] ${game.slug}: 搜索失败 ${error.message}`);
      }
      const ranked = cards
        .map((card) => ({
          ...card,
          play: parsePlay(card.stats),
          score: scoreCandidate({ ...card, play: parsePlay(card.stats) }, game),
        }))
        .filter((card) => Number.isFinite(card.score))
        .filter((card) => !usedBvids.has(card.bvid))
        .sort((a, b) => b.score - a.score);
      const pick = ranked[0];
      if (!pick || pick.score < 35) {
        failed += 1;
        console.log(
          `[bili-trailer] ${checked}/${selected.length} ✗ ${game.slug} :: ${game.titleZh}（候选 ${ranked.length}，最高 ${pick?.score ?? '-'}）`,
        );
      } else {
        const current = trailers[game.slug] ?? {};
        const entry = {
          ...current,
          provider: 'bilibili',
          url: `https://www.bilibili.com/video/${pick.bvid}/`,
          bvid: pick.bvid,
          title: pick.title,
          channel: pick.author || '哔哩哔哩',
          resolvedAt: new Date().toISOString(),
        };
        trailers[game.slug] = entry;
        usedBvids.add(pick.bvid);
        game.trailerUrl = entry.url;
        game.trailerTitle = entry.title;
        game.trailerSource = entry.channel;
        resolved += 1;
        console.log(
          `[bili-trailer] ${checked}/${selected.length} ✓ ${game.slug} [${pick.score.toFixed(0)}] ${pick.bvid} | ${pick.title} — ${pick.author}`,
        );
      }
      if (checked % 5 === 0 || checked === selected.length) {
        await writeJsonAtomic(CATALOG_PATH, catalog);
        await writeJsonAtomic(TRAILERS_PATH, trailers);
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  } finally {
    await browser.close().catch(() => {});
    await writeJsonAtomic(CATALOG_PATH, catalog);
    await writeJsonAtomic(TRAILERS_PATH, trailers);
  }
  console.log(`[bili-trailer] 完成：解析 ${resolved}，未找到 ${failed}，检查 ${checked}`);
}

main().catch((error) => {
  console.error('[bili-trailer] fatal:', error);
  process.exitCode = 1;
});
