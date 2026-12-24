#!/usr/bin/env node
/**
 * 应用人工标注的目录元数据修正（data/catalog-overrides.json）：
 * 标题、slug、卡带形态等。可重复执行，不会改动其他字段。
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const catalogPath = path.join(ROOT, 'data', 'catalog.json');
const overridesPath = path.join(ROOT, 'data', 'catalog-overrides.json');
const zhPath = path.join(ROOT, 'data', 'catalog-zh.json');

const catalog = JSON.parse(await fs.readFile(catalogPath, 'utf8'));
const overrides = JSON.parse(await fs.readFile(overridesPath, 'utf8'));
let zh = {};
try {
  zh = JSON.parse(await fs.readFile(zhPath, 'utf8'));
} catch {
  zh = {};
}

let changed = 0;
for (const game of catalog.games) {
  const override = overrides[game.id];
  if (!override) continue;
  const before = JSON.stringify(game);
  for (const field of ['titleZh', 'titleOriginal', 'slug', 'cardType', 'party', 'popularity']) {
    if (override[field] != null) game[field] = override[field];
  }
  if (Array.isArray(override.cardTypes)) {
    const allowed = new Set(['ns1', 'ns2_full', 'ns2_hybrid', 'key_card']);
    const next = Array.from(new Set(override.cardTypes)).filter((value) => allowed.has(value));
    if (next.length > 0 && !next.includes(game.cardType)) next.unshift(game.cardType);
    game.cardTypes = next;
  }
  if (Array.isArray(override.aliases)) {
    game.aliases = Array.from(new Set([...(game.aliases ?? []), ...override.aliases]));
  }
  if (override.titleZh) zh[game.id] = override.titleZh;
  if (before !== JSON.stringify(game)) {
    changed += 1;
    console.log(`${game.id} -> ${game.titleZh} · ${game.slug} · cardTypes=${(game.cardTypes ?? []).join(',')}`);
  }
}
await fs.writeFile(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`);
await fs.writeFile(zhPath, `${JSON.stringify(zh, null, 2)}\n`);
console.log(`[overrides] applied, ${changed} game(s) changed`);
