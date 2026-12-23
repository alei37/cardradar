#!/usr/bin/env node
/** Find official Nintendo trailers on YouTube for the catalog. */
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const catalog = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'catalog.json'), 'utf8'));
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36';
const BAD = /movie|concept|fan|reaction|review|commercial|commercials|lego|snorlax|cubone|doom slayer|mii costume|expansion pass|dlc|update|patch|history of|prescription|remix|silksong|cutscene|all bosses|speedrun/i;

function parseResults(html) {
  const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
  if (!match) return [];
  const data = JSON.parse(match[1]);
  const results = [];
  const walk = (node) => {
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (!node || typeof node !== 'object') return;
    if (node.videoRenderer) {
      const v = node.videoRenderer;
      const title = (v.title?.runs ?? []).map((r) => r.text ?? '').join('');
      const channel = (v.ownerText?.runs ?? []).map((r) => r.text ?? '').join('');
      const length = v.lengthText?.simpleText ?? '';
      const published = v.publishedTimeText?.simpleText ?? '';
      results.push({ videoId: v.videoId, title, channel, length, published });
    }
    Object.values(node).forEach(walk);
  };
  walk(data);
  return results;
}

const out = {};
for (const game of catalog.games) {
  const query = `${game.titleOriginal} official trailer Nintendo`;
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=en&gl=US`;
  let results = [];
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { 'user-agent': UA, cookie: 'CONSENT=YES+cb; SOCS=CAI' }, signal: AbortSignal.timeout(30_000) });
      results = parseResults(await response.text());
      if (results.length > 0) break;
    } catch (error) {
      console.warn(`[search] ${game.slug} attempt ${attempt + 1} failed: ${error.message}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 5000));
  }
  if (results.length === 0) { console.log(`\n== ${game.slug} NO RESULTS`); continue; }
  const official = results.filter((result) => /nintendo/i.test(result.channel) && !BAD.test(result.title));
  const scored = official
    .map((result) => {
      let score = 100;
      if (/trailer/i.test(result.title)) score += 40;
      if (/official/i.test(result.title)) score += 10;
      if (/switch 2|nintendo switch 2|switch2/i.test(result.title)) score -= 25;
      if (/launch|reveal|announcement|overview|gameplay/i.test(result.title)) score += 8;
      if (/commercial|tv spot|accolades/i.test(result.title)) score -= 15;
      if (/nintendo direct/i.test(result.title)) score -= 5;
      const words = game.titleOriginal.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 3);
      const titleLower = result.title.toLowerCase();
      if (words.some((word) => titleLower.includes(word))) score += 10;
      return { ...result, score };
    })
    .sort((a, b) => b.score - a.score);
  const pick = scored[0] ?? null;
  out[game.slug] = { game: game.titleOriginal, pick, candidates: scored.slice(0, 4) };
  console.log(`\n== ${game.slug} :: ${game.titleOriginal}`);
  for (const candidate of scored.slice(0, 4)) {
    console.log(`  ${candidate.videoId} [${candidate.score}] ${candidate.title} — ${candidate.channel} (${candidate.length})`);
  }
  if (!pick) console.log('  NO OFFICIAL RESULT');
  await new Promise((resolve) => setTimeout(resolve, 1800));
}
await fs.writeFile(path.join(ROOT, 'data', 'trailers-raw.json'), JSON.stringify(out, null, 2));
