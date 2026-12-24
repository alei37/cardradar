#!/usr/bin/env node
/**
 * Build a compact { region: { gameId: nsuid } } map from the cached TitleDB
 * region dumps. Keeps eShop sync fast and reproducible without loading ~80 MB
 * JSON on every run. US falls back to the catalog's nsuId when present.
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CACHE_DIR = path.join(ROOT, 'data', '.cache', 'titledb');
const OUT = path.join(ROOT, 'data', 'eshop-nsuids.json');
const REGIONS = [
  ['US', 'US.en.json', 'en'],
  ['HK', 'HK.zh.json', 'zh'],
  ['JP', 'JP.ja.json', 'ja'],
  ['GB', 'GB.en.json', 'en'],
];
const SKIP_EDITION = /switch\s*2\s*edition|switch2\s*edition|升級|升级|vacation/i;

function pickBase(entries) {
  if (!entries?.length) return null;
  return entries.find((entry) => !SKIP_EDITION.test(entry.name ?? '')) ?? entries[0];
}

const catalog = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'catalog.json'), 'utf8'));
const games = catalog.games ?? [];
const output = { generatedAt: new Date().toISOString(), regions: {} };

for (const [country, file, lang] of REGIONS) {
  const map = new Map();
  if (country === 'US') {
    for (const game of games) {
      if (game.nsuId != null && game.nsuId !== '') map.set(game.id, String(game.nsuId));
    }
  }
  let entries = [];
  try {
    entries = Object.values(JSON.parse(await fs.readFile(path.join(CACHE_DIR, file), 'utf8')));
  } catch (error) {
    console.warn(`[eshop-map] ${country}: 跳过 TitleDB（${error.message}）`);
  }
  const byTitleId = new Map();
  for (const entry of entries) {
    const id = String(entry?.id ?? '').toUpperCase();
    if (!id || entry?.nsuId == null) continue;
    const list = byTitleId.get(id) ?? [];
    list.push(entry);
    byTitleId.set(id, list);
  }
  for (const game of games) {
    if (map.has(game.id)) continue;
    const base = pickBase(byTitleId.get(String(game.id).toUpperCase()));
    if (base?.nsuId != null) map.set(game.id, String(base.nsuId));
  }
  output.regions[country] = { lang, nsuids: Object.fromEntries(map) };
  console.log(`${country}: ${map.size}/${games.length} mapped`);
}

await fs.writeFile(OUT, `${JSON.stringify(output, null, 2)}\n`);
console.log(`wrote ${path.relative(ROOT, OUT)}`);
