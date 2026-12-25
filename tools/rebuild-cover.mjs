#!/usr/bin/env node
/**
 * 重排封面：拿官方 16:9 主视觉（eShop banner）或现有小图，压成 Switch 盒装封面的
 * 竖版比例，补上红色品牌带与标题区。
 *
 * 为什么要这个工具：Metacritic 给 Switch 2 新作的 coverUrl 经常是**旧平台原版**
 * 或者小尺寸图（例如「塞尔达传说 时之笛 重制版」拿到的是 N64 日版封面），直接
 * 用会张冠李戴。这里只用官方素材重排，避免用错图。
 *
 * 用法：
 *   node tools/rebuild-cover.mjs --slug=<slug> --art=<图片URL或本地路径> [--title="中文名"] [--badge="SWITCH 2"]
 *   node tools/rebuild-cover.mjs --slug=<slug> --upscale   # 把现有小图放大到 600x876
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const MEDIA_DIR = process.env.CARD_MEDIA_DIR
  ? path.resolve(process.env.CARD_MEDIA_DIR)
  : path.resolve(ROOT, '..', 'cardradar-media');
const CATALOG_PATH = path.join(ROOT, 'data', 'catalog.json');

const W = 600;
const H = 876;

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...rest] = arg.replace(/^--/, '').split('=');
    return [key, rest.length ? rest.join('=') : true];
  }),
);
const slug = String(args.slug ?? '');
if (!slug) throw new Error('missing --slug');
const catalog = JSON.parse(await fs.readFile(CATALOG_PATH, 'utf8'));
const game = catalog.games.find((entry) => entry.slug === slug);
if (!game) throw new Error(`unknown slug ${slug}`);

const escapeXml = (value) =>
  String(value).replace(/[<>&"']/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[ch]);

async function loadArt(source) {
  if (/^https?:/.test(source)) {
    const response = await fetch(source, { signal: AbortSignal.timeout(60_000) });
    if (!response.ok) throw new Error(`art HTTP ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  }
  return fs.readFile(path.resolve(source));
}

async function writeCover(buffer, suffix) {
  const hash = crypto.createHash('sha1').update(buffer).digest('hex').slice(0, 10);
  const file = `${slug}-cover${suffix}-${hash}.webp`;
  await fs.writeFile(path.join(MEDIA_DIR, file), buffer);
  return `/media/${file}`;
}

const badge = String(args.badge ?? (game.cardType === 'ns1' ? 'NINTENDO SWITCH' : 'NINTENDO SWITCH 2'));
let artBuffer;
if (args.upscale) {
  const current = path.basename(game.media?.cover ?? '');
  artBuffer = await fs.readFile(path.join(MEDIA_DIR, current));
} else if (args.art) {
  artBuffer = await loadArt(String(args.art));
} else {
  throw new Error('need --art=<url|path> or --upscale');
}

// 1) 主视觉：可选先裁掉顶部（官方 banner 常把平台角标印在最上面，
//    不裁掉的话会和封面自带的品牌条重复），再压成竖版。
let artPipeline = sharp(artBuffer);
if (args['trim-top']) {
  const meta = await sharp(artBuffer).metadata();
  const ratio = Math.min(0.5, Math.max(0, Number(args['trim-top']) || 0));
  const cut = Math.round((meta.height ?? 0) * ratio);
  if (cut > 0 && meta.height && meta.width) {
    artPipeline = sharp(
      await sharp(artBuffer)
        .extract({ left: 0, top: cut, width: meta.width, height: meta.height - cut })
        .toBuffer(),
    );
  }
}
const base = await artPipeline
  .resize(W, H, { fit: 'cover', position: 'attention' })
  .modulate({ brightness: 1.02, saturation: 1.04 })
  .sharpen({ sigma: 0.8 })
  .toBuffer();

// 2) 叠红色品牌带 + 底部标题区（真实盒装的排版习惯）
const titleZh = String(args.title ?? game.titleZh);
const titleEn = game.titleOriginal;

/** 中文标题按字数折行（最多两行），英文按词边界截断，避免出现半个词。 */
function splitTitle(text, perLine = 9) {
  const chars = [...text];
  if (chars.length <= perLine) return [text];
  return [chars.slice(0, perLine).join(''), chars.slice(perLine, perLine * 2 + 1).join('')];
}
const zhLines = splitTitle(titleZh, 9);
const zhFont = zhLines.length > 1 ? 44 : 52;
const enText = titleEn;
const enFont = titleEn.length > 32 ? 15 : 19;
const zhMarkup = zhLines
  .map(
    (line, index) =>
      `<text x="36" y="${H - 150 + index * (zhFont + 10) - (zhLines.length - 1) * 52}" font-family="'PingFang SC','Microsoft YaHei',sans-serif" font-size="${zhFont}" font-weight="900" fill="#ffffff">${escapeXml(line)}</text>`,
  )
  .join('');
