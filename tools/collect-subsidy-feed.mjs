#!/usr/bin/env node
/**
 * 主力采集：拼多多「百亿补贴」活动页。
 *
 * 与旧的 collect-brand-feed.mjs 相比，这里刻意做成**零点击**：
 * 活动页的卡片文本本身就带「券后价 / 优惠前价」，而逐个点进商品详情是为了拿
 * goods_id——那一步既慢（约 5s/件）又会被详情页的价格遮挡影响。现在改为：
 *
 *   1. 只滚动 + 解析卡片文本，价格直接从页面读；
 *   2. goods_id 用「游戏 + 归一化标题」生成稳定指纹（feed-xxxx），跨轮次幂等，
 *      链接降级为拼多多搜索页；
 *   3. 滚动用「卡片数变化」驱动，不再固定 sleep 1.3s。
 *
 * 实测单轮 40 次滚动可拿到 35+ 款卡带，全程无搜索限流。
 *
 *   node tools/collect-subsidy-feed.mjs [--scrolls=40] [--dry-run] [--limit=200]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const CATALOG_PATH = path.join(ROOT, 'data', 'catalog.json');
const ASSISTANT_DIR = process.env.PDD_ASSISTANT_PATH
  ? path.resolve(process.env.PDD_ASSISTANT_PATH)
  : path.resolve(ROOT, '..', 'dsh-pdd-web-assistant');
const ASSISTANT_ENTRY = path.join(ASSISTANT_DIR, 'lib', 'browser.js');
const BRAND_URL =
  'https://mobile.yangkeduo.com/brand_activity_subsidy.html?_pdd_fs=1&_pdd_tc=ffffff&_pdd_sbs=1&access_from=home';
const INGEST_URL =
  process.env.CARD_INGEST_URL ??
  `${(process.env.CARD_API_URL ?? 'http://127.0.0.1:8787').replace(/\/+$/, '')}/api/ingest/observations`;

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    if (!arg.startsWith('--')) return [arg, true];
    const [key, ...rest] = arg.slice(2).split('=');
    return [key, rest.length ? rest.join('=') : true];
  }),
);
const dryRun = Boolean(args['dry-run']);
const maxObservations = Math.min(400, Math.max(1, Number(args.limit) || 200));
// 默认 2 个标签页 × 4 轮：约 25 秒一轮，产出 4~6 条；20 分钟跑一次即可持续滚动覆盖。

const PDD_ALIASES = {
  'super-mario-odyssey': ['超级马里奥 奥德赛', '超级马力欧 奥德赛', '马里奥 奥德赛', 'Mario Odyssey'],
  'zelda-breath-of-the-wild': ['塞尔达传说 荒野之息', '塞尔达传说 旷野之息', '荒野之息', '旷野之息'],
  'zelda-tears-of-the-kingdom': ['塞尔达传说 王国之泪', '塞尔达 王国之泪', '王国之泪'],
  'super-mario-bros-wonder': ['超级马里奥兄弟 惊奇', '超级马力欧兄弟 惊奇', '马里奥 惊奇'],
  'mario-kart-8-deluxe': ['马里奥赛车8 豪华版', '马里奥赛车8', '马力欧卡丁车8 豪华版', '马力欧卡丁车8'],
  'animal-crossing-new-horizons': ['集合啦 动物森友会', '动物森友会'],
  'splatoon-3': ['斯普拉遁3', '喷射战士3'],
  'super-smash-bros-ultimate': ['任天堂明星大乱斗 特别版', '任天堂明星大乱斗'],
  'pokemon-scarlet': ['宝可梦 朱'],
  'pokemon-violet': ['宝可梦 紫'],
  'pokemon-legends-arceus': ['宝可梦传说 阿尔宙斯'],
  'xenoblade-chronicles-3': ['异度神剑3', '异度之刃3'],
  'fire-emblem-engage': ['火焰纹章 Engage', '火焰纹章Engage', '火焰之纹章 Engage'],
  'fire-emblem-three-houses': ['火焰纹章 风花雪月', '火焰纹章风花雪月', '火焰之纹章 风花雪月', '火纹 风花雪月'],
  'kirby-forgotten-land': ['星之卡比 探索发现', '星之卡比探索发现'],
  'metroid-dread': ['密特罗德 生存恐惧', '银河战士 生存恐惧'],
  'pikmin-4': ['皮克敏4', '皮克敏 4'],
  'bayonetta-3': ['猎天使魔女3', '猎天使魔女 3'],
  'monster-hunter-rise': ['怪物猎人 崛起', '怪物猎人崛起'],
  'persona-5-royal': ['女神异闻录5 皇家版', '女神异闻录5皇家版', '女神异闻录 5 皇家版'],
  'octopath-traveler-ii': ['歧路旅人 II', '歧路旅人2', '八方旅人2'],
  'stardew-valley': ['星露谷物语'],
  'hollow-knight': ['空洞骑士'],
  hades: ['哈迪斯'],
  'nintendo-switch-sports': ['任天堂运动', 'Nintendo Switch Sports'],
  'mario-party-superstars': ['马力欧派对 超级明星', '马里奥派对 超级明星', '马力欧派对超级明星'],
  'luigis-mansion-3': ['路易吉洋馆3', '路易吉洋馆 3', '路易吉的鬼屋3'],
  'dragon-quest-xi-s': ['勇者斗恶龙XI S', '勇者斗恶龙11S', '勇者斗恶龙XI'],
};

const ACCESSORY_WORDS = [
  '手柄', 'joy-con', 'joycon', '收纳', '保护', '保护套', '保护壳', '卡盒', '卡套', '配件', 'sd卡', 'sd 卡',
  '内存卡', 'amiibo', '摆件', '毛绒', '手办', '玩偶', '挂件', '贴膜', '充电', '底座', '支架', '读卡器',
  '转接头', '摇杆', '模型', '周边', '背包', '帆布包', '衣服', 't恤', 'cos', '贴纸', '海报', '画集', '攻略',
  '二手', '2手', '数字版', '下载码', '兑换码', '账号', '租赁', '模拟器', 'pc', 'steam', 'xbox', 'ps4', 'ps5',
  '扩容', '存储', '裸卡', '无盒', '散卡', '主机', '整机', '礼盒空',
];

/** 中文/英文标题统一归一化，便于和目录匹配。 */
function normalize(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u2122\u00ae\u00a9\u2120]/g, '')
    .replace(/超级马力欧/g, '超级马里奥')
    .replace(/马力欧卡丁车/g, '马里奥赛车')
    .replace(/异度之刃/g, '异度神剑')
    .replace(/喷射战士/g, '斯普拉遁')
    .replace(/银河战士/g, '密特罗德')
    .replace(/火焰之纹章/g, '火焰纹章')
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '');
}

