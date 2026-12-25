import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { CardType } from '@cardradar/shared';
import { cardTypePrefix } from '@cardradar/shared';

export type StageViewMode = 'box' | 'open' | 'cart';

export interface SwitchStage3DProps {
  titleZh: string;
  titleOriginal: string;
  publisher?: string;
  releaseYear?: string;
  titleId?: string;
  coverUrl?: string;
  iconUrl?: string;
  cardType: CardType;
  mode: StageViewMode;
  resetToken: number;
}

/* ============================================================================
 * 1. Studio Environment & Procedural Material Maps
 * ============================================================================ */

/** Neutral studio softbox environment — eliminates harsh RoomEnvironment glare & cold tint */
function createStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0xf2f4f7);

  // Overhead warm-white main softbox
  const topPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
  );
  topPanel.position.set(0, 6.5, 1.5);
  topPanel.rotation.x = Math.PI / 2;
  envScene.add(topPanel);

  // Left soft fill strip
  const leftPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 7),
    new THREE.MeshBasicMaterial({ color: 0xf7f8fa, side: THREE.DoubleSide }),
  );
  leftPanel.position.set(-7, 1.5, 2.5);
  leftPanel.rotation.y = Math.PI / 2.2;
  envScene.add(leftPanel);

  // Right subtle specular strip (gives gold pins & clear case rim clean crisp reflections)
  const rightPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(5, 7),
    new THREE.MeshBasicMaterial({ color: 0xfffaf3, side: THREE.DoubleSide }),
  );
  rightPanel.position.set(7.2, 1.8, 2.0);
  rightPanel.rotation.y = -Math.PI / 2.2;
  envScene.add(rightPanel);

  // Neutral floor bounce
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshBasicMaterial({ color: 0xd8dce3, side: THREE.DoubleSide }),
  );
  floor.position.set(0, -5.5, 0);
  floor.rotation.x = -Math.PI / 2;
  envScene.add(floor);

  const envRT = pmrem.fromScene(envScene, 0.045);
  pmrem.dispose();
  return envRT.texture;
}

/** Fine bead-blasted ABS plastic micro-grain bump texture for realistic Switch shells */
function createPlasticGrainTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const imgData = ctx.createImageData(size, size);
  let seed = 1337;
  for (let i = 0; i < imgData.data.length; i += 4) {
    // Deterministic PRNG for consistent fine plastic grain
    seed = (seed * 1664525 + 1013904223) & 0xffffffff;
    const v = 112 + ((seed >>> 24) & 31);
    imgData.data[i] = v;
    imgData.data[i + 1] = v;
    imgData.data[i + 2] = v;
    imgData.data[i + 3] = 255;
  }
  ctx.putImageData(imgData, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 6);
  tex.needsUpdate = true;
  return tex;
}

/* ============================================================================
 * 2. Geometry Profiles (Exact Nintendo Switch Hardware Specs)
 * ============================================================================ */


/** 托盘上的模压文字（凸起质感：深色描边 + 高光错位）。 */
function createMoldedTextTexture(text: string, anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = '600 54px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);
    ctx.fillStyle = 'rgba(120, 112, 98, 0.55)';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 - 1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.min(r, hw, hh);
  shape.moveTo(-hw + cr, -hh);
  shape.lineTo(hw - cr, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  shape.lineTo(hw, hh - cr);
  shape.quadraticCurveTo(hw, hh, hw - cr, hh);
  shape.lineTo(-hw + cr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  shape.lineTo(-hw, -hh + cr);
  shape.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return shape;
}

/** 圆角矩形路径，用来在托盘上挖出卡槽（ExtrudeGeometry 支持 holes）。 */
function createRoundedRectPath(w: number, h: number, r: number, cx = 0, cy = 0): THREE.Path {
  const path = new THREE.Path();
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.min(r, hw, hh);
  path.moveTo(cx - hw + cr, cy - hh);
  path.lineTo(cx + hw - cr, cy - hh);
  path.quadraticCurveTo(cx + hw, cy - hh, cx + hw, cy - hh + cr);
  path.lineTo(cx + hw, cy + hh - cr);
  path.quadraticCurveTo(cx + hw, cy + hh, cx + hw - cr, cy + hh);
  path.lineTo(cx - hw + cr, cy + hh);
  path.quadraticCurveTo(cx - hw, cy + hh, cx - hw, cy + hh - cr);
  path.lineTo(cx - hw, cy - hh + cr);
  path.quadraticCurveTo(cx - hw, cy - hh, cx - hw + cr, cy - hh);
  return path;
}

/**
 * Exact Nintendo Switch cartridge silhouette (21 x 31 mm):
 * - Smoothly rounded top corners (r ≈ 1.8mm)
 * - Subtle top-right anti-reverse notch (step-in near upper right)
 * - Slightly tighter bottom corners (r ≈ 1.1mm)
 */
function createCartridgeSilhouette(w: number, h: number): THREE.Shape {
  const hw = w / 2;
  const hh = h / 2;
  const rTop = w * 0.086;
  const rBot = w * 0.052;
  const notchDepth = w * 0.055;
  const notchTopY = hh - h * 0.055;
  const notchBotY = hh - h * 0.135;

  const s = new THREE.Shape();
  s.moveTo(-hw + rBot, -hh);
  s.lineTo(hw - rBot, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rBot);
  // Right edge up to anti-reverse micro-notch
  s.lineTo(hw, notchBotY);
  s.lineTo(hw - notchDepth, notchBotY + h * 0.015);
  s.lineTo(hw - notchDepth, notchTopY);
  s.quadraticCurveTo(hw - notchDepth, hh, hw - notchDepth - rTop * 0.85, hh);
  // Top edge to top-left
  s.lineTo(-hw + rTop, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rTop);
  // Left edge down
  s.lineTo(-hw, -hh + rBot);
  s.quadraticCurveTo(-hw, -hh, -hw + rBot, -hh);
  return s;
}

/* ============================================================================
 * 3. Crisp Canvas Helpers (Zero-Truncation Smart Framing + Authentic Badges)
 * ============================================================================ */

function drawKeyIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color = '#ffffff') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2.5, size * 0.14);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const r = size * 0.24;
  ctx.beginPath();
  ctx.arc(cx - size * 0.22, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - size * 0.22 + r, cy);
  ctx.lineTo(cx + size * 0.36, cy);
  ctx.moveTo(cx + size * 0.16, cy);
  ctx.lineTo(cx + size * 0.16, cy + size * 0.22);
  ctx.moveTo(cx + size * 0.34, cy);
  ctx.lineTo(cx + size * 0.34, cy + size * 0.18);
  ctx.stroke();
  ctx.restore();
}

