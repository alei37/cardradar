#!/usr/bin/env node
/**
 * Monitor new Switch/Switch2 cartridge titles and preorders.
 *
 * Sources:
 *  - Pinduoduo 百亿补贴 activity feed (cards not matched to the catalog)
 *  - Two PDD searches for new/preorder cartridges
 *  - TitleDB US/HK caches are used only to resolve a titleId; nothing is
 *    added to the catalog here. Run tools/add-new-games.mjs afterwards.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const CATALOG_PATH = path.join(ROOT, 'data', 'catalog.json');
const CANDIDATES_PATH = path.join(ROOT, 'data', 'new-game-candidates.json');
const ASSISTANT_DIR = process.env.PDD_ASSISTANT_PATH
  ? path.resolve(process.env.PDD_ASSISTANT_PATH)
  : path.resolve(ROOT, '..', 'dsh-pdd-web-assistant');
const ASSISTANT_ENTRY = path.join(ASSISTANT_DIR, 'lib', 'browser.js');
const BRAND_URL =
  'https://mobile.yangkeduo.com/brand_activity_subsidy.html?_pdd_fs=1&_pdd_tc=ffffff&_pdd_sbs=1&access_from=home';
const MAX_CANDIDATES = 200;

const ACCESSORY_WORDS =
  /二手|2手|裸卡|无盒|散卡|租赁|租号|账号|数字版|数字下载|下载版|下载码|电子版|激活码|兑换码|模拟器|pc版|steam|xbox|ps4|ps5|手柄|joy-?con|收纳|保护|保护套|卡盒|卡套|配件|amiibo|摆件|毛绒|手办|玩偶|挂件|贴膜|充电|底座|支架|读卡器|转接头|摇杆|周边|背包|衣服|t恤|贴纸|海报|画集|攻略|扩容|存储卡|sd卡|内存卡|游戏机|主机|oled|lite/i;
const NOISE_WORDS =
  /任天堂|nintendo|switch\s*2|switch2|switch\s*1|switch1|ns\s*2|ns2|switch|ns|游戏卡带|游戏软件|游戏|卡带|软件|现货|国内|直邮|香港|港版|港行|港中|日版|日文版|美版|英文版|欧版|欧洲版|亚洲版|国行|中文版|中文|英文|繁体|简体|全新|正品|包邮|顺丰|官方|百亿补贴|国家补贴|补贴|专用|适用|全球购|海外版|支持中文|正版|好价|秒杀|保税|发货|速发|日文|美区|日区|港区|精灵|精靈|口袋妖怪|宠物小精灵|新作/gi;

function canonical(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/瑪利歐|瑪利奧|馬里奧|馬力歐|马里奥|玛利欧|玛利奥|马力奥/g, '马力欧')
    .replace(/马力欧赛车|马力欧卡丁车|馬力歐賽車/g, '马力欧卡丁车')
    .replace(/薩爾達|萨尔达/g, '塞尔达')
    .replace(/塞尔达传说/g, '塞尔达')
    .replace(/荒野之息/g, '旷野之息')
    .replace(/异度之刃/g, '异度神剑')
    .replace(/喷射战士/g, '斯普拉遁')
    .replace(/银河战士/g, '密特罗德')
    .replace(/火焰之纹章/g, '火焰纹章')
    .replace(/deluxe/g, '豪华版')
    .replace(/寶可夢|寵物小精靈/g, '宝可梦')
    .replace(/動物森友會/g, '动物森友会')
    .replace(/超級/g, '超级')
    .replace(/遊戲/g, '游戏')
    .replace(/卡帶/g, '卡带')
    .replace(/現貨/g, '现货')
    .replace(/直郵/g, '直邮')
    .replace(/豪華/g, '豪华');
}

function normalize(value) {
  return canonical(value).replace(/[^\p{L}\p{N}]+/gu, '');
}

function stripNoise(value) {
  return canonical(value)
    .replace(NOISE_WORDS, ' ')
    .replace(/[（(【\[][^）)】\]]*[）)】\]]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function titleKeys(game) {
  const values = [game.titleZh, game.titleOriginal, ...(game.aliases ?? [])];
  const keys = new Set();
  for (const value of values.filter(Boolean)) {
    keys.add(normalize(value));
    keys.add(stripNoise(value));
    for (const variant of [value]) {
      let stripped = variant;
      for (let round = 0; round < 2; round += 1) {
        const next = stripped.replace(/^(集合啦|集合拉|新超级|超级|新)[！!：:\s]*/i, '').trim();
        if (next === stripped || next.length < 2) break;
        keys.add(normalize(next));
        keys.add(stripNoise(next));
        stripped = next;
      }
    }
  }
  return [...keys].filter((key) => key.length >= 3);
}

