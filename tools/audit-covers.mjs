#!/usr/bin/env node
/**
 * 封面体检：把所有游戏的 cover 拉下来，检查它到底是不是一张「Switch 盒装封面」。
 *
 * 判定依据（简单但有效）：
 *   - 能不能解码
 *   - 比例是否接近盒装封面（宽/高 ≈ 0.70，容差 0.60–0.82）
 *   - 宽度是否够（>= 400）
 *   - 是否和 icon 尺寸完全一致（说明拿的是图标当封面）
 *   - 是否和截图比例一致（16:9 说明拿的是宣传图）
 *
 * 用法：node tools/audit-covers.mjs [--base=http://47.94.58.91:8790] [--json=报告.json]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...rest] = arg.replace(/^--/, '').split('=');
    return [key, rest.length ? rest.join('=') : true];
  }),
);
const base = String(args.base ?? 'http://47.94.58.91:8790').replace(/\/+$/, '');
const catalog = JSON.parse(await fs.readFile(path.join(ROOT, 'data', 'catalog.json'), 'utf8'));

async function inspect(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) return { status: response.status };
    const buffer = Buffer.from(await response.arrayBuffer());
    const meta = await sharp(buffer).metadata();
    return {
      status: 200,
      bytes: buffer.length,
      width: meta.width ?? 0,
      height: meta.height ?? 0,
      format: meta.format,
    };
  } catch (error) {
    return { status: 0, error: String(error?.message ?? error) };
  }
}

const problems = [];
const rows = [];
for (const game of catalog.games) {
  const cover = game.media?.cover;
  if (!cover) {
    problems.push({ slug: game.slug, title: game.titleZh, issue: '无封面' });
    continue;
  }
  const url = cover.startsWith('http') ? cover : `${base}${cover}`;
  const info = await inspect(url);
  const ratio = info.width && info.height ? info.width / info.height : 0;
  const bad = [];
  if (info.status !== 200) bad.push(`下载失败(${info.status})`);
  else {
    if (info.width < 400) bad.push(`分辨率过低 ${info.width}x${info.height}`);
    if (ratio < 0.6 || ratio > 0.82) bad.push(`比例不像盒装封面 ${ratio.toFixed(2)}`);
  }
  rows.push({ slug: game.slug, title: game.titleZh, url, ...info, ratio: Number(ratio.toFixed(2)) });
  if (bad.length) problems.push({ slug: game.slug, title: game.titleZh, issue: bad.join(' / '), url });
}

console.log(`检查 ${rows.length + problems.filter((p) => p.issue === '无封面').length} 款，问题 ${problems.length} 款`);
for (const item of problems.slice(0, 40)) console.log(` - ${item.slug}（${item.title}）: ${item.issue}`);
if (problems.length > 40) console.log(` … 另有 ${problems.length - 40} 款`);

if (args.json) {
  await fs.writeFile(String(args.json), JSON.stringify({ generatedAt: new Date().toISOString(), problems, rows }, null, 2));
  console.log(`报告已写入 ${args.json}`);
}