function drawSwitchJoyConLogo(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color = '#ffffff') {
  ctx.save();
  ctx.translate(cx, cy);
  const w = size;
  const h = size;
  const half = w * 0.45;
  const gap = w * 0.08;
  const r = w * 0.24;

  // Left outlined Joy-Con
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, size * 0.1);
  ctx.beginPath();
  ctx.moveTo(-gap / 2, -h / 2);
  ctx.lineTo(-half + r, -h / 2);
  ctx.quadraticCurveTo(-half, -h / 2, -half, -h / 2 + r);
  ctx.lineTo(-half, h / 2 - r);
  ctx.quadraticCurveTo(-half, h / 2, -half + r, h / 2);
  ctx.lineTo(-gap / 2, h / 2);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(-half * 0.56, -h * 0.18, size * 0.095, 0, Math.PI * 2);
  ctx.fill();

  // Right solid Joy-Con with cutout dot
  ctx.beginPath();
  ctx.moveTo(gap / 2, -h / 2);
  ctx.lineTo(half - r, -h / 2);
  ctx.quadraticCurveTo(half, -h / 2, half, -h / 2 + r);
  ctx.lineTo(half, h / 2 - r);
  ctx.quadraticCurveTo(half, h / 2, half - r, h / 2);
  ctx.lineTo(gap / 2, h / 2);
  ctx.closePath();
  ctx.fill();

  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.arc(half * 0.56, h * 0.14, size * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Smart non-truncating artwork renderer:
 * - When image aspect ratio is within 18% of target rect, fills cleanly with top-biased alignment (preserves game logos).
 * - When aspect ratio differs significantly (e.g. 1:1 icon on tall box cover), renders a soft blurred full-bleed backdrop
 *   behind the complete uncropped artwork so nothing important is ever cut off.
 */
function drawSmartArtwork(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  topBias = 0.25,
) {
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = w / Math.max(1, h);
  const ratioDiff = Math.abs(imgRatio - boxRatio) / boxRatio;

  if (ratioDiff <= 0.22) {
    // Clean cover-fit with slight top bias so title logos are never sliced
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    const dx = x + (w - dw) / 2;
    const dy = y + (h - dh) * topBias;
    ctx.drawImage(img, dx, dy, dw, dh);
  } else {
    // Blurred full-bleed ambient fill + crisp uncropped foreground artwork
    const bgScale = Math.max(w / img.naturalWidth, h / img.naturalHeight) * 1.12;
    const bgW = img.naturalWidth * bgScale;
    const bgH = img.naturalHeight * bgScale;
    ctx.save();
    ctx.filter = 'blur(26px) brightness(0.72) saturate(1.15)';
    ctx.drawImage(img, x + (w - bgW) / 2, y + (h - bgH) / 2, bgW, bgH);
    ctx.restore();

    const fgScale = Math.min((w * 0.94) / img.naturalWidth, (h * 0.92) / img.naturalHeight);
    const fgW = img.naturalWidth * fgScale;
    const fgH = img.naturalHeight * fgScale;
    const fgX = x + (w - fgW) / 2;
    const fgY = y + (h - fgH) / 2;

    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    ctx.drawImage(img, fgX, fgY, fgW, fgH);
  }
  ctx.restore();
}

function createFrontCoverTexture(
  img: HTMLImageElement | null,
  titleZh: string,
  cardType: CardType,
  maxAnisotropy: number,
  pendingArt = false,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1658; // Exact 105:170 Nintendo Switch case cover ratio
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.fillStyle = '#181a20';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const isSwitch2 = cardType === 'ns2_full' || cardType === 'ns2_hybrid' || cardType === 'key_card';
  // 封面本身（官方盒装或我们重排的版本）已经带品牌条，这里再画一条会重复；
  // 让主视觉铺满整个封面，品牌条交给封面图自己。
  const topOffset = 0;
  const bottomReserve = cardType === 'key_card' ? 188 : 0;

  if (img && img.naturalWidth > 0) {
    drawSmartArtwork(ctx, img, 0, topOffset, canvas.width, canvas.height - topOffset - bottomReserve, 0.2);
  } else if (pendingArt) {
    // 封面图还在路上：用中性底色过渡，避免先闪一个和正式封面完全不同的画面，
    // 看起来像"打开了另一个版本"。
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, '#23262d');
    grad.addColorStop(1, '#15171c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  } else {
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, '#e60012');
    grad.addColorStop(1, '#8c0010');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 68px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(titleZh.slice(0, 12), canvas.width / 2, canvas.height / 2);
  }

  if (isSwitch2 && img && img.naturalWidth === 0) {
    // 没有封面图时的兜底品牌条
    ctx.fillStyle = '#e60012';
    ctx.fillRect(0, 0, canvas.width, 148);
    drawSwitchJoyConLogo(ctx, 110, 74, 64, '#ffffff');
  }

  // Authentic Switch 2 Game-Key Card white bottom banner + crisp key badge
  if (cardType === 'key_card') {
    const y = canvas.height - bottomReserve;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, y, canvas.width, bottomReserve);
    ctx.fillStyle = '#e60012';
    ctx.fillRect(0, y, canvas.width, 8);

    ctx.fillStyle = '#14161a';
    ctx.beginPath();
    ctx.roundRect(42, y + 38, 108, 108, 22);
    ctx.fill();
    drawKeyIcon(ctx, 96, y + 92, 60, '#ffffff');

    ctx.fillStyle = '#14161a';
    ctx.font = '900 44px "PingFang SC", Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('GAME-KEY CARD · 钥匙卡', 176, y + 40);
    ctx.fillStyle = '#4b5563';
    ctx.font = '600 30px "PingFang SC", Inter, sans-serif';
    ctx.fillText('不含完整游戏数据 · 首次游玩需联网下载', 176, y + 104);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAnisotropy);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createSpineTexture(titleZh: string, cardType: CardType, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 1536;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = cardType === 'ns1' ? '#e60012' : '#d60016';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle plastic wrap edge highlights
  const edgeGrad = ctx.createLinearGradient(0, 0, canvas.width, 0);
  edgeGrad.addColorStop(0, 'rgba(255,255,255,0.16)');
  edgeGrad.addColorStop(0.15, 'rgba(255,255,255,0)');
  edgeGrad.addColorStop(0.85, 'rgba(0,0,0,0)');
  edgeGrad.addColorStop(1, 'rgba(0,0,0,0.14)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Top Switch Joy-Con icon + label
  drawSwitchJoyConLogo(ctx, canvas.width / 2, 72, 54, '#ffffff');
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(cardType === 'ns1' ? 'SWITCH' : 'SWITCH 2', canvas.width / 2, 134);

  // Centered vertical title along spine
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2 + 24);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 50px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const shortTitle = titleZh.length > 16 ? `${titleZh.slice(0, 15)}…` : titleZh;
  ctx.fillText(shortTitle, 0, 0);
  ctx.restore();

  if (cardType === 'key_card') {
    drawKeyIcon(ctx, canvas.width / 2, canvas.height - 84, 52, '#ffffff');
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '800 22px Inter, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(cardTypePrefix(cardType), canvas.width / 2, canvas.height - 72);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function createBackCoverTexture(
  iconImg: HTMLImageElement | null,
  titleZh: string,
  titleOriginal: string,
  publisher: string,
  releaseYear: string,
  titleId: string,
  cardType: CardType,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 1244;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.fillStyle = '#f8f9fb';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#e60012';
  ctx.fillRect(0, 0, canvas.width, 96);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 30px Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(cardType === 'ns1' ? 'NINTENDO SWITCH' : 'NINTENDO SWITCH 2', 40, 48);
  ctx.textAlign = 'right';
  ctx.font = '700 24px monospace';
  ctx.fillText(`${cardTypePrefix(cardType)}-${(titleId || '00000').slice(-5)}`, canvas.width - 40, 48);

  const centerY = 450;
  if (iconImg && iconImg.naturalWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(canvas.width / 2 - 132, centerY - 220, 264, 264, 36);
    ctx.clip();
    drawSmartArtwork(ctx, iconImg, canvas.width / 2 - 132, centerY - 220, 264, 264, 0.2);
    ctx.restore();
    ctx.strokeStyle = '#e2e6ec';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(canvas.width / 2 - 132, centerY - 220, 264, 264, 36);
    ctx.stroke();
  }

  ctx.fillStyle = '#14161a';
  ctx.font = '900 44px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(titleZh.slice(0, 14), canvas.width / 2, centerY + 106);

  ctx.fillStyle = '#6b7280';
  ctx.font = '600 25px Inter, sans-serif';
  ctx.fillText(titleOriginal.slice(0, 34), canvas.width / 2, centerY + 160);

  const boxY = 720;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#d1d5db';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(52, boxY, canvas.width - 104, 144, 22);
  ctx.fill();
  ctx.stroke();

  const modes = ['TV 模式', '桌面模式', '掌机模式'];
  modes.forEach((label, idx) => {
    const mx = 152 + idx * 232;
    ctx.fillStyle = '#14161a';
    ctx.font = '700 26px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, mx, boxY + 62);
    ctx.fillStyle = '#e60012';
    ctx.font = '800 21px Inter, sans-serif';
    ctx.fillText('SUPPORTED', mx, boxY + 104);
  });

  if (cardType === 'key_card') {
    ctx.fillStyle = '#fff7ed';
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(52, 896, canvas.width - 104, 112, 18);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c2410c';
    ctx.font = '800 26px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('钥匙卡提示：需联网下载完整游戏，不绑定账号可转手', canvas.width / 2, 960);
  }

  ctx.fillStyle = '#14161a';
  const bx = 56;
  const by = 1070;
  for (let i = 0; i < 44; i++) {
    const bw = i % 3 === 0 ? 5 : i % 2 === 0 ? 2.5 : 3.5;
    if (i % 5 !== 0) ctx.fillRect(bx + i * 7, by, bw, 92);
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = '#374151';
  ctx.font = '700 26px "PingFang SC", sans-serif';
  ctx.fillText(`${publisher} · ${releaseYear}`, canvas.width - 56, by + 40);
  ctx.fillStyle = '#9ca3af';
  ctx.font = '600 21px Inter, monospace';
  ctx.fillText('CARD RADAR ARCHIVE', canvas.width - 56, by + 82);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  if (!text) return [];
  const lines: string[] = [];
  const cjk = /[\u3400-\u9fff]/.test(text);
  const tokens = cjk ? Array.from(text) : text.split(/\s+/);
  let line = '';
  const pushLine = () => {
    if (line) lines.push(line);
    line = '';
  };
  for (const token of tokens) {
    const separator = !cjk && line ? ' ' : '';
    const candidate = `${line}${separator}${token}`;
    if (ctx.measureText(candidate).width <= maxWidth || !line) {
      line = candidate;
    } else {
      pushLine();
      line = token;
    }
    if (lines.length >= maxLines) break;
  }
  pushLine();
  if (lines.length > maxLines) lines.length = maxLines;
  if (lines.length === maxLines && ctx.measureText(lines[maxLines - 1] ?? '').width > maxWidth) {
    let last = lines[maxLines - 1] ?? '';
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last}…`;
  }
  return lines;
}

function createInnerSleeveTexture(
  titleZh: string,
  titleOriginal: string,
  cardType: CardType,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 1244;
  const ctx = canvas.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
  bg.addColorStop(0, '#f2eee6');
  bg.addColorStop(1, '#ded7c9');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Paper grain: deterministic fine lines; keeps the inner sleeve from looking
  // like a blank white panel when the case is open.
  ctx.globalAlpha = 0.08;
  ctx.strokeStyle = '#6b6255';
  ctx.lineWidth = 1;
  for (let index = 0; index < 140; index += 1) {
    const y = (index * 97) % canvas.height;
    ctx.beginPath();
    ctx.moveTo(30 + ((index * 53) % 240), y);
    ctx.lineTo(720 - ((index * 31) % 260), y + 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Faint oversized Joy-Con watermark.
  ctx.globalAlpha = 0.12;
  drawSwitchJoyConLogo(ctx, canvas.width / 2, 850, 360, '#e60012');
  ctx.globalAlpha = 1;

  // Brand header
  drawSwitchJoyConLogo(ctx, 72, 88, 56, '#e60012');
  ctx.fillStyle = '#e60012';
  ctx.font = '900 34px Inter, "PingFang SC", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('NINTENDO SWITCH', 114, 88);
  ctx.fillStyle = '#8b8172';
  ctx.font = '700 18px Inter, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('GAME CARD CASE', canvas.width - 44, 88);
  ctx.strokeStyle = '#cdc4b5';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(44, 142);
  ctx.lineTo(canvas.width - 44, 142);
  ctx.stroke();

  // Console badge
  const badge = cardType === 'ns1' ? 'NINTENDO SWITCH' : 'NINTENDO SWITCH 2';
  ctx.fillStyle = '#e60012';
  ctx.beginPath();
  ctx.roundRect(48, 188, 260, 46, 23);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 19px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(badge, 178, 212);

  // Localized title, wrapped to at most two lines.
  ctx.fillStyle = '#1b1916';
  ctx.textAlign = 'left';
  ctx.font = '900 58px "PingFang SC", "Microsoft YaHei", sans-serif';
  const titleLines = wrapText(ctx, titleZh, canvas.width - 96, 2);
  titleLines.forEach((line, index) => {
    ctx.fillText(line, 48, 348 + index * 72);
  });

  // Original title
  ctx.fillStyle = '#6f665a';
  ctx.font = '600 25px Inter, sans-serif';
  const originalLines = wrapText(ctx, titleOriginal, canvas.width - 96, 2);
  originalLines.forEach((line, index) => {
    ctx.fillText(line, 48, 520 + index * 36);
  });

  // A clean divider and miniature feature list: a real case insert has small
  // print, not another blank plane.
  ctx.strokeStyle = '#cdc4b5';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(48, 632);
  ctx.lineTo(canvas.width - 48, 632);
  ctx.stroke();
  ctx.fillStyle = '#8b8172';
  ctx.font = '700 20px Inter, sans-serif';
  ctx.fillText(cardType === 'ns1' ? 'SWITCH · 掌上游戏卡带' : 'SWITCH 2 · 新一代游戏卡带', 48, 682);
  ctx.font = '600 18px "PingFang SC", sans-serif';
  ctx.fillText('游戏卡带收纳盒 · 请勿弯折', 48, 722);

  // Bottom legal-style microtype
  ctx.strokeStyle = '#d8cfc0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(48, 1100);
  ctx.lineTo(canvas.width - 48, 1100);
  ctx.stroke();
  ctx.fillStyle = '#9a9081';
  ctx.font = '500 16px Inter, monospace';
  ctx.fillText('KEEP PLAYING · CARD RADAR ARCHIVE', 48, 1140);
  ctx.textAlign = 'right';
  ctx.fillText('© CardRadar', canvas.width - 48, 1140);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function createInnerTrayTexture(cardType: CardType, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 1244;
  const ctx = canvas.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  bg.addColorStop(0, '#ede9e1');
  bg.addColorStop(0.55, '#e4dfd5');
  bg.addColorStop(1, '#d6d0c4');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalAlpha = 0.16;
  drawSwitchJoyConLogo(ctx, canvas.width / 2, 540, 260, '#ffffff');
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#c9c2b6';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(64, 64, canvas.width - 128, canvas.height - 128, 36);
  ctx.stroke();
  ctx.fillStyle = '#9d9588';
  ctx.font = '800 22px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(cardType === 'ns1' ? 'NINTENDO SWITCH' : 'NINTENDO SWITCH 2', canvas.width / 2, 112);
  ctx.font = '600 18px Inter, sans-serif';
  ctx.fillText('GAME CARD TRAY', canvas.width / 2, 1140);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/** Razor-sharp 768x1024 Switch cartridge sticker texture (prefers square icon art to avoid cropping) */
function createCartridgeLabelTexture(
  img: HTMLImageElement | null,
  titleZh: string,
  titleId: string,
  cardType: CardType,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const headerH = 132;
  const footerH = 74;

  // Rounded sticker clip
  ctx.fillStyle = '#14161a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (img && img.naturalWidth > 0) {
    drawSmartArtwork(ctx, img, 0, headerH, canvas.width, canvas.height - headerH - footerH, 0.25);
  } else {
    ctx.fillStyle = '#e60012';
    ctx.fillRect(0, headerH, canvas.width, canvas.height - headerH - footerH);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 54px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(titleZh.slice(0, 10), canvas.width / 2, canvas.height / 2 + 24);
  }

  // Authentic compact Nintendo Switch / Switch 2 red header bar
  ctx.fillStyle = '#e60012';
  ctx.fillRect(0, 0, canvas.width, headerH);
  drawSwitchJoyConLogo(ctx, 64, headerH / 2, 56, '#ffffff');
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 38px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(cardType === 'ns1' ? 'NINTENDO SWITCH' : 'NINTENDO SWITCH 2', 112, headerH / 2 + 1);

  // Authentic white key icon in top-right corner of label for Game-Key Card
  if (cardType === 'key_card') {
    ctx.fillStyle = '#14161a';
    ctx.beginPath();
    ctx.roundRect(canvas.width - 114, 22, 88, 88, 18);
    ctx.fill();
    drawKeyIcon(ctx, canvas.width - 70, 66, 52, '#ffffff');
  }

  // Authentic bottom legal & serial bar (LA-H-XXXXX-CHT / LP-H-XXXXX-CHT)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, canvas.height - footerH, canvas.width, footerH);
  ctx.fillStyle = '#1f2329';
  ctx.font = '800 30px Inter, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const serial = `${cardTypePrefix(cardType)}-${(titleId || 'AAB6A').slice(-5).toUpperCase()}-CHT`;
  ctx.fillText(serial, canvas.width / 2, canvas.height - footerH / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, maxAnisotropy);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Authentic molded back engraving texture: Nintendo pill, HAC-008 / BEE-006, MADE IN JAPAN, serial */
function createCartridgeBackTexture(titleId: string, cardType: CardType, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  const isRed = cardType !== 'ns1';
  ctx.fillStyle = isRed ? '#bf1522' : '#23252b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle recessed debossed border
  ctx.strokeStyle = isRed ? 'rgba(80, 0, 8, 0.45)' : 'rgba(0, 0, 0, 0.45)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(14, 14, canvas.width - 28, canvas.height - 28, 22);
  ctx.stroke();

  const ink = isRed ? 'rgba(255, 225, 225, 0.42)' : 'rgba(210, 215, 224, 0.34)';
  const stamp = isRed ? 'rgba(255, 235, 235, 0.56)' : 'rgba(220, 226, 236, 0.48)';

  // Nintendo oval racetrack emblem
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(126, 48, 260, 68, 34);
  ctx.stroke();

  ctx.fillStyle = ink;
  ctx.font = '900 38px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Nintendo', canvas.width / 2, 83);

  ctx.font = '700 22px Inter, monospace';
  ctx.fillText(isRed ? 'BEE-006   PAT. PEND.' : 'HAC-008   PAT. PEND.', canvas.width / 2, 160);
  ctx.font = '600 19px Inter, sans-serif';
  ctx.fillText('MADE IN JAPAN', canvas.width / 2, 198);

  // Stamped 11-character cartridge revision code (like real Switch cartridges)
  ctx.fillStyle = stamp;
  ctx.font = '700 28px monospace';
  const revCode = `${(titleId || 'AAB6A').slice(-5).toUpperCase()}22A000`;
  ctx.fillText(revCode, canvas.width / 2, 276);

  // Subtle CE / recycling marks
  ctx.fillStyle = ink;
  ctx.font = '700 22px Inter, sans-serif';
  ctx.fillText('CE   UKCA', canvas.width / 2, 332);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/* ============================================================================
 * 4. Photorealistic Switch Cartridge Mesh (Exact 21 × 31 × 3.3 mm Ratio)
 * ============================================================================ */

interface CartridgeDimensions {
  width: number;
  height: number;
  depth: number;
}

function buildCartridgeMesh(
  labelTex: THREE.Texture,
  backPlateTex: THREE.Texture,
  grainTex: THREE.Texture,
  cardType: CardType,
  dims: CartridgeDimensions,
): THREE.Group {
  const group = new THREE.Group();
  const { width: W, height: H, depth: D } = dims;
  const bevel = Math.min(W, D) * 0.095;

  const isRedShell = cardType !== 'ns1';
  const shellMat = new THREE.MeshStandardMaterial({
    color: isRedShell ? 0xd41926 : 0x282a30,
    roughness: 0.62,
    metalness: 0.04,
    bumpMap: grainTex,
    bumpScale: 0.0025,
    envMapIntensity: 0.45,
  });

  const recessMat = new THREE.MeshStandardMaterial({
    color: isRedShell ? 0xa9101b : 0x1b1d22,
    roughness: 0.72,
    metalness: 0.03,
    bumpMap: grainTex,
    bumpScale: 0.002,
    envMapIntensity: 0.35,
  });

  // 1. Extruded cartridge body with chamfered edges
  const bodyShape = createCartridgeSilhouette(W, H);
  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: D,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 4,
    curveSegments: 20,
  });
  bodyGeo.translate(0, 0, -D / 2);
  const body = new THREE.Mesh(bodyGeo, shellMat);
  group.add(body);

  // 2. Top edge subtle pull lip (for gripping cartridge out of Switch slot)
  const lip = new THREE.Mesh(
    new THREE.BoxGeometry(W * 0.72, H * 0.018, D * 0.84),
    recessMat,
  );
  lip.position.set(-W * 0.03, H / 2 + bevel * 0.35, 0);
  group.add(lip);

  // 3. Front recessed sticker pocket + crisp rounded sticker
  const pocketW = W * 0.855;
  const pocketH = H * 0.755;
  const pocketY = H * 0.055;
  const frontZ = D / 2 + bevel;

  const pocketShape = createRoundedRectShape(pocketW, pocketH, W * 0.045);
  const pocketBg = new THREE.Mesh(new THREE.ShapeGeometry(pocketShape), recessMat);
  pocketBg.position.set(0, pocketY, frontZ + 0.0008);
  group.add(pocketBg);

  const labelW = pocketW * 0.965;
  const labelH = pocketH * 0.972;
  const labelMat = new THREE.MeshPhysicalMaterial({
    map: labelTex,
    roughness: 0.26,
    metalness: 0.02,
    clearcoat: 0.28,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.55,
  });
  const labelMesh = new THREE.Mesh(new THREE.PlaneGeometry(labelW, labelH), labelMat);
  labelMesh.name = 'cartridge-label';
  labelMesh.position.set(0, pocketY, frontZ + 0.0022);
  group.add(labelMesh);

  // 4. Bottom front molded recessed downward arrow triangle (signature Nintendo Switch detail)
  const triShape = new THREE.Shape();
  const tw = W * 0.115;
  const th = H * 0.056;
  triShape.moveTo(-tw / 2, th / 2);
  triShape.lineTo(tw / 2, th / 2);
  triShape.lineTo(0, -th / 2);
  triShape.closePath();
  const triMesh = new THREE.Mesh(new THREE.ShapeGeometry(triShape), recessMat);
  triMesh.position.set(0, -H * 0.415, frontZ + 0.0012);
  group.add(triMesh);

  // 5. BACK SIDE — Upper debossed Nintendo / HAC-008 / serial plate
  const backZ = -D / 2 - bevel;
  const backPlateMat = new THREE.MeshStandardMaterial({
    map: backPlateTex,
    roughness: 0.64,
    metalness: 0.03,
    envMapIntensity: 0.4,
  });
  const backPlate = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.84, H * 0.39), backPlateMat);
  backPlate.rotation.y = Math.PI;
  backPlate.position.set(0, H * 0.23, backZ - 0.0012);
  group.add(backPlate);

  // 6. BACK SIDE — Deep contact bay + green PCB edge + 9 brushed-gold pins + 8 plastic divider fins
  const bayW = W * 0.88;
  const bayH = H * 0.36;
  const bayY = -H * 0.275;

  const bayFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(bayW, bayH),
    new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.75, metalness: 0.05 }),
  );
  bayFloor.rotation.y = Math.PI;
  bayFloor.position.set(0, bayY, backZ - 0.001);
  group.add(bayFloor);

  // Authentic dark-green PCB strip visible at top of pin channels
  const pcbStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(bayW * 0.96, bayH * 0.16),
    new THREE.MeshStandardMaterial({ color: 0x1f5c35, roughness: 0.42, metalness: 0.12 }),
  );
  pcbStrip.rotation.y = Math.PI;
  pcbStrip.position.set(0, bayY + bayH * 0.38, backZ - 0.0018);
  group.add(pcbStrip);

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe8c15a,
    metalness: 0.96,
    roughness: 0.16,
    envMapIntensity: 1.25,
  });

  const pinCount = 9;
  const pinSpacing = bayW / (pinCount + 0.6);
  const pinW = pinSpacing * 0.62;
  const pinH = bayH * 0.76;
  for (let i = 0; i < pinCount; i++) {
    const px = -((pinCount - 1) / 2) * pinSpacing + i * pinSpacing;
    const pin = new THREE.Mesh(new THREE.BoxGeometry(pinW, pinH, D * 0.06), goldMat);
    pin.position.set(px, bayY - bayH * 0.04, backZ - D * 0.035);
    group.add(pin);
  }

  // 8 raised matte-plastic divider fins between the 9 gold contact pins (+ outer walls)
  for (let i = 0; i <= pinCount; i++) {
    const rx = -(pinCount / 2) * pinSpacing + i * pinSpacing;
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(pinSpacing * 0.22, bayH * 0.94, D * 0.14),
      shellMat,
    );
    rib.position.set(rx, bayY, backZ - D * 0.065);
    group.add(rib);
  }

  return group;
}

/* ============================================================================
 * 4b. NS Vault Cartridge Models (MIT, https://github.com/GuLu-Mi/NSVault)
 * ============================================================================ */

const CARTRIDGE_HERO_WIDTH = 1.12;
const CARTRIDGE_NATIVE_WIDTH = 2.14;
const CARTRIDGE_NATIVE_HEIGHT = 3.12;
const CARTRIDGE_NATIVE_DEPTH = 0.36;
const cartridgeLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cartridgeModelCache = new Map<string, Promise<THREE.Group>>();

function loadNsVaultCartridge(kind: 'ns1' | 'ns2'): Promise<THREE.Group> {
  const cached = cartridgeModelCache.get(kind);
  if (cached) return cached;
  const promise = cartridgeLoader
    .loadAsync(`${import.meta.env.BASE_URL}models/${kind}.glb`)
    .then(({ scene }) => {
      const seen = new Set<THREE.Material>();
      scene.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        const geometry = node.geometry as THREE.BufferGeometry;
        geometry.computeBoundingBox();
        const box = geometry.boundingBox;
        // The source scene contains far-away construction helpers; they are
        // outside the viewer frustum and would only enlarge the scene bounds.
        if (box && (Math.abs(box.min.x) > 3 || Math.abs(box.max.x) > 3 || Math.abs(box.min.y) > 3 || Math.abs(box.max.y) > 3)) {
          node.visible = false;
          return;
        }
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        for (const material of materials) {
          if (!material || seen.has(material)) continue;
          seen.add(material);
          const standard = material as THREE.MeshStandardMaterial;
          if (standard.map) {
            standard.roughness = 0.42;
            standard.metalness = 0.18;
          } else if (standard.color) {
            // SceneKit exports its resin swatches in sRGB; glTF expects linear.
            standard.color.convertSRGBToLinear();
          }
        }
      });
      const sticker = scene.getObjectByName('Sticker');
      if (sticker instanceof THREE.Mesh) {
        const position = sticker.geometry.getAttribute('position');
        const uv = new Float32Array(position.count * 2);
        for (let index = 0; index < position.count; index += 1) {
          uv[index * 2] = position.getX(index) / 1.8 + 0.5;
          uv[index * 2 + 1] = position.getY(index) / 2.5125 + 0.5;
        }
        sticker.geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        sticker.material = new THREE.MeshBasicMaterial({ toneMapped: false });
      }
      return scene;
    })
    .catch((error) => {
      cartridgeModelCache.delete(kind);
      throw error;
    });
  cartridgeModelCache.set(kind, promise);
  return promise;
}

function buildNsVaultCartridge(source: THREE.Group, labelTexture: THREE.Texture, width: number): THREE.Group {
  const wrapper = new THREE.Group();
  const model = source.clone(true);
  model.traverse((node) => {
    if (node instanceof THREE.Mesh && node.name === 'Sticker') {
      node.material = new THREE.MeshBasicMaterial({ map: labelTexture, toneMapped: false });
    }
  });
  model.scale.setScalar(width / CARTRIDGE_NATIVE_WIDTH);
  wrapper.add(model);
  return wrapper;
}

function clearCartridgeGroup(group: THREE.Group): void {
  for (const child of [...group.children]) {
    child.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.geometry?.dispose();
        const materials = Array.isArray(node.material) ? node.material : [node.material];
        for (const material of materials) {
          if (material && 'name' in material && node.name !== 'Sticker') material.dispose();
        }
      }
    });
    group.remove(child);
  }
}

/* ============================================================================
 * 5. Main Interactive 3D Stage Component
 * ============================================================================ */

export function SwitchStage3D({
  titleZh,
  titleOriginal,
  publisher = 'Nintendo',
  releaseYear = '—',
  titleId = '00000',
  coverUrl,
  iconUrl,
  cardType,
  mode,
  resetToken,
}: SwitchStage3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const stateRef = useRef({
    mode,
    targetRotX: 0.08,
    targetRotY: -0.42,
    rotX: 0.08,
    rotY: -0.42,
    velX: 0,
    velY: 0,
    openProgress: 0,
    cartProgress: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  useEffect(() => {
    stateRef.current.mode = mode;
    if (mode === 'open') {
      stateRef.current.targetRotX = 0.09;
      stateRef.current.targetRotY = -0.5;
    } else if (mode === 'cart') {
      stateRef.current.targetRotX = 0.06;
      stateRef.current.targetRotY = -0.34;
    } else {
      stateRef.current.targetRotX = 0.08;
      stateRef.current.targetRotY = -0.42;
    }
  }, [mode, resetToken]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      setWebglFailed(true);
      return;
    }

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 360, container.clientHeight || 440);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const envTex = createStudioEnvironment(renderer);
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(
      32,
      (container.clientWidth || 360) / (container.clientHeight || 440),
      0.1,
      100,
    );
    camera.position.set(0, 0.04, 4.95);

    // Balanced neutral studio 3-point lighting (no blown-out highlights or blue tint)
    const hemi = new THREE.HemisphereLight(0xfdfefe, 0xe2e5ea, 0.52);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xfffdf9, 0.92);
    keyLight.position.set(2.6, 3.8, 5.2);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xffffff, 0.32);
    rimLight.position.set(-3.2, 1.8, -4.0);
    scene.add(rimLight);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const grainTex = createPlasticGrainTexture();
    let frontTex = createFrontCoverTexture(null, titleZh, cardType, maxAnisotropy, Boolean(coverUrl));
    const spineTex = createSpineTexture(titleZh, cardType, maxAnisotropy);
    let backTex = createBackCoverTexture(null, titleZh, titleOriginal, publisher, releaseYear, titleId, cardType, maxAnisotropy);
    let cartLabelTex = createCartridgeLabelTexture(null, titleZh, titleId, cardType, maxAnisotropy);
    const cartBackTex = createCartridgeBackTexture(titleId, cardType, maxAnisotropy);

    // --- 1. RETAIL SWITCH CASE (Exact 105 × 170 × 11 mm proportions, S = 1.42) ---
    const caseGroup = new THREE.Group();
    const S = 1.42;
    const W = 1.05 * S; // 1.491
    const H = 1.70 * S; // 2.414
    const D = 0.11 * S; // 0.156
    const halfD = D / 2;

    // Crystal-clear polypropylene outer shell material (only on rim & tray, never washing out cover)
    const clearCaseRimMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f7fb,
      transparent: true,
      opacity: 0.14,
      roughness: 0.16,
      metalness: 0.0,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      envMapIntensity: 0.8,
      depthWrite: false,
    });

    const clearTrayMat = new THREE.MeshPhysicalMaterial({
      color: 0xeef2f7,
      transparent: true,
      opacity: 0.72,
      roughness: 0.24,
      metalness: 0.0,
      clearcoat: 0.55,
      clearcoatRoughness: 0.18,
      envMapIntensity: 0.65,
    });

    const clipPlasticMat = new THREE.MeshStandardMaterial({
      color: 0xd9dfe8,
      roughness: 0.38,
      metalness: 0.02,
      envMapIntensity: 0.45,
    });

    // Back polypropylene tray
    const shellShape = createRoundedRectShape(W, H, 0.072);
    const backShellGeo = new THREE.ExtrudeGeometry(shellShape, {
      depth: halfD,
      bevelEnabled: true,
      bevelThickness: 0.011,
      bevelSize: 0.011,
      bevelSegments: 3,
    });
    backShellGeo.translate(0, 0, -halfD);
    const backShell = new THREE.Mesh(backShellGeo, clearTrayMat);
    caseGroup.add(backShell);

    // Subtle right-edge thumb-opening indent on the back shell
    const thumbNotch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.02, 16),
      clipPlasticMat,
    );
    thumbNotch.rotation.z = Math.PI / 2;
    thumbNotch.position.set(W / 2 + 0.003, 0, -halfD * 0.2);
    caseGroup.add(thumbNotch);

    // Back printed cover insert (satin-gloss paper inside clear sleeve)
    const sleeveW = W * 0.968;
    const sleeveH = H * 0.976;
    const backArtMat = new THREE.MeshPhysicalMaterial({
      map: backTex,
      roughness: 0.34,
      metalness: 0.0,
      clearcoat: 0.3,
      clearcoatRoughness: 0.24,
      envMapIntensity: 0.5,
    });
    const backArt = new THREE.Mesh(new THREE.PlaneGeometry(sleeveW, sleeveH), backArtMat);
    backArt.rotation.y = Math.PI;
    backArt.position.set(0, 0, -halfD - 0.012);
    caseGroup.add(backArt);

    // Authentic Nintendo Red Left Spine
    const spineMat = new THREE.MeshPhysicalMaterial({
      map: spineTex,
      roughness: 0.32,
      metalness: 0.0,
      clearcoat: 0.35,
      clearcoatRoughness: 0.2,
      envMapIntensity: 0.55,
    });
    const spine = new THREE.Mesh(new THREE.PlaneGeometry(D * 0.96, sleeveH), spineMat);
    spine.rotation.y = -Math.PI / 2;
    spine.position.set(-W / 2 - 0.012, 0, 0);
    caseGroup.add(spine);

    // EXACT 1:1 REAL-WORLD CARTRIDGE INSIDE CASE (21 × 31 × 3.3 mm at S = 1.42!)
    const realCartW = 0.21 * S; // 0.298 (20% of case width — true to real Switch!)
    const realCartH = (realCartW * CARTRIDGE_NATIVE_HEIGHT) / CARTRIDGE_NATIVE_WIDTH;
    const realCartD = (realCartW * CARTRIDGE_NATIVE_DEPTH) / CARTRIDGE_NATIVE_WIDTH;

    // ── 内托：真实的模压托盘 ────────────────────────────────────────────────
    // 真正的卡盒是「透明外壳 + 米白色模压托盘 + 一个压进去的卡槽」，卡带是**嵌**在
    // 槽里的。之前这里只有一块平板加几个小方块，所以卡带看起来像浮在白纸上。
    // 现在用带孔挤出体做出托盘本体：孔的侧壁就是卡槽内壁，配合后面的印刷内衬
    // 构成真正的凹槽，卡带落到槽底。
    const cradleY = -H * 0.14;
    const cradleX = 0.02;
    // 槽口比卡带宽一圈：真卡盒的凹槽有肉眼可见的余量，太贴边会看不出是"陷进去"的。
    const slotW = realCartW * 1.38;
    const slotH = realCartH * 1.2;
    const recessFloorZ = 0.003;
    const trayW = W * 0.962;
    const trayH = H * 0.966;
    const trayShape = createRoundedRectShape(trayW, trayH, 0.055);
    trayShape.holes.push(createRoundedRectPath(slotW, slotH, 0.028, cradleX, cradleY));

    const trayGeo = new THREE.ExtrudeGeometry(trayShape, {
      depth: 0.026,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 3,
      curveSegments: 12,
    });
    trayGeo.translate(0, 0, 0.006);
    const trayMat = new THREE.MeshPhysicalMaterial({
      color: 0xeee7d8,
      roughness: 0.78,
      metalness: 0.0,
      clearcoat: 0.06,
      clearcoatRoughness: 0.85,
      envMapIntensity: 0.32,
      side: THREE.DoubleSide,
    });
    const trayPlate = new THREE.Mesh(trayGeo, trayMat);
    caseGroup.add(trayPlate);

    // 托盘边框的凹槽（真内托四周有一圈压痕）
    const trayGroove = new THREE.Mesh(
      new THREE.ExtrudeGeometry(
        (() => {
          const outer = createRoundedRectShape(trayW * 0.995, trayH * 0.995, 0.05);
          outer.holes.push(createRoundedRectPath(trayW * 0.95, trayH * 0.95, 0.045));
          return outer;
        })(),
        { depth: 0.002, bevelEnabled: false, curveSegments: 12 },
      ),
      new THREE.MeshBasicMaterial({ color: 0xc9c1b1, transparent: true, opacity: 0.55 }),
    );
    trayGroove.position.set(0, 0, 0.0365);
    caseGroup.add(trayGroove);

    // 模压文字：托盘底部那一行小字
    const moldedTex = createMoldedTextTexture('NINTENDO SWITCH · GAME CARD CASE', maxAnisotropy);
    const moldedText = new THREE.Mesh(
      new THREE.PlaneGeometry(trayW * 0.52, trayW * 0.065),
      new THREE.MeshBasicMaterial({ map: moldedTex, transparent: true, toneMapped: false, opacity: 0.9 }),
    );
    moldedText.position.set(0, -trayH * 0.44, 0.0375);
    caseGroup.add(moldedText);

    // 上下壳之间的分模线：一圈很薄的暗色环，塑料感主要来自缺了它
    const seamRing = new THREE.Mesh(
      new THREE.ExtrudeGeometry(
        (() => {
          const outer = createRoundedRectShape(W * 1.004, H * 1.004, 0.074);
          outer.holes.push(createRoundedRectPath(W * 0.988, H * 0.988, 0.07));
          return outer;
        })(),
        { depth: 0.006, bevelEnabled: false, curveSegments: 14 },
      ),
      new THREE.MeshBasicMaterial({ color: 0x8f9298, transparent: true, opacity: 0.34 }),
    );
    seamRing.position.set(0, 0, -0.004);
    caseGroup.add(seamRing);

    // 槽底（略暗，制造凹陷的明暗关系）
    const recessFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(slotW * 0.97, slotH * 0.97),
      new THREE.MeshPhysicalMaterial({ color: 0xb9b2a3, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.1 }),
    );
    recessFloor.position.set(cradleX, cradleY, recessFloorZ);
    caseGroup.add(recessFloor);

    // 槽口内壁描边：一圈很薄的深色环，让凹槽的边界在浅色托盘上看得见
    const slotRing = new THREE.Mesh(
      new THREE.ExtrudeGeometry(
        (() => {
          const outer = createRoundedRectShape(slotW * 1.34, slotH * 1.26, 0.05);
          outer.holes.push(createRoundedRectPath(slotW, slotH, 0.028));
          return outer;
        })(),
        { depth: 0.004, bevelEnabled: false, curveSegments: 12 },
      ),
      new THREE.MeshPhysicalMaterial({ color: 0x8b8478, roughness: 0.95, metalness: 0, envMapIntensity: 0.05 }),
    );
    slotRing.position.set(cradleX, cradleY, 0.0285);
    caseGroup.add(slotRing);

    // 卡带底部的接触阴影（假 AO），让它看起来是坐进槽里的
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(slotW * 1.02, slotH * 0.98),
      new THREE.MeshBasicMaterial({ color: 0x2a2620, transparent: true, opacity: 0.22, depthWrite: false }),
    );
    contactShadow.position.set(cradleX, cradleY, 0.0318);
    caseGroup.add(contactShadow);

    // 上下两个卡位挡片（真卡盒靠它们把卡带压住），做成浮雕感的小台阶
    [
      { y: cradleY + slotH * 0.46, h: 0.014 },
      { y: cradleY - slotH * 0.46, h: 0.014 },
    ].forEach(({ y, h }) => {
      const lip = new THREE.Mesh(new THREE.BoxGeometry(slotW * 0.44, h, 0.012), clipPlasticMat);
      lip.position.set(cradleX, y, 0.0295);
      caseGroup.add(lip);
    });

    // 槽口两侧的斜向取卡凹口（拇指位）
    [-1, 1].forEach((dir) => {
      const scoop = new THREE.Mesh(
        new THREE.BoxGeometry(0.018, slotH * 0.34, 0.016),
        new THREE.MeshPhysicalMaterial({ color: 0xcfc9bd, roughness: 0.9, metalness: 0 }),
      );
      scoop.position.set(cradleX + dir * (slotW * 0.5 - 0.006), cradleY, 0.02);
      caseGroup.add(scoop);
    });

    const innerCart = new THREE.Group();
    innerCart.add(
      buildCartridgeMesh(cartLabelTex, cartBackTex, grainTex, cardType, {
        width: realCartW,
        height: realCartH,
        depth: realCartD,
      }),
    );
    // 卡带落进凹槽：背面对着槽底，正面略高于托表面。
    const innerCartZ = recessFloorZ + realCartD / 2 + 0.008;
    innerCart.position.set(cradleX, cradleY, innerCartZ);
    caseGroup.add(innerCart);

    // Front Door Pivot on Left Hinge (x = -W/2)
    const frontHinge = new THREE.Group();
    frontHinge.position.set(-W / 2, 0, 0);
    caseGroup.add(frontHinge);

    const frontShellGeo = new THREE.ExtrudeGeometry(shellShape, {
      depth: halfD * 0.9,
      bevelEnabled: true,
      bevelThickness: 0.011,
      bevelSize: 0.011,
      bevelSegments: 3,
    });
    const frontShell = new THREE.Mesh(frontShellGeo, clearCaseRimMat);
    frontShell.position.set(W / 2, 0, 0.004);
    frontHinge.add(frontShell);

    // Front cover artwork — crisp satin-gloss finish with zero milky haze
    const frontArtMat = new THREE.MeshPhysicalMaterial({
      map: frontTex,
      roughness: 0.32,
      metalness: 0.0,
      clearcoat: 0.34,
      clearcoatRoughness: 0.22,
      envMapIntensity: 0.52,
    });
    const frontArt = new THREE.Mesh(new THREE.PlaneGeometry(sleeveW, sleeveH), frontArtMat);
    frontArt.position.set(W / 2, 0, halfD + 0.011);
    frontHinge.add(frontArt);

    // Clean inner front liner + 2 authentic booklet clips on the left inside door
    const innerSleeveTex = createInnerSleeveTexture(titleZh, titleOriginal, cardType, maxAnisotropy);
    const innerTrayTex = createInnerTrayTexture(cardType, maxAnisotropy);
    const innerFrontMat = new THREE.MeshBasicMaterial({
      map: innerSleeveTex,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const innerFront = new THREE.Mesh(new THREE.PlaneGeometry(sleeveW, sleeveH), innerFrontMat);
    innerFront.rotation.y = Math.PI;
    innerFront.position.set(W / 2, 0, 0.003);
    frontHinge.add(innerFront);

    // Printed inner tray behind the cartridge cradle. This keeps the open case
    // from reading as a pair of blank white panels.
    const innerTray = new THREE.Mesh(
      new THREE.PlaneGeometry(sleeveW * 0.94, sleeveH * 0.94),
      new THREE.MeshBasicMaterial({
        map: innerTrayTex,
        toneMapped: false,
      }),
    );
    innerTray.position.set(0, 0, -0.002);
    caseGroup.add(innerTray);

    // Two molded transparent booklet clips on inside-left cover
    [-0.58, 0.58].forEach((cy) => {
      const clip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.036, 0.022), clipPlasticMat);
      clip.position.set(W - 0.14, cy, -0.008);
      frontHinge.add(clip);
    });

    rootGroup.add(caseGroup);

    // --- 2. STANDALONE PHYSICAL CARTRIDGE (NS Vault glTF, Hero Showcase Scale) ---
    const cartGroup = new THREE.Group();
    cartGroup.add(
      buildCartridgeMesh(cartLabelTex, cartBackTex, grainTex, cardType, {
        width: CARTRIDGE_HERO_WIDTH,
        height: (CARTRIDGE_HERO_WIDTH * CARTRIDGE_NATIVE_HEIGHT) / CARTRIDGE_NATIVE_WIDTH,
        depth: (CARTRIDGE_HERO_WIDTH * CARTRIDGE_NATIVE_DEPTH) / CARTRIDGE_NATIVE_WIDTH,
      }),
    );
    cartGroup.visible = mode === 'cart';
    rootGroup.add(cartGroup);

    const applyLabelTexture = (nextTex: THREE.CanvasTexture) => {
      cartLabelTex.dispose();
      cartLabelTex = nextTex;
      [cartGroup, innerCart].forEach((grp) => {
        grp.traverse((obj) => {
          if (obj instanceof THREE.Mesh && (obj.name === 'cartridge-label' || obj.name === 'Sticker')) {
            const mat = obj.material as THREE.MeshPhysicalMaterial;
            mat.map = cartLabelTex;
            mat.needsUpdate = true;
          }
        });
      });
    };

    // Async image loading: coverUrl for front box; prefer iconUrl (square art) for cartridge sticker & back icon
    let disposed = false;
    let hasDedicatedIcon = false;
    const cartridgeKind: 'ns1' | 'ns2' = cardType === 'ns1' ? 'ns1' : 'ns2';
    void loadNsVaultCartridge(cartridgeKind)
      .then((source) => {
        if (disposed) return;
        clearCartridgeGroup(innerCart);
        clearCartridgeGroup(cartGroup);
        innerCart.add(buildNsVaultCartridge(source, cartLabelTex, realCartW));
        cartGroup.add(buildNsVaultCartridge(source, cartLabelTex, CARTRIDGE_HERO_WIDTH));
      })
      .catch((error) => {
        console.warn('[stage] NS Vault cartridge model unavailable, using procedural fallback', error);
      });

    if (coverUrl) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (disposed) return;
        const nextFront = createFrontCoverTexture(img, titleZh, cardType, maxAnisotropy);
        frontTex.dispose();
        frontTex = nextFront;
        frontArtMat.map = frontTex;
        frontArtMat.needsUpdate = true;

        // Use coverUrl for cartridge sticker only if no dedicated square icon loaded
        if (!hasDedicatedIcon) {
          applyLabelTexture(createCartridgeLabelTexture(img, titleZh, titleId, cardType, maxAnisotropy));
        }
      };
      img.src = coverUrl;
    }

    if (iconUrl || coverUrl) {
      const iconImg = new Image();
      iconImg.crossOrigin = 'anonymous';
      iconImg.onload = () => {
        if (disposed) return;
        const nextBack = createBackCoverTexture(
          iconImg,
          titleZh,
          titleOriginal,
          publisher,
          releaseYear,
          titleId,
          cardType,
          maxAnisotropy,
        );
        backTex.dispose();
        backTex = nextBack;
        backArtMat.map = backTex;
        backArtMat.needsUpdate = true;

        if (iconUrl) {
          hasDedicatedIcon = true;
          applyLabelTexture(createCartridgeLabelTexture(iconImg, titleZh, titleId, cardType, maxAnisotropy));
        }
      };
      iconImg.src = iconUrl || coverUrl || '';
    }

    // Smooth 360° pointer orbit with inertia
    const dom = renderer.domElement;
    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      dom.setPointerCapture(e.pointerId);
      stateRef.current.dragging = true;
      stateRef.current.lastX = e.clientX;
      stateRef.current.lastY = e.clientY;
      stateRef.current.velX = 0;
      stateRef.current.velY = 0;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!stateRef.current.dragging) return;
      const dx = e.clientX - stateRef.current.lastX;
      const dy = e.clientY - stateRef.current.lastY;
      stateRef.current.lastX = e.clientX;
      stateRef.current.lastY = e.clientY;
      stateRef.current.targetRotY += dx * 0.011;
      stateRef.current.targetRotX = Math.max(-0.85, Math.min(0.85, stateRef.current.targetRotX + dy * 0.008));
      stateRef.current.velY = dx * 0.004;
      stateRef.current.velX = dy * 0.003;
    };
    const onPointerUp = (e: PointerEvent) => {
      stateRef.current.dragging = false;
      if (dom.hasPointerCapture(e.pointerId)) dom.releasePointerCapture(e.pointerId);
    };
    const onDoubleClick = () => {
      stateRef.current.targetRotX = 0.08;
      stateRef.current.targetRotY = stateRef.current.mode === 'open' ? -0.5 : -0.42;
      stateRef.current.velX = 0;
      stateRef.current.velY = 0;
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('dblclick', onDoubleClick);

    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth || 360;
      const h = container.clientHeight || 440;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const s = stateRef.current;

      if (!s.dragging) {
        s.targetRotY += s.velY;
        s.targetRotX = Math.max(-0.85, Math.min(0.85, s.targetRotX + s.velX));
        s.velX *= 0.92;
        s.velY *= 0.92;
      }

      s.rotX += (s.targetRotX - s.rotX) * 0.11;
      s.rotY += (s.targetRotY - s.rotY) * 0.11;

      const isCart = s.mode === 'cart';
      // Smooth open-case hinge animation (0 -> -112 deg) and a real eject
      // transition from the cradle to the centered cartridge showcase.
      const targetOpen = s.mode === 'box' ? 0 : 1;
      const targetCart = isCart ? 1 : 0;
      s.openProgress += (targetOpen - s.openProgress) * 0.09;
      s.cartProgress += (targetCart - s.cartProgress) * 0.085;
      const open = s.openProgress;
      const eject = s.cartProgress;
      frontHinge.rotation.y = -open * (Math.PI * 0.62);
      innerCart.visible = open > 0.05 && eject < 0.02;
      cartGroup.visible = isCart || eject > 0.001;
      caseGroup.visible = !isCart || eject < 0.985;

      const openCaseScale = 1 - 0.32 * open;
      const openCaseX = open * 0.34;
      // 卡片飞出的同时把盒子往侧后推开并缩小，避免半大不小的卡带叠在盒子上，
      // 看起来像插在盒子里。
      caseGroup.position.x = openCaseX + eject * 0.95;
      caseGroup.position.z = -0.62 * eject;
      caseGroup.scale.setScalar(openCaseScale * (1 - 0.34 * eject));

      // eject=0 时展示用卡带正好占住内托的卡槽，接手时视觉连续。
      const startX = openCaseX + openCaseScale * 0.02;
      const startY = openCaseScale * cradleY;
      const startZ = openCaseScale * innerCartZ;
      const startScale = openCaseScale * (realCartW / CARTRIDGE_HERO_WIDTH);

      // 分三段：① 先沿 +y 把卡带从卡槽里**拔出来**（真卡带是从槽里往上取，直接
      // 往前拖会刮过槽口挡片）；② 再保持原尺寸平移到盒外；③ 离开盒子之后才放大。
      const easeInOut = (value: number) => {
        const v = Math.min(1, Math.max(0, value));
        return v * v * (3 - 2 * v);
      };
      const liftT = easeInOut(eject / 0.18);
      const pullT = easeInOut((eject - 0.15) / 0.3);
      const growT = easeInOut((eject - 0.45) / 0.55);

      const liftY = openCaseScale * realCartH * 0.95;
      const outX = startX + 0.34;
      const outY = startY + liftY + 0.08;
      const outZ = 0.78;

      const liftX = startX;
      const liftZ = startZ + (outZ - startZ) * 0.12 * liftT;
      const liftedY = startY + liftY * liftT;

      const pullX = liftX + (outX - liftX) * pullT;
      const pullY = liftedY + (outY - liftedY) * pullT;
      const pullZ = liftZ + (outZ - liftZ) * pullT;

      cartGroup.position.set(
        pullX + (0 - pullX) * growT,
        pullY + (0 - pullY) * growT,
        pullZ + (0.12 - pullZ) * growT,
      );
      cartGroup.scale.setScalar(startScale + (1 - startScale) * growT);
      cartGroup.rotation.x = -Math.sin(growT * Math.PI) * 0.05;
      cartGroup.rotation.z = Math.sin(growT * Math.PI) * 0.035;

      const floatY = Math.sin(t * 1.4) * 0.028;
      rootGroup.position.y = floatY;
      rootGroup.rotation.x = s.rotX;
      rootGroup.rotation.y = s.rotY + (!s.dragging ? Math.sin(t * 0.6) * 0.025 : 0);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('dblclick', onDoubleClick);
      grainTex.dispose();
      frontTex.dispose();
      spineTex.dispose();
      backTex.dispose();
      cartLabelTex.dispose();
      cartBackTex.dispose();
      innerSleeveTex.dispose();
      innerTrayTex.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, [titleZh, titleOriginal, publisher, releaseYear, titleId, coverUrl, iconUrl, cardType]);

  if (webglFailed) {
    return (
      <div className="stage-fallback">
        {coverUrl ? <img src={coverUrl} alt={titleZh} /> : <span>{titleZh}</span>}
      </div>
    );
  }

  return <div ref={mountRef} className="stage-canvas-host" />;
}
