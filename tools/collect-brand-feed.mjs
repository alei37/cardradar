#!/usr/bin/env node
/**
 * Collect Switch / Switch 2 cartridge offers from Pinduoduo's official 百亿补贴 activity feed.
 *
 * Detects region (港版/日版/美版/欧版/国行), edition (标准版/含DLC完整版/典藏版),
 * and cardType (ns1 / ns2_full / ns2_hybrid / key_card) without dropping Game-Key Cards.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const CATALOG_PATH = path.join(ROOT, 'data', 'catalog.json');
const OUTPUT_PATH = path.join(ROOT, 'data', 'pdd-activity-observations.json');
// Switch / Switch 2 cartridges seen on the feed that do not match the current
// catalog yet. Reviewed manually before they are added to data/catalog.json.
const UNMATCHED_PATH = path.join(ROOT, 'data', 'unmatched-candidates.json');
const UNMATCHED_LIMIT = 500;
const BRAND_URL =
  'https://mobile.yangkeduo.com/brand_activity_subsidy.html?_pdd_fs=1&_pdd_tc=ffffff&_pdd_sbs=1&access_from=home';
const ASSISTANT_DIR = process.env.PDD_ASSISTANT_PATH
  ? path.resolve(process.env.PDD_ASSISTANT_PATH)
  : path.resolve(ROOT, '..', 'dsh-pdd-web-assistant');
const ASSISTANT_ENTRY = path.join(ASSISTANT_DIR, 'lib', 'browser.js');

// Note: '钥匙卡' is intentionally NOT excluded here; Game-Key Cards are tagged with cardType='key_card'.
// Pure digital download codes / loose carts / second-hand items remain excluded.
const ACCESSORY_WORDS = [
  '手柄', 'joy-con', 'joycon', '收纳', '保护', '保护套', '卡盒', '卡套', '配件', 'sd卡', 'sd 卡',
  '内存卡', 'amiibo', '摆件', '毛绒', '手办', '玩偶', '挂件', '贴膜', '充电', '底座', '支架',
  '读卡器', '转接头', '摇杆', '模型', '周边', '背包', '帆布包', '衣服', 't恤', 'cos', '贴纸',
  '海报', '画集', '攻略', '二手', '2手', '数字版', '下载码', '兑换码', '账号', '租赁', '模拟器',
  'pc', 'steam', 'xbox', 'ps4', 'ps5', '扩容', '存储', '裸卡', '无盒', '散卡',
];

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
    .replace(/塞尔达传说\s*荒野之息/g, '塞尔达传说旷野之息')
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
  const matches = [...text.matchAll(/[¥￥]\s*([0-9]+(?:\.[0-9]+)?)/g)]
    .map((match) => Number.parseFloat(match[1]))
    .filter((value) => Number.isFinite(value));
  if (matches.length === 0) return { finalPrice: null, listPrice: null };
  const finalPrice = matches[0];
  const listMatch = text.match(/优惠前\s*[¥￥]\s*([0-9]+(?:\.[0-9]+)?)/);
  const listPrice = listMatch ? Number.parseFloat(listMatch[1]) : null;
  return { finalPrice, listPrice };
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
    const aliases = [
      game.titleZh,
      game.titleOriginal,
      ...(game.aliases ?? []),
      ...(PDD_ALIASES[game.slug] ?? []),
    ]
      .map(normalize)
      .filter((needle) => needle.length >= 3);
    return { game, needles: Array.from(new Set(aliases)) };
  });
}

function matchGame(matchers, text) {
  const canonical = normalize(text);
  let best = null;
  for (const entry of matchers) {
    for (const needle of entry.needles) {
      if (canonical.includes(needle)) {
        if (!best || needle.length > best.length) best = { game: entry.game, length: needle.length };
      }
    }
  }
  return best?.game ?? null;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const scrollArg = process.argv.find((arg) => arg.startsWith('--scrolls='));
  const scrollPasses = Math.min(80, Math.max(1, Number(scrollArg?.split('=')[1]) || 12));
  const onlyGame = process.argv.find((value) => value.startsWith('--game='))?.split('=')[1] || null;
  const catalog = JSON.parse(await fs.readFile(CATALOG_PATH, 'utf8'));
  const matchers = buildMatchers(catalog.games ?? []);
  const { PddWebSession } = await import(pathToFileURL(ASSISTANT_ENTRY).href);
  const session = new PddWebSession();
  const candidates = new Map();
  const unmatched = new Map();

  try {
    await session._launch(true);
    const page = await session._newPage();
    await page.goto(BRAND_URL, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await delay(5000);

    const extract = async () => {
      const cards = await page.evaluate(() => {
        return [...document.querySelectorAll('.goods-wrapper')]
          .map((card) => ({
            text: card.innerText || '',
            rect: (() => {
              const r = card.getBoundingClientRect();
              return { x: r.x + r.width / 2, y: r.y + r.height / 2, width: r.width, height: r.height };
            })(),
          }))
          .filter((card) => card.text.trim().length > 10 && card.rect.width > 50 && card.rect.height > 50);
      });
      for (const card of cards) {
        const rawText = card.text.trim();
        const text = rawText.replace(/\s+/g, ' ').trim();
        if (/安全验证|拼多多安全验证/.test(text)) throw new Error('PDD 要求安全验证，已停止采集');
        if (isAccessory(text)) continue;
        const game = matchGame(matchers, text);
        if (!game) {
          if (/switch|ns2|ns\s*2|任天堂|卡带|游戏卡/i.test(text)) {
            const lines = rawText
              .split(/\n+/)
              .map((line) => line.trim())
              .filter(Boolean);
            const titleLine =
              lines.find((line) => /switch|ns2|ns\s*2|任天堂|卡带|游戏卡/i.test(line) && line.length > 6) ||
              lines[0] ||
              '';
            const normalized = normalize(titleLine).slice(0, 80);
            if (normalized) {
              const variant = parseVariant(text);
              const existing = unmatched.get(normalized);
              const { finalPrice } = cleanPrice(text);
              if (existing) {
                existing.count += 1;
                existing.lastSeenAt = new Date().toISOString();
                if (finalPrice != null) {
                  existing.priceMin = existing.priceMin == null ? finalPrice : Math.min(existing.priceMin, finalPrice);
                  existing.priceMax = existing.priceMax == null ? finalPrice : Math.max(existing.priceMax, finalPrice);
                }
              } else {
                unmatched.set(normalized, {
                  title: titleLine.slice(0, 200),
                  normalizedTitle: normalized,
                  count: 1,
                  firstSeenAt: new Date().toISOString(),
                  lastSeenAt: new Date().toISOString(),
                  region: variant.region ?? null,
                  cardType: variant.cardType,
                  priceMin: finalPrice ?? null,
                  priceMax: finalPrice ?? null,
                });
              }
            }
          }
          continue;
        }
        if (onlyGame && game.slug !== onlyGame) continue;
        const { finalPrice, listPrice } = cleanPrice(text);
        if (finalPrice == null || finalPrice < 20 || finalPrice > 2000) continue;
        const lines = rawText
          .split(/\n+/)
          .map((line) => line.trim())
          .filter(Boolean);
        const titleLine =
          lines.find((line) => normalize(line).includes(normalize(game.titleZh))) ||
          lines.find((line) => /switch|ns2|任天堂/i.test(line) && line.length > 8) ||
          lines[0] ||
          '';
        const variant = parseVariant(text, game.platform);
        const key = `${game.slug}|${variant.region ?? ''}|${variant.cardType}|${finalPrice}|${normalize(titleLine)}`;
        if (!candidates.has(key)) {
          candidates.set(key, {
            game,
            text,
            title: titleLine.slice(0, 300),
            finalPrice,
            listPrice,
            variant,
            priceKey: `¥${finalPrice}`,
          });
        }
      }
    };

    await extract();
    for (let index = 0; index < scrollPasses; index += 1) {
      await page.evaluate(() => window.scrollBy(0, 900));
      await delay(1300);
      await extract();
    }
    console.log(`[brand] matched ${candidates.size} candidate offer(s)`);

    const observations = [];
    let processed = 0;
    for (const [, candidate] of candidates) {
      processed += 1;
      console.log(
        `[brand] (${processed}/${candidates.size}) ${candidate.game.titleZh} [${candidate.variant.region ?? '未知'}/${candidate.variant.cardType}] ¥${candidate.finalPrice}`,
      );
      await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
      await delay(900);
      const findPoint = () =>
        page.evaluate(
          ({ title, priceKey }) => {
            const isVisible = (el) => {
              const r = el.getBoundingClientRect();
              return r.width > 30 && r.height > 20;
            };
            const cards = [...document.querySelectorAll('.goods-wrapper')];
            const card = cards.find((entry) => {
              if (!isVisible(entry)) return false;
              const text = entry.innerText || '';
              return (
                text.includes(title.slice(0, 30)) &&
                (text.includes(priceKey) || text.replace(/\s+/g, '').includes(priceKey))
              );
            });
            if (!card) return null;
            const target =
              [...card.querySelectorAll('span,div')].find((el) => {
                if (el.children.length > 0 || !isVisible(el)) return false;
                const text = (el.textContent || '').trim();
                return text.length > 8 && (text.includes(title.slice(0, 18)) || text.includes('Switch') || text.includes('任天堂'));
              }) || card;
            target.scrollIntoView({ block: 'center' });
            const r = target.getBoundingClientRect();
            if (r.width < 20 || r.height < 16) return null;
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
          },
          { title: candidate.title, priceKey: candidate.priceKey },
        );
      let point = null;
      for (let scrollAttempt = 0; scrollAttempt < 14; scrollAttempt += 1) {
        point = await findPoint().catch(() => null);
        if (point) break;
        await page.evaluate(() => window.scrollBy(0, 900));
        await delay(1100);
      }
      if (!point) {
        console.warn(`[brand] card not found after scrolling: ${candidate.game.slug}`);
        continue;
      }
      await delay(400);
      point = (await findPoint().catch(() => null)) ?? point;
      try {
        await page.mouse.click(point.x, point.y);
        try {
          await page.waitForFunction(() => location.href.includes('goods_id='), { timeout: 12_000 });
        } catch (navigationError) {
          console.warn(`[brand] after click URL: ${page.url().slice(0, 180)}`);
          throw navigationError;
        }
        const url = new URL(page.url());
        const goodsId = url.searchParams.get('goods_id');
        if (!goodsId) throw new Error('goods_id missing from URL');
        const observation = {
          goodsId,
          gameId: candidate.game.slug,
          title: candidate.title,
          url: `https://mobile.yangkeduo.com/goods.html?goods_id=${goodsId}`,
          listPrice: candidate.listPrice,
          finalPrice: candidate.finalPrice,
          subsidy: true,
          verifiedSubsidy: true,
          couponText: /补贴神价/.test(candidate.text)
            ? '百亿补贴活动页 · 补贴神价'
            : '百亿补贴活动页展示价',
          source: 'activity',
          region: candidate.variant.region,
          edition: candidate.variant.edition,
          cardType: candidate.variant.cardType,
          observedAt: new Date().toISOString(),
        };
        observations.push(observation);
        console.log(`[brand]   goodsId=${goodsId} final=${candidate.finalPrice}`);
      } catch (error) {
        console.warn(`[brand] click failed for ${candidate.game.slug}: ${error instanceof Error ? error.message : error}`);
      } finally {
        await page.goBack({ waitUntil: 'domcontentloaded' }).catch(() => {});
        await delay(1800);
      }
    }

    if (unmatched.size > 0) {
      let previous = [];
      try {
        previous = JSON.parse(await fs.readFile(UNMATCHED_PATH, 'utf8'));
      } catch {
        previous = [];
      }
      const merged = new Map();
      for (const entry of Array.isArray(previous) ? previous : []) {
        if (entry?.normalizedTitle) merged.set(entry.normalizedTitle, { ...entry, count: entry.count ?? 1 });
      }
      for (const [key, entry] of unmatched) {
        const old = merged.get(key);
        if (!old) {
          merged.set(key, entry);
          continue;
        }
        merged.set(key, {
          ...old,
          title: entry.title,
          count: (old.count ?? 1) + entry.count,
          lastSeenAt: entry.lastSeenAt,
          region: old.region ?? entry.region,
          cardType: old.cardType ?? entry.cardType,
          priceMin:
            old.priceMin == null || entry.priceMin == null ? (old.priceMin ?? entry.priceMin) : Math.min(old.priceMin, entry.priceMin),
          priceMax:
            old.priceMax == null || entry.priceMax == null ? (old.priceMax ?? entry.priceMax) : Math.max(old.priceMax, entry.priceMax),
        });
      }
      const list = Array.from(merged.values())
        .sort((a, b) => (b.count ?? 0) - (a.count ?? 0))
        .slice(0, UNMATCHED_LIMIT);
      await fs.writeFile(UNMATCHED_PATH, `${JSON.stringify(list, null, 2)}\n`);
      console.log(`[brand] recorded ${list.length} unmatched candidate(s) to ${UNMATCHED_PATH}`);
    }

    await fs.writeFile(OUTPUT_PATH, `${JSON.stringify(observations, null, 2)}\n`);
    console.log(`[brand] wrote ${observations.length} observation(s) to ${OUTPUT_PATH}`);

    if (dryRun || observations.length === 0) return;
    const ingestUrl =
      process.env.CARD_INGEST_URL ?? 'http://127.0.0.1:8787/api/ingest/observations';
    const headers = { 'content-type': 'application/json' };
    if (process.env.INGEST_TOKEN) headers.authorization = `Bearer ${process.env.INGEST_TOKEN}`;
    const response = await fetch(ingestUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ observations }),
    });
    const text = await response.text();
    console.log(`[brand] ingest ${response.status}: ${text.slice(0, 500)}`);
    if (!response.ok) throw new Error(`ingest failed: HTTP ${response.status}`);
  } finally {
    await session._closeBrowser().catch(() => {});
  }
}

main().catch((error) => {
  console.error('[brand] fatal:', error);
  process.exitCode = 1;
});
