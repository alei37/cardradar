#!/usr/bin/env node
/**
 * Search Pinduoduo for ordinary-shop cartridge offers and ingest them as
 * unverified / non-subsidy observations. The site prefers verified subsidy
 * prices, and falls back to these clearly-labelled ordinary shop prices.
 *
 * Intended to be run through the PDD browser profile lock, e.g.:
 *   flock -w 120 ~/…/logs/pdd-browser.lock node tools/collect-pdd-search.mjs --limit=30
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const CATALOG_PATH = path.join(ROOT, 'data', 'catalog.json');
const STATE_PATH = path.join(ROOT, 'data', '.cache', 'pdd-search-state.json');
const ASSISTANT_DIR = process.env.PDD_ASSISTANT_PATH
  ? path.resolve(process.env.PDD_ASSISTANT_PATH)
  : path.resolve(ROOT, '..', 'dsh-pdd-web-assistant');
const ASSISTANT_ENTRY = path.join(ASSISTANT_DIR, 'lib', 'browser.js');
const VERIFY_WINDOW_SCRIPT = path.join(ROOT, 'tools', 'pdd-verify-window.mjs');

/**
 * 撞到拼多多“安全验证”时，把用户叫过来：弹出桌面通知，并在主屏打开验证窗口。
 * 验证必须由人点一次，这里不做任何自动破解。
 */
function openVerificationWindow(reason) {
  const env = {
    ...process.env,
    DISPLAY: process.env.DISPLAY || ':0',
  };
  const passThrough = ['DISPLAY', 'XDG_RUNTIME_DIR', 'DBUS_SESSION_BUS_ADDRESS', 'PDD_WEB_DATA_DIR', 'PDD_WEB_CHROME', 'PDD_ASSISTANT_PATH'];
  const envArgs = passThrough
    .filter((key) => env[key])
    .map((key) => `${key}=${env[key]}`);
  // systemd-run 让窗口脱离采集用的 oneshot 单元，否则服务结束时窗口会被一起杀掉。
  const unit = `cardradar-pdd-verify-${Date.now().toString().slice(-6)}`;
  const child = spawn(
    'systemd-run',
    ['--user', '--collect', `--unit=${unit}`, '/usr/bin/env', ...envArgs, process.execPath, VERIFY_WINDOW_SCRIPT],
    { detached: true, stdio: 'ignore', env },
  );
  let fellBack = false;
  child.on('error', () => {
    fellBack = true;
    spawn(process.execPath, [VERIFY_WINDOW_SCRIPT], { detached: true, stdio: 'ignore', env }).unref();
  });
  child.unref();
  console.warn(`[pdd-search] 需要人工完成安全验证：${reason}；已尝试在主屏打开验证窗口`);
  if (fellBack) console.warn('[pdd-search] systemd-run 不可用，已用普通子进程兜底（窗口可能随本服务结束而关闭）');
}
const API_BASE = (process.env.CARD_API_URL || '').replace(/\/+$/, '');
const INGEST_URL =
  process.env.CARD_INGEST_URL ||
  `${API_BASE || 'http://127.0.0.1:8787'}/api/ingest/observations`;

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    if (!arg.startsWith('--')) return [arg, true];
    const [key, ...rest] = arg.slice(2).split('=');
    return [key, rest.length ? rest.join('=') : true];
  }),
);
const dryRun = Boolean(args['dry-run']);
const limit = Math.max(1, Number(args.limit) || 30);
const onlyGame = typeof args.game === 'string' ? args.game : null;
const force = Boolean(args.force);
const cooldownHours = Math.max(1, Number(args['cooldown-hours']) || 20);
const minPrice = Math.max(0, Number(args['min-price']) || 40);

