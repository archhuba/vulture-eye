import * as THREE from 'three';
import {
  getCachedAssetBlobUrl,
  getPreloadedPuzzleCanvasImage,
  PUZZLE_CANVAS_IMAGE_URLS,
} from './core/assetPreloader';
import { COPY } from './localization';
import type { Language } from './types';

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function finalizeDataTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTexturePack {
  woodFloorColor: THREE.CanvasTexture;
  woodFloorBump: THREE.CanvasTexture;
  woodFloorRoughness: THREE.CanvasTexture;
  wallpaperColor: THREE.CanvasTexture;
  wallpaperBump: THREE.CanvasTexture;
  wallpaperRoughness: THREE.CanvasTexture;
  darkOakColor: THREE.CanvasTexture;
  darkOakBump: THREE.CanvasTexture;
  darkOakRoughness: THREE.CanvasTexture;
  brickColor: THREE.CanvasTexture;
  brickBump: THREE.CanvasTexture;
  clothSheetColor: THREE.CanvasTexture;
  clothSheetBump: THREE.CanvasTexture;
  persianRugColor: THREE.CanvasTexture;
  persianRugBump: THREE.CanvasTexture;
  calendarColor: THREE.CanvasTexture;
  portraitColor: THREE.CanvasTexture;
  portraitBackColor: THREE.CanvasTexture;
  prescriptionColor: THREE.CanvasTexture;
  paintingOldMan: THREE.CanvasTexture;
  paintingEyeClock: THREE.CanvasTexture;
  paintingShadowChair: THREE.CanvasTexture;
  paintingSplitMirror: THREE.CanvasTexture;
  windowRainBump: THREE.CanvasTexture;
  windowRainAlpha: THREE.CanvasTexture;
  moonTexture: THREE.CanvasTexture;
  dustSpriteTexture: THREE.CanvasTexture;
  steamSpriteTexture: THREE.CanvasTexture;
  crtStaticTexture: THREE.CanvasTexture;
  updateCrtStatic: (elapsed: number, showSilhouette?: boolean, force?: boolean) => void;
  mirrorGlassColor: THREE.CanvasTexture;
  vultureEyeReflection: THREE.CanvasTexture;
  hiddenDoorFa: THREE.CanvasTexture;
  hiddenDoorEn: THREE.CanvasTexture;
  studyNoteColor: THREE.CanvasTexture;
  studyNoteBackColor: THREE.CanvasTexture;
  bookshelfPlaques: THREE.CanvasTexture[];
  archiveLedgerSpineColor: THREE.CanvasTexture;
  archiveLedgerSpineEmissive: THREE.CanvasTexture;
  archiveLedgerCoverColor: THREE.CanvasTexture;
  archivePageColor: THREE.CanvasTexture;
  tornScrapColor: THREE.CanvasTexture;
  crimsonMorseCoverColor: THREE.CanvasTexture;
  crimsonMorseCoverBump: THREE.CanvasTexture;
  kitchenTileColor: THREE.CanvasTexture;
  kitchenTileBump: THREE.CanvasTexture;
  kitchenTileRoughness: THREE.CanvasTexture;
  kitchenWallTileColor: THREE.CanvasTexture;
  kitchenWallTileBump: THREE.CanvasTexture;
  kitchenCounterNoteColor: THREE.CanvasTexture;
  morseChartColor: THREE.CanvasTexture;
  clockFaceColor: THREE.CanvasTexture;
  puzzleCanvasTextures: [THREE.Texture, THREE.Texture, THREE.Texture, THREE.Texture];
  puzzleDialMaskTexture: THREE.CanvasTexture;
  dispose: () => void;
}