function readPrice(text) {
  const values = [...text.matchAll(/[¥￥]\s*([0-9]+(?:\.[0-9]+)?)/g)]
    .map((match) => Number.parseFloat(match[1]))
    .filter(Number.isFinite);
  return values.length ? Math.min(...values) : null;
}

function parseVariant(text) {
  const raw = String(text ?? '');
  let cardType = 'ns1';
  if (/钥匙卡|key\s*card|keycard|lp-h/i.test(raw)) cardType = 'key_card';
  else if (/双兼容|switch\s*2\s*edition|switch2\s*edition|增强版/i.test(raw)) cardType = 'ns2_hybrid';
  else if (/switch\s*2|switch2|\bns2\b/i.test(raw)) cardType = 'ns2_full';
  const regionText = raw.replace(/香港(?:直邮|发货|仓|代购)/g, ' ');
  const region = /港版|港行|港中|香港版/.test(regionText)
    ? '港版'
    : /日版|日文|日本版/.test(regionText)
      ? '日版'
      : /美版|美国版/.test(regionText)
        ? '美版'
        : /欧版|欧洲版/.test(regionText)
          ? '欧版'
          : /国行|中国大陆/.test(regionText)
            ? '国行'
            : undefined;
  return { cardType, region };
}

function titleLine(rawText) {
  const lines = rawText.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  return (
    lines
      .filter((line) => !/^[¥￥]|补贴神价|限购|正品险|假一赔十|为爱玩|仅一次|已拼|已售|总售|券后|补贴|优惠前/.test(line))
      .filter((line) => /switch|ns2|任天堂|卡带|游戏|马力欧|塞尔达|宝可梦/i.test(line))
      .sort((a, b) => b.length - a.length)[0] ?? lines[0] ?? ''
  );
}