const CARD_TYPES = ['ns1', 'ns2_full', 'ns2_hybrid', 'key_card'];
const ACCESSORY_WORDS =
  /二手|2手|裸卡|无盒|散卡|租赁|租号|账号|数字版|数字下载|下载版|下载码|电子版|激活码|兑换码|模拟器|pc版|steam|xbox|ps4|ps5|手柄|joy-?con|收纳|保护|保护套|卡盒|卡套|配件|amiibo|摆件|毛绒|手办|玩偶|挂件|贴膜|充电|底座|支架|读卡器|转接头|摇杆|周边|背包|衣服|t恤|贴纸|海报|画集|攻略|扩容|存储卡|sd卡|内存卡|游戏机|主机|oled|lite|无游戏卡|铁盒|铁壳|空盒|仅盒|空盒装|盒中无卡|盒内无卡|fantasybox/i;
const PAIR_GAME_PATTERNS = [
  /朱紫|朱[/／、和与]紫|紫[/／、和与]朱/,
  /晶灿钻石.*明亮珍珠|明亮珍珠.*晶灿钻石|珍珠钻石复刻|钻石珍珠复刻/,
  /皮卡丘.*伊布|伊布.*皮卡丘/,
];
const NOISE_WORDS =
  /任天堂|nintendo|switch\s*2|switch2|switch\s*1|switch1|ns\s*2|ns2|switch|ns|游戏卡带|游戏软件|游戏|卡带|软件|现货|国内|直邮|香港|港版|港行|港中|日版|日文版|美版|英文版|欧版|欧洲版|亚洲版|国行|中文版|中文|英文|繁体|简体|全新|正品|包邮|顺丰|官方|百亿补贴|国家补贴|补贴|专用|适用|全球购|海外版|支持中文|正版|好价|秒杀|保税|发货|速发|日文|美区|日区|港区|精灵|精靈|口袋妖怪|宠物小精灵|新作/gi;
const VARIANT_WORDS = /豪华版|完整版|典藏版|限定版|同捆|套装|合集|季票|dlc|扩展包|扩展|重制版|重置版|黄金版|特别版/i;

function canonicalText(value) {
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
    .replace(/遊戲/g, '游戏')
    .replace(/卡帶/g, '卡带')
    .replace(/現貨/g, '现货')
    .replace(/直郵/g, '直邮')
    .replace(/超級/g, '超级')
    .replace(/豪華/g, '豪华');
}

function normalize(value) {
  return canonicalText(value).replace(/[^\p{L}\p{N}]+/gu, '');
}

function stripNoise(value) {
  return canonicalText(value)
    .replace(NOISE_WORDS, ' ')
    .replace(/[（(【\[][^）)】\]]*[）)】\]]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function keysFor(game) {
  const raw = [game.titleZh, ...(game.aliases ?? []), game.titleOriginal, game.id, game.titleId]
    .filter((value) => typeof value === 'string' && value.trim())
    .map((value) => value.trim())
    .filter((value) => !/^[0-9a-f]{16}$/i.test(value));
  const variants = new Set(raw);
  for (const value of raw) {
    let stripped = value;
    for (let round = 0; round < 2; round += 1) {
      const next = stripped
        .replace(/^(集合啦|集合拉|新超级|超级|新)[！!：:\s]*/i, '')
        .trim();
      if (next === stripped || next.length < 2) break;
      variants.add(next);
      stripped = next;
    }
  }
  const keys = [];
  for (const value of variants) {
    for (const variant of [normalize(value), stripNoise(value)]) {
      if (!variant || variant.length < 2) continue;
      if (/^(英文版|英日版|中文版|英文|中文)$/.test(variant)) continue;
      if (!keys.includes(variant)) keys.push(variant);
    }
  }
  return keys.sort((a, b) => b.length - a.length);
}

function matchesTitle(title, keys) {
  const normalized = normalize(title);
  const stripped = stripNoise(title);
  for (const key of keys) {
    if (stripped === key) return true;
    if (key.length >= 7 && stripped.includes(key)) {
      const extra = stripped.replace(key, '');
      if (!/\d/.test(extra) || /\d/.test(key)) return true;
    }
    if (/[a-z]/.test(key) && key.length >= 8 && normalized.includes(key)) return true;
  }
  return false;
}

