#!/usr/bin/env node
/**
 * Fallback covers for Switch 2 physical releases that Metacritic only exposes
 * with PS5/Xbox key art. Uses the official eShop icon and clearly marks the
 * layout as a CardRadar fallback, so a non-Switch box never reaches the UI.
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

const TARGETS = {
  'cyberpunk-2077-ultimate-edition': {
    accent: '#f3e600',
    second: '#00f0ff',
    lines: ['赛博朋克 2077', '终极版'],
    original: 'CYBERPUNK 2077 ULTIMATE EDITION',
  },
  'dynasty-warriors-origins': {
    accent: '#c92a2a',
    second: '#f5c542',
    lines: ['真三国无双', '起源'],
    original: 'DYNASTY WARRIORS: ORIGINS',
  },
};

function escapeXml(value) {
  return String(value).replace(/[<>&"']/g, (ch) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    '"': '&quot;',
    "'": '&apos;',
  })[ch]);
}

const catalog = JSON.parse(await fs.readFile(CATALOG_PATH, 'utf8'));
for (const [slug, style] of Object.entries(TARGETS)) {
  const game = catalog.games.find((entry) => entry.slug === slug);
  if (!game) {
    console.warn(`[fallback-cover] missing ${slug}`);
    continue;
  }
  const iconPath = path.join(MEDIA_DIR, path.basename(game.media?.icon ?? ''));
  const iconPng = await sharp(iconPath).resize(512, 512, { fit: 'cover' }).png().toBuffer();
  const iconData = `data:image/png;base64,${iconPng.toString('base64')}`;
  const lineMarkup = style.lines
    .map((line, index) => {
      const size = style.lines.length > 1 ? 58 : 76;
      const y = 606 + index * 76 + (style.lines.length === 1 ? 28 : 0);
      return `<text x="300" y="${y}" text-anchor="middle" font-family="Noto Sans CJK SC, WenQuanYi Micro Hei, sans-serif" font-weight="900" font-size="${size}" fill="#171512" letter-spacing="-2">${escapeXml(line)}</text>`;
    })
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900" viewBox="0 0 600 900">
    <defs>
      <clipPath id="iconClip"><rect x="146" y="200" width="308" height="308" rx="42"/></clipPath>
      <pattern id="dots" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="2.2" fill="#171512" opacity="0.18"/></pattern>
    </defs>
    <rect width="600" height="900" fill="#171512"/>
    <rect x="26" y="26" width="548" height="848" rx="34" fill="${style.accent}" stroke="#171512" stroke-width="8"/>
    <circle cx="486" cy="120" r="112" fill="${style.second}" stroke="#171512" stroke-width="8"/>
    <rect x="330" y="26" width="244" height="190" fill="url(#dots)"/>
    <rect x="26" y="26" width="548" height="104" rx="34" fill="#e60012" stroke="#171512" stroke-width="8"/>
    <rect x="26" y="90" width="548" height="40" fill="#e60012"/>
    <text x="300" y="86" text-anchor="middle" font-family="Arial Black, Noto Sans CJK SC, sans-serif" font-weight="900" font-size="27" fill="#fff7e8" letter-spacing="4">NINTENDO SWITCH 2</text>
    <circle cx="300" cy="354" r="186" fill="#fff7e8" stroke="#171512" stroke-width="8"/>
    <circle cx="300" cy="354" r="158" fill="${style.accent}" opacity="0.28"/>
    <image x="146" y="200" width="308" height="308" href="${iconData}" clip-path="url(#iconClip)" preserveAspectRatio="xMidYMid slice"/>
    <rect x="146" y="200" width="308" height="308" rx="42" fill="none" stroke="#171512" stroke-width="8"/>
    ${lineMarkup}
    <rect x="90" y="746" width="420" height="42" rx="21" fill="#171512"/>
    <text x="300" y="773" text-anchor="middle" font-family="Arial Black, Noto Sans CJK SC, sans-serif" font-weight="900" font-size="15" fill="#fff7e8" letter-spacing="1">${escapeXml(style.original)}</text>
    <text x="300" y="842" text-anchor="middle" font-family="Arial Black, Noto Sans CJK SC, sans-serif" font-weight="900" font-size="13" fill="#fff7e8" letter-spacing="3">CARD RADAR · FALLBACK COVER</text>
  </svg>`;
  const master = sharp(Buffer.from(svg));
  const main = await master.clone().webp({ quality: 86 }).toBuffer();
  const small = await master.clone().resize(380, 570, { fit: 'cover' }).webp({ quality: 80 }).toBuffer();
  const hash = crypto.createHash('sha256').update(main).digest('hex').slice(0, 10);
  const hashSmall = crypto.createHash('sha256').update(small).digest('hex').slice(0, 10);
  const mainName = `${slug}-cover-${hash}.webp`;
  const smallName = `${slug}-cover-small-${hashSmall}.webp`;
  await fs.writeFile(path.join(MEDIA_DIR, mainName), main);
  await fs.writeFile(path.join(MEDIA_DIR, smallName), small);
  game.media.cover = `/media/${mainName}`;
  game.media.coverSmall = `/media/${smallName}`;
  console.log(`[fallback-cover] ${slug}`);
}
await fs.writeFile(CATALOG_PATH, `${JSON.stringify(catalog, null, 2)}\n`);
