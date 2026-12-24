import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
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

function createCartridgeSilhouette(w: number, h: number): THREE.Shape {
  // True Switch cartridge profile: rounded top, subtle top-right micro notch, slightly tapered bottom corners.
  const hw = w / 2;
  const hh = h / 2;
  const rTop = w * 0.085;
  const rBot = w * 0.055;
  const notchW = w * 0.075;
  const notchH = h * 0.032;

  const s = new THREE.Shape();
  s.moveTo(-hw + rBot, -hh);
  s.lineTo(hw - rBot, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rBot);
  // Right edge up to micro-notch near top-right
  s.lineTo(hw, hh - rTop - notchH * 1.4);
  s.lineTo(hw - notchW * 0.55, hh - rTop - notchH * 0.9);
  s.lineTo(hw - notchW * 0.55, hh - rTop);
  s.quadraticCurveTo(hw - notchW * 0.55, hh, hw - notchW * 0.55 - rTop * 0.85, hh);
  // Top edge to top-left
  s.lineTo(-hw + rTop, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rTop);
  // Left edge down
  s.lineTo(-hw, -hh + rBot);
  s.quadraticCurveTo(-hw, -hh, -hw + rBot, -hh);
  return s;
}

function drawKeyIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color = '#ffffff') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, size * 0.14);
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