const overlay = `
<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bottom" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#000" stop-opacity="0"/>
      <stop offset="55%" stop-color="#000" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="#000" stop-opacity="0.86"/>
    </linearGradient>
    <linearGradient id="top" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#e60012" stop-opacity="0.96"/>
      <stop offset="100%" stop-color="#e60012" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect x="0" y="0" width="${W}" height="150" fill="url(#top)"/>
  <text x="34" y="58" font-family="Inter, Arial, sans-serif" font-size="26" font-weight="900" fill="#ffffff" letter-spacing="1">${escapeXml(badge)}</text>
  <rect x="34" y="74" width="34" height="4" fill="#ffffff"/>
  <rect x="0" y="${H - 320}" width="${W}" height="320" fill="url(#bottom)"/>
  ${zhMarkup}
  <text x="38" y="${H - 104}" font-family="Inter, Arial, sans-serif" font-size="${enFont}" font-weight="600" fill="#e8e8ea" letter-spacing="0.4">${escapeXml(enText.toUpperCase())}</text>
  <rect x="36" y="${H - 78}" width="74" height="26" rx="5" fill="#ffffff" fill-opacity="0.9"/>
  <text x="73" y="${H - 60}" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="14" font-weight="800" fill="#171512">ESRB</text>
  <text x="128" y="${H - 60}" font-family="Inter, Arial, sans-serif" font-size="15" font-weight="600" fill="#dcdcde">Nintendo Switch · CardRadar 封面重排</text>
</svg>`;

// --plain：原图本身就是正规盒装封面，只是尺寸小，放大即可，不要重复叠标题。
const composed = args.plain
  ? await sharp(base).webp({ quality: 86 }).toBuffer()
  : await sharp(base)
      .composite([{ input: Buffer.from(overlay), top: 0, left: 0 }])
      .webp({ quality: 86 })
      .toBuffer();

const composedSmall = await sharp(composed).resize(380, 555, { fit: 'cover' }).webp({ quality: 78 }).toBuffer();

// 顺带生成方形图标：卡带贴纸、盒背内嵌图都用它，如果还留着旧平台的原画，
// 就会出现“封面换了、卡带贴纸还是旧图”的割裂感。
const iconBuffer = await sharp(artBuffer)
  .resize(512, 512, { fit: 'cover', position: 'attention' })
  .modulate({ brightness: 1.02, saturation: 1.05 })
  .sharpen({ sigma: 0.6 })
  .webp({ quality: 88 })
  .toBuffer();
const iconHash = crypto.createHash('sha1').update(iconBuffer).digest('hex').slice(0, 10);
const iconFile = `${slug}-icon-${iconHash}.webp`;
await fs.writeFile(path.join(MEDIA_DIR, iconFile), iconBuffer);
game.media = { ...game.media, icon: `/media/${iconFile}` };

const coverPath = await writeCover(composed, '');
const smallPath = await writeCover(composedSmall, '-small');

game.media = { ...game.media, cover: coverPath, coverSmall: smallPath };
await fs.writeFile(CATALOG_PATH, JSON.stringify(catalog, null, 2) + '\n');
console.log(`[cover] ${slug} -> ${coverPath}`);
