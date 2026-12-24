#!/usr/bin/env node
/**
 * Pull official Nintendo eShop prices (currently US, using catalog nsuIds)
 * from the public eShop price API and ingest them into CardRadar.
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CATALOG_PATH = path.join(ROOT, 'data', 'catalog.json');
const API_BASE = (process.env.CARD_API_URL || '').replace(/\/+$/, '');
const INGEST_URL =
  process.env.CARD_ESHOP_INGEST_URL ||
  `${API_BASE || 'http://127.0.0.1:8787'}/api/ingest/eshop-prices`;
const dryRun = process.argv.includes('--dry-run');
const BATCH_SIZE = 50;

function numberOrNull(value) {
  if (value == null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJson(url, attempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          accept: 'application/json',
          'user-agent': 'CardRadar/1.0 (public price tracker)',
        },
        signal: AbortSignal.timeout(25_000),
      });
      if (response.status === 429 || response.status >= 500) {
        throw new Error(`HTTP ${response.status}`);
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await sleep(1200 * attempt);
    }
  }
  throw lastError;
}

async function main() {
  const catalog = JSON.parse(await fs.readFile(CATALOG_PATH, 'utf8'));
  const games = catalog.games ?? [];
  const usMap = new Map();
  let noNsuid = 0;
  for (const game of games) {
    const nsuid = String(game.nsuId ?? '').trim();
    if (!nsuid) {
      noNsuid += 1;
      continue;
    }
    if (!usMap.has(game.id)) usMap.set(game.id, nsuid);
  }
  const regions = [{ country: 'US', lang: 'en', mapping: usMap }];

  // TitleDB's HK.zh index carries the Hong Kong nsuid for many base games.
  try {
    const hk = JSON.parse(
      await fs.readFile(path.join(ROOT, 'data', '.cache', 'titledb', 'HK.zh.json'), 'utf8'),
    );
    const byTitleId = new Map();
    for (const entry of Object.values(hk)) {
      const id = String(entry?.id ?? '').toUpperCase();
      if (!id || entry?.nsuId == null) continue;
      const list = byTitleId.get(id) ?? [];
      list.push(entry);
      byTitleId.set(id, list);
    }
    const hkMap = new Map();
    for (const game of games) {
      const entries = byTitleId.get(String(game.id).toUpperCase());
      if (!entries?.length) continue;
      const base =
        entries.find((entry) => !/switch\s*2\s*edition|switch2\s*edition|升級|升级|vacation/i.test(entry.name ?? '')) ??
        entries[0];
      if (base?.nsuId != null) hkMap.set(game.id, String(base.nsuId));
    }
    regions.push({ country: 'HK', lang: 'zh', mapping: hkMap });
  } catch (error) {
    console.warn(`[eshop] 读取 HK TitleDB 映射失败，跳过港服：${error.message}`);
  }

  const prices = [];
  for (const region of regions) {
    const byNsuid = new Map();
    for (const game of games) {
      const nsuid = region.mapping.get(game.id);
      if (nsuid && !byNsuid.has(nsuid)) byNsuid.set(nsuid, game);
    }
    const nsuids = [...byNsuid.keys()];
    console.log(
      `[eshop] ${region.country}: ${games.length} 款，${nsuids.length} 个 nsuid 映射${region.country === 'US' ? `，${noNsuid} 款无 nsuid` : ''}`,
    );
    let notFound = 0;
    let missingPrice = 0;
    let regionCount = 0;
    for (let offset = 0; offset < nsuids.length; offset += BATCH_SIZE) {
      const batch = nsuids.slice(offset, offset + BATCH_SIZE);
      const url = `https://api.ec.nintendo.com/v1/price?country=${region.country}&lang=${region.lang}&ids=${batch.join(',')}`;
      let payload;
      try {
        payload = await fetchJson(url);
      } catch (error) {
        console.error(`[eshop] ${region.country} batch ${offset / BATCH_SIZE + 1} 失败：${error.message}`);
        continue;
      }
      for (const entry of payload.prices ?? []) {
        const nsuid = String(entry.title_id ?? '');
        const game = byNsuid.get(nsuid);
        if (!game) continue;
        const status = String(entry.sales_status ?? 'unknown');
        if (status === 'not_found' || !entry.regular_price) {
          if (status === 'not_found') notFound += 1;
          else missingPrice += 1;
          continue;
        }
        const regularPrice = numberOrNull(entry.regular_price.raw_value);
        const discountPrice = numberOrNull(entry.discount_price?.raw_value);
        prices.push({
          gameId: game.id,
          country: region.country,
          nsuid,
          salesStatus: status,
          regularPrice,
          discountPrice,
          currency: entry.regular_price.currency ?? entry.discount_price?.currency ?? null,
          discountStart: entry.discount_price?.start_datetime ?? null,
          discountEnd: entry.discount_price?.end_datetime ?? null,
          observedAt: new Date().toISOString(),
        });
        regionCount += 1;
      }
      console.log(
        `[eshop] ${region.country} batch ${offset / BATCH_SIZE + 1}: 累计 ${regionCount} 条（未售/未找到 ${notFound}）`,
      );
      await sleep(700);
    }
    console.log(
      `[eshop] ${region.country} 可用 ${regionCount} 条，not_found ${notFound}，无价格字段 ${missingPrice}，未返回 ${nsuids.length - regionCount - notFound - missingPrice}`,
    );
  }
  if (dryRun) {
    console.log(JSON.stringify(prices.slice(0, 3), null, 2));
    return;
  }
  if (prices.length === 0) return;

  const token = process.env.INGEST_TOKEN;
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  for (let offset = 0; offset < prices.length; offset += 500) {
    const response = await fetch(INGEST_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({ prices: prices.slice(offset, offset + 500) }),
      signal: AbortSignal.timeout(30_000),
    });
    const text = await response.text();
    console.log(`[eshop] ingest ${response.status}: ${text.slice(0, 300)}`);
    if (!response.ok) throw new Error(`ingest failed: HTTP ${response.status}`);
  }
}

main().catch((error) => {
  console.error('[eshop] fatal:', error);
  process.exitCode = 1;
});