function createFrontCoverTexture(
  img: HTMLImageElement | null,
  titleZh: string,
  cardType: CardType,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 1036; // 105:170 exact Switch box ratio
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#181a20';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (img && img.naturalWidth > 0) {
    // Cover fit without distortion
    const scale = Math.max(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    const dx = (canvas.width - dw) / 2;
    const dy = (canvas.height - dh) / 2;
    ctx.drawImage(img, dx, dy, dw, dh);
  } else {
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, '#e60012');
    grad.addColorStop(1, '#8c0010');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(titleZh.slice(0, 12), canvas.width / 2, canvas.height / 2);
  }

  // Switch 2 top red header strip when previewing Switch 2 / Key-Card on a Switch 1 cover
  if (cardType === 'ns2_full' || cardType === 'ns2_hybrid' || cardType === 'key_card') {
    ctx.fillStyle = '#e60012';
    ctx.fillRect(0, 0, canvas.width, 98);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      cardType === 'ns2_hybrid' ? 'NINTENDO SWITCH 2 EDITION' : 'NINTENDO SWITCH 2',
      canvas.width / 2,
      50,
    );
  }

  // Authentic Switch 2 Game-Key Card white bottom banner + white key badge
  if (cardType === 'key_card') {
    const bannerH = 128;
    const y = canvas.height - bannerH;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
    ctx.fillRect(0, y, canvas.width, bannerH);
    ctx.fillStyle = '#e60012';
    ctx.fillRect(0, y, canvas.width, 6);

    // Key badge pill
    ctx.fillStyle = '#14161a';
    ctx.beginPath();
    ctx.roundRect(28, y + 26, 74, 74, 16);
    ctx.fill();
    drawKeyIcon(ctx, 65, y + 63, 42, '#ffffff');

    ctx.fillStyle = '#14161a';
    ctx.font = '900 30px "PingFang SC", Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('GAME-KEY CARD · 钥匙卡', 120, y + 28);
    ctx.fillStyle = '#4b5563';
    ctx.font = '600 20px "PingFang SC", Inter, sans-serif';
    ctx.fillText('不含完整游戏数据 · 首次游玩需联网下载', 120, y + 72);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createSpineTexture(titleZh: string, cardType: CardType): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Classic Nintendo Red spine
  ctx.fillStyle = cardType === 'ns1' ? '#e60012' : '#d60016';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle highlight line along spine
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, 0, 10, canvas.height);

  // Top Switch logo mark
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 18px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(cardType === 'ns1' ? 'SWITCH' : 'SWITCH 2', canvas.width / 2, 56);

  // Vertical title along spine
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2 + 12);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 34px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const shortTitle = titleZh.length > 16 ? `${titleZh.slice(0, 15)}…` : titleZh;
  ctx.fillText(shortTitle, 0, 0);
  ctx.restore();

  // Bottom badge (Key icon for key_card, publisher mark otherwise)
  if (cardType === 'key_card') {
    drawKeyIcon(ctx, canvas.width / 2, canvas.height - 58, 34, '#ffffff');
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = '800 15px Inter, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(cardTypePrefix(cardType), canvas.width / 2, canvas.height - 48);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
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
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 1036;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8f9fb';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Red Nintendo top bar
  ctx.fillStyle = '#e60012';
  ctx.fillRect(0, 0, canvas.width, 84);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 26px Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(cardType === 'ns1' ? 'NINTENDO SWITCH' : 'NINTENDO SWITCH 2', 36, 42);
  ctx.textAlign = 'right';
  ctx.font = '700 20px monospace';
  ctx.fillText(`${cardTypePrefix(cardType)}-${(titleId || '00000').slice(-5)}`, canvas.width - 36, 42);

  // Center emblem & game info
  const centerY = 390;
  if (iconImg && iconImg.naturalWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(canvas.width / 2 - 110, centerY - 190, 220, 220, 32);
    ctx.clip();
    ctx.drawImage(iconImg, canvas.width / 2 - 110, centerY - 190, 220, 220);
    ctx.restore();
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(canvas.width / 2 - 110, centerY - 190, 220, 220, 32);
    ctx.stroke();
  }

  ctx.fillStyle = '#14161a';
  ctx.font = '900 38px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(titleZh.slice(0, 14), canvas.width / 2, centerY + 86);

  ctx.fillStyle = '#6b7280';
  ctx.font = '600 22px Inter, sans-serif';
  ctx.fillText(titleOriginal.slice(0, 34), canvas.width / 2, centerY + 132);

  // Play modes strip (TV / Tabletop / Handheld)
  const boxY = 610;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#d1d5db';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(44, boxY, canvas.width - 88, 120, 18);
  ctx.fill();
  ctx.stroke();

  const modes = ['TV 模式', '桌面模式', '掌机模式'];
  modes.forEach((label, idx) => {
    const mx = 128 + idx * 192;
    ctx.fillStyle = '#14161a';
    ctx.font = '700 22px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, mx, boxY + 52);
    ctx.fillStyle = '#e60012';
    ctx.font = '800 18px Inter, sans-serif';
    ctx.fillText('SUPPORTED', mx, boxY + 86);
  });

  if (cardType === 'key_card') {
    ctx.fillStyle = '#fff7ed';
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(44, 756, canvas.width - 88, 96, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#c2410c';
    ctx.font = '800 22px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('钥匙卡提示：需联网下载完整游戏，不绑定账号可转手', canvas.width / 2, 812);
  }

  // Bottom barcode + metadata
  ctx.fillStyle = '#14161a';
  const bx = 48;
  const by = 890;
  for (let i = 0; i < 42; i++) {
    const bw = i % 3 === 0 ? 4 : i % 2 === 0 ? 2 : 3;
    if (i % 5 !== 0) ctx.fillRect(bx + i * 6, by, bw, 76);
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = '#374151';
  ctx.font = '700 22px "PingFang SC", sans-serif';
  ctx.fillText(`${publisher} · ${releaseYear}`, canvas.width - 48, by + 34);
  ctx.fillStyle = '#9ca3af';
  ctx.font = '600 18px Inter, monospace';
  ctx.fillText('CARD RADAR ARCHIVE', canvas.width - 48, by + 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createCartridgeLabelTexture(
  img: HTMLImageElement | null,
  titleZh: string,
  titleId: string,
  cardType: CardType,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 680;
  const ctx = canvas.getContext('2d')!;

  // Background
  ctx.fillStyle = '#181a20';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (img && img.naturalWidth > 0) {
    const scale = Math.max(canvas.width / img.naturalWidth, (canvas.height - 96) / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, (canvas.width - dw) / 2, 96 + (canvas.height - 96 - dh) / 2, dw, dh);
  } else {
    ctx.fillStyle = '#e60012';
    ctx.fillRect(0, 96, canvas.width, canvas.height - 96);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 36px "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(titleZh.slice(0, 10), canvas.width / 2, canvas.height / 2 + 40);
  }

  // Top Switch / Switch 2 red header bar on sticker
  ctx.fillStyle = '#e60012';
  ctx.fillRect(0, 0, canvas.width, 96);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 28px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(cardType === 'ns1' ? 'NINTENDO SWITCH' : 'NINTENDO SWITCH 2', 24, 48);

  // Authentic white key icon in top-right corner of label for Game-Key Card
  if (cardType === 'key_card') {
    ctx.fillStyle = '#14161a';
    ctx.beginPath();
    ctx.roundRect(canvas.width - 84, 16, 64, 64, 14);
    ctx.fill();
    drawKeyIcon(ctx, canvas.width - 52, 48, 36, '#ffffff');
  }

  // Bottom serial bar on sticker
  ctx.fillStyle = 'rgba(20, 22, 26, 0.88)';
  ctx.fillRect(0, canvas.height - 54, canvas.width, 54);
  ctx.fillStyle = '#f3f4f6';
  ctx.font = '700 20px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const serial = `${cardTypePrefix(cardType)}-${(titleId || 'AAB6A').slice(-5).toUpperCase()}-CHT`;
  ctx.fillText(serial, canvas.width / 2, canvas.height - 27);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function buildCartridgeMesh(
  labelTex: THREE.Texture,
  cardType: CardType,
  scale = 1,
): THREE.Group {
  const group = new THREE.Group();
  const W = 0.96 * scale;
  const H = 1.42 * scale;
  const D = 0.145 * scale;

  const isRedShell = cardType !== 'ns1';
  const shellMat = new THREE.MeshStandardMaterial({
    color: isRedShell ? 0xd90b1c : 0x262930,
    roughness: 0.42,
    metalness: 0.06,
  });

  // Main extruded cartridge body with bevel
  const bodyShape = createCartridgeSilhouette(W, H);
  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: D,
    bevelEnabled: true,
    bevelThickness: 0.016 * scale,
    bevelSize: 0.014 * scale,
    bevelSegments: 3,
    curveSegments: 16,
  });
  bodyGeo.translate(0, 0, -D / 2);
  const body = new THREE.Mesh(bodyGeo, shellMat);
  group.add(body);

  // Subtle molded grip ribs on top-left & top-right sides
  const gripMat = new THREE.MeshStandardMaterial({
    color: isRedShell ? 0xb80816 : 0x1c1e24,
    roughness: 0.55,
    metalness: 0.05,
  });
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(0.018 * scale, 0.022 * scale, D * 0.72),
      gripMat,
    );
    rib.position.set(-W / 2 - 0.008 * scale, H * 0.16 + i * 0.055 * scale, 0);
    group.add(rib);
  }

  // Front sticker recessed plane
  const labelW = W * 0.84;
  const labelH = H * 0.76;
  const labelGeo = new THREE.PlaneGeometry(labelW, labelH);
  const labelMat = new THREE.MeshStandardMaterial({
    map: labelTex,
    roughness: 0.24,
    metalness: 0.04,
  });
  const label = new THREE.Mesh(labelGeo, labelMat);
  label.position.set(0, H * 0.06, D / 2 + 0.017 * scale);
  group.add(label);

  // Bottom front molded arrow triangle (signature Nintendo Switch cartridge detail)
  const triShape = new THREE.Shape();
  const tw = 0.095 * scale;
  const th = 0.075 * scale;
  triShape.moveTo(-tw / 2, th / 2);
  triShape.lineTo(tw / 2, th / 2);
  triShape.lineTo(0, -th / 2);
  triShape.closePath();
  const triGeo = new THREE.ShapeGeometry(triShape);
  const triMat = new THREE.MeshStandardMaterial({
    color: isRedShell ? 0xa30714 : 0x17191e,
    roughness: 0.7,
  });
  const tri = new THREE.Mesh(triGeo, triMat);
  tri.position.set(0, -H * 0.415, D / 2 + 0.017 * scale);
  group.add(tri);

  // BACK SIDE: Contact bay recess + 8 metallic gold contact pins + 9 plastic divider ribs
  const bayW = W * 0.86;
  const bayH = H * 0.34;
  const bayBg = new THREE.Mesh(
    new THREE.PlaneGeometry(bayW, bayH),
    new THREE.MeshStandardMaterial({
      color: isRedShell ? 0x1e2126 : 0x14161b,
      roughness: 0.65,
    }),
  );
  bayBg.rotation.y = Math.PI;
  bayBg.position.set(0, -H * 0.28, -D / 2 - 0.017 * scale);
  group.add(bayBg);

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe6be53,
    metalness: 0.94,
    roughness: 0.16,
  });
  const pinCount = 8;
  const pinSpacing = bayW / (pinCount + 0.8);
  const pinW = pinSpacing * 0.56;
  const pinH = bayH * 0.78;
  for (let i = 0; i < pinCount; i++) {
    const px = -((pinCount - 1) / 2) * pinSpacing + i * pinSpacing;
    const pin = new THREE.Mesh(new THREE.BoxGeometry(pinW, pinH, 0.008 * scale), goldMat);
    pin.position.set(px, -H * 0.28, -D / 2 - 0.019 * scale);
    group.add(pin);
  }

  // Plastic divider ribs between pins
  for (let i = 0; i <= pinCount; i++) {
    const rx = -(pinCount / 2) * pinSpacing + i * pinSpacing;
    const rib = new THREE.Mesh(
      new THREE.BoxGeometry(0.016 * scale, bayH * 0.94, 0.022 * scale),
      shellMat,
    );
    rib.position.set(rx, -H * 0.28, -D / 2 - 0.024 * scale);
    group.add(rib);
  }

  // Back top molded Nintendo plate
  const backPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(W * 0.78, H * 0.38),
    new THREE.MeshStandardMaterial({
      color: isRedShell ? 0xc20919 : 0x202329,
      roughness: 0.5,
    }),
  );
  backPlate.rotation.y = Math.PI;
  backPlate.position.set(0, H * 0.21, -D / 2 - 0.017 * scale);
  group.add(backPlate);

  return group;
}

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

  // Refs for smooth animation without recreating WebGL context on mode change
  const stateRef = useRef({
    mode,
    targetRotX: 0.1,
    targetRotY: -0.46,
    rotX: 0.1,
    rotY: -0.46,
    velX: 0,
    velY: 0,
    openProgress: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  useEffect(() => {
    stateRef.current.mode = mode;
    if (mode === 'open') {
      stateRef.current.targetRotX = 0.12;
      stateRef.current.targetRotY = -0.32;
    } else if (mode === 'cart') {
      stateRef.current.targetRotX = 0.08;
      stateRef.current.targetRotY = -0.35;
    } else {
      stateRef.current.targetRotX = 0.1;
      stateRef.current.targetRotY = -0.48;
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

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 360, container.clientHeight || 440);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(
      34,
      (container.clientWidth || 360) / (container.clientHeight || 440),
      0.1,
      100,
    );
    camera.position.set(0, 0.08, 4.7);

    // Clean Nintendo-studio 3-point lighting
    const hemi = new THREE.HemisphereLight(0xffffff, 0xdbe3f0, 0.85);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(3.2, 4.5, 4.8);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.75);
    rimLight.position.set(-4.0, 2.0, -3.5);
    scene.add(rimLight);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // Load cover & icon images asynchronously and update textures
    let frontTex = createFrontCoverTexture(null, titleZh, cardType);
    const spineTex = createSpineTexture(titleZh, cardType);
    let backTex = createBackCoverTexture(null, titleZh, titleOriginal, publisher, releaseYear, titleId, cardType);
    let cartLabelTex = createCartridgeLabelTexture(null, titleZh, titleId, cardType);

    // --- 1. CASE GROUP (Exact 105 x 170 x 11 mm proportions scaled x1.42) ---
    const caseGroup = new THREE.Group();
    const S = 1.42;
    const W = 1.05 * S;
    const H = 1.70 * S;
    const D = 0.115 * S;
    const halfD = D / 2;

    // Clear translucent polycarbonate plastic material
    const clearPlasticMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      transparent: true,
      // A real Switch case rim is clear: keep it barely visible so the printed
      // sleeve is not washed out by a milky white film.
      opacity: 0.09,
      roughness: 0.12,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      ior: 1.49,
      reflectivity: 0.9,
      depthWrite: false,
    });
    const trayPlasticMat = new THREE.MeshPhysicalMaterial({
      color: 0xeef2f7,
      transparent: true,
      opacity: 0.82,
      roughness: 0.25,
      metalness: 0.02,
      clearcoat: 0.7,
    });

    // Back shell + interior tray (stationary half)
    const backShellShape = createRoundedRectShape(W, H, 0.075);
    const backShellGeo = new THREE.ExtrudeGeometry(backShellShape, {
      depth: halfD,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    backShellGeo.translate(0, 0, -halfD);
    const backShell = new THREE.Mesh(backShellGeo, trayPlasticMat);
    caseGroup.add(backShell);

    // Back printed cover sleeve (slightly inset from clear edge)
    const sleeveW = W * 0.975;
    const sleeveH = H * 0.98;
    const backArtMat = new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.28, metalness: 0.02 });
    const backArt = new THREE.Mesh(new THREE.PlaneGeometry(sleeveW, sleeveH), backArtMat);
    backArt.rotation.y = Math.PI;
    backArt.position.set(0, 0, -halfD - 0.011);
    caseGroup.add(backArt);

    // Clear outer glossy sleeve over back
    const clearBackSheet = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.985, H * 0.985), clearPlasticMat);
    clearBackSheet.rotation.y = Math.PI;
    clearBackSheet.position.set(0, 0, -halfD - 0.015);
    caseGroup.add(clearBackSheet);

    // Left Red Spine (authentic Nintendo Switch left spine!)
    const spineMat = new THREE.MeshStandardMaterial({ map: spineTex, roughness: 0.28, metalness: 0.02 });
    const spine = new THREE.Mesh(new THREE.PlaneGeometry(D * 0.96, sleeveH), spineMat);
    spine.rotation.y = -Math.PI / 2;
    spine.position.set(-W / 2 - 0.011, 0, 0);
    caseGroup.add(spine);

    // Interior cartridge clip cradle + miniature clipped cartridge (visible when opened!)
    const cradle = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.94, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xdbe2ec, roughness: 0.45 }),
    );
    cradle.position.set(0.02, -0.08, 0.008);
    caseGroup.add(cradle);

    const innerCart = buildCartridgeMesh(cartLabelTex, cardType, 0.88);
    innerCart.position.set(0.1, -0.06, 0.01);
    caseGroup.add(innerCart);

    // Front Door Pivot on Left Hinge (x = -W/2) so the case physically opens!
    const frontHinge = new THREE.Group();
    frontHinge.position.set(-W / 2, 0, 0);
    caseGroup.add(frontHinge);

    const frontShellGeo = new THREE.ExtrudeGeometry(backShellShape, {
      depth: halfD * 0.92,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    const frontShell = new THREE.Mesh(frontShellGeo, clearPlasticMat);
    frontShell.position.set(W / 2, 0, 0.004);
    frontHinge.add(frontShell);

    // Front cover artwork (inset slightly inside the translucent clear case rim)
    const frontArtMat = new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.24, metalness: 0.03 });
    const frontArt = new THREE.Mesh(new THREE.PlaneGeometry(sleeveW, sleeveH), frontArtMat);
    frontArt.position.set(W / 2, 0, halfD + 0.009);
    frontHinge.add(frontArt);

    // Inner front cover printed backing (so when opened, inside of front door looks clean)
    const innerFrontMat = new THREE.MeshStandardMaterial({
      color: cardType === 'ns1' ? 0xf3f4f6 : 0xfef2f2,
      roughness: 0.55,
    });
    const innerFront = new THREE.Mesh(new THREE.PlaneGeometry(sleeveW, sleeveH), innerFrontMat);
    innerFront.rotation.y = Math.PI;
    innerFront.position.set(W / 2, 0, 0.004);
    frontHinge.add(innerFront);

    // Glossy clear film overlay in front of cover art
    const clearFrontSheet = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.99, H * 0.99), clearPlasticMat);
    clearFrontSheet.position.set(W / 2, 0, halfD + 0.015);
    frontHinge.add(clearFrontSheet);

    rootGroup.add(caseGroup);

    // --- 2. STANDALONE PHYSICAL CARTRIDGE GROUP ---
    const cartGroup = buildCartridgeMesh(cartLabelTex, cardType, 1.32);
    cartGroup.visible = mode === 'cart';
    rootGroup.add(cartGroup);

    // Async image loading
    let disposed = false;
    if (coverUrl) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (disposed) return;
        const nextFront = createFrontCoverTexture(img, titleZh, cardType);
        frontTex.dispose();
        frontTex = nextFront;
        frontArtMat.map = frontTex;
        frontArtMat.needsUpdate = true;

        const nextCart = createCartridgeLabelTexture(img, titleZh, titleId, cardType);
        cartLabelTex.dispose();
        cartLabelTex = nextCart;
        // Update both standalone cartridge and inner clipped cartridge label textures
        [cartGroup, innerCart].forEach((grp) => {
          grp.traverse((obj) => {
            if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial && obj.material.map) {
              obj.material.map = cartLabelTex;
              obj.material.needsUpdate = true;
            }
          });
        });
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
        );
        backTex.dispose();
        backTex = nextBack;
        backArtMat.map = backTex;
        backArtMat.needsUpdate = true;
      };
      iconImg.src = iconUrl || coverUrl || '';
    }

    // Pointer interaction (full 360° Y orbit + clamped X tilt + inertia)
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
      stateRef.current.targetRotX = 0.1;
      stateRef.current.targetRotY = stateRef.current.mode === 'open' ? -0.32 : -0.46;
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
      caseGroup.visible = !isCart;
      cartGroup.visible = isCart;

      // Smooth open-case hinge animation (0 -> -112 degrees)
      const targetOpen = s.mode === 'open' ? 1 : 0;
      s.openProgress += (targetOpen - s.openProgress) * 0.09;
      frontHinge.rotation.y = -s.openProgress * (Math.PI * 0.62);
      // The clipped cartridge only makes sense once the lid is open.
      innerCart.visible = s.openProgress > 0.06;

      // Shift case slightly right when opened so both halves stay centered,
      // and shrink it because an opened case spans roughly twice the width.
      caseGroup.position.x = s.openProgress * 0.30;
      caseGroup.scale.setScalar(1 - 0.36 * s.openProgress);

      const floatY = Math.sin(t * 1.5) * 0.035;
      rootGroup.position.y = floatY;
      rootGroup.rotation.x = s.rotX;
      rootGroup.rotation.y = s.rotY + (!s.dragging ? Math.sin(t * 0.65) * 0.03 : 0);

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
      frontTex.dispose();
      spineTex.dispose();
      backTex.dispose();
      cartLabelTex.dispose();
      envTex.dispose();
      pmrem.dispose();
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