function parseVariant(text, fallbackPlatform = 'switch') {
  const raw = String(text || '');
  let region;
  if (/港版|港行|香港|港中|\bHK\b|\bCHT\b/i.test(raw)) region = '港版';
  else if (/日版|日行|日本|日文版|\bJP\b|\bJPN\b/i.test(raw)) region = '日版';
  else if (/美版|美行|美国|北美|\bUS\b|\bUSA\b/i.test(raw)) region = '美版';
  else if (/欧版|欧行|欧洲|\bEU\b|\bEUR\b/i.test(raw)) region = '欧版';
  else if (/国行|腾讯版|中国大陆|\bCN\b|\bCHN\b/i.test(raw)) region = '国行';

  let edition = '标准版';
  if (/含\s*dlc|带\s*dlc|全\s*dlc|完整版|终极版|年度版|complete\s*edition|季票版/i.test(raw)) {
    edition = '含DLC完整版';
  } else if (/典藏版|限定版|豪华收藏|collector|limited\s*edition|特装版/i.test(raw)) {
    edition = '典藏版';
  }

  let cardType;
  if (/钥匙卡|game[\s-]*key\s*card|game[\s-]*key|key\s*card|\blp-[a-z0-9-]+/i.test(raw)) {
    cardType = 'key_card';
  } else if (/双版本|双兼容|switch\s*2\s*edition|switch2\s*edition|\bln-[a-z0-9-]+/i.test(raw)) {
    cardType = 'ns2_hybrid';
  } else if (/switch\s*2|switch2|\bns2\b|\blb-[a-z0-9-]+/i.test(raw)) {
    cardType = 'ns2_full';
  } else {
    cardType = fallbackPlatform === 'switch2' ? 'ns2_full' : 'ns1';
  }

  return { region, edition, cardType };
}