function parseRegion(title) {
  const text = String(title ?? '').replace(/香港(?:直邮|发货|仓|代购|包邮)/g, ' ');
  if (/港版|港行|港中|香港版/.test(text)) return '港版';
  if (/日版|日文|日本版|日区/.test(text)) return '日版';
  if (/美版|美国版|美区/.test(text)) return '美版';
  if (/欧版|欧洲版/.test(text)) return '欧版';
  if (/国行|中国大陆/.test(text)) return '国行';
  if (/亚洲版|亚版/.test(text)) return '亚洲版';
  return undefined;
}

function parseCardType(title, game) {
  const text = String(title ?? '');
  let cardType = 'ns1';
  if (/钥匙卡|key\s*card|keycard|lp-h/i.test(text)) cardType = 'key_card';
  else if (/双兼容|switch\s*2\s*edition|switch2\s*edition|ns2\s*edition|增强版|升级版|强化版/i.test(text)) {
    cardType = 'ns2_hybrid';
  } else if (/switch\s*2|switch2|ns\s*2|ns2|2专用/i.test(text)) cardType = 'ns2_full';

  const allowed = game.cardTypes?.length
    ? game.cardTypes
    : [game.cardType ?? (game.platform === 'switch2' ? 'ns2_full' : 'ns1')];
  if (game.platform === 'switch2' && cardType === 'ns1') {
    cardType = game.cardType ?? 'ns2_full';
  }
  if (!allowed.includes(cardType)) return null;
  if (cardType === 'key_card' && game.cardTypes?.length && !allowed.includes('key_card')) return null;
  return cardType;
}

function isSuspiciousVariantTitle(title, game) {
  if (!VARIANT_WORDS.test(title)) return false;
  return !VARIANT_WORDS.test(`${game.titleZh} ${game.titleOriginal ?? ''}`);
}

function isPairTitle(title, game) {
  const own = `${game.titleZh} ${game.titleOriginal ?? ''}`;
  return PAIR_GAME_PATTERNS.some((pattern) => pattern.test(title) && !pattern.test(own));
}

async function readJson(filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

async function writeJsonAtomic(filePath, value) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.tmp`;
  await fs.writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`);
  await fs.rename(tmp, filePath);
}