function cleanTitle(title) {
  return String(title ?? '')
    .replace(/补贴神价|限购\s*\d+\s*件|正品险|假一赔十|为爱玩的孩子带来笑容|仅一次|共省\s*[¥￥]?\s*[\d.]+|优惠前\s*[¥￥]\s*[\d.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function looksLikeGame(text) {
  return /switch|ns2|switch2|任天堂|卡带|游戏软件/i.test(text) && text.length >= 6;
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

function isoDateFromTitledb(value) {
  if (value == null) return null;
  const text = String(value);
  if (/^\d{8}$/.test(text)) return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)}`;
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  return null;
}

async function loadTitleIndex() {
  const index = [];
  const files = [
    ['US.en.json', (entry) => entry?.name],
    ['HK.zh.json', (entry) => entry?.name],
  ];
  for (const [file, getName] of files) {
    const cache = await readJson(path.join(ROOT, 'data', '.cache', 'titledb', file), null);
    if (!cache) continue;
    for (const entry of Object.values(cache)) {
      const id = String(entry?.id ?? '').toUpperCase();
      if (!/^(0100|0400)[0-9A-F]{12}$/.test(id) || !id.endsWith('000') || entry?.isDemo) continue;
      const name = getName(entry);
      if (!name) continue;
      const releaseDate = isoDateFromTitledb(entry.releaseDate);
      if (releaseDate && releaseDate < '2025-01-01') continue;
      index.push({ id, name: String(name), releaseDate, nsuId: entry.nsuId });
    }
  }
  return index;
}

function resolveTitle(candidate, index, knownIds) {
  const candidateKey = stripNoise(candidate.title);
  if (!candidateKey) return null;
  let best = null;
  for (const entry of index) {
    if (knownIds.has(entry.id)) continue;
    const entryKey = stripNoise(entry.name);
    if (entryKey.length < 3) continue;
    let score = 0;
    if (entryKey === candidateKey) score = 200;
    else if (candidateKey.includes(entryKey)) score = 100 + entryKey.length;
    else if (entryKey.includes(candidateKey) && candidateKey.length >= 4) score = 80 + candidateKey.length;
    if (score === 0) continue;
    if (!best || score > best.score || (score === best.score && String(entry.releaseDate ?? '').localeCompare(String(best.entry.releaseDate ?? '')) > 0)) {
      best = { entry, score };
    }
  }
  return best;
}

function shanghaiDate(offsetDays = 0) {
  const date = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });
}

function collectTitledbCandidates(index, knownIds, existing) {
  const byId = new Map();
  for (const entry of index) {
    const previous = byId.get(entry.id);
    if (!previous || (!/[\u3400-\u9fff]/.test(previous.name) && /[\u3400-\u9fff]/.test(entry.name))) {
      byId.set(entry.id, entry);
    }
  }
  const today = shanghaiDate(0);
  const recentFrom = shanghaiDate(-14);
  const preorderUntil = shanghaiDate(180);
  const seen = new Set(existing.map((entry) => entry.normalizedTitle));
  let preorderCount = 0;
  let newReleaseCount = 0;
  const added = [];
  for (const entry of [...byId.values()].sort((a, b) => String(a.releaseDate ?? '').localeCompare(String(b.releaseDate ?? '')))) {
    if (knownIds.has(entry.id) || !entry.releaseDate) continue;
    if (!/^(0100|0400)[0-9A-F]{12}$/i.test(entry.id)) continue;
    if (/\b(demo|trial|dlc|expansion|soundtrack|update|season pass|pre-?order bonus)\b/i.test(entry.name)) continue;
    const isPreorder = entry.releaseDate > today && entry.releaseDate <= preorderUntil;
    const isNewRelease = entry.releaseDate <= today && entry.releaseDate >= recentFrom;
    if (!isPreorder && !isNewRelease) continue;
    if (isPreorder && preorderCount >= 30) continue;
    if (!isPreorder && newReleaseCount >= 20) continue;
    const normalizedTitle = normalize(entry.name);
    if (!normalizedTitle || seen.has(normalizedTitle)) continue;
    seen.add(normalizedTitle);
    if (isPreorder) preorderCount += 1;
    else newReleaseCount += 1;
    const now = new Date().toISOString();
    added.push({
      title: entry.name,
      normalizedTitle,
      source: [isPreorder ? 'titledb-preorder' : 'titledb-new'],
      firstSeenAt: now,
      lastSeenAt: now,
      count: 1,
      priceMin: null,
      preorder: isPreorder,
      titleId: entry.id,
      titleDbName: entry.name,
      releaseDate: entry.releaseDate,
      resolutionScore: 200,
    });
  }
  return added;
}

async function main() {
  const catalog = await readJson(CATALOG_PATH, { games: [] });
  const catalogGames = catalog.games ?? [];
  const knownIds = new Set(catalogGames.map((game) => game.id.toUpperCase()));
  const knownKeys = catalogGames.flatMap((game) => titleKeys(game));
  const knownCards = new Set();
  const candidates = new Map();
  const previous = await readJson(CANDIDATES_PATH, []);
  for (const entry of Array.isArray(previous) ? previous : []) {
    if (entry?.title) candidates.set(normalize(entry.title), entry);
  }

  const addCandidate = (title, rawText, source) => {
    const cleaned = cleanTitle(title).replace(/^[【\[].*?[】\]]\s*/, '').slice(0, 200);
    if (!cleaned || !looksLikeGame(cleaned) || ACCESSORY_WORDS.test(cleaned)) return;
    const canonicalTitle = normalize(cleaned);
    if (canonicalTitle.length < 3 || knownCards.has(canonicalTitle)) return;
    if (knownKeys.some((key) => canonicalTitle.includes(key))) return;
    const variant = parseVariant(rawText);
    const price = readPrice(rawText);
    const existing = candidates.get(canonicalTitle);
    const now = new Date().toISOString();
    candidates.set(canonicalTitle, {
      title: existing?.title ?? cleaned,
      normalizedTitle: canonicalTitle,
      source: existing?.source ? [...new Set([...existing.source, source])] : [source],
      firstSeenAt: existing?.firstSeenAt ?? now,
      lastSeenAt: now,
      count: (existing?.count ?? 0) + 1,
      priceMin: existing?.priceMin == null ? price : price == null ? existing.priceMin : Math.min(existing.priceMin, price),
      cardType: variant.cardType,
      region: variant.region ?? existing?.region,
      preorder: Boolean(existing?.preorder || /预售|预定|预购|pre-?order/i.test(rawText)),
    });
  };

  const { PddWebSession } = await import(pathToFileURL(ASSISTANT_ENTRY).href);
  const session = new PddWebSession();
  try {
    await session._launch(true);
    const page = await session._newPage();
    await page.goto(BRAND_URL, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await new Promise((resolve) => setTimeout(resolve, 5000));
    const extract = async () => {
      const cards = await page.evaluate(() =>
        [...document.querySelectorAll('.goods-wrapper')]
          .map((card) => card.innerText || '')
          .filter((text) => text.trim().length > 10),
      );
      for (const raw of cards) {
        if (/安全验证|拼多多安全验证/.test(raw)) throw new Error('PDD 要求安全验证');
        if (ACCESSORY_WORDS.test(raw)) continue;
        const title = titleLine(raw);
        if (title) addCandidate(title, raw, 'pdd-billion-subsidy');
      }
    };
    await extract();
    for (let index = 0; index < 12; index += 1) {
      await page.evaluate(() => window.scrollBy(0, 900));
      await new Promise((resolve) => setTimeout(resolve, 1300));
      await extract();
    }
    await page.close().catch(() => {});

    const searchResults = await session.searchBatch(
      [
        { query: 'Switch2 游戏 预售 卡带', subsidy: false, sort: 'sales' },
        { query: 'Switch 新游戏 卡带 预售', subsidy: false, sort: 'sales' },
      ],
      { headless: true },
    );
    for (const result of searchResults) {
      if (result?.error) {
        console.warn(`[new-game] 搜索失败：${result.error}`);
        continue;
      }
      for (const item of result.items ?? []) {
        if (!item?.title) continue;
        addCandidate(String(item.title), `${item.title}\n¥${item.price ?? ''}`, 'pdd-search');
      }
    }
  } finally {
    await session._closeBrowser().catch(() => {});
  }

  const list = [...candidates.values()].slice(-MAX_CANDIDATES);
  const index = await loadTitleIndex();
  for (const candidate of list) {
    if (candidate.titleId) continue;
    const match = resolveTitle(candidate, index, knownIds);
    if (match) {
      candidate.titleId = match.entry.id;
      candidate.titleDbName = match.entry.name;
      candidate.releaseDate = match.entry.releaseDate;
      candidate.resolutionScore = match.score;
    }
  }
  for (const candidate of collectTitledbCandidates(index, knownIds, list)) list.push(candidate);
  await writeJsonAtomic(CANDIDATES_PATH, list);

  const fresh = list.filter((entry) => entry.firstSeenAt === entry.lastSeenAt);
  console.log(
    `[new-game] 候选 ${list.length} 条，本轮首次发现 ${fresh.length} 条，已解析 titleId ${list.filter((entry) => entry.titleId).length} 条`,
  );
  for (const entry of list.filter((item) => item.titleId).slice(-15)) {
    console.log(
      `[new-game] ${entry.titleId} ${entry.releaseDate ?? '?'} ${entry.title} → ${entry.titleDbName}${entry.preorder ? ' [预售]' : ''}`,
    );
  }
  for (const entry of fresh.filter((item) => !item.titleId).slice(-15)) {
    console.log(`[new-game] ? ${entry.title}${entry.preorder ? ' [预售]' : ''}`);
  }
}

main().catch((error) => {
  console.error('[new-game] fatal:', error);
  process.exitCode = 1;
});