function cleanPrice(text) {
  const all = [...String(text).matchAll(/[¥￥]\s*([0-9]+(?:\.[0-9]+)?)/g)]
    .map((match) => Number.parseFloat(match[1]))
    .filter((value) => Number.isFinite(value));
  if (all.length === 0) return { finalPrice: null, listPrice: null };
  const listMatch = String(text).match(/优惠前\s*[¥￥]\s*([0-9]+(?:\.[0-9]+)?)/);
  const listPrice = listMatch ? Number.parseFloat(listMatch[1]) : all.length > 1 ? Math.max(...all) : null;
  const finalPrice = all[0];
  return { finalPrice, listPrice: listPrice && listPrice > (finalPrice ?? 0) ? listPrice : null };
}

function isAccessory(text) {
  const lower = String(text || '').toLowerCase();
  return ACCESSORY_WORDS.some((word) => {
    if (/^[a-z0-9][a-z0-9 -]*$/i.test(word)) {
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, 'i').test(lower);
    }
    return lower.includes(word);
  });
}

function buildMatchers(games) {
  return games.map((game) => {
    const needles = [game.titleZh, game.titleOriginal, ...(game.aliases ?? []), ...(PDD_ALIASES[game.slug] ?? [])]
      .map(normalize)
      .filter((needle) => needle.length >= 3);
    return { game, needles: Array.from(new Set(needles)) };
  });
}

function matchGame(matchers, text) {
  const canonical = normalize(text);
  let best = null;
  for (const entry of matchers) {
    for (const needle of entry.needles) {
      if (canonical.includes(needle) && (!best || needle.length > best.length)) {
        best = { game: entry.game, length: needle.length };
      }
    }
  }
  return best?.game ?? null;
}

/**
 * 活动页同款商品会重复出现、标题还会带促销角标（同一张卡文本会从 “…U3” 抖成
 * “…U3V”），所以拿标题做哈希必然重复入库。这里改用「游戏 + 形态」作为身份：
 * 同一版本在后续轮次里始终落在同一行，价格原地更新。
 */