export function buildHiddenDoorTexture(
  lang: Language,
  anisotropy: number,
): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 1024);
  ctx.clearRect(0, 0, 512, 1024);

  ctx.save();
  ctx.strokeStyle = 'rgba(235, 220, 192, 0.92)';
  ctx.fillStyle = 'rgba(242, 229, 204, 0.95)';
  ctx.lineWidth = 3;

  const cx = 256;
  const cy = 270;
  ctx.beginPath();
  ctx.moveTo(cx - 110, cy);
  ctx.quadraticCurveTo(cx, cy - 66, cx + 110, cy);
  ctx.quadraticCurveTo(cx, cy + 66, cx - 110, cy);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 11, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineWidth = 1.6;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 48, cy + Math.sin(a) * 38);
    ctx.lineTo(cx + Math.cos(a) * 78, cy + Math.sin(a) * 58);
    ctx.stroke();
  }

  const lines = COPY[lang].doorHiddenPoemLines;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = lang === 'fa' ? 'rtl' : 'ltr';
  ctx.font =
    lang === 'fa'
      ? '600 25px "Vazirmatn", Tahoma, sans-serif'
      : '600 24px "Cormorant Garamond", Georgia, serif';

  lines.forEach((line, idx) => {
    const y = 452 + idx * 64;
    ctx.fillStyle = 'rgba(246, 232, 200, 0.98)';
    ctx.fillText(line, cx, y);
  });

  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(220, 202, 168, 0.78)';
  const baseX = 186;
  const baseY = 720;
  for (let i = 0; i < 8; i++) {
    const ox = baseX + i * 20;
    ctx.beginPath();
    ctx.moveTo(ox, baseY - 22);
    ctx.lineTo(ox - 4, baseY + 22);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function buildMoonTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);

  const halo = ctx.createRadialGradient(256, 256, 74, 256, 256, 248);
  halo.addColorStop(0, 'rgba(190, 215, 255, 0.52)');
  halo.addColorStop(0.28, 'rgba(130, 165, 225, 0.22)');
  halo.addColorStop(0.62, 'rgba(70, 105, 165, 0.06)');
  halo.addColorStop(1, 'rgba(20, 35, 65, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 512, 512);

  ctx.save();
  ctx.beginPath();
  ctx.arc(256, 256, 94, 0, Math.PI * 2);
  ctx.clip();

  const discGrad = ctx.createRadialGradient(232, 232, 14, 256, 256, 96);
  discGrad.addColorStop(0, '#eef4ff');
  discGrad.addColorStop(0.65, '#c7d6ee');
  discGrad.addColorStop(1, '#8ca0c2');
  ctx.fillStyle = discGrad;
  ctx.fillRect(150, 150, 212, 212);

  const maria: [number, number, number, number, number][] = [
    [225, 220, 34, 24, 0.2],
    [278, 238, 28, 36, -0.3],
    [244, 285, 38, 20, 0.1],
    [214, 266, 20, 18, 0.4],
    [282, 205, 20, 14, -0.2],
  ];
  maria.forEach(([mx, my, rx, ry, rot]) => {
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(rot);
    ctx.fillStyle = 'rgba(75, 90, 118, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  const craters: [number, number, number][] = [
    [245, 242, 11],
    [280, 275, 14],
    [215, 248, 8],
    [262, 206, 9],
    [296, 245, 7],
    [232, 304, 10],
    [268, 298, 6],
  ];
  craters.forEach(([cx, cy, r]) => {
    ctx.fillStyle = 'rgba(65, 78, 104, 0.24)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(240, 246, 255, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx - 1, cy - 1, r, Math.PI * 0.85, Math.PI * 1.75);
    ctx.stroke();
  });

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function buildRadialSpriteTexture(innerRgba: string, midRgba: string): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(64, 64);
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  grad.addColorStop(0, innerRgba);
  grad.addColorStop(0.42, midRgba);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildAntiqueMirrorTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 1024);
  const bg = ctx.createLinearGradient(0, 0, 512, 1024);
  bg.addColorStop(0, '#2a3442');
  bg.addColorStop(0.42, '#445364');
  bg.addColorStop(0.75, '#2b3440');
  bg.addColorStop(1, '#1a2029');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 1024);

  // Diagonal subtle silver sheen bands
  const sheen = ctx.createLinearGradient(0, 120, 512, 760);
  sheen.addColorStop(0, 'rgba(180, 205, 232, 0)');
  sheen.addColorStop(0.45, 'rgba(198, 218, 240, 0.14)');
  sheen.addColorStop(0.55, 'rgba(198, 218, 240, 0.05)');
  sheen.addColorStop(1, 'rgba(180, 205, 232, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 512, 1024);

  // Aged mercury silvering foxing & dark tarnish near edges
  const vig = ctx.createRadialGradient(256, 512, 140, 256, 512, 520);
  vig.addColorStop(0, 'rgba(10, 14, 18, 0)');
  vig.addColorStop(0.72, 'rgba(12, 14, 18, 0.34)');
  vig.addColorStop(1, 'rgba(6, 7, 10, 0.88)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, 512, 1024);

  for (let i = 0; i < 65; i++) {
    const sx = (i * 173) % 512;
    const sy = (i * 251) % 1024;
    const edgeDist = Math.min(sx, 512 - sx, sy, 1024 - sy);
    if (edgeDist > 120 && i % 3 !== 0) continue;
    const r = 8 + (i % 24);
    const g = ctx.createRadialGradient(sx, sy, 1, sx, sy, r);
    g.addColorStop(0, 'rgba(18, 16, 14, 0.42)');
    g.addColorStop(1, 'rgba(18, 16, 14, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeColorTexture(canvas, anisotropy, 1, 1);
}

function buildVultureEyeReflectionTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 1024);
  ctx.clearRect(0, 0, 512, 1024);

  // Cold ghostly aura behind the reflection inside the tarnished glass
  const aura = ctx.createRadialGradient(256, 370, 24, 256, 430, 275);
  aura.addColorStop(0, 'rgba(155, 194, 236, 0.44)');
  aura.addColorStop(0.55, 'rgba(58, 82, 114, 0.22)');
  aura.addColorStop(1, 'rgba(6, 10, 16, 0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, 512, 1024);

  // Dark hunched Victorian/Qajar wool coat & high collar
  ctx.fillStyle = '#090b10';
  ctx.beginPath();
  ctx.moveTo(96, 980);
  ctx.quadraticCurveTo(108, 560, 198, 478);
  ctx.lineTo(314, 478);
  ctx.quadraticCurveTo(404, 560, 416, 980);
  ctx.closePath();
  ctx.fill();

  // Upturned coat lapels & pale shirt cravat glimpse
  ctx.fillStyle = '#141820';
  ctx.beginPath();
  ctx.moveTo(192, 480);
  ctx.lineTo(256, 610);
  ctx.lineTo(320, 480);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#7b8089';
  ctx.beginPath();
  ctx.moveTo(238, 488);
  ctx.lineTo(256, 578);
  ctx.lineTo(274, 488);
  ctx.closePath();
  ctx.fill();

  // Gaunt pale elderly head
  const faceGrad = ctx.createRadialGradient(256, 345, 18, 256, 365, 112);
  faceGrad.addColorStop(0, '#c8cfda');
  faceGrad.addColorStop(0.65, '#86909e');
  faceGrad.addColorStop(1, '#363d48');
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.moveTo(186, 336);
  ctx.quadraticCurveTo(184, 240, 256, 236);
  ctx.quadraticCurveTo(328, 240, 326, 336);
  ctx.quadraticCurveTo(320, 434, 256, 468);
  ctx.quadraticCurveTo(192, 434, 186, 336);
  ctx.closePath();
  ctx.fill();

  // Sunken cheekbone hollows & brow shadow
  ctx.fillStyle = 'rgba(18, 22, 30, 0.55)';
  ctx.beginPath();
  ctx.ellipse(214, 392, 22, 30, 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(298, 392, 22, 30, -0.28, 0, Math.PI * 2);
  ctx.fill();

  // Deep forehead wrinkles & frown lines
  ctx.strokeStyle = 'rgba(34, 40, 50, 0.62)';
  ctx.lineWidth = 2.2;
  [284, 297, 310].forEach((fy, idx) => {
    ctx.beginPath();
    ctx.moveTo(212 + idx * 6, fy);
    ctx.quadraticCurveTo(256, fy + 5, 300 - idx * 6, fy);
    ctx.stroke();
  });

  // Wispy silver-white hair tufts & gaunt stubble/beard
  ctx.strokeStyle = 'rgba(205, 214, 226, 0.55)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 24; i++) {
    const side = i < 12 ? -1 : 1;
    const bx = 256 + side * (56 + (i % 12) * 3);
    const by = 248 + (i % 7) * 14;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx + side * 26, by + 26, bx + side * 14, by + 74);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(145, 152, 164, 0.35)';
  ctx.beginPath();
  ctx.moveTo(214, 412);
  ctx.quadraticCurveTo(256, 488, 298, 412);
  ctx.quadraticCurveTo(256, 452, 214, 412);
  ctx.fill();

  // Gaunt nose & grim thin mouth
  ctx.strokeStyle = 'rgba(24, 28, 36, 0.72)';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(256, 336);
  ctx.lineTo(251, 392);
  ctx.lineTo(262, 396);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(16, 18, 24, 0.85)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(232, 424);
  ctx.quadraticCurveTo(256, 418, 280, 425);
  ctx.stroke();

  // Deep dark left eye socket (mostly shadowed)
  ctx.fillStyle = 'rgba(8, 10, 14, 0.96)';
  ctx.beginPath();
  ctx.ellipse(222, 344, 22, 13, -0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(82, 94, 112, 0.32)';
  ctx.beginPath();
  ctx.arc(222, 344, 5, 0, Math.PI * 2);
  ctx.fill();

  // Unmistakable pale milky-blue filmed "Vulture Eye" on right side of face
  const eyeX = 289;
  const eyeY = 342;

  const eyeGlow = ctx.createRadialGradient(eyeX, eyeY, 4, eyeX, eyeY, 54);
  eyeGlow.addColorStop(0, 'rgba(225, 242, 255, 0.78)');
  eyeGlow.addColorStop(0.42, 'rgba(155, 198, 240, 0.3)');
  eyeGlow.addColorStop(1, 'rgba(110, 150, 195, 0)');
  ctx.fillStyle = eyeGlow;
  ctx.beginPath();
  ctx.arc(eyeX, eyeY, 54, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(eyeX - 27, eyeY);
  ctx.quadraticCurveTo(eyeX, eyeY - 19, eyeX + 27, eyeY);
  ctx.quadraticCurveTo(eyeX, eyeY + 18, eyeX - 27, eyeY);
  ctx.closePath();
  ctx.fillStyle = '#d3e1ef';
  ctx.fill();
  ctx.clip();

  const irisGrad = ctx.createRadialGradient(eyeX, eyeY, 2, eyeX, eyeY, 14);
  irisGrad.addColorStop(0, '#f2f8ff');
  irisGrad.addColorStop(0.55, '#9fc2e3');
  irisGrad.addColorStop(1, '#4b6c8c');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(eyeX, eyeY, 13.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#091018';
  ctx.beginPath();
  ctx.arc(eyeX, eyeY, 3.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(244, 250, 255, 0.72)';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.arc(eyeX - 2, eyeY - 2, 9, 0.25, 2.5);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = 'rgba(10, 14, 20, 0.92)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(eyeX - 28, eyeY);
  ctx.quadraticCurveTo(eyeX, eyeY - 20, eyeX + 28, eyeY);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function* proceduralTextureSteps(
  anisotropy: number,
): Generator<number, ProceduralTexturePack, void> {
  const createdForCleanup: THREE.Texture[] = [];
  const track = <T extends THREE.Texture>(tex: T): T => {
    createdForCleanup.push(tex);
    return tex;
  };
  let completed = false;
  try {
    // 1. Scratched, Warped, Aged Dark Floorboards (Color + Bump + Roughness)
  const [floorCanvas, fCtx] = createCanvas(1024, 1024);
  const [floorBumpCanvas, fbCtx] = createCanvas(1024, 1024);
  const [floorRoughCanvas, frCtx] = createCanvas(1024, 1024);

  fCtx.fillStyle = '#140d09';
  fCtx.fillRect(0, 0, 1024, 1024);
  fbCtx.fillStyle = '#757575';
  fbCtx.fillRect(0, 0, 1024, 1024);
  frCtx.fillStyle = '#d4d4d4';
  frCtx.fillRect(0, 0, 1024, 1024);

  const plankRows = 9;
  const plankH = 1024 / plankRows;
  for (let row = 0; row < plankRows; row++) {
    const offset = (row % 2) * 240;
    for (let col = -1; col < 3; col++) {
      const px = col * 512 + offset;
      const py = row * plankH;
      const shade = 16 + ((row * 17 + col * 31) & 15);
      fCtx.fillStyle = `rgb(${shade + 13}, ${shade + 2}, ${shade - 3})`;
      fCtx.fillRect(px + 2, py + 2, 508, plankH - 4);

      const bumpBase = 115 + ((row * 13 + col * 19) % 28);
      fbCtx.fillStyle = `rgb(${bumpBase}, ${bumpBase}, ${bumpBase})`;
      fbCtx.fillRect(px + 2, py + 2, 508, plankH - 4);

      const roughBase = 175 + ((row * 23 + col * 7) % 55);
      frCtx.fillStyle = `rgb(${roughBase}, ${roughBase}, ${roughBase})`;
      frCtx.fillRect(px + 2, py + 2, 508, plankH - 4);

      // Deep wood grain, splits, and scratches
      for (let g = 0; g < 40; g++) {
        const gy = py + 5 + ((g * 19 + row * 11) % (plankH - 10));
        const wave = Math.sin(g * 0.8 + row) * 8;
        fCtx.strokeStyle =
          g % 3 === 0 ? 'rgba(6, 4, 2, 0.55)' : 'rgba(56, 38, 25, 0.28)';
        fCtx.lineWidth = 1 + (g % 2);
        fCtx.beginPath();
        fCtx.moveTo(px + 3, gy);
        fCtx.bezierCurveTo(px + 165, gy + wave, px + 340, gy - wave, px + 506, gy);
        fCtx.stroke();

        fbCtx.strokeStyle = g % 2 === 0 ? 'rgba(30,30,30,0.55)' : 'rgba(205,205,205,0.22)';
        fbCtx.lineWidth = 1.4;
        fbCtx.beginPath();
        fbCtx.moveTo(px + 3, gy);
        fbCtx.bezierCurveTo(px + 165, gy + wave, px + 340, gy - wave, px + 506, gy);
        fbCtx.stroke();
      }

      // Scratches across planks
      for (let s = 0; s < 4; s++) {
        const sx = px + 40 + ((s * 123 + row * 47) % 420);
        const sy = py + 12 + ((s * 31) % (plankH - 24));
        fCtx.strokeStyle = 'rgba(78, 56, 40, 0.36)';
        fCtx.lineWidth = 1.2;
        fCtx.beginPath();
        fCtx.moveTo(sx, sy);
        fCtx.lineTo(sx + 48, sy + (s % 2 === 0 ? 11 : -9));
        fCtx.stroke();

        fbCtx.strokeStyle = '#252525';
        fbCtx.lineWidth = 1.6;
        fbCtx.beginPath();
        fbCtx.moveTo(sx, sy);
        fbCtx.lineTo(sx + 48, sy + (s % 2 === 0 ? 11 : -9));
        fbCtx.stroke();
      }

      // Plank seams
      fCtx.strokeStyle = '#060403';
      fCtx.lineWidth = 5;
      fCtx.strokeRect(px, py, 512, plankH);
      fbCtx.strokeStyle = '#101010';
      fbCtx.lineWidth = 6;
      fbCtx.strokeRect(px, py, 512, plankH);
    }
  }
  // Dark damp rot stains
  for (let i = 0; i < 16; i++) {
    const rx = (i * 197) % 1024;
    const ry = (i * 263) % 1024;
    const rr = 45 + (i % 70);
    const g = fCtx.createRadialGradient(rx, ry, 4, rx, ry, rr);
    g.addColorStop(0, 'rgba(6, 5, 4, 0.45)');
    g.addColorStop(1, 'rgba(6, 5, 4, 0)');
    fCtx.fillStyle = g;
    fCtx.beginPath();
    fCtx.arc(rx, ry, rr, 0, Math.PI * 2);
    fCtx.fill();
  }

  yield 0.1;

  // 2. Peeling, Damp-Stained 30-Year-Old Wallpaper (Color + Bump + Roughness)
  const [wallCanvas, wCtx] = createCanvas(512, 512);
  const [wallBumpCanvas, wbCtx] = createCanvas(512, 512);
  const [wallRoughCanvas, wrCtx] = createCanvas(512, 512);

  wCtx.fillStyle = '#161a1d';
  wCtx.fillRect(0, 0, 512, 512);
  wbCtx.fillStyle = '#787878';
  wbCtx.fillRect(0, 0, 512, 512);
  wrCtx.fillStyle = '#e2e2e2';
  wrCtx.fillRect(0, 0, 512, 512);

  for (let x = 0; x < 512; x += 64) {
    wCtx.fillStyle = x % 128 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.14)';
    wCtx.fillRect(x, 0, 32, 512);
  }
  for (let y = 0; y < 512; y += 128) {
    for (let x = 0; x < 512; x += 128) {
      const ox = x + ((y / 128) % 2) * 64;
      wCtx.save();
      wCtx.translate(ox % 512, y + 64);
      wCtx.strokeStyle = 'rgba(118, 124, 128, 0.16)';
      wCtx.fillStyle = 'rgba(32, 37, 41, 0.45)';
      wCtx.lineWidth = 2;
      wCtx.beginPath();
      wCtx.moveTo(0, -38);
      wCtx.quadraticCurveTo(30, 0, 0, 38);
      wCtx.quadraticCurveTo(-30, 0, 0, -38);
      wCtx.fill();
      wCtx.stroke();
      wCtx.restore();

      wbCtx.save();
      wbCtx.translate(ox % 512, y + 64);
      wbCtx.fillStyle = '#c4c4c4';
      wbCtx.beginPath();
      wbCtx.moveTo(0, -36);
      wbCtx.quadraticCurveTo(28, 0, 0, 36);
      wbCtx.quadraticCurveTo(-28, 0, 0, -36);
      wbCtx.fill();
      wbCtx.restore();
    }
  }
  // Peeling strips & water-damage vertical drips
  for (let p = 0; p < 7; p++) {
    const px = 38 + ((p * 79) % 440);
    const py = 20 + ((p * 113) % 360);
    const pw = 16 + (p % 18);
    const ph = 70 + (p % 65);
    wCtx.fillStyle = 'rgba(18, 15, 13, 0.72)';
    wCtx.fillRect(px, py, pw, ph);
    wCtx.strokeStyle = 'rgba(120, 114, 102, 0.34)';
    wCtx.lineWidth = 2;
    wCtx.strokeRect(px, py, pw, ph);

    wbCtx.fillStyle = '#323232';
    wbCtx.fillRect(px, py, pw, ph);
    wbCtx.strokeStyle = '#ececec';
    wbCtx.lineWidth = 3;
    wbCtx.beginPath();
    wbCtx.moveTo(px + pw, py);
    wbCtx.lineTo(px + pw, py + ph);
    wbCtx.stroke();

    wrCtx.fillStyle = '#fafafa';
    wrCtx.fillRect(px, py, pw, ph);
  }
  // Damp mold blotches & water streaks
  for (let i = 0; i < 42; i++) {
    const rx = (i * 97) % 512;
    const ry = (i * 151) % 512;
    const r = 20 + (i % 44);
    const grad = wCtx.createRadialGradient(rx, ry, 2, rx, ry, r);
    grad.addColorStop(0, i % 3 === 0 ? 'rgba(14, 18, 12, 0.36)' : 'rgba(6, 7, 9, 0.32)');
    grad.addColorStop(1, 'rgba(6, 7, 9, 0)');
    wCtx.fillStyle = grad;
    wCtx.beginPath();
    wCtx.arc(rx, ry, r, 0, Math.PI * 2);
    wCtx.fill();
  }

  yield 0.18;

  // 3. Dark Warped Oak Furniture Wood
  const [oakCanvas, oCtx] = createCanvas(512, 512);
  const [oakBumpCanvas, obCtx] = createCanvas(512, 512);
  const [oakRoughCanvas, orCtx] = createCanvas(512, 512);

  oCtx.fillStyle = '#21140d';
  oCtx.fillRect(0, 0, 512, 512);
  obCtx.fillStyle = '#808080';
  obCtx.fillRect(0, 0, 512, 512);
  orCtx.fillStyle = '#cfcfcf';
  orCtx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 3) {
    oCtx.fillStyle = y % 9 === 0 ? 'rgba(8, 5, 3, 0.56)' : 'rgba(58, 36, 22, 0.3)';
    oCtx.fillRect(0, y, 512, 2);
    obCtx.fillStyle = y % 9 === 0 ? '#424242' : '#9c9c9c';
    obCtx.fillRect(0, y, 512, 2);
    orCtx.fillStyle = y % 12 === 0 ? '#e4e4e4' : '#b2b2b2';
    orCtx.fillRect(0, y, 512, 2);
  }

  // 4. Aged Soot-Stained Stone/Brick Hearth
  const [brickCanvas, brCtx] = createCanvas(512, 512);
  const [brickBumpCanvas, brbCtx] = createCanvas(512, 512);
  brCtx.fillStyle = '#181412';
  brCtx.fillRect(0, 0, 512, 512);
  brbCtx.fillStyle = '#303030';
  brbCtx.fillRect(0, 0, 512, 512);

  const brickRows = 10;
  const bh = 512 / brickRows;
  for (let r = 0; r < brickRows; r++) {
    const off = (r % 2) * 52;
    for (let c = -1; c < 6; c++) {
      const bx = c * 104 + off;
      const by = r * bh;
      const v = 28 + ((r * 19 + c * 31) % 24);
      brCtx.fillStyle = `rgb(${v + 16}, ${v + 4}, ${v})`;
      brCtx.fillRect(bx + 3, by + 3, 98, bh - 6);
      brbCtx.fillStyle = `rgb(${155 + ((r * c) % 45)}, ${155 + ((r * c) % 45)}, ${155 + ((r * c) % 45)})`;
      brbCtx.fillRect(bx + 3, by + 3, 98, bh - 6);
    }
  }

  // 5. Tattered Stained Linen Cloth
  const [clothCanvas, cCtx] = createCanvas(512, 512);
  const [clothBumpCanvas, cbCtx] = createCanvas(512, 512);
  cCtx.fillStyle = '#afa695';
  cCtx.fillRect(0, 0, 512, 512);
  cbCtx.fillStyle = '#808080';
  cbCtx.fillRect(0, 0, 512, 512);

  for (let x = 0; x < 512; x += 28) {
    const g = cCtx.createLinearGradient(x, 0, x + 28, 0);
    g.addColorStop(0, 'rgba(34, 30, 24, 0.38)');
    g.addColorStop(0.45, 'rgba(222, 212, 196, 0.25)');
    g.addColorStop(1, 'rgba(34, 30, 24, 0.36)');
    cCtx.fillStyle = g;
    cCtx.fillRect(x, 0, 28, 512);

    const bg = cbCtx.createLinearGradient(x, 0, x + 28, 0);
    bg.addColorStop(0, '#323232');
    bg.addColorStop(0.45, '#dedede');
    bg.addColorStop(1, '#323232');
    cbCtx.fillStyle = bg;
    cbCtx.fillRect(x, 0, 28, 512);
  }
  // Age grime spots on linen
  for (let i = 0; i < 22; i++) {
    const gx = (i * 89) % 512;
    const gy = (i * 137) % 512;
    const gr = 18 + (i % 34);
    const gg = cCtx.createRadialGradient(gx, gy, 2, gx, gy, gr);
    gg.addColorStop(0, 'rgba(54, 46, 36, 0.32)');
    gg.addColorStop(1, 'rgba(54, 46, 36, 0)');
    cCtx.fillStyle = gg;
    cCtx.beginPath();
    cCtx.arc(gx, gy, gr, 0, Math.PI * 2);
    cCtx.fill();
  }

  yield 0.25;

  // 6. Worn Traditional Persian Rug (Faded Crimson, Indigo, Gold Medallion)
  const [rugCanvas, rCtx] = createCanvas(1024, 1024);
  const [rugBumpCanvas, rbCtx] = createCanvas(1024, 1024);
  rCtx.fillStyle = '#2d0f12';
  rCtx.fillRect(0, 0, 1024, 1024);
  rbCtx.fillStyle = '#747474';
  rbCtx.fillRect(0, 0, 1024, 1024);

  rCtx.strokeStyle = '#6f532c';
  rCtx.lineWidth = 34;
  rCtx.strokeRect(40, 40, 944, 944);
  rCtx.strokeStyle = '#151e29';
  rCtx.lineWidth = 22;
  rCtx.strokeRect(86, 86, 852, 852);
  rCtx.strokeStyle = '#8b6a3b';
  rCtx.lineWidth = 6;
  rCtx.strokeRect(120, 120, 784, 784);

  // Corner spandrels (Lachak)
  [
    [120, 120],
    [904, 120],
    [120, 904],
    [904, 904],
  ].forEach(([cx, cy]) => {
    rCtx.fillStyle = '#18212e';
    rCtx.beginPath();
    rCtx.arc(cx, cy, 115, 0, Math.PI * 2);
    rCtx.fill();
    rCtx.strokeStyle = '#7d5f34';
    rCtx.lineWidth = 4;
    rCtx.stroke();
  });

  // Central Toranj medallion
  rCtx.save();
  rCtx.translate(512, 512);
  rCtx.fillStyle = '#131b26';
  rCtx.beginPath();
  rCtx.moveTo(0, -230);
  rCtx.quadraticCurveTo(95, -90, 170, 0);
  rCtx.quadraticCurveTo(95, 90, 0, 230);
  rCtx.quadraticCurveTo(-95, 90, -170, 0);
  rCtx.quadraticCurveTo(-95, -90, 0, -230);
  rCtx.closePath();
  rCtx.fill();
  rCtx.strokeStyle = '#927141';
  rCtx.lineWidth = 8;
  rCtx.stroke();

  rCtx.fillStyle = '#4a181c';
  rCtx.beginPath();
  rCtx.arc(0, 0, 66, 0, Math.PI * 2);
  rCtx.fill();
  rCtx.restore();

  // Worn faded patches & carpet nap bump
  for (let i = 0; i < 24; i++) {
    const wx = (i * 179) % 1024;
    const wy = (i * 233) % 1024;
    const wr = 45 + (i % 80);
    const wg = rCtx.createRadialGradient(wx, wy, 6, wx, wy, wr);
    wg.addColorStop(0, 'rgba(66, 56, 48, 0.34)');
    wg.addColorStop(1, 'rgba(66, 56, 48, 0)');
    rCtx.fillStyle = wg;
    rCtx.beginPath();
    rCtx.arc(wx, wy, wr, 0, Math.PI * 2);
    rCtx.fill();
  }
  for (let y = 0; y < 1024; y += 3) {
    rbCtx.fillStyle = y % 6 === 0 ? 'rgba(220,220,220,0.16)' : 'rgba(45,45,45,0.16)';
    rbCtx.fillRect(0, y, 1024, 1);
  }

  yield 0.34;

  // 7. Wall Calendar with Circled 8 (Non-prompt visual clue)
  const [calCanvas, calCtx] = createCanvas(256, 320);
  calCtx.fillStyle = '#c5b89d';
  calCtx.fillRect(0, 0, 256, 320);
  calCtx.fillStyle = '#241513';
  calCtx.fillRect(0, 0, 256, 56);
  calCtx.fillStyle = '#dfd5c0';
  calCtx.font = 'bold 24px Georgia, serif';
  calCtx.textAlign = 'center';
  calCtx.fillText('OCTOBER', 128, 36);
  calCtx.fillStyle = '#241e18';
  calCtx.font = '18px monospace';
  let day = 1;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 7; col++) {
      if (day > 31) break;
      const x = 28 + col * 33;
      const y = 94 + row * 40;
      calCtx.fillText(String(day), x, y);
      if (day === 8) {
        calCtx.strokeStyle = '#681818';
        calCtx.lineWidth = 3.8;
        calCtx.beginPath();
        calCtx.arc(x, y - 6, 15, 0, Math.PI * 2);
        calCtx.stroke();
      }
      day++;
    }
  }

  // 8. Framed Portrait Front & Scratched Rear Backing (for 3D Inspection!)
  const [portCanvas, pCtx] = createCanvas(256, 320);
  pCtx.fillStyle = '#141110';
  pCtx.fillRect(0, 0, 256, 320);
  const pGrad = pCtx.createRadialGradient(128, 130, 12, 128, 140, 140);
  pGrad.addColorStop(0, '#5a4f41');
  pGrad.addColorStop(1, '#0e0c0b');
  pCtx.fillStyle = pGrad;
  pCtx.fillRect(16, 16, 224, 288);
  pCtx.fillStyle = '#181412';
  pCtx.beginPath();
  pCtx.arc(128, 120, 44, 0, Math.PI * 2);
  pCtx.fill();
  pCtx.beginPath();
  pCtx.ellipse(128, 255, 76, 86, 0, Math.PI, Math.PI * 2);
  pCtx.fill();
  // One pale milky vulture eye
  pCtx.fillStyle = '#d3e0ee';
  pCtx.beginPath();
  pCtx.arc(143, 115, 5, 0, Math.PI * 2);
  pCtx.fill();
  // Cracked glass lines
  pCtx.strokeStyle = 'rgba(210, 218, 226, 0.35)';
  pCtx.lineWidth = 1.4;
  pCtx.beginPath();
  pCtx.moveTo(40, 30);
  pCtx.lineTo(132, 122);
  pCtx.lineTo(205, 198);
  pCtx.moveTo(132, 122);
  pCtx.lineTo(95, 270);
  pCtx.stroke();

  const [portBackCanvas, pbCtx] = createCanvas(256, 320);
  pbCtx.fillStyle = '#2d2016';
  pbCtx.fillRect(0, 0, 256, 320);
  for (let y = 0; y < 320; y += 4) {
    pbCtx.fillStyle = y % 8 === 0 ? 'rgba(12,7,4,0.35)' : 'rgba(64,45,30,0.22)';
    pbCtx.fillRect(0, y, 256, 2);
  }
  pbCtx.fillStyle = 'rgba(214, 196, 165, 0.78)';
  pbCtx.font = 'bold 34px Georgia, serif';
  pbCtx.textAlign = 'center';
  pbCtx.fillText('1  -  2', 128, 164);

  // 9. Crumpled Medical Prescription Slip (for 3D Inspection!)
  const [rxCanvas, rxCtx] = createCanvas(384, 512);
  rxCtx.fillStyle = '#cfc2a6';
  rxCtx.fillRect(0, 0, 384, 512);
  for (let i = 0; i < 18; i++) {
    const cx = (i * 73) % 384;
    const cy = (i * 119) % 512;
    const g = rxCtx.createRadialGradient(cx, cy, 2, cx, cy, 48);
    g.addColorStop(0, 'rgba(90, 74, 52, 0.2)');
    g.addColorStop(1, 'rgba(90, 74, 52, 0)');
    rxCtx.fillStyle = g;
    rxCtx.fillRect(0, 0, 384, 512);
  }
  rxCtx.fillStyle = '#2b221b';
  rxCtx.font = 'bold 26px Georgia, serif';
  rxCtx.fillText('Rx  CLINICAL RECORD', 44, 68);
  rxCtx.strokeStyle = '#3b3027';
  rxCtx.lineWidth = 2;
  rxCtx.beginPath();
  rxCtx.moveTo(42, 86);
  rxCtx.lineTo(340, 86);
  rxCtx.stroke();

  rxCtx.font = 'italic 20px Georgia, serif';
  rxCtx.fillText('Patient: [SMUDGED]', 44, 134);
  rxCtx.fillText('Diagnosis: Dissociative', 44, 178);
  rxCtx.fillText('Auditory Hyperesthesia', 44, 210);
  rxCtx.fillText('Dosage: Nightly - 8th Day', 44, 264);
  rxCtx.strokeStyle = '#6e1919';
  rxCtx.lineWidth = 2.5;
  rxCtx.beginPath();
  rxCtx.moveTo(212, 272);
  rxCtx.lineTo(298, 272);
  rxCtx.stroke();

  yield 0.41;

  // 10. Four Distinct Gothic-Persian Oil Paintings with Aged Cracked Varnish
  const applyOilVarnishAndCracks = (
    pctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    seed: number,
  ) => {
    // Subtle canvas linen weave
    pctx.fillStyle = 'rgba(255, 240, 210, 0.025)';
    for (let y = 0; y < h; y += 4) {
      pctx.fillRect(0, y, w, 1);
    }
    for (let x = 0; x < w; x += 4) {
      pctx.fillRect(x, 0, 1, h);
    }

    // Cracked aged varnish craquelure lines
    pctx.strokeStyle = 'rgba(14, 10, 7, 0.42)';
    pctx.lineWidth = 0.9;
    for (let i = 0; i < 42; i++) {
      let cx = ((i * 89 + seed * 53) % (w - 40)) + 20;
      let cy = ((i * 137 + seed * 97) % (h - 40)) + 20;
      pctx.beginPath();
      pctx.moveTo(cx, cy);
      for (let s = 0; s < 4; s++) {
        cx += Math.sin(i * 2.1 + s + seed) * 26;
        cy += Math.cos(i * 1.7 + s * 1.4 + seed) * 24;
        pctx.lineTo(cx, cy);
      }
      pctx.stroke();
    }

    // Warm yellowed-amber aged varnish glaze & soot vignette
    const vig = pctx.createRadialGradient(w * 0.5, h * 0.46, w * 0.18, w * 0.5, h * 0.5, h * 0.62);
    vig.addColorStop(0, 'rgba(130, 96, 48, 0.06)');
    vig.addColorStop(0.65, 'rgba(32, 22, 14, 0.34)');
    vig.addColorStop(1, 'rgba(6, 5, 4, 0.86)');
    pctx.fillStyle = vig;
    pctx.fillRect(0, 0, w, h);

    // Subtle Persian inner gilded border rule
    pctx.strokeStyle = 'rgba(154, 122, 66, 0.34)';
    pctx.lineWidth = 2;
    pctx.strokeRect(14, 14, w - 28, h - 28);
  };

  const makeGothicPainting = (
    kind: 'old_man' | 'eye_clock' | 'shadow_chair' | 'split_mirror',
  ): THREE.CanvasTexture => {
    const w = 384;
    const h = 480;
    const [pc, pctx] = createCanvas(w, h);
    pctx.fillStyle = '#0e0c0b';
    pctx.fillRect(0, 0, w, h);

    const bg = pctx.createRadialGradient(w * 0.5, h * 0.42, 18, w * 0.5, h * 0.5, 260);
    bg.addColorStop(0, kind === 'shadow_chair' ? '#2c3642' : '#3a2b20');
    bg.addColorStop(1, '#090809');
    pctx.fillStyle = bg;
    pctx.fillRect(10, 10, w - 20, h - 20);

    if (kind === 'old_man') {
      // 1) Oil Portrait of the Old Man with the Milky-Blue Vulture Eye
      pctx.fillStyle = '#141110';
      pctx.beginPath();
      pctx.moveTo(64, 466);
      pctx.quadraticCurveTo(90, 300, 192, 282);
      pctx.quadraticCurveTo(294, 300, 320, 466);
      pctx.closePath();
      pctx.fill();

      // Pale collar & coat lapel
      pctx.fillStyle = '#5e5548';
      pctx.beginPath();
      pctx.moveTo(164, 288);
      pctx.lineTo(192, 354);
      pctx.lineTo(220, 288);
      pctx.closePath();
      pctx.fill();

      // Chiaroscuro gaunt face
      const fg = pctx.createRadialGradient(204, 192, 10, 192, 200, 82);
      fg.addColorStop(0, '#c8b89f');
      fg.addColorStop(0.6, '#7a6955');
      fg.addColorStop(1, '#261f1a');
      pctx.fillStyle = fg;
      pctx.beginPath();
      pctx.ellipse(192, 196, 56, 76, 0, 0, Math.PI * 2);
      pctx.fill();

      // Wispy silver hair
      pctx.strokeStyle = 'rgba(205, 198, 185, 0.55)';
      pctx.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        const s = i < 8 ? -1 : 1;
        const hx = 192 + s * (42 + (i % 8) * 3);
        const hy = 136 + (i % 6) * 11;
        pctx.beginPath();
        pctx.moveTo(hx, hy);
        pctx.quadraticCurveTo(hx + s * 16, hy + 20, hx + s * 8, hy + 52);
        pctx.stroke();
      }

      // Shadowed left eye & milky-blue Vulture right eye
      pctx.fillStyle = '#120f0d';
      pctx.beginPath();
      pctx.ellipse(170, 188, 13, 8, 0, 0, Math.PI * 2);
      pctx.fill();

      pctx.fillStyle = '#dbe8f4';
      pctx.beginPath();
      pctx.ellipse(215, 187, 14, 9, 0, 0, Math.PI * 2);
      pctx.fill();
      pctx.fillStyle = '#8cb2d6';
      pctx.beginPath();
      pctx.arc(215, 187, 6.5, 0, Math.PI * 2);
      pctx.fill();
      pctx.fillStyle = '#0c1218';
      pctx.beginPath();
      pctx.arc(215, 187, 2.2, 0, Math.PI * 2);
      pctx.fill();

      applyOilVarnishAndCracks(pctx, w, h, 1);
    } else if (kind === 'eye_clock') {
      // 2) Gothic Clock with a Central Staring Eye
      pctx.fillStyle = '#1d140e';
      pctx.beginPath();
      pctx.roundRect(82, 54, 220, 372, [110, 110, 12, 12]);
      pctx.fill();
      pctx.strokeStyle = '#6e532b';
      pctx.lineWidth = 5;
      pctx.stroke();

      // Tarnished clock dial
      const dg = pctx.createRadialGradient(192, 190, 16, 192, 190, 92);
      dg.addColorStop(0, '#c6b695');
      dg.addColorStop(0.72, '#8b7b5d');
      dg.addColorStop(1, '#3b3224');
      pctx.fillStyle = dg;
      pctx.beginPath();
      pctx.arc(192, 190, 86, 0, Math.PI * 2);
      pctx.fill();
      pctx.strokeStyle = '#2b2014';
      pctx.lineWidth = 4;
      pctx.stroke();

      // Persian/Roman numeral ticks
      pctx.fillStyle = '#1b140d';
      pctx.font = 'bold 16px Georgia, serif';
      pctx.textAlign = 'center';
      pctx.textBaseline = 'middle';
      const labels = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
      labels.forEach((lbl, idx) => {
        const a = (idx / 12) * Math.PI * 2 - Math.PI / 2;
        pctx.fillText(lbl, 192 + Math.cos(a) * 67, 190 + Math.sin(a) * 67);
      });

      // Central Staring Eye inside the clock face
      pctx.fillStyle = '#e2ebf2';
      pctx.beginPath();
      pctx.moveTo(148, 190);
      pctx.quadraticCurveTo(192, 158, 236, 190);
      pctx.quadraticCurveTo(192, 222, 148, 190);
      pctx.closePath();
      pctx.fill();
      pctx.strokeStyle = '#241812';
      pctx.lineWidth = 2.5;
      pctx.stroke();

      pctx.fillStyle = '#89accb';
      pctx.beginPath();
      pctx.arc(192, 190, 16, 0, Math.PI * 2);
      pctx.fill();
      pctx.fillStyle = '#0b0e14';
      pctx.beginPath();
      pctx.arc(192, 190, 6, 0, Math.PI * 2);
      pctx.fill();

      // Clock hands pointing at 8 & 12
      pctx.strokeStyle = '#17110c';
      pctx.lineWidth = 4;
      pctx.beginPath();
      pctx.moveTo(192, 190);
      pctx.lineTo(192, 130);
      pctx.moveTo(192, 190);
      pctx.lineTo(154, 212);
      pctx.stroke();

      // Brass pendulum below
      pctx.strokeStyle = '#7c5d2e';
      pctx.lineWidth = 3;
      pctx.beginPath();
      pctx.moveTo(192, 280);
      pctx.lineTo(192, 378);
      pctx.stroke();
      pctx.fillStyle = '#8f6b32';
      pctx.beginPath();
      pctx.arc(192, 386, 18, 0, Math.PI * 2);
      pctx.fill();

      applyOilVarnishAndCracks(pctx, w, h, 2);
    } else if (kind === 'shadow_chair') {
      // 3) The Living Room with a Shadow Standing Behind the Rocking Chair
      // Moonlit window at left
      pctx.fillStyle = '#4f6d94';
      pctx.fillRect(36, 72, 92, 162);
      pctx.strokeStyle = '#171310';
      pctx.lineWidth = 6;
      pctx.strokeRect(36, 72, 92, 162);
      pctx.beginPath();
      pctx.moveTo(82, 72);
      pctx.lineTo(82, 234);
      pctx.moveTo(36, 152);
      pctx.lineTo(128, 152);
      pctx.stroke();

      // Stone hearth glow at right
      pctx.fillStyle = '#241a16';
      pctx.fillRect(240, 175, 112, 175);
      const embers = pctx.createRadialGradient(296, 332, 4, 296, 332, 54);
      embers.addColorStop(0, 'rgba(218, 86, 26, 0.72)');
      embers.addColorStop(1, 'rgba(40, 14, 8, 0)');
      pctx.fillStyle = embers;
      pctx.fillRect(242, 260, 108, 90);

      // Floor perspective & faded rug
      pctx.fillStyle = '#241412';
      pctx.beginPath();
      pctx.moveTo(42, 456);
      pctx.lineTo(106, 338);
      pctx.lineTo(290, 338);
      pctx.lineTo(352, 456);
      pctx.closePath();
      pctx.fill();

      // Tall looming human shadow standing behind the rocking chair
      pctx.fillStyle = 'rgba(5, 6, 9, 0.94)';
      pctx.beginPath();
      pctx.ellipse(194, 156, 24, 32, 0, 0, Math.PI * 2);
      pctx.fill();
      pctx.beginPath();
      pctx.moveTo(154, 342);
      pctx.quadraticCurveTo(160, 200, 194, 188);
      pctx.quadraticCurveTo(228, 200, 234, 342);
      pctx.closePath();
      pctx.fill();
      // Faint pale pinpoint eye in shadow head
      pctx.fillStyle = '#adc7e3';
      pctx.beginPath();
      pctx.arc(202, 153, 2.5, 0, Math.PI * 2);
      pctx.fill();

      // Antique wooden rocking chair in foreground
      pctx.strokeStyle = '#4e3523';
      pctx.lineWidth = 5;
      pctx.beginPath();
      pctx.moveTo(148, 244);
      pctx.lineTo(156, 342);
      pctx.lineTo(222, 342);
      pctx.moveTo(156, 342);
      pctx.lineTo(150, 386);
      pctx.moveTo(214, 342);
      pctx.lineTo(218, 386);
      pctx.stroke();
      pctx.beginPath();
      pctx.arc(185, 346, 48, 0.35, Math.PI - 0.35);
      pctx.stroke();

      applyOilVarnishAndCracks(pctx, w, h, 3);
    } else {
      // 4) Split-Face Mirror Painting (Arched Persian Mirror)
      pctx.strokeStyle = '#7e6032';
      pctx.lineWidth = 10;
      pctx.beginPath();
      pctx.moveTo(76, 424);
      pctx.lineTo(76, 176);
      pctx.quadraticCurveTo(192, 48, 308, 176);
      pctx.lineTo(308, 424);
      pctx.closePath();
      pctx.stroke();

      pctx.save();
      pctx.beginPath();
      pctx.moveTo(82, 420);
      pctx.lineTo(82, 178);
      pctx.quadraticCurveTo(192, 56, 302, 178);
      pctx.lineTo(302, 420);
      pctx.closePath();
      pctx.clip();

      // Left half: warm human face
      pctx.fillStyle = '#2d241c';
      pctx.fillRect(80, 56, 112, 370);
      pctx.fillStyle = '#bfa98d';
      pctx.beginPath();
      pctx.arc(192, 224, 62, Math.PI * 0.5, Math.PI * 1.5);
      pctx.fill();
      pctx.fillStyle = '#241c16';
      pctx.beginPath();
      pctx.ellipse(166, 214, 11, 6, 0, 0, Math.PI * 2);
      pctx.fill();

      // Right half: hollow corpse / vulture-eye reflection
      pctx.fillStyle = '#0c1016';
      pctx.fillRect(192, 56, 112, 370);
      pctx.fillStyle = '#525b68';
      pctx.beginPath();
      pctx.arc(192, 224, 62, -Math.PI * 0.5, Math.PI * 0.5);
      pctx.fill();
      // Hollow cheek & milky eye
      pctx.fillStyle = '#090c11';
      pctx.beginPath();
      pctx.ellipse(216, 248, 14, 22, 0.2, 0, Math.PI * 2);
      pctx.fill();
      pctx.fillStyle = '#d4e5f7';
      pctx.beginPath();
      pctx.ellipse(218, 214, 13, 8, 0, 0, Math.PI * 2);
      pctx.fill();
      pctx.fillStyle = '#80a8cf';
      pctx.beginPath();
      pctx.arc(218, 214, 5.5, 0, Math.PI * 2);
      pctx.fill();

      // Vertical crack splitting the mirror glass down the center
      pctx.strokeStyle = 'rgba(220, 232, 245, 0.72)';
      pctx.lineWidth = 2.4;
      pctx.beginPath();
      pctx.moveTo(192, 68);
      pctx.lineTo(186, 160);
      pctx.lineTo(197, 255);
      pctx.lineTo(188, 355);
      pctx.lineTo(194, 420);
      pctx.stroke();
      pctx.restore();

      applyOilVarnishAndCracks(pctx, w, h, 4);
    }

    return finalizeColorTexture(pc, anisotropy, 1, 1);
  };

  // 11. Cracked & Rainy Window Glass
  const [rainCanvas, rnCtx] = createCanvas(512, 512);
  const [rainAlphaCanvas, rnaCtx] = createCanvas(512, 512);
  rnCtx.fillStyle = '#808080';
  rnCtx.fillRect(0, 0, 512, 512);
  rnaCtx.fillStyle = '#383838';
  rnaCtx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 240; i++) {
    const rx = (i * 73) % 512;
    const ry = (i * 131) % 512;
    const len = 18 + (i % 52);
    rnCtx.strokeStyle = 'rgba(235, 235, 235, 0.72)';
    rnCtx.lineWidth = 1.6;
    rnCtx.beginPath();
    rnCtx.moveTo(rx, ry);
    rnCtx.lineTo(rx - 3, ry + len);
    rnCtx.stroke();

    rnaCtx.strokeStyle = 'rgba(215, 215, 215, 0.65)';
    rnaCtx.lineWidth = 2;
    rnaCtx.beginPath();
    rnaCtx.moveTo(rx, ry);
    rnaCtx.lineTo(rx - 3, ry + len);
    rnaCtx.stroke();
  }
  // Hairline glass crack
  rnCtx.strokeStyle = '#ffffff';
  rnCtx.lineWidth = 2;
  rnCtx.beginPath();
  rnCtx.moveTo(90, 60);
  rnCtx.lineTo(195, 190);
  rnCtx.lineTo(260, 310);
  rnCtx.moveTo(195, 190);
  rnCtx.lineTo(310, 155);
  rnCtx.stroke();

  // 12. Animated CRT Static Snow CanvasTexture (supports eerie dark silhouette + glowing eyes)
  const CRT_W = 192;
  const CRT_H = 144;
  const [crtCanvas, crtCtx] = createCanvas(CRT_W, CRT_H);
  const crtImage = crtCtx.createImageData(CRT_W, CRT_H);
  const crtStaticTexture = new THREE.CanvasTexture(crtCanvas);
  crtStaticTexture.colorSpace = THREE.SRGBColorSpace;
  crtStaticTexture.minFilter = THREE.LinearFilter;
  crtStaticTexture.magFilter = THREE.LinearFilter;
  crtStaticTexture.generateMipmaps = false;

  let lastCrtUpdate = -1;
  let lastSilhouetteMode = false;
  let crtPrngSeed = 0x51a7c3f1;
  let crtSilBuffers: {
    rawShape: Float32Array;
    eyeGlow: Float32Array;
    vig: Float32Array;
  } | null = null;

  const ensureCrtSilhouetteBuffers = () => {
    if (crtSilBuffers) return crtSilBuffers;
    const total = CRT_W * CRT_H;
    const rawShape = new Float32Array(total);
    const eyeGlow = new Float32Array(total);
    const vig = new Float32Array(total);
    const baseCx = 0.49;

    for (let y = 0; y < CRT_H; y++) {
      const ny = (y + 0.5) / CRT_H;
      const vy = Math.abs(ny - 0.5) * 2.0;
      const headDy = (ny - 0.37) / 0.138;
      const shoulderT = Math.max(0, ny - 0.54);
      const halfW =
        ny < 0.545 ? 0.046 : 0.046 + 0.195 * (1 - Math.exp(-shoulderT * 6.8));
      const leDy = (ny - 0.352) * 1.35;

      for (let x = 0; x < CRT_W; x++) {
        const idx = y * CRT_W + x;
        const nx = (x + 0.5) / CRT_W;
        const vx = Math.abs(nx - 0.5) * 2.0;
        const edgeDist = Math.max(vx, vy);
        vig[idx] = edgeDist > 0.86 ? Math.max(0.18, 1 - (edgeDist - 0.86) * 4.5) : 1.0;

        const sx = nx - baseCx;
        const headDx = sx / 0.092;
        const headDist = Math.sqrt(headDx * headDx + headDy * headDy) - 1.0;
        const torsoDist = ny > 0.44 ? (Math.abs(sx) - halfW) * 5.2 : 1.0;
        rawShape[idx] = Math.min(headDist, torsoDist);

        const leDx = nx - (baseCx - 0.031);
        const reDx = nx - (baseCx + 0.031);
        const eg =
          Math.exp(-(leDx * leDx + leDy * leDy) / 0.00022) +
          Math.exp(-(reDx * reDx + leDy * leDy) / 0.00022);
        eyeGlow[idx] = eg > 0.01 ? eg : 0;
      }
    }

    crtSilBuffers = { rawShape, eyeGlow, vig };
    return crtSilBuffers;
  };

  const updateCrtStatic = (elapsed: number, showSilhouette = false, force = false) => {
    if (!force && showSilhouette === lastSilhouetteMode && elapsed - lastCrtUpdate < 0.042) {
      return;
    }
    lastCrtUpdate = elapsed;
    lastSilhouetteMode = showSilhouette;

    const data = crtImage.data;
    const scanY = Math.floor((elapsed * 42) % CRT_H);
    let seed = crtPrngSeed;

    if (!showSilhouette) {
      for (let y = 0; y < CRT_H; y++) {
        const scanBoost = Math.abs(y - scanY) < 5 ? 36 : 0;
        const lineDim = (y & 1) === 0 ? 0.86 : 1.0;
        for (let x = 0; x < CRT_W; x++) {
          const idx = (y * CRT_W + x) * 4;
          seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
          const rnd = (seed >>> 24) * 0.5686; // [0..145]
          const n = ((rnd + scanBoost) * lineDim) | 0;
          data[idx] = n;
          data[idx + 1] = n < 249 ? n + 6 : 255;
          data[idx + 2] = n < 241 ? n + 14 : 255;
          data[idx + 3] = 255;
        }
      }
      crtPrngSeed = seed;
      crtCtx.putImageData(crtImage, 0, 0);
      crtStaticTexture.needsUpdate = true;
      return;
    }

    // Heavy static snow + bright horizontal tracking bands + fuzzy dark human silhouette with glowing eyes
    const { rawShape, eyeGlow, vig } = ensureCrtSilhouetteBuffers();
    const bar1Y = (elapsed * 0.14 + 0.28) % 1.0;
    const bar2Y = (elapsed * 0.09 + 0.72) % 1.0;
    const eyePulse = 0.84 + 0.16 * Math.sin(elapsed * 7.2);

    for (let y = 0; y < CRT_H; y++) {
      const ny = (y + 0.5) / CRT_H;
      const dBar1 = Math.abs(ny - bar1Y);
      const dBar2 = Math.abs(ny - bar2Y);
      const barBoost =
        Math.max(0, 1 - dBar1 / 0.065) * 68 + Math.max(0, 1 - dBar2 / 0.045) * 48;
      const lineDim = (y & 1) === 0 ? 0.91 : 1.0;
      const rowOffset = y * CRT_W;

      for (let x = 0; x < CRT_W; x++) {
        const pIdx = rowOffset + x;
        const idx = pIdx * 4;

        seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
        const r1 = (seed >>> 24) / 255;
        seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
        const r2 = ((seed >>> 24) / 255) - 0.5;

        const snowRaw = (88 + r1 * 145 + barBoost) * lineDim;
        const silRaw = 1 - (rawShape[pIdx] + r2 * 0.42 + 0.08) / 0.28;
        const silMask = silRaw <= 0 ? 0 : silRaw >= 1 ? 1 : silRaw;

        const darkBody = 12 + r1 * 24 + barBoost * 0.08;
        let lum = snowRaw * (1 - silMask * 0.93) + darkBody * silMask;

        const eg = eyeGlow[pIdx];
        if (eg > 0) {
          lum += eg * 215 * eyePulse * (0.85 + r1 * 0.3);
        }

        const outRaw = (lum * vig[pIdx]) | 0;
        const out = outRaw < 0 ? 0 : outRaw > 255 ? 255 : outRaw;
        data[idx] = out;
        data[idx + 1] = out < 252 ? out + ((out * 0.01) | 0) : 255;
        data[idx + 2] = out < 248 ? out + ((out * 0.03) | 0) : 255;
        data[idx + 3] = 255;
      }
    }
    crtPrngSeed = seed;
    crtCtx.putImageData(crtImage, 0, 0);
    crtStaticTexture.needsUpdate = true;
  };

  const woodFloorColor = track(finalizeColorTexture(floorCanvas, anisotropy, 4.5, 5.5));
  const woodFloorBump = track(finalizeDataTexture(floorBumpCanvas, anisotropy, 4.5, 5.5));
  const woodFloorRoughness = track(finalizeDataTexture(floorRoughCanvas, anisotropy, 4.5, 5.5));
  const wallpaperColor = track(finalizeColorTexture(wallCanvas, anisotropy, 5.5, 2.2));
  const wallpaperBump = track(finalizeDataTexture(wallBumpCanvas, anisotropy, 5.5, 2.2));
  const wallpaperRoughness = track(finalizeDataTexture(wallRoughCanvas, anisotropy, 5.5, 2.2));
  const darkOakColor = track(finalizeColorTexture(oakCanvas, anisotropy, 1, 1));
  const darkOakBump = track(finalizeDataTexture(oakBumpCanvas, anisotropy, 1, 1));
  const darkOakRoughness = track(finalizeDataTexture(oakRoughCanvas, anisotropy, 1, 1));
  const brickColor = track(finalizeColorTexture(brickCanvas, anisotropy, 1.5, 1.5));
  const brickBump = track(finalizeDataTexture(brickBumpCanvas, anisotropy, 1.5, 1.5));
  const clothSheetColor = track(finalizeColorTexture(clothCanvas, anisotropy, 1.5, 1.5));
  const clothSheetBump = track(finalizeDataTexture(clothBumpCanvas, anisotropy, 1.5, 1.5));
  const persianRugColor = track(finalizeColorTexture(rugCanvas, anisotropy, 1, 1));
  const persianRugBump = track(finalizeDataTexture(rugBumpCanvas, anisotropy, 1, 1));
  const calendarColor = track(finalizeColorTexture(calCanvas, anisotropy, 1, 1));
  const portraitColor = track(finalizeColorTexture(portCanvas, anisotropy, 1, 1));
  const portraitBackColor = track(finalizeColorTexture(portBackCanvas, anisotropy, 1, 1));
  const prescriptionColor = track(finalizeColorTexture(rxCanvas, anisotropy, 1, 1));
  const paintingOldMan = track(makeGothicPainting('old_man'));
  const paintingEyeClock = track(makeGothicPainting('eye_clock'));
  yield 0.48;
  const paintingShadowChair = track(makeGothicPainting('shadow_chair'));
  const paintingSplitMirror = track(makeGothicPainting('split_mirror'));
  const windowRainBump = track(finalizeDataTexture(rainCanvas, anisotropy, 1, 1));
  const windowRainAlpha = track(finalizeDataTexture(rainAlphaCanvas, anisotropy, 1, 1));
  track(crtStaticTexture);
  yield 0.54;
  const moonTexture = track(buildMoonTexture(anisotropy));
  const dustSpriteTexture = track(buildRadialSpriteTexture(
    'rgba(230, 240, 255, 1)',
    'rgba(180, 205, 240, 0.4)',
  ));
  const steamSpriteTexture = track(buildRadialSpriteTexture(
    'rgba(220, 226, 232, 0.65)',
    'rgba(180, 190, 200, 0.2)',
  ));
  const mirrorGlassColor = track(buildAntiqueMirrorTexture(anisotropy));
  const vultureEyeReflection = track(buildVultureEyeReflectionTexture(anisotropy));
  const hiddenDoorFa = track(buildHiddenDoorTexture('fa', anisotropy));
  const hiddenDoorEn = track(buildHiddenDoorTexture('en', anisotropy));
  yield 0.62;

  // 13. Act 2 Study Puzzle 1: Razi Psychiatric Hospital Intake Form + Upside-Down Patient Scribble
  const buildStudyNoteTextures = (): {
    front: THREE.CanvasTexture;
    back: THREE.CanvasTexture;
  } => {
    const w = 1024;
    const h = 1280;
    const [nc, nctx] = createCanvas(w, h);

    // Aged warm ivory clinic paper base
    const baseGrad = nctx.createLinearGradient(0, 0, w, h);
    baseGrad.addColorStop(0, '#dcd0ae');
    baseGrad.addColorStop(0.5, '#cdbc93');
    baseGrad.addColorStop(1, '#baa57a');
    nctx.fillStyle = baseGrad;
    nctx.fillRect(0, 0, w, h);

    // Subtle paper fiber grain, creases & age stains
    for (let i = 0; i < 36; i++) {
      const sx = (i * 197) % w;
      const sy = (i * 257) % h;
      const sr = 42 + (i % 95);
      const sg = nctx.createRadialGradient(sx, sy, 4, sx, sy, sr);
      sg.addColorStop(0, i % 3 === 0 ? 'rgba(96, 72, 42, 0.16)' : 'rgba(65, 48, 28, 0.1)');
      sg.addColorStop(1, 'rgba(65, 48, 28, 0)');
      nctx.fillStyle = sg;
      nctx.beginPath();
      nctx.arc(sx, sy, sr, 0, Math.PI * 2);
      nctx.fill();
    }

    // Crumpled paper diagonal fold creases
    nctx.strokeStyle = 'rgba(54, 40, 24, 0.24)';
    nctx.lineWidth = 3;
    nctx.beginPath();
    nctx.moveTo(0, h * 0.62);
    nctx.lineTo(w, h * 0.61);
    nctx.moveTo(w * 0.28, 0);
    nctx.lineTo(w * 0.34, h);
    nctx.moveTo(w * 0.76, h * 0.15);
    nctx.lineTo(w * 0.62, h * 0.72);
    nctx.stroke();

    // Official psychiatric intake form double-line border
    nctx.strokeStyle = 'rgba(46, 38, 30, 0.55)';
    nctx.lineWidth = 4;
    nctx.strokeRect(46, 46, w - 92, h - 92);
    nctx.strokeStyle = 'rgba(46, 38, 30, 0.28)';
    nctx.lineWidth = 1.5;
    nctx.strokeRect(56, 56, w - 112, h - 112);

    // --- TOP UPRIGHT SECTION (Official Psychiatric Clinic Intake Form) ---
    nctx.save();
    nctx.direction = 'rtl';
    nctx.textBaseline = 'middle';

    // Clinic form header banner box
    nctx.fillStyle = 'rgba(34, 28, 22, 0.08)';
    nctx.fillRect(68, 72, w - 136, 98);
    nctx.strokeStyle = 'rgba(46, 38, 30, 0.48)';
    nctx.lineWidth = 2.5;
    nctx.strokeRect(68, 72, w - 136, 98);

    nctx.textAlign = 'center';
    nctx.font = '700 35px "Vazirmatn", Tahoma, sans-serif';
    nctx.fillStyle = '#1b1713';
    nctx.fillText('بیمارستان روان‌پزشکی رازی — برگ پیگیری پرونده', w * 0.5, 122);

    // Subtle faded circular hospital stamp on top-left corner
    nctx.save();
    nctx.translate(158, 250);
    nctx.rotate(-0.18);
    nctx.strokeStyle = 'rgba(42, 56, 78, 0.32)';
    nctx.lineWidth = 3;
    nctx.beginPath();
    nctx.arc(0, 0, 56, 0, Math.PI * 2);
    nctx.stroke();
    nctx.lineWidth = 1.5;
    nctx.beginPath();
    nctx.arc(0, 0, 44, 0, Math.PI * 2);
    nctx.stroke();
    nctx.fillStyle = 'rgba(42, 56, 78, 0.34)';
    nctx.font = '700 18px "Vazirmatn", Tahoma, sans-serif';
    nctx.fillText('بایگانی', 0, -8);
    nctx.fillText('رازی', 0, 16);
    nctx.restore();

    // Form field: پزشک معالج: [Heavy Opaque Black Ink Blotch]
    nctx.textAlign = 'right';
    nctx.font = '700 36px "Vazirmatn", Tahoma, sans-serif';
    nctx.fillStyle = '#1d1814';
    nctx.fillText('پزشک معالج:', w - 92, 252);

    // Thin underline beneath physician field
    nctx.strokeStyle = 'rgba(48, 38, 28, 0.42)';
    nctx.lineWidth = 2;
    nctx.beginPath();
    nctx.moveTo(260, 276);
    nctx.lineTo(w - 290, 276);
    nctx.stroke();

    // Heavy, thick, completely illegible black ink blotch obscuring the doctor's name
    nctx.save();
    const blotCenterX = 505;
    const blotCenterY = 250;
    const blotHalo = nctx.createRadialGradient(blotCenterX, blotCenterY, 24, blotCenterX, blotCenterY, 175);
    blotHalo.addColorStop(0, 'rgba(8, 7, 7, 0.96)');
    blotHalo.addColorStop(0.55, 'rgba(14, 12, 11, 0.85)');
    blotHalo.addColorStop(0.85, 'rgba(28, 22, 18, 0.28)');
    blotHalo.addColorStop(1, 'rgba(28, 22, 18, 0)');
    nctx.fillStyle = blotHalo;
    nctx.beginPath();
    nctx.ellipse(blotCenterX, blotCenterY, 178, 48, -0.04, 0, Math.PI * 2);
    nctx.fill();

    // Dense opaque core ink lobes + erratic spilled droplets
    nctx.fillStyle = '#090808';
    const blotLobes: [number, number, number, number, number][] = [
      [blotCenterX - 96, blotCenterY + 3, 56, 26, -0.08],
      [blotCenterX - 38, blotCenterY - 4, 68, 32, 0.06],
      [blotCenterX + 26, blotCenterY + 2, 64, 28, -0.05],
      [blotCenterX + 86, blotCenterY - 2, 54, 24, 0.1],
      [blotCenterX + 128, blotCenterY + 4, 34, 18, -0.12],
      [blotCenterX - 135, blotCenterY - 2, 28, 16, 0.14],
    ];
    blotLobes.forEach(([lx, ly, rx, ry, rot]) => {
      nctx.beginPath();
      nctx.ellipse(lx, ly, rx, ry, rot, 0, Math.PI * 2);
      nctx.fill();
    });
    const blotDrops: [number, number, number][] = [
      [blotCenterX - 158, blotCenterY + 20, 7],
      [blotCenterX - 110, blotCenterY - 34, 5],
      [blotCenterX + 152, blotCenterY - 22, 6.5],
      [blotCenterX + 42, blotCenterY + 36, 5.5],
      [blotCenterX - 18, blotCenterY + 38, 4],
      [blotCenterX + 104, blotCenterY + 29, 4.5],
    ];
    blotDrops.forEach(([dx, dy, dr]) => {
      nctx.beginPath();
      nctx.arc(dx, dy, dr, 0, Math.PI * 2);
      nctx.fill();
    });
    nctx.restore();

    // Horizontal form section divider
    nctx.strokeStyle = 'rgba(46, 38, 30, 0.34)';
    nctx.lineWidth = 2;
    nctx.beginPath();
    nctx.moveTo(86, 320);
    nctx.lineTo(w - 86, 320);
    nctx.stroke();

    // Ruled lines for clinical note section
    nctx.strokeStyle = 'rgba(84, 68, 52, 0.2)';
    nctx.lineWidth = 1.8;
    for (let y = 398; y <= 700; y += 72) {
      nctx.beginPath();
      nctx.moveTo(86, y);
      nctx.lineTo(w - 86, y);
      nctx.stroke();
    }

    // Clinical note body text (exact requested wording, cleanly wrapped for high legibility)
    nctx.font = '500 35px "Vazirmatn", Tahoma, sans-serif';
    nctx.fillStyle = '#201b16';
    const clinicalLines = [
      'یادداشت: بیمار مدعی است صدای تپش قلبی',
      'از زیر تخته‌های کف می‌شنود.',
      'کلید مطبخ از او گرفته شد و طبق دستور',
      'پزشک معالج در بایگانی ثبت و نگهداری می‌شود.',
    ];
    clinicalLines.forEach((line, idx) => {
      nctx.fillText(line, w - 92, 376 + idx * 72);
    });
    nctx.restore();

    // --- BOTTOM 180° UPSIDE-DOWN SECTION (Patient's Frantic Margin Scribble) ---
    // Pure acrostic spelling کامران مهر — rendered upside-down in a jagged, slanted dark-ink hand
    nctx.save();
    nctx.translate(w * 0.5, h - 242);
    nctx.rotate(Math.PI);

    // Faint jagged dark-crimson/iron-gall ink splatters
    const splatters: [number, number, number][] = [
      [-350, -82, 8],
      [-330, -94, 3.5],
      [344, 78, 6.5],
      [318, 92, 3.2],
      [22, -108, 4.5],
      [-208, 102, 5.5],
    ];
    nctx.fillStyle = 'rgba(84, 14, 18, 0.56)';
    splatters.forEach(([sx, sy, sr]) => {
      nctx.beginPath();
      nctx.arc(sx, sy, sr, 0, Math.PI * 2);
      nctx.fill();
    });

    // Apply distinct jagged/slanted shear so it unmistakably looks like the patient's frantic hand
    nctx.transform(1, -0.045, -0.22, 1.06, 0, 0);
    nctx.direction = 'rtl';
    nctx.textAlign = 'center';
    nctx.textBaseline = 'middle';

    const drawJaggedInkLine = (text: string, y: number) => {
      nctx.font = 'italic 800 47px "Vazirmatn", "Segoe UI", Tahoma, serif';
      // Ink bleed shadow
      nctx.fillStyle = 'rgba(116, 16, 22, 0.34)';
      nctx.fillText(text, 2.5, y + 2.5);
      // Rough scratchy nib edge
      nctx.strokeStyle = 'rgba(56, 8, 12, 0.74)';
      nctx.lineWidth = 2.2;
      nctx.strokeText(text, -0.8, y);
      // Core dark-crimson dried ink
      nctx.fillStyle = '#4e0c12';
      nctx.fillText(text, 0, y);
    };

    // Exact two lines ONLY (acrostic: ک-ا-م-ر-ا-ن  م-ه-ر)
    drawJaggedInkLine('کابوسِ این منزل راهِ امنی ندارد؛', -36);
    drawJaggedInkLine('مرگ همه‌جا راهت را بسته است.', 62);

    nctx.restore();

    // Darkened tattered paper edges
    const edgeVig = nctx.createRadialGradient(w / 2, h / 2, w * 0.32, w / 2, h / 2, h * 0.62);
    edgeVig.addColorStop(0, 'rgba(24, 16, 10, 0)');
    edgeVig.addColorStop(0.8, 'rgba(38, 26, 16, 0.18)');
    edgeVig.addColorStop(1, 'rgba(28, 18, 10, 0.56)');
    nctx.fillStyle = edgeVig;
    nctx.fillRect(0, 0, w, h);

    // Paper back side with faint ink bleed-through
    const [bc, bctx] = createCanvas(512, 640);
    bctx.fillStyle = '#bfb08a';
    bctx.fillRect(0, 0, 512, 640);
    for (let i = 0; i < 20; i++) {
      const bx = (i * 113) % 512;
      const by = (i * 179) % 640;
      const bg = bctx.createRadialGradient(bx, by, 4, bx, by, 68);
      bg.addColorStop(0, 'rgba(72, 54, 34, 0.16)');
      bg.addColorStop(1, 'rgba(72, 54, 34, 0)');
      bctx.fillStyle = bg;
      bctx.beginPath();
      bctx.arc(bx, by, 68, 0, Math.PI * 2);
      bctx.fill();
    }
    // Faint dark ink soak-through on reverse behind the blotch
    const backBlot = bctx.createRadialGradient(256, 128, 10, 256, 128, 86);
    backBlot.addColorStop(0, 'rgba(24, 20, 16, 0.38)');
    backBlot.addColorStop(1, 'rgba(24, 20, 16, 0)');
    bctx.fillStyle = backBlot;
    bctx.beginPath();
    bctx.ellipse(256, 128, 86, 26, 0, 0, Math.PI * 2);
    bctx.fill();

    bctx.strokeStyle = 'rgba(54, 40, 24, 0.25)';
    bctx.lineWidth = 3;
    bctx.beginPath();
    bctx.moveTo(0, 396);
    bctx.lineTo(512, 393);
    bctx.stroke();

    const frontTex = new THREE.CanvasTexture(nc);
    frontTex.colorSpace = THREE.SRGBColorSpace;
    frontTex.anisotropy = anisotropy;
    frontTex.needsUpdate = true;

    const backTex = new THREE.CanvasTexture(bc);
    backTex.colorSpace = THREE.SRGBColorSpace;
    backTex.anisotropy = anisotropy;
    backTex.needsUpdate = true;

    return { front: frontTex, back: backTex };
  };

  const buildBookshelfPlaqueTexture = (num: number): THREE.CanvasTexture => {
    const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵'];
    const [pc, pctx] = createCanvas(256, 128);

    // Tarnished antique brass plate gradient
    const g = pctx.createLinearGradient(0, 0, 256, 128);
    g.addColorStop(0, '#6c5124');
    g.addColorStop(0.45, '#9d793b');
    g.addColorStop(1, '#4c3818');
    pctx.fillStyle = g;
    pctx.fillRect(0, 0, 256, 128);

    // Recessed border & corner rivets
    pctx.strokeStyle = '#24180a';
    pctx.lineWidth = 6;
    pctx.strokeRect(8, 8, 240, 112);
    pctx.strokeStyle = 'rgba(235, 206, 140, 0.45)';
    pctx.lineWidth = 2;
    pctx.strokeRect(15, 15, 226, 98);

    [
      [24, 24],
      [232, 24],
      [24, 104],
      [232, 104],
    ].forEach(([rx, ry]) => {
      pctx.fillStyle = '#2a1d0c';
      pctx.beginPath();
      pctx.arc(rx, ry, 5, 0, Math.PI * 2);
      pctx.fill();
    });

    // Engraved Persian & Western numeral
    pctx.fillStyle = '#1b1106';
    pctx.textAlign = 'center';
    pctx.textBaseline = 'middle';
    pctx.font = 'bold 58px "Vazirmatn", Georgia, serif';
    pctx.fillText(`${persianDigits[num]}  ·  ${num}`, 128, 66);

    const tex = new THREE.CanvasTexture(pc);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropy;
    tex.needsUpdate = true;
    return tex;
  };

  const buildArchiveLedgerTextures = (): {
    spineColor: THREE.CanvasTexture;
    spineEmissive: THREE.CanvasTexture;
    coverColor: THREE.CanvasTexture;
  } => {
    // Helper: draw stylized gothic Vulture emblem (spread curved wings + perched crest + sharp eye)
    const drawVultureEmblem = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      scale: number,
      strokeColor: string,
      fillColor: string,
      lineW: number,
    ) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      ctx.strokeStyle = strokeColor;
      ctx.fillStyle = fillColor;
      ctx.lineWidth = lineW;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Spread pointed wings
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.bezierCurveTo(-28, -56, -84, -46, -112, -16);
      ctx.bezierCurveTo(-78, -10, -56, 8, -32, 24);
      ctx.lineTo(-14, 14);
      ctx.lineTo(0, 44);
      ctx.lineTo(14, 14);
      ctx.lineTo(32, 24);
      ctx.bezierCurveTo(56, 8, 78, -10, 112, -16);
      ctx.bezierCurveTo(84, -46, 28, -56, 0, -10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Feather etch lines
      [-76, -54, -34, 34, 54, 76].forEach((fx) => {
        ctx.beginPath();
        ctx.moveTo(fx * 0.45, -16);
        ctx.lineTo(fx, -6 + Math.abs(fx) * 0.12);
        ctx.stroke();
      });

      // Hooked vulture head crest
      ctx.beginPath();
      ctx.moveTo(-12, -12);
      ctx.quadraticCurveTo(-8, -46, 6, -48);
      ctx.quadraticCurveTo(22, -48, 24, -34);
      ctx.quadraticCurveTo(16, -34, 12, -26);
      ctx.lineTo(10, -10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Piercing central eye emblem on chest
      ctx.beginPath();
      ctx.moveTo(-18, 2);
      ctx.quadraticCurveTo(0, -11, 18, 2);
      ctx.quadraticCurveTo(0, 15, -18, 2);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 2, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = strokeColor;
      ctx.fill();
      ctx.restore();
    };

    // 1. Spine Color & Dedicated Vulture Emblem Emissive Glint Mask
    const [sc, sctx] = createCanvas(256, 768);
    const [sec, sectx] = createCanvas(256, 768);

    const sg = sctx.createLinearGradient(0, 0, 256, 0);
    sg.addColorStop(0, '#130c09');
    sg.addColorStop(0.5, '#261712');
    sg.addColorStop(1, '#110a08');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 256, 768);

    sectx.fillStyle = '#000000';
    sectx.fillRect(0, 0, 256, 768);

    // Subtle leather grain
    for (let i = 0; i < 650; i++) {
      const gx = (i * 53) % 256;
      const gy = (i * 101) % 768;
      sctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.22)' : 'rgba(92,64,42,0.08)';
      sctx.fillRect(gx, gy, 3, 2);
    }

    // Raised gold-tooled horizontal spine bands
    [95, 195, 570, 670].forEach((by) => {
      sctx.fillStyle = '#180f0c';
      sctx.fillRect(10, by - 10, 236, 20);
      sctx.strokeStyle = 'rgba(176, 140, 74, 0.55)';
      sctx.lineWidth = 3;
      sctx.beginPath();
      sctx.moveTo(18, by - 10);
      sctx.lineTo(238, by - 10);
      sctx.moveTo(18, by + 10);
      sctx.lineTo(238, by + 10);
      sctx.stroke();

      sectx.strokeStyle = 'rgba(165, 128, 66, 0.35)';
      sectx.lineWidth = 2.5;
      sectx.beginPath();
      sectx.moveTo(18, by - 10);
      sectx.lineTo(238, by - 10);
      sectx.moveTo(18, by + 10);
      sectx.lineTo(238, by + 10);
      sectx.stroke();
    });

    // Engraved Vulture emblem centered on the spine
    drawVultureEmblem(sctx, 128, 384, 0.86, '#c7a45c', 'rgba(150, 114, 52, 0.28)', 3.5);
    drawVultureEmblem(sectx, 128, 384, 0.86, '#ffe09b', 'rgba(225, 178, 92, 0.48)', 4.2);

    // 2. Front Leather Cover for 3D Inspection
    const [cc, cctx] = createCanvas(512, 768);
    const cg = cctx.createRadialGradient(256, 384, 40, 256, 384, 420);
    cg.addColorStop(0, '#2c1b15');
    cg.addColorStop(0.7, '#1b100d');
    cg.addColorStop(1, '#100907');
    cctx.fillStyle = cg;
    cctx.fillRect(0, 0, 512, 768);

    cctx.strokeStyle = 'rgba(176, 138, 68, 0.58)';
    cctx.lineWidth = 5;
    cctx.strokeRect(28, 28, 456, 712);
    cctx.strokeStyle = 'rgba(176, 138, 68, 0.32)';
    cctx.lineWidth = 2;
    cctx.strokeRect(42, 42, 428, 684);

    drawVultureEmblem(cctx, 256, 330, 1.45, '#bfa05c', 'rgba(138, 102, 44, 0.22)', 3.2);

    cctx.save();
    cctx.direction = 'rtl';
    cctx.textAlign = 'center';
    cctx.fillStyle = 'rgba(202, 168, 98, 0.78)';
    cctx.font = '700 42px "Vazirmatn", Georgia, serif';
    cctx.fillText('دفتر بایگانی', 256, 540);
    cctx.font = '500 26px "Vazirmatn", Georgia, serif';
    cctx.fillStyle = 'rgba(182, 148, 86, 0.56)';
    cctx.fillText('فهرست پرونده‌ها و کلیدها', 256, 594);
    cctx.restore();

    const spineColor = new THREE.CanvasTexture(sc);
    spineColor.colorSpace = THREE.SRGBColorSpace;
    spineColor.anisotropy = anisotropy;
    spineColor.needsUpdate = true;

    const spineEmissive = new THREE.CanvasTexture(sec);
    spineEmissive.colorSpace = THREE.SRGBColorSpace;
    spineEmissive.anisotropy = anisotropy;
    spineEmissive.needsUpdate = true;

    const coverColor = new THREE.CanvasTexture(cc);
    coverColor.colorSpace = THREE.SRGBColorSpace;
    coverColor.anisotropy = anisotropy;
    coverColor.needsUpdate = true;

    return { spineColor, spineEmissive, coverColor };
  };

  const buildArchivePageTexture = (): THREE.CanvasTexture => {
    const w = 1024;
    const h = 1280;
    const [pc, pctx] = createCanvas(w, h);

    // Aged warm-sepia ledger parchment base
    const bg = pctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#d8c9a5');
    bg.addColorStop(0.5, '#cbb990');
    bg.addColorStop(1, '#baaa80');
    pctx.fillStyle = bg;
    pctx.fillRect(0, 0, w, h);

    // Organic foxing, damp rings & parchment fibers
    for (let i = 0; i < 40; i++) {
      const sx = (i * 173 + 61) % w;
      const sy = (i * 227 + 89) % h;
      const sr = 36 + (i % 78);
      const sg = pctx.createRadialGradient(sx, sy, 3, sx, sy, sr);
      sg.addColorStop(0, i % 3 === 0 ? 'rgba(92, 68, 42, 0.16)' : 'rgba(62, 46, 28, 0.11)');
      sg.addColorStop(1, 'rgba(62, 46, 28, 0)');
      pctx.fillStyle = sg;
      pctx.beginPath();
      pctx.arc(sx, sy, sr, 0, Math.PI * 2);
      pctx.fill();
    }

    // Interior ledger column rules only (no rectangular outer border or straight edge giveaways)

    pctx.strokeStyle = 'rgba(72, 52, 34, 0.2)';
    pctx.lineWidth = 1.6;
    [686, 476, 261].forEach((cx) => {
      pctx.beginPath();
      pctx.moveTo(cx, 238);
      pctx.lineTo(cx, 1118);
      pctx.stroke();
    });

    // Horizontal ruled ledger rows aligned cleanly within the 3 tear bands:
    // Top band (y: 0..486): Header + Rows 0 & 1
    // Middle band (y: 486..960): Rows 2 & 3 (Row 3 = دکتر کامران مهر)
    // Bottom band (y: 960..1280): Row 4 + Footer stamp
    pctx.strokeStyle = 'rgba(66, 52, 36, 0.24)';
    pctx.lineWidth = 2;
    [276, 376, 480, 686, 872, 962, 1118].forEach((y) => {
      pctx.beginPath();
      pctx.moveTo(64, y);
      pctx.lineTo(w - 64, y);
      pctx.stroke();
    });

    // Faded top archive emblem & header
    pctx.save();
    pctx.direction = 'rtl';
    pctx.textAlign = 'center';
    pctx.fillStyle = '#241a12';
    pctx.font = '700 38px "Vazirmatn", Tahoma, serif';
    pctx.fillText('دفتر بایگانی کلیدها و قفسه‌ها', w * 0.5, 112);
    pctx.font = '500 25px "Vazirmatn", Tahoma, serif';
    pctx.fillStyle = '#473626';
    pctx.fillText('فهرست نگهداری امانات پزشکان — بخش کتابخانه', w * 0.5, 164);

    // Header separator double line
    pctx.strokeStyle = 'rgba(42, 28, 18, 0.62)';
    pctx.lineWidth = 3;
    pctx.beginPath();
    pctx.moveTo(76, 204);
    pctx.lineTo(w - 76, 204);
    pctx.stroke();
    pctx.lineWidth = 1.4;
    pctx.beginPath();
    pctx.moveTo(76, 214);
    pctx.lineTo(w - 76, 214);
    pctx.stroke();

    // Ledger column captions
    pctx.font = '600 23px "Vazirmatn", Tahoma, sans-serif';
    pctx.fillStyle = 'rgba(58, 42, 28, 0.78)';
    pctx.textBaseline = 'middle';
    pctx.textAlign = 'center';
    pctx.fillText('نام پزشک', 816, 246);
    pctx.fillText('قفسه', 581, 246);
    pctx.fillText('طبقه', 368, 246);
    pctx.fillText('شماره کتاب', 162, 246);

    // Exact 5 deceptive similar names in uniform fountain-pen ink across 4 clean columns
    // (Columns for دکتر کامران مهر sit cleanly inside the 3 missing torn scraps: قفسه ۳ | طبقه ۲ | کتاب ۷)
    const entries: Array<{
      doctor: string;
      shelf: string;
      tier: string;
      book: string;
      y: number;
    }> = [
      { doctor: 'دکتر بابک کامرانی', shelf: 'قفسه ۱', tier: 'طبقه ۴', book: 'کتاب ۲', y: 326 },
      { doctor: 'دکتر کامران عزیزی', shelf: 'قفسه ۲', tier: 'طبقه ۱', book: 'کتاب ۹', y: 428 },
      { doctor: 'دکتر مهرآرا کامرانی', shelf: 'قفسه ۴', tier: 'طبقه ۳', book: 'کتاب ۱۱', y: 598 },
      { doctor: 'دکتر کامران مهر', shelf: 'قفسه ۳', tier: 'طبقه ۲', book: 'کتاب ۷', y: 780 },
      { doctor: 'دکتر مهران مهری', shelf: 'قفسه ۲', tier: 'طبقه ۳', book: 'کتاب ۴', y: 1040 },
    ];

    const drawInkCell = (text: string, x: number, y: number, align: CanvasTextAlign) => {
      pctx.textAlign = align;
      pctx.fillStyle = 'rgba(38, 28, 18, 0.22)';
      pctx.fillText(text, x + 1.4, y + 1.4);
      pctx.fillStyle = '#1b140e';
      pctx.fillText(text, x, y);
    };

    pctx.textBaseline = 'middle';
    entries.forEach((row) => {
      // Doctor name sits strictly right of x = 702 (never clipped by the x = 686 tear seam)
      pctx.font = '600 30px "Vazirmatn", Tahoma, sans-serif';
      drawInkCell(row.doctor, w - 88, row.y, 'right');

      // Three distinct coordinate columns matching the 3 missing torn scraps
      pctx.font = '600 32px "Vazirmatn", Tahoma, sans-serif';
      drawInkCell(row.shelf, 581, row.y, 'center');
      drawInkCell(row.tier, 368, row.y, 'center');
      drawInkCell(row.book, 162, row.y, 'center');
    });

    // Subtle footer archive stamp note
    pctx.textAlign = 'center';
    pctx.font = '500 24px "Vazirmatn", Tahoma, sans-serif';
    pctx.fillStyle = 'rgba(64, 48, 34, 0.65)';
    pctx.fillText('مُهر ثبت بایگانی — هرگونه جابه‌جایی بدون مجوز ممنوع است', w * 0.5, 1184);
    pctx.restore();

    // Subtle darkened page border aging
    const vig = pctx.createRadialGradient(w / 2, h / 2, w * 0.34, w / 2, h / 2, h * 0.62);
    vig.addColorStop(0, 'rgba(24, 16, 10, 0)');
    vig.addColorStop(0.84, 'rgba(36, 24, 14, 0.14)');
    vig.addColorStop(1, 'rgba(26, 16, 9, 0.44)');
    pctx.fillStyle = vig;
    pctx.fillRect(0, 0, w, h);

    const tex = new THREE.CanvasTexture(pc);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropy;
    tex.needsUpdate = true;
    return tex;
  };

  const buildTornScrapTexture = (): THREE.CanvasTexture => {
    const [tc, tctx] = createCanvas(256, 256);
    tctx.fillStyle = '#cfc09b';
    tctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 12; i++) {
      const gx = (i * 67) % 256;
      const gy = (i * 97) % 256;
      const gg = tctx.createRadialGradient(gx, gy, 2, gx, gy, 44);
      gg.addColorStop(0, 'rgba(72, 54, 34, 0.2)');
      gg.addColorStop(1, 'rgba(72, 54, 34, 0)');
      tctx.fillStyle = gg;
      tctx.fillRect(0, 0, 256, 256);
    }

    // Ruled ledger lines + partial faded ink strokes
    tctx.strokeStyle = 'rgba(76, 56, 36, 0.32)';
    tctx.lineWidth = 2;
    [68, 128, 188].forEach((y) => {
      tctx.beginPath();
      tctx.moveTo(16, y);
      tctx.lineTo(240, y);
      tctx.stroke();
    });
    tctx.save();
    tctx.direction = 'rtl';
    tctx.fillStyle = 'rgba(32, 22, 16, 0.72)';
    tctx.font = '600 28px "Vazirmatn", Tahoma, sans-serif';
    tctx.fillText('قفسه ... طبقه', 228, 108);
    tctx.fillText('دکتر کامرا...', 220, 168);
    tctx.restore();

    const tex = new THREE.CanvasTexture(tc);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropy;
    tex.needsUpdate = true;
    return tex;
  };

  const buildCrimsonMorseCoverTextures = (): {
    color: THREE.CanvasTexture;
    bump: THREE.CanvasTexture;
  } => {
    const w = 768;
    const h = 1024;
    const [cc, cctx] = createCanvas(w, h);
    const [bc, bctx] = createCanvas(w, h);

    // Rich oxblood / crimson weathered leather base
    const lg = cctx.createRadialGradient(w * 0.5, h * 0.48, 40, w * 0.5, h * 0.5, h * 0.62);
    lg.addColorStop(0, '#6c1820');
    lg.addColorStop(0.62, '#4c0f15');
    lg.addColorStop(1, '#29070b');
    cctx.fillStyle = lg;
    cctx.fillRect(0, 0, w, h);

    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, w, h);

    // Fine Moroccan leather pebble grain
    for (let i = 0; i < 4200; i++) {
      const x = (i * 197 + (i % 13) * 19) % w;
      const y = (i * 313 + (i % 17) * 23) % h;
      const r = 1.2 + (i % 3) * 0.65;
      cctx.fillStyle = i % 2 === 0 ? 'rgba(18, 4, 6, 0.2)' : 'rgba(155, 58, 66, 0.08)';
      cctx.beginPath();
      cctx.arc(x, y, r, 0, Math.PI * 2);
      cctx.fill();

      bctx.fillStyle = i % 2 === 0 ? '#6e6e6e' : '#949494';
      bctx.beginPath();
      bctx.arc(x, y, r, 0, Math.PI * 2);
      bctx.fill();
    }

    // Blind-tooled ornamental leather border (pure geometric trim — NO clock, NO numerals)
    cctx.strokeStyle = 'rgba(28, 5, 8, 0.72)';
    cctx.lineWidth = 7;
    cctx.strokeRect(46, 46, w - 92, h - 92);
    cctx.strokeStyle = 'rgba(176, 132, 68, 0.34)';
    cctx.lineWidth = 2.5;
    cctx.strokeRect(64, 64, w - 128, h - 128);

    bctx.strokeStyle = '#383838';
    bctx.lineWidth = 8;
    bctx.strokeRect(46, 46, w - 92, h - 92);

    // Subtle blind-tooled central ornamental diamond medallion (pure vintage binding — NO Morse markings)
    cctx.strokeStyle = 'rgba(28, 5, 8, 0.62)';
    cctx.lineWidth = 4.5;
    cctx.beginPath();
    cctx.moveTo(w * 0.5, h * 0.34);
    cctx.lineTo(w * 0.68, h * 0.5);
    cctx.lineTo(w * 0.5, h * 0.66);
    cctx.lineTo(w * 0.32, h * 0.5);
    cctx.closePath();
    cctx.stroke();

    cctx.strokeStyle = 'rgba(176, 132, 68, 0.28)';
    cctx.lineWidth = 2;
    cctx.beginPath();
    cctx.moveTo(w * 0.5, h * 0.37);
    cctx.lineTo(w * 0.64, h * 0.5);
    cctx.lineTo(w * 0.5, h * 0.63);
    cctx.lineTo(w * 0.36, h * 0.5);
    cctx.closePath();
    cctx.stroke();

    bctx.strokeStyle = '#4a4a4a';
    bctx.lineWidth = 5;
    bctx.beginPath();
    bctx.moveTo(w * 0.5, h * 0.34);
    bctx.lineTo(w * 0.68, h * 0.5);
    bctx.lineTo(w * 0.5, h * 0.66);
    bctx.lineTo(w * 0.32, h * 0.5);
    bctx.closePath();
    bctx.stroke();

    // Subtle organic wear scratches across leather corners
    cctx.strokeStyle = 'rgba(182, 134, 108, 0.16)';
    cctx.lineWidth = 1.6;
    [
      [110, 160, 190, 210],
      [620, 780, 540, 845],
      [140, 810, 235, 860],
    ].forEach(([x1, y1, x2, y2]) => {
      cctx.beginPath();
      cctx.moveTo(x1, y1);
      cctx.lineTo(x2, y2);
      cctx.stroke();
    });

    const color = new THREE.CanvasTexture(cc);
    color.colorSpace = THREE.SRGBColorSpace;
    color.anisotropy = anisotropy;
    color.needsUpdate = true;

    const bump = new THREE.CanvasTexture(bc);
    bump.colorSpace = THREE.NoColorSpace;
    bump.anisotropy = anisotropy;
    bump.needsUpdate = true;

    return { color, bump };
  };

  // ── Act 2 Part B: Old Kitchen Procedural Textures ──────────────────────────
  const buildKitchenFloorTiles = () => {
    const size = 512;
    const [cc, cctx] = createCanvas(size, size);
    const [bc, bctx] = createCanvas(size, size);
    const [rc, rctx] = createCanvas(size, size);

    // Dark grimy mortar bed
    cctx.fillStyle = '#181b19';
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#252525';
    bctx.fillRect(0, 0, size, size);
    rctx.fillStyle = '#d8d8d8';
    rctx.fillRect(0, 0, size, size);

    const grid = 4;
    const tile = size / grid;
    const grout = 5;

    for (let gy = 0; gy < grid; gy++) {
      for (let gx = 0; gx < grid; gx++) {
        const isDark = (gx + gy) % 2 === 0;
        const x = gx * tile + grout;
        const y = gy * tile + grout;
        const w = tile - grout * 2;
        const h = tile - grout * 2;
        const seed = (gx * 37 + gy * 71 + 13) % 100;

        // Weathered sea-green slate & yellowed antique ivory Persian ceramic tiles
        const grad = cctx.createLinearGradient(x, y, x + w, y + h);
        if (isDark) {
          grad.addColorStop(0, '#2a3632');
          grad.addColorStop(1, '#1e2824');
        } else {
          grad.addColorStop(0, '#6a6558');
          grad.addColorStop(1, '#544f42');
        }
        cctx.fillStyle = grad;
        cctx.fillRect(x, y, w, h);

        // Raised ceramic bevel in bump map
        bctx.fillStyle = '#c8c8c8';
        bctx.fillRect(x, y, w, h);

        // Damp glaze roughness variation (glossy wet patches mixed with matte grime)
        const roughBase = isDark ? 128 : 145;
        rctx.fillStyle = `rgb(${roughBase}, ${roughBase}, ${roughBase})`;
        rctx.fillRect(x, y, w, h);

        // Grimy mildew edging around grout lines
        cctx.strokeStyle = 'rgba(12, 16, 13, 0.55)';
        cctx.lineWidth = 4;
        cctx.strokeRect(x + 2, y + 2, w - 4, h - 4);

        // Chipped corners & hairline cracks on ~65% of tiles
        if (seed < 68) {
          const sx = x + ((seed * 13) % Math.max(10, Math.floor(w - 20))) + 10;
          const sy = y + ((seed * 29) % Math.max(10, Math.floor(h - 20))) + 10;
          const ex = x + w - ((seed * 17) % Math.max(10, Math.floor(w - 14)));
          const ey = y + h - ((seed * 19) % Math.max(10, Math.floor(h - 14)));
          const mx = (sx + ex) * 0.5 + ((seed % 2 === 0 ? 1 : -1) * 14);
          const my = (sy + ey) * 0.5 + ((seed % 3 === 0 ? -1 : 1) * 12);

          cctx.strokeStyle = 'rgba(10, 11, 10, 0.82)';
          cctx.lineWidth = 2.2;
          cctx.beginPath();
          cctx.moveTo(sx, sy);
          cctx.lineTo(mx, my);
          cctx.lineTo(ex, ey);
          cctx.stroke();

          bctx.strokeStyle = '#181818';
          bctx.lineWidth = 3.2;
          bctx.beginPath();
          bctx.moveTo(sx, sy);
          bctx.lineTo(mx, my);
          bctx.lineTo(ex, ey);
          bctx.stroke();
        }
      }
    }

    // Damp standing-water sheen blotches (low roughness + darkened tint)
    [
      [140, 210, 74],
      [380, 120, 62],
      [310, 390, 88],
    ].forEach(([px, py, rad]) => {
      const rg = rctx.createRadialGradient(px, py, 8, px, py, rad);
      rg.addColorStop(0, 'rgba(38, 38, 38, 0.92)');
      rg.addColorStop(1, 'rgba(140, 140, 140, 0)');
      rctx.fillStyle = rg;
      rctx.beginPath();
      rctx.arc(px, py, rad, 0, Math.PI * 2);
      rctx.fill();

      const cg = cctx.createRadialGradient(px, py, 8, px, py, rad);
      cg.addColorStop(0, 'rgba(14, 22, 20, 0.34)');
      cg.addColorStop(1, 'rgba(14, 22, 20, 0)');
      cctx.fillStyle = cg;
      cctx.beginPath();
      cctx.arc(px, py, rad, 0, Math.PI * 2);
      cctx.fill();
    });

    return {
      color: finalizeColorTexture(cc, anisotropy, 5, 5),
      bump: finalizeDataTexture(bc, anisotropy, 5, 5),
      roughness: finalizeDataTexture(rc, anisotropy, 5, 5),
    };
  };

  const buildKitchenWallTiles = () => {
    const size = 512;
    const [cc, cctx] = createCanvas(size, size);
    const [bc, bctx] = createCanvas(size, size);

    cctx.fillStyle = '#1d2220';
    cctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#282828';
    bctx.fillRect(0, 0, size, size);

    const cols = 6;
    const rows = 8;
    const tw = size / cols;
    const th = size / rows;
    const grout = 3;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * tw + grout;
        const y = r * th + grout;
        const w = tw - grout * 2;
        const h = th - grout * 2;
        const shade = 68 + ((r * 19 + c * 31) % 18);
        cctx.fillStyle = `rgb(${shade - 10}, ${shade + 4}, ${shade - 4})`;
        cctx.fillRect(x, y, w, h);
        bctx.fillStyle = '#c4c4c4';
        bctx.fillRect(x, y, w, h);

        // Occasional cracked wall tile
        if ((r * 7 + c * 11) % 9 === 0) {
          cctx.strokeStyle = 'rgba(14, 15, 13, 0.72)';
          cctx.lineWidth = 1.6;
          cctx.beginPath();
          cctx.moveTo(x + 8, y + 4);
          cctx.lineTo(x + w * 0.55, y + h * 0.6);
          cctx.lineTo(x + w - 6, y + h - 5);
          cctx.stroke();
        }
      }
    }

    // Damp rust & mildew drips running downward
    for (let i = 0; i < 16; i++) {
      const dx = ((i * 67 + 23) % (size - 40)) + 20;
      const dy = (i * 41) % 180;
      const len = 140 + ((i * 53) % 240);
      const grad = cctx.createLinearGradient(dx, dy, dx, dy + len);
      grad.addColorStop(0, 'rgba(68, 36, 20, 0.42)');
      grad.addColorStop(0.55, 'rgba(28, 34, 24, 0.28)');
      grad.addColorStop(1, 'rgba(20, 24, 20, 0)');
      cctx.fillStyle = grad;
      cctx.fillRect(dx - 4, dy, 8 + (i % 6), len);
    }

    return {
      color: finalizeColorTexture(cc, anisotropy, 4, 2),
      bump: finalizeDataTexture(bc, anisotropy, 4, 2),
    };
  };

  const buildKitchenCounterNoteTexture = (): THREE.CanvasTexture => {
    const [canvas, ctx] = createCanvas(768, 960);

    // Aged yellowed kitchen scrap paper with grease/damp stains
    const bg = ctx.createLinearGradient(0, 0, 768, 960);
    bg.addColorStop(0, '#d8c7a3');
    bg.addColorStop(0.5, '#cbb68e');
    bg.addColorStop(1, '#b99f73');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 768, 960);

    // Damp water ring & coffee/tea stain
    ctx.strokeStyle = 'rgba(104, 72, 38, 0.24)';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(170, 770, 105, 0, Math.PI * 2);
    ctx.stroke();

    // Diagonal crumple crease lines
    ctx.strokeStyle = 'rgba(58, 42, 24, 0.22)';
    ctx.lineWidth = 2.5;
    [
      [0, 290, 768, 340],
      [0, 620, 768, 575],
      [255, 0, 295, 960],
      [530, 0, 490, 960],
    ].forEach(([x1, y1, x2, y2]) => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    });

    // Subtle ruled notebook lines
    ctx.strokeStyle = 'rgba(65, 82, 92, 0.16)';
    ctx.lineWidth = 1.5;
    for (let y = 170; y < 860; y += 64) {
      ctx.beginPath();
      ctx.moveTo(58, y);
      ctx.lineTo(710, y);
      ctx.stroke();
    }

    // Frantic handwritten Persian note text (exact user wording)
    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#1e1612';
    ctx.font = 'bold 42px Vazirmatn, Tahoma, serif';
    const lines = [
      'پیرمردِ خرفت باز زد به سرش،',
      'شروع کرد به پرت کردن همه‌چی!',
      'ابله کلیدِ راه‌پله رو برداشت',
      'پرت کرد افتاد توی',
      'چاهِ ظرفشویی...',
    ];
    lines.forEach((line, idx) => {
      ctx.save();
      ctx.translate(676, 265 + idx * 96);
      ctx.rotate((idx % 2 === 0 ? -1 : 1) * 0.018);
      ctx.fillText(line, 0, 0);
      ctx.restore();
    });

    // Angry underline beneath "چاهِ ظرفشویی..."
    ctx.strokeStyle = 'rgba(92, 22, 18, 0.72)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(390, 676);
    ctx.quadraticCurveTo(535, 688, 676, 672);
    ctx.stroke();
    ctx.restore();

    // Subtle darkened worn borders
    const vig = ctx.createRadialGradient(384, 480, 210, 384, 480, 560);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(42, 28, 14, 0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, 768, 960);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropy;
    tex.needsUpdate = true;
    return tex;
  };

  const buildMorseChartTexture = (): THREE.CanvasTexture => {
    const [canvas, ctx] = createCanvas(896, 1120);

    // Aged radio operator manual cardstock
    const bg = ctx.createLinearGradient(0, 0, 896, 1120);
    bg.addColorStop(0, '#d9cca9');
    bg.addColorStop(0.55, '#cbb98f');
    bg.addColorStop(1, '#b69e70');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 896, 1120);

    // Double vintage technical border
    ctx.strokeStyle = '#2d2318';
    ctx.lineWidth = 5;
    ctx.strokeRect(36, 36, 824, 1048);
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 48, 800, 1024);

    // Title header (Bilingual Persian + English radio guide)
    ctx.fillStyle = '#1b140e';
    ctx.textAlign = 'center';
    ctx.font = 'bold 42px Vazirmatn, Tahoma, serif';
    ctx.fillText('جدول ترجمه کد مورس', 448, 114);
    ctx.font = '600 22px Georgia, serif';
    ctx.fillStyle = '#3d3023';
    ctx.fillText('INTERNATIONAL MORSE CODE · DIGITS 0–9', 448, 152);

    ctx.strokeStyle = 'rgba(45, 35, 24, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(86, 174);
    ctx.lineTo(810, 174);
    ctx.stroke();

    const rows: Array<{ digit: string; persian: string; symbols: Array<'.' | '-'> }> = [
      { digit: '0', persian: '۰', symbols: ['-', '-', '-', '-', '-'] },
      { digit: '1', persian: '۱', symbols: ['.', '-', '-', '-', '-'] },
      { digit: '2', persian: '۲', symbols: ['.', '.', '-', '-', '-'] },
      { digit: '3', persian: '۳', symbols: ['.', '.', '.', '-', '-'] },
      { digit: '4', persian: '۴', symbols: ['.', '.', '.', '.', '-'] },
      { digit: '5', persian: '۵', symbols: ['.', '.', '.', '.', '.'] },
      { digit: '6', persian: '۶', symbols: ['-', '.', '.', '.', '.'] },
      { digit: '7', persian: '۷', symbols: ['-', '-', '.', '.', '.'] },
      { digit: '8', persian: '۸', symbols: ['-', '-', '-', '.', '.'] },
      { digit: '9', persian: '۹', symbols: ['-', '-', '-', '-', '.'] },
    ];

    const startY = 232;
    const rowH = 78;

    rows.forEach((row, idx) => {
      const cy = startY + idx * rowH;

      // Subtle alternating ledger band (uniform ink — no highlighted digits)
      if (idx % 2 === 0) {
        ctx.fillStyle = 'rgba(45, 35, 22, 0.06)';
        ctx.fillRect(72, cy - 34, 752, rowH - 8);
      }

      // Latin & Persian numerals on left/right
      ctx.fillStyle = '#1e1610';
      ctx.font = 'bold 40px Georgia, serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${row.digit}`, 108, cy + 14);

      ctx.font = 'bold 38px Vazirmatn, Tahoma, serif';
      ctx.textAlign = 'right';
      ctx.fillText(`${row.persian}`, 788, cy + 14);

      // Separator "="
      ctx.fillStyle = 'rgba(45, 35, 24, 0.65)';
      ctx.font = 'bold 32px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('=', 178, cy + 12);

      // Crisp geometric Dots & Dashes across center column
      let curX = 248;
      row.symbols.forEach((sym) => {
        ctx.fillStyle = '#1b1510';
        if (sym === '.') {
          ctx.beginPath();
          ctx.arc(curX + 18, cy, 11.5, 0, Math.PI * 2);
          ctx.fill();
          curX += 78;
        } else {
          ctx.fillRect(curX, cy - 7, 58, 14);
          curX += 86;
        }
      });
    });

    // Footer legend for audio Morse signals
    ctx.fillStyle = '#3c2e20';
    ctx.textAlign = 'center';
    ctx.font = '600 22px Vazirmatn, Tahoma, serif';
    ctx.fillText('نقطه ( · ) = بوق کوتاه     ·     خط‌تیره ( — ) = بوق بلند', 448, 1044);

    // Aged vignette & fold crease
    ctx.strokeStyle = 'rgba(56, 40, 20, 0.25)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 560);
    ctx.lineTo(896, 552);
    ctx.stroke();

    const vig = ctx.createRadialGradient(448, 560, 260, 448, 560, 660);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(38, 26, 12, 0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, 896, 1120);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropy;
    tex.needsUpdate = true;
    return tex;
  };

  const buildClockFaceTexture = (): THREE.CanvasTexture => {
    const size = 512;
    const [canvas, ctx] = createCanvas(size, size);
    const cx = size / 2;
    const cy = size / 2;

    // Antique ivory-brass enamel dial
    const bg = ctx.createRadialGradient(cx, cy, 24, cx, cy, 250);
    bg.addColorStop(0, '#d8c9a8');
    bg.addColorStop(0.76, '#bfa97e');
    bg.addColorStop(1, '#7c6540');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, size, size);

    // Concentric brass & ink chapter rings
    ctx.strokeStyle = '#251a10';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, 232, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 214, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, 146, 0, Math.PI * 2);
    ctx.stroke();

    // 60 minute ticks
    for (let i = 0; i < 60; i++) {
      const ang = (i / 60) * Math.PI * 2 - Math.PI / 2;
      const isHour = i % 5 === 0;
      const r1 = isHour ? 214 : 221;
      const r2 = 230;
      ctx.strokeStyle = '#1f150c';
      ctx.lineWidth = isHour ? 4.5 : 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2);
      ctx.stroke();
    }

    // Roman numerals XII .. XI
    const romans = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    ctx.fillStyle = '#1b120a';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    romans.forEach((num, idx) => {
      const ang = (idx / 12) * Math.PI * 2 - Math.PI / 2;
      const r = 179;
      ctx.save();
      ctx.translate(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
      ctx.rotate(ang + Math.PI / 2);
      ctx.fillText(num, 0, 0);
      ctx.restore();
    });

    // Subtle gothic rosette center & patina smudges
    ctx.strokeStyle = 'rgba(54, 38, 22, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 48, 0, Math.PI * 2);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropy;
    tex.needsUpdate = true;
    return tex;
  };

  const studyNoteTextures = buildStudyNoteTextures();
  const studyNoteColor = track(studyNoteTextures.front);
  const studyNoteBackColor = track(studyNoteTextures.back);
  yield 0.69;
  const bookshelfPlaques = [1, 2, 3, 4].map((n) => track(buildBookshelfPlaqueTexture(n)));
  const archiveLedgerTex = buildArchiveLedgerTextures();
  const archiveLedgerSpineColor = track(archiveLedgerTex.spineColor);
  const archiveLedgerSpineEmissive = track(archiveLedgerTex.spineEmissive);
  const archiveLedgerCoverColor = track(archiveLedgerTex.coverColor);
  yield 0.76;
  const archivePageColor = track(buildArchivePageTexture());
  const tornScrapColor = track(buildTornScrapTexture());
  yield 0.82;
  const crimsonMorseTex = buildCrimsonMorseCoverTextures();
  const crimsonMorseCoverColor = track(crimsonMorseTex.color);
  const crimsonMorseCoverBump = track(crimsonMorseTex.bump);
  yield 0.88;
  const kitchenTileTex = buildKitchenFloorTiles();
  const kitchenTileColor = track(kitchenTileTex.color);
  const kitchenTileBump = track(kitchenTileTex.bump);
  const kitchenTileRoughness = track(kitchenTileTex.roughness);
  const kitchenWallTileTex = buildKitchenWallTiles();
  const kitchenWallTileColor = track(kitchenWallTileTex.color);
  const kitchenWallTileBump = track(kitchenWallTileTex.bump);
  yield 0.94;
  const kitchenCounterNoteColor = track(buildKitchenCounterNoteTexture());
  const morseChartColor = track(buildMorseChartTexture());
  const clockFaceColor = track(buildClockFaceTexture());
  yield 0.97;

  const buildPuzzleCanvasTexture = (url: string): THREE.Texture => {
    const preloaded = getPreloadedPuzzleCanvasImage(url);
    if (preloaded) {
      const tex = new THREE.Texture(preloaded);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = anisotropy;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;
      tex.needsUpdate = true;
      return tex;
    }

    const fallbackCanvas = document.createElement('canvas');
    fallbackCanvas.width = 64;
    fallbackCanvas.height = 48;
    const fCtx = fallbackCanvas.getContext('2d');
    if (fCtx) {
      fCtx.fillStyle = '#181410';
      fCtx.fillRect(0, 0, 64, 48);
    }

    const tex = new THREE.Texture<TexImageSource>(fallbackCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropy;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      tex.image = img;
      tex.needsUpdate = true;
    };
    img.src = getCachedAssetBlobUrl(url) ?? url;
    return tex;
  };

  const puzzleCanvasTextures: [THREE.Texture, THREE.Texture, THREE.Texture, THREE.Texture] = [
    track(buildPuzzleCanvasTexture(PUZZLE_CANVAS_IMAGE_URLS[0])),
    track(buildPuzzleCanvasTexture(PUZZLE_CANVAS_IMAGE_URLS[1])),
    track(buildPuzzleCanvasTexture(PUZZLE_CANVAS_IMAGE_URLS[2])),
    track(buildPuzzleCanvasTexture(PUZZLE_CANVAS_IMAGE_URLS[3])),
  ];

  const buildPuzzleDialMaskTexture = (): THREE.CanvasTexture => {
    const size = 256;
    const [maskCanvas, maskCtx] = createCanvas(size, size);
    maskCtx.fillStyle = '#000000';
    maskCtx.fillRect(0, 0, size, size);
    const half = size * 0.5;
    const grad = maskCtx.createRadialGradient(half, half, half * 0.92, half, half, half * 0.99);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.75, '#e8e8e8');
    grad.addColorStop(1, '#000000');
    maskCtx.fillStyle = grad;
    maskCtx.beginPath();
    maskCtx.arc(half, half, half, 0, Math.PI * 2);
    maskCtx.fill();
    const tex = new THREE.CanvasTexture(maskCanvas);
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  };

  const puzzleDialMaskTexture = track(buildPuzzleDialMaskTexture());

  completed = true;
  return {
    woodFloorColor,
    woodFloorBump,
    woodFloorRoughness,
    wallpaperColor,
    wallpaperBump,
    wallpaperRoughness,
    darkOakColor,
    darkOakBump,
    darkOakRoughness,
    brickColor,
    brickBump,
    clothSheetColor,
    clothSheetBump,
    persianRugColor,
    persianRugBump,
    calendarColor,
    portraitColor,
    portraitBackColor,
    prescriptionColor,
    paintingOldMan,
    paintingEyeClock,
    paintingShadowChair,
    paintingSplitMirror,
    windowRainBump,
    windowRainAlpha,
    moonTexture,
    dustSpriteTexture,
    steamSpriteTexture,
    crtStaticTexture,
    updateCrtStatic,
    mirrorGlassColor,
    vultureEyeReflection,
    hiddenDoorFa,
    hiddenDoorEn,
    studyNoteColor,
    studyNoteBackColor,
    bookshelfPlaques,
    archiveLedgerSpineColor,
    archiveLedgerSpineEmissive,
    archiveLedgerCoverColor,
    archivePageColor,
    tornScrapColor,
    crimsonMorseCoverColor,
    crimsonMorseCoverBump,
    kitchenTileColor,
    kitchenTileBump,
    kitchenTileRoughness,
    kitchenWallTileColor,
    kitchenWallTileBump,
    kitchenCounterNoteColor,
    morseChartColor,
    clockFaceColor,
    puzzleCanvasTextures,
    puzzleDialMaskTexture,
    dispose: () => {
      woodFloorColor.dispose();
      woodFloorBump.dispose();
      woodFloorRoughness.dispose();
      wallpaperColor.dispose();
      wallpaperBump.dispose();
      wallpaperRoughness.dispose();
      darkOakColor.dispose();
      darkOakBump.dispose();
      darkOakRoughness.dispose();
      brickColor.dispose();
      brickBump.dispose();
      clothSheetColor.dispose();
      clothSheetBump.dispose();
      persianRugColor.dispose();
      persianRugBump.dispose();
      calendarColor.dispose();
      portraitColor.dispose();
      portraitBackColor.dispose();
      prescriptionColor.dispose();
      paintingOldMan.dispose();
      paintingEyeClock.dispose();
      paintingShadowChair.dispose();
      paintingSplitMirror.dispose();
      windowRainBump.dispose();
      windowRainAlpha.dispose();
      moonTexture.dispose();
      dustSpriteTexture.dispose();
      steamSpriteTexture.dispose();
      crtStaticTexture.dispose();
      mirrorGlassColor.dispose();
      vultureEyeReflection.dispose();
      hiddenDoorFa.dispose();
      hiddenDoorEn.dispose();
      studyNoteColor.dispose();
      studyNoteBackColor.dispose();
      bookshelfPlaques.forEach((p) => p.dispose());
      archiveLedgerSpineColor.dispose();
      archiveLedgerSpineEmissive.dispose();
      archiveLedgerCoverColor.dispose();
      archivePageColor.dispose();
      tornScrapColor.dispose();
      crimsonMorseCoverColor.dispose();
      crimsonMorseCoverBump.dispose();
      kitchenTileColor.dispose();
      kitchenTileBump.dispose();
      kitchenTileRoughness.dispose();
      kitchenWallTileColor.dispose();
      kitchenWallTileBump.dispose();
      kitchenCounterNoteColor.dispose();
      morseChartColor.dispose();
      clockFaceColor.dispose();
      puzzleCanvasTextures.forEach((t) => t.dispose());
      puzzleDialMaskTexture.dispose();
    },
  };
  } finally {
    if (!completed) {
      for (let i = 0; i < createdForCleanup.length; i++) {
        createdForCleanup[i].dispose();
      }
    }
  }
}

export function createProceduralTextures(anisotropy: number): ProceduralTexturePack {
  const gen = proceduralTextureSteps(anisotropy);
  let step = gen.next();
  while (!step.done) {
    step = gen.next();
  }
  return step.value;
}

export async function createProceduralTexturesAsync(
  anisotropy: number,
  onStep?: (fraction: number) => void,
  shouldAbort?: () => boolean,
): Promise<ProceduralTexturePack | null> {
  const gen = proceduralTextureSteps(anisotropy);
  let step = gen.next();
  while (!step.done) {
    onStep?.(step.value);
    await new Promise<void>((resolve) => {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => resolve());
      } else {
        setTimeout(resolve, 0);
      }
    });
    if (shouldAbort?.()) {
      gen.return(undefined as unknown as ProceduralTexturePack);
      return null;
    }
    step = gen.next();
  }
  onStep?.(1);
  return step.value;
}