async function fetchCurrentGames() {
  if (!API_BASE) return new Map();
  try {
    const response = await fetch(`${API_BASE}/api/games?compact=1`, {
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    return new Map((payload.games ?? []).map((game) => [game.slug, game]));
  } catch (error) {
    console.warn(`[pdd-search] 读取线上价格失败，按本地目录继续：${error.message}`);
    return new Map();
  }
}

function expectedTypes(game) {
  return game.cardTypes?.length
    ? [...new Set(game.cardTypes)]
    : [game.cardType ?? (game.platform === 'switch2' ? 'ns2_full' : 'ns1')];
}

function missingTypes(game, liveGame) {
  if (!liveGame) return expectedTypes(game);
  return expectedTypes(game).filter((type) => {
    const price = liveGame.variantPrices?.[type]?.finalPrice ?? liveGame.price?.finalPrice;
    return price == null;
  });
}

function priority(game) {
  const pop = game.popularity === 'hot' ? 0 : game.popularity === 'normal' ? 1 : 2;
  const party = game.party === 'first_party' ? 0 : 1;
  return [game.featured ? 0 : 1, pop, party];
}

function compareGames(a, b) {
  const pa = priority(a.game);
  const pb = priority(b.game);
  for (let index = 0; index < pa.length; index += 1) {
    if (pa[index] !== pb[index]) return pa[index] - pb[index];
  }
  return (b.game.releaseDate ?? '').localeCompare(a.game.releaseDate ?? '');
}

function queryFor(game) {
  const title = String(game.titleZh || game.titleOriginal || game.id)
    .replace(/[（(].*?[）)]/g, ' ')
    .replace(/^集合啦[！!：:\s]*/i, '')
    .replace(/[！!：:·]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const hasSwitchWord = /switch|\bns\d?\b/i.test(title);
  const suffix =
    game.platform === 'switch2'
      ? hasSwitchWord
        ? '卡带'
        : 'Switch2 卡带'
      : hasSwitchWord
        ? '卡带'
        : 'Switch 卡带';
  return `${title} ${suffix}`;
}

async function main() {
  const catalog = await readJson(CATALOG_PATH, { games: [] });
  const games = catalog.games ?? [];
  const live = await fetchCurrentGames();
  const state = await readJson(STATE_PATH, {});
  const now = Date.now();
  const cooldownMs = cooldownHours * 60 * 60 * 1000;
  const emptyRetireMs = 7 * 24 * 60 * 60 * 1000;
  const freshSkipMs = Math.max(1, Number(args['fresh-hours']) || 6) * 60 * 60 * 1000;
  const candidates = [];
  let retired = 0;
  let freshSkipped = 0;
  for (const game of games) {
    if (onlyGame && game.slug !== onlyGame) continue;
    if (game.tracked === false) continue;
    const liveGame = live.get(game.slug);
    const missing = missingTypes(game, liveGame);
    const bucket = !liveGame || !liveGame.price?.finalPrice ? 0 : missing.length > 0 ? 1 : 2;
    const lastAttempt = Date.parse(state[game.slug]?.lastAttemptAt ?? '');
    if (!onlyGame && !force && Number.isFinite(lastAttempt) && now - lastAttempt < cooldownMs) continue;
    // 活动页每 20 分钟就会把在架商品刷一遍，价格比搜索更新鲜。这里只补活动页覆盖不到的
    // 游戏：6 小时内刚拿到过报价的直接跳过，把有限的搜索配额留给真正过期的条目。
    const observedAt = Date.parse(liveGame?.price?.observedAt ?? '');
    const isFresh = Number.isFinite(observedAt) && now - observedAt < freshSkipMs;
    if (!onlyGame && !force && isFresh) {
      freshSkipped += 1;
      continue;
    }
    // 连续 N 轮搜索都匹配不到报价（限流已单独排除），说明这类长尾在普通店铺搜索里确实没有货，
    // 降到慢车道：一周再碰一次，把有限的配额让给真正有货的游戏。
    const emptyRuns = Number(state[game.slug]?.emptyRuns ?? 0);
    if (!onlyGame && !force && emptyRuns >= 3 && Number.isFinite(lastAttempt) && now - lastAttempt < emptyRetireMs) {
      retired += 1;
      continue;
    }
    candidates.push({ game, missing, bucket, emptyRuns, observedAt: Number.isFinite(observedAt) ? observedAt : 0 });
  }
  candidates.sort(
    (a, b) => a.bucket - b.bucket || a.observedAt - b.observedAt || a.emptyRuns - b.emptyRuns || compareGames(a, b),
  );
  const targets = candidates.slice(0, limit);
  if (retired > 0) console.log(`[pdd-search] 慢车道跳过 ${retired} 款（连续 3 轮无匹配，7 天内不再查询）`);
  if (freshSkipped > 0) console.log(`[pdd-search] 跳过 ${freshSkipped} 款刚更新过的游戏（活动页已覆盖）`);
  if (targets.length === 0) {
    console.log('[pdd-search] 没有需要查询的游戏');
    return;
  }
  console.log(
    `[pdd-search] 本轮查询 ${targets.length} 款（候选 ${candidates.length}，库存价游戏 ${live.size}，已采集形态见线上）`,
  );

  const { PddWebSession } = await import(pathToFileURL(ASSISTANT_ENTRY).href);
  const session = new PddWebSession();
  const requests = targets.map(({ game }) => ({
    query: queryFor(game),
    subsidy: false,
    sort: 'sales',
  }));
  let results = [];
  try {
    results = await session.searchBatch(requests, { headless: true });
  } finally {
    await session._closeBrowser().catch(() => {});
  }

  const verifyHit = results.find(
    (result) => typeof result?.error === 'string' && result.error.includes('安全验证'),
  );
  if (verifyHit) {
    // 验证一旦出现，同一批次后面全是同一道墙，直接收工，别把配额耗在家门口。
    openVerificationWindow(`首个命中查询：${verifyHit.query}`);
  }

  const observations = [];
  const seen = new Set();
  const attempted = new Map();
  for (let index = 0; index < targets.length; index += 1) {
    const { game } = targets[index];
    const result = results[index];
    if (!result || result.error) {
      console.warn(`[pdd-search] ${game.slug} 搜索失败：${result?.error ?? 'no result'}`);
      continue;
    }
    attempted.set(game.slug, true);
    const keys = keysFor(game);
    const byType = new Map();
    for (const item of result.items ?? []) {
      if (!item?.goodsId || !item.title || !Number.isFinite(Number(item.price))) continue;
      const price = Number(item.price);
      if (price < minPrice) continue;
      if (ACCESSORY_WORDS.test(item.title)) continue;
      if (isSuspiciousVariantTitle(item.title, game)) continue;
      if (isPairTitle(item.title, game)) continue;
      if (!matchesTitle(item.title, keys)) continue;
      const cardType = parseCardType(item.title, game);
      if (!cardType) continue;
      const current = byType.get(cardType);
      if (!current || price < current.price) {
        byType.set(cardType, {
          ...item,
          price,
          cardType,
          region: parseRegion(item.title),
        });
      }
    }
    for (const [cardType, item] of byType) {
      const key = `${game.id}|${cardType}|${item.goodsId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const listPrice =
        Number.isFinite(Number(item.originalPrice)) && Number(item.originalPrice) > item.price
          ? Number(item.originalPrice)
          : null;
      observations.push({
        goodsId: String(item.goodsId),
        gameId: game.id,
        title: String(item.title).slice(0, 500),
        url: typeof item.url === 'string' ? item.url : undefined,
        listPrice,
        finalPrice: item.price,
        subsidy: false,
        verifiedSubsidy: false,
        source: 'search',
        region: item.region,
        cardType,
        observedAt: new Date().toISOString(),
      });
    }
    console.log(
      `[pdd-search] ${game.slug} → ${byType.size} 个形态${byType.size ? `：${[...byType.keys()].join(',')}` : ''}`,
    );
  }

  if (dryRun) {
    console.log(`[pdd-search] dry-run，暂不写入；匹配到 ${observations.length} 条观察`);
    console.log(JSON.stringify(observations.slice(0, 4), null, 2));
    return;
  }

  if (observations.length > 0) {
    const token = process.env.INGEST_TOKEN;
    const headers = { 'content-type': 'application/json' };
    if (token) headers.authorization = `Bearer ${token}`;
    for (let offset = 0; offset < observations.length; offset += 500) {
      const chunk = observations.slice(offset, offset + 500);
      const response = await fetch(INGEST_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify({ observations: chunk }),
        signal: AbortSignal.timeout(30_000),
      });
      const text = await response.text();
      console.log(`[pdd-search] ingest ${response.status}: ${text.slice(0, 300)}`);
      if (!response.ok) throw new Error(`ingest failed: HTTP ${response.status}`);
    }
  } else {
    console.log('[pdd-search] 本轮没有匹配到普通店铺报价');
  }

  const timestamp = new Date().toISOString();
  for (const { game } of targets) {
    if (!attempted.has(game.slug)) continue;
    const previous = state[game.slug] ?? {};
    const found = observations.some((item) => item.gameId === game.id);
    state[game.slug] = {
      ...previous,
      lastAttemptAt: timestamp,
      lastFindingAt: found ? timestamp : previous.lastFindingAt,
      emptyRuns: found ? 0 : Number(previous.emptyRuns ?? 0) + 1,
    };
  }
  await writeJsonAtomic(STATE_PATH, state);
  const failedCount = targets.length - attempted.size;
  console.log(
    `[pdd-search] 完成：查询 ${targets.length} 款（失败/跳过 ${failedCount}），` +
      `写入 ${observations.length} 条观察（${new Set(observations.map((item) => item.gameId)).size} 款游戏）`,
  );
}

main().catch((error) => {
  console.error('[pdd-search] fatal:', error);
  process.exitCode = 1;
});