function variantGoodsId(gameId, variant) {
  const region = normalize(variant.region ?? '未知') || '未知';
  const edition = normalize(variant.edition ?? '标准版') || '标准版';
  const raw = `${gameId}|${variant.cardType}|${region}|${edition}`;
  let hash = 0x811c9dc5;
  for (let index = 0; index < raw.length; index += 1) {
    hash ^= raw.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `feed-${hash.toString(16)}`;
}

function pddSearchUrl(title) {
  return `https://mobile.yangkeduo.com/search_result.html?search_key=${encodeURIComponent(title)}`;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const catalog = JSON.parse(await fs.readFile(CATALOG_PATH, 'utf8'));
  const matchers = buildMatchers(catalog.games ?? []);
  const { PddWebSession } = await import(pathToFileURL(ASSISTANT_ENTRY).href);
  const session = new PddWebSession();
  // 卡片会被虚拟列表反复重排、文本还会抖出促销角标，所以用「游戏+形态+价格」做
  // 轻量去重；真正的身份在入库前按 variantGoodsId 收敛。
  const collected = new Map();

  try {
    await session._launch(true);

    const harvest = async (page) => {
      const cards = await page.evaluate(() =>
        [...document.querySelectorAll('.goods-wrapper')].map((card) => ({
          text: (card.innerText || '').replace(/\s+/g, ' ').trim(),
        })),
      );
      for (const card of cards) {
        if (!card.text || card.text.length < 12) continue;
        if (/安全验证|拼多多安全验证|系统繁忙/.test(card.text)) {
          throw new Error('拼多多要求安全验证或已限流，已停止采集');
        }
        if (isAccessory(card.text)) continue;
        const game = matchGame(matchers, card.text);
        if (!game) continue;
        const { finalPrice, listPrice } = cleanPrice(card.text);
        if (finalPrice == null || finalPrice < 30 || finalPrice > 3000) continue;
        const variant = parseVariant(card.text, game.platform);
        const key = `${game.id}|${variant.cardType}|${variant.region ?? ''}|${variant.edition}|${finalPrice}`;
        if (collected.has(key)) continue;
        collected.set(key, { game, text: card.text, finalPrice, listPrice, variant });
      }
      return cards.length;
    };

    // 活动页首屏约 17 张卡，往下一屏会再翻一页；单开一个标签页刷一轮要 6~7 秒，
    // 而这条链路没有搜索那种突发限流，所以直接开多个标签页并发刷新来提吞吐。
    const tabCount = Math.min(6, Math.max(1, Number(args.tabs) || 2));
    const rounds = Math.min(30, Math.max(1, Number(args.rounds) || 4));
    const pages = [await session._newPage()];
    await pages[0].goto(BRAND_URL, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    for (let index = 1; index < tabCount; index += 1) {
      const extra = await session._newPage();
      await extra.goto(BRAND_URL, { waitUntil: 'domcontentloaded', timeout: 60_000 }).catch(() => {});
      pages.push(extra);
    }
    console.log(`[subsidy] ${tabCount} 个标签页 × ${rounds} 轮`);

    let cardCount = 0;
    await Promise.all(
      pages.map(async (page, index) => {
        for (let round = 0; round < rounds; round += 1) {
          if (round > 0) {
            await page.reload({ waitUntil: 'domcontentloaded', timeout: 45_000 }).catch(() => {});
            await wait(1200);
          }
          cardCount = Math.max(cardCount, await harvest(page));
          // 每轮再滚一屏，把该页第二屏的商品也收进来。
          await page
            .evaluate(() => {
              const target = document.scrollingElement ?? document.body;
              target.scrollBy(0, Math.round((target.clientHeight || window.innerHeight) * 1.2));
            })
            .catch(() => {});
          await wait(650);
          cardCount = Math.max(cardCount, await harvest(page));
          if (index === 0 && round > 0 && round % 2 === 0) {
            console.log(`[subsidy] 第 ${round}/${rounds} 轮：累计 ${collected.size} 条候选`);
          }
        }
      }),
    );

    console.log(`[subsidy] 单页最多 ${cardCount} 张卡，累计命中 ${collected.size} 条候选`);

    const timestamp = new Date().toISOString();
    const observations = [];
    // 同一版本可能出现多条商品，保留最便宜的一条。
    const byGoods = new Map();
    for (const entry of collected.values()) {
      const variant = entry.variant;
      const goodsId = variantGoodsId(entry.game.id, variant);
      const existing = byGoods.get(goodsId);
      if (existing && (existing.finalPrice ?? Infinity) <= entry.finalPrice) continue;
      byGoods.set(goodsId, {
        goodsId,
        gameId: entry.game.id,
        title: entry.text.slice(0, 200),
        url: pddSearchUrl(entry.text.slice(0, 40)),
        listPrice: entry.listPrice,
        finalPrice: entry.finalPrice,
        subsidy: true,
        verifiedSubsidy: true,
        source: 'activity',
        region: variant.region,
        edition: variant.edition,
        cardType: variant.cardType,
        observedAt: timestamp,
      });
    }
    for (const observation of byGoods.values()) {
      observations.push(observation);
      if (observations.length >= maxObservations) break;
    }

    console.log(`[subsidy] 待入库 ${observations.length} 条（去重后）`);
    if (dryRun) {
      console.log(JSON.stringify(observations.slice(0, 3), null, 1));
      return;
    }
    if (observations.length === 0) return;

    const headers = { 'content-type': 'application/json' };
    if (process.env.INGEST_TOKEN) headers.authorization = `Bearer ${process.env.INGEST_TOKEN}`;
    for (let offset = 0; offset < observations.length; offset += 100) {
      const response = await fetch(INGEST_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify({ observations: observations.slice(offset, offset + 100) }),
        signal: AbortSignal.timeout(30_000),
      });
      const text = await response.text();
      console.log(`[subsidy] ingest ${response.status}: ${text.slice(0, 220)}`);
      if (!response.ok) throw new Error(`ingest failed: HTTP ${response.status} ${text.slice(0, 200)}`);
    }
  } finally {
    await session._closeBrowser().catch(() => {});
  }
}

main().catch((error) => {
  console.error('[subsidy] fatal:', error?.message ?? error);
  process.exitCode = 1;
});
