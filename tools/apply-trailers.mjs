#!/usr/bin/env node
/** Apply curated official YouTube trailer picks to the catalog. */
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const catalogPath = path.join(ROOT, 'data', 'catalog.json');
const rawPath = path.join(ROOT, 'data', 'trailers-raw.json');
const catalog = JSON.parse(await fs.readFile(catalogPath, 'utf8'));
const raw = JSON.parse(await fs.readFile(rawPath, 'utf8'));

// Picks that should not use the first scored search hit.
const OVERRIDES = {
  'mario-kart-8-deluxe': 'ZKB9FEXhJ68',
  'bayonetta-3': 'pWSA4p8jprQ',
  'super-mario-odyssey': 'wGQHQc_3ycE',
};

function findVideo(slug, videoId) {
  const entry = raw[slug];
  if (!entry) return null;
  const all = [entry.pick, ...(entry.candidates ?? [])].filter(Boolean);
  return all.find((candidate) => candidate.videoId === videoId) ?? null;
}

const applied = {};
for (const game of catalog.games) {
  const entry = raw[game.slug];
  if (!entry?.pick) { console.warn(`[trailer] no result for ${game.slug}`); continue; }
  const overrideId = OVERRIDES[game.slug];
  const chosen = overrideId ? findVideo(game.slug, overrideId) ?? entry.pick : entry.pick;
  if (overrideId && chosen.videoId !== overrideId) console.warn(`[trailer] override ${overrideId} not found in candidates for ${game.slug}`);
  if (!/nintendo/i.test(chosen.channel)) console.warn(`[trailer] non-Nintendo channel for ${game.slug}: ${chosen.channel}`);
  game.trailerUrl = `https://www.youtube.com/watch?v=${chosen.videoId}`;
  game.trailerTitle = chosen.title;
  game.trailerSource = chosen.channel;
  applied[game.slug] = { videoId: chosen.videoId, title: chosen.title, channel: chosen.channel };
  console.log(`${game.slug}: ${chosen.videoId} | ${chosen.title} | ${chosen.channel}`);
}
await fs.writeFile(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`);
await fs.writeFile(path.join(ROOT, 'data', 'trailers.json'), `${JSON.stringify(applied, null, 2)}\n`);
console.log(`[trailer] applied ${Object.keys(applied).length} trailer(s)`);
