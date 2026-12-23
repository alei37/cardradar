#!/usr/bin/env node
/**
 * Generate Switch-style covers for entries whose Metacritic cardImage is from
 * another platform (e.g. PS4 box art) or an early-access PC cover. The cover
 * uses the official eShop icon, clearly labelled as a CardRadar layout.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const MEDIA = path.join(ROOT, 'data', 'media');
const CATALOG = path.join(ROOT, 'data', 'catalog.json');

const TARGETS = {
  'persona-5-royal': { accent: '#e60012', second: '#ffd43b', lines: ['女神异闻录5', '皇家版'], original: 'PERSONA 5 ROYAL' },
  hades: { accent: '#35c46b', second: '#ffd43b', lines: ['哈迪斯'], original: 'HADES' },
  'stardew-valley': { accent: '#f4b942', second: '#e60012', lines: ['星露谷物语'], original: 'STARDEW VALLEY' },
};

function escapeXml(value) {
  return String(value).replace(/[<>&"']/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[ch]);
}

const catalog = JSON.parse(await fs.readFile(CATALOG, 'utf8'));
for (const [slug, style] of Object.entries(TARGETS)) {
  const game = catalog.games.find((entry) => entry.slug === slug);
  if (!game) { console.warn(`missing ${slug}`); continue; }
  const iconUrl = `https://api.nlib.cc/nx/${game.titleId}/icon/512`;
  const iconResponse = await fetch(iconUrl, { signal: AbortSignal.timeout(60_000) });
  if (!iconResponse.ok) throw new Error(`icon ${slug}: HTTP ${iconResponse.status}`);
  const iconBuffer = Buffer.from(await iconResponse.arrayBuffer());
  const iconWebp = await sharp(iconBuffer).resize(512, 512, { fit: 'cover' }).webp({ quality: 85 }).toBuffer();
  await fs.writeFile(path.join(MEDIA, `${slug}-icon-512.webp`), iconWebp);
  const iconPng = await sharp(iconBuffer).resize(512, 512, { fit: 'cover' }).png().toBuffer();
  const iconData = `data:image/png;base64,${iconPng.toString('base64')}`;
  // Build title lines centered in the lower half.
  const lineMarkup = style.lines
    .map((line, index) => {
      const size = style.lines.length > 1 ? 60 : 78;
      const y = 600 + index * 78 + (style.lines.length === 1 ? 30 : 0);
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
    <text x="300" y="94" text-anchor="middle" font-family="Arial Black, Noto Sans CJK SC, sans-serif" font-weight="900" font-size="28" fill="#fff7e8" letter-spacing="6">NINTENDO SWITCH</text>
    <circle cx="300" cy="354" r="186" fill="#fff7e8" stroke="#171512" stroke-width="8"/>
    <circle cx="300" cy="354" r="158" fill="${style.accent}" opacity="0.25"/>
    <image x="146" y="200" width="308" height="308" href="${iconData}" clip-path="url(#iconClip)" preserveAspectRatio="xMidYMid slice"/>
    <rect x="146" y="200" width="308" height="308" rx="42" fill="none" stroke="#171512" stroke-width="8"/>
    ${lineMarkup}
    <rect x="160" y="742" width="280" height="42" rx="21" fill="#171512"/>
    <text x="300" y="770" text-anchor="middle" font-family="Arial Black, Noto Sans CJK SC, sans-serif" font-weight="900" font-size="17" fill="#fff7e8" letter-spacing="2">${escapeXml(style.original)}</text>
    <text x="300" y="842" text-anchor="middle" font-family="Arial Black, Noto Sans CJK SC, sans-serif" font-weight="900" font-size="14" fill="#fff7e8" letter-spacing="4">CARD RADAR · SWITCH GAME CARD</text>
  </svg>`;
  const master = sharp(Buffer.from(svg));
  await master.clone().webp({ quality: 86 }).toFile(path.join(MEDIA, `${slug}-cover.webp`));
  await master.clone().resize(380, 570, { fit: 'cover' }).webp({ quality: 80 }).toFile(path.join(MEDIA, `${slug}-cover-small.webp`));
  console.log(`[cover] ${slug}`);
}
