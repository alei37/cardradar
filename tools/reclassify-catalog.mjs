#!/usr/bin/env node
/** 按最新规则重算目录的 party / popularity（会覆盖这两个字段，其余不动）。 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { classifyParty, classifyPopularity } from '../packages/catalog/dist/classify.js';

const catalogPath = path.resolve(import.meta.dirname, '..', 'data', 'catalog.json');
const catalog = JSON.parse(await fs.readFile(catalogPath, 'utf8'));
const counts = {};
let changed = 0;
for (const game of catalog.games) {
  const nextParty = classifyParty(game.publisher, game.developer);
  const nextPopularity = classifyPopularity(game.titleOriginal, game.publisher, game.developer);
  if (game.party !== nextParty || game.popularity !== nextPopularity) changed += 1;
  game.party = nextParty;
  game.popularity = nextPopularity;
  counts[nextPopularity] = (counts[nextPopularity] ?? 0) + 1;
}
await fs.writeFile(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`);
console.log({ changed, counts });
