#!/usr/bin/env node
/**
 * Add resolved new-game candidates to the catalog via the existing expansion
 * pipeline (metadata, Metacritic, media). Use after monitor-new-games.mjs.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const CATALOG_PATH = path.join(ROOT, 'data', 'catalog.json');
const CANDIDATES_PATH = path.join(ROOT, 'data', 'new-game-candidates.json');
const CANDIDATE_LIMIT = 8;
const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    if (!arg.startsWith('--')) return [arg, true];
    const [key, ...rest] = arg.slice(2).split('=');
    return [key, rest.length ? rest.join('=') : true];
  }),
);
const dryRun = Boolean(args['dry-run']);
const limit = Math.max(1, Number(args.limit) || CANDIDATE_LIMIT);
const mediaDir = process.env.CARD_MEDIA_DIR
  ? path.resolve(process.env.CARD_MEDIA_DIR)
  : path.resolve(ROOT, '..', 'cardradar-media');

async function readJson(filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

async function main() {
  const catalog = await readJson(CATALOG_PATH, { games: [] });
  const existing = new Set((catalog.games ?? []).map((game) => String(game.id).toUpperCase()));
  let ids = [];
  if (typeof args['title-ids'] === 'string') {
    ids = args['title-ids']
      .split(',')
      .map((id) => id.trim().toUpperCase())
      .filter(Boolean);
  } else {
    const candidates = await readJson(CANDIDATES_PATH, []);
    ids = (Array.isArray(candidates) ? candidates : [])
      .filter((candidate) => {
        if (!candidate?.titleId) return false;
        if (args['include-titledb']) return true;
        const sources = Array.isArray(candidate.source) ? candidate.source : [candidate.source];
        return sources.some((source) => typeof source === 'string' && source.startsWith('pdd'));
      })
      .sort((a, b) => {
        if (Boolean(b.preorder) !== Boolean(a.preorder)) return Number(Boolean(b.preorder)) - Number(Boolean(a.preorder));
        return String(b.releaseDate ?? '').localeCompare(String(a.releaseDate ?? ''));
      })
      .map((candidate) => String(candidate.titleId).toUpperCase());
  }
  ids = [...new Set(ids)].filter((id) => !existing.has(id)).slice(0, limit);
  if (ids.length === 0) {
    console.log('[add-games] 没有可添加的新游戏（候选里没有未收录的 titleId）');
    return;
  }
  console.log(`[add-games] 准备添加 ${ids.length} 个 titleId：${ids.join(', ')}`);
  const tsx = path.join(ROOT, 'packages', 'catalog', 'node_modules', '.bin', 'tsx');
  const script = path.join(ROOT, 'packages', 'catalog', 'src', 'expand-catalog.ts');
  const expandArgs = [
    script,
    `--title-ids=${ids.join(',')}`,
    '--platform=all',
    `--limit=${ids.length}`,
    `--media-dir=${mediaDir}`,
    '--concurrency=2',
  ];
  if (dryRun) expandArgs.push('--dry-run');
  const result = spawnSync(tsx, expandArgs, {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, CARD_MEDIA_DIR: mediaDir },
  });
  if (result.status !== 0) throw new Error(`expand-catalog exited with ${result.status}`);
  if (!dryRun) console.log('[add-games] 目录已更新；请构建并部署 catalog.json 与新增媒体。');
}

main().catch((error) => {
  console.error('[add-games] fatal:', error);
  process.exitCode = 1;
});
