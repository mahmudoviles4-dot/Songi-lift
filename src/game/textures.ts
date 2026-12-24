import * as THREE from 'three';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

// Deterministic fast PRNG so procedural textures are rich and consistent
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Converts a grayscale height canvas into a tangent-space normal map.
 */
function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const oCtx = outCanvas.getContext('2d')!;
  const dst = oCtx.createImageData(w, h);
  const d = dst.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      const idx = (y * w + x) * 4;
      d[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  oCtx.putImageData(dst, 0, 0);

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  return tex;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Rusted, scratched industrial steel for elevator walls and doors.
 */
export function createRustedMetalTextures(
  size: number,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
): PBRTextureSet {
  const rand = mulberry32(1042);

  const albedo = document.createElement('canvas');
  albedo.width = albedo.height = size;
  const aCtx = albedo.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = rough.height = size;
  const rCtx = rough.getContext('2d')!;

  const height = document.createElement('canvas');
  height.width = height.height = size;
  const hCtx = height.getContext('2d')!;

  // Base dark weathered steel
  aCtx.fillStyle = '#2c3034';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#686868';
  rCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  // Vertical brushed grain
  for (let i = 0; i < size * 2; i++) {
    const x = rand() * size;
    const len = 30 + rand() * (size * 0.45);
    const y = rand() * size;
    const bright = rand() > 0.5;
    aCtx.strokeStyle = bright ? 'rgba(130,140,150,0.08)' : 'rgba(10,12,14,0.14)';
    aCtx.lineWidth = 1 + rand() * 1.5;
    aCtx.beginPath();
    aCtx.moveTo(x, y);
    aCtx.lineTo(x + (rand() - 0.5) * 3, y + len);
    aCtx.stroke();

    hCtx.strokeStyle = bright ? 'rgba(200,200,200,0.07)' : 'rgba(50,50,50,0.09)';
    hCtx.beginPath();
    hCtx.moveTo(x, y);
    hCtx.lineTo(x, y + len);
    hCtx.stroke();
  }

  // Rust blooms & water streaks
  for (let i = 0; i < 65; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rad = (0.04 + rand() * 0.14) * size;
    const grad = aCtx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad);
    grad.addColorStop(0, 'rgba(92, 36, 16, 0.72)');
    grad.addColorStop(0.5, 'rgba(66, 28, 14, 0.42)');
    grad.addColorStop(1, 'rgba(40, 20, 12, 0)');
    aCtx.fillStyle = grad;
    aCtx.beginPath();
    aCtx.arc(cx, cy, rad, 0, Math.PI * 2);
    aCtx.fill();

    // Rust is rough (bright in roughness map)
    const rGrad = rCtx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad);
    rGrad.addColorStop(0, 'rgba(235, 235, 235, 0.85)');
    rGrad.addColorStop(1, 'rgba(140, 140, 140, 0)');
    rCtx.fillStyle = rGrad;
    rCtx.beginPath();
    rCtx.arc(cx, cy, rad, 0, Math.PI * 2);
    rCtx.fill();

    // Pitting in heightmap
    const hGrad = hCtx.createRadialGradient(cx, cy, 0, cx, cy, rad * 0.7);
    hGrad.addColorStop(0, 'rgba(40, 40, 40, 0.45)');
    hGrad.addColorStop(1, 'rgba(128, 128, 128, 0)');
    hCtx.fillStyle = hGrad;
    hCtx.beginPath();
    hCtx.arc(cx, cy, rad * 0.7, 0, Math.PI * 2);
    hCtx.fill();
  }

  // Panel seams & rivets
  aCtx.strokeStyle = 'rgba(8, 9, 10, 0.8)';
  aCtx.lineWidth = Math.max(2, size * 0.006);
  aCtx.strokeRect(4, 4, size - 8, size - 8);
  hCtx.strokeStyle = 'rgb(20, 20, 20)';
  hCtx.lineWidth = Math.max(3, size * 0.008);
  hCtx.strokeRect(4, 4, size - 8, size - 8);

  // Sharp metallic scratches
  for (let i = 0; i < 45; i++) {
    const x1 = rand() * size;
    const y1 = rand() * size;
    const angle = (rand() - 0.5) * 1.4;
    const len = 15 + rand() * 80;
    const x2 = x1 + Math.cos(angle) * len;
    const y2 = y1 + Math.sin(angle) * len;

    aCtx.strokeStyle = 'rgba(175, 182, 190, 0.35)';
    aCtx.lineWidth = 1;
    aCtx.beginPath();
    aCtx.moveTo(x1, y1);
    aCtx.lineTo(x2, y2);
    aCtx.stroke();

    rCtx.strokeStyle = 'rgba(40, 40, 40, 0.65)';
    rCtx.beginPath();
    rCtx.moveTo(x1, y1);
    rCtx.lineTo(x2, y2);
    rCtx.stroke();

    hCtx.strokeStyle = 'rgba(30, 30, 30, 0.6)';
    hCtx.beginPath();
    hCtx.moveTo(x1, y1);
    hCtx.lineTo(x2, y2);
    hCtx.stroke();
  }

  // Rivets along border
  const step = size / 6;
  for (let k = step * 0.5; k < size; k += step) {
    for (const [rx, ry] of [
      [14, k],
      [size - 14, k],
      [k, 14],
      [k, size - 14],
    ]) {
      aCtx.fillStyle = '#4c3e35';
      aCtx.beginPath();
      aCtx.arc(rx, ry, size * 0.01, 0, Math.PI * 2);
      aCtx.fill();

      hCtx.fillStyle = '#ececec';
      hCtx.beginPath();
      hCtx.arc(rx, ry, size * 0.01, 0, Math.PI * 2);
      hCtx.fill();
    }
  }

  const map = finalizeTexture(albedo, true, repeatX, repeatY, anisotropy);
  const roughnessMap = finalizeTexture(rough, false, repeatX, repeatY, anisotropy);
  const normalMap = heightCanvasToNormalTexture(height, 2.2, repeatX, repeatY, anisotropy);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Wet, cracked dark concrete / institutional tile floor with reflective puddles.
 */
export function createWetFloorTextures(
  size: number,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
): PBRTextureSet {
  const rand = mulberry32(8831);

  const albedo = document.createElement('canvas');
  albedo.width = albedo.height = size;
  const aCtx = albedo.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = rough.height = size;
  const rCtx = rough.getContext('2d')!;

  const height = document.createElement('canvas');
  height.width = height.height = size;
  const hCtx = height.getContext('2d')!;

  aCtx.fillStyle = '#1b1d1f';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#c8c8c8'; // dry matte concrete base
  rCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#888888';
  hCtx.fillRect(0, 0, size, size);

  // Institutional tiles 4x4
  const tiles = 4;
  const ts = size / tiles;
  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      const shade = 24 + Math.floor(rand() * 14);
      aCtx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 1})`;
      aCtx.fillRect(tx * ts + 2, ty * ts + 2, ts - 4, ts - 4);
    }
  }

  // Noise & grime
  for (let i = 0; i < 4000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 4;
    const v = rand() > 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(90,95,90,0.08)';
    aCtx.fillStyle = v;
    aCtx.fillRect(x, y, r, r);
    hCtx.fillStyle = rand() > 0.5 ? 'rgba(160,160,160,0.12)' : 'rgba(70,70,70,0.12)';
    hCtx.fillRect(x, y, r, r);
  }

  // Grout lines
  aCtx.strokeStyle = '#090a0b';
  aCtx.lineWidth = 3;
  hCtx.strokeStyle = '#252525';
  hCtx.lineWidth = 4;
  for (let i = 0; i <= tiles; i++) {
    const p = i * ts;
    aCtx.beginPath();
    aCtx.moveTo(p, 0);
    aCtx.lineTo(p, size);
    aCtx.moveTo(0, p);
    aCtx.lineTo(size, p);
    aCtx.stroke();

    hCtx.beginPath();
    hCtx.moveTo(p, 0);
    hCtx.lineTo(p, size);
    hCtx.moveTo(0, p);
    hCtx.lineTo(size, p);
    hCtx.stroke();
  }

  // Wet puddles (very dark roughness = mirror-like reflection!)
  for (let i = 0; i < 12; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rad = (0.08 + rand() * 0.16) * size;

    const rGrad = rCtx.createRadialGradient(px, py, rad * 0.2, px, py, rad);
    rGrad.addColorStop(0, 'rgba(12, 12, 12, 0.98)');
    rGrad.addColorStop(0.75, 'rgba(28, 28, 28, 0.85)');
    rGrad.addColorStop(1, 'rgba(200, 200, 200, 0)');
    rCtx.fillStyle = rGrad;
    rCtx.beginPath();
    rCtx.arc(px, py, rad, 0, Math.PI * 2);
    rCtx.fill();

    // Slightly darker wet albedo
    const aGrad = aCtx.createRadialGradient(px, py, 0, px, py, rad);
    aGrad.addColorStop(0, 'rgba(5, 7, 9, 0.55)');
    aGrad.addColorStop(1, 'rgba(5, 7, 9, 0)');
    aCtx.fillStyle = aGrad;
    aCtx.beginPath();
    aCtx.arc(px, py, rad, 0, Math.PI * 2);
    aCtx.fill();
  }

  // Floor cracks
  for (let c = 0; c < 6; c++) {
    let cx = rand() * size;
    let cy = rand() * size;
    aCtx.strokeStyle = 'rgba(4,4,4,0.8)';
    aCtx.lineWidth = 1.5;
    hCtx.strokeStyle = 'rgb(15,15,15)';
    hCtx.lineWidth = 2;
    aCtx.beginPath();
    hCtx.beginPath();
    aCtx.moveTo(cx, cy);
    hCtx.moveTo(cx, cy);
    for (let s = 0; s < 10; s++) {
      cx += (rand() - 0.5) * 38;
      cy += (rand() - 0.5) * 38;
      aCtx.lineTo(cx, cy);
      hCtx.lineTo(cx, cy);
    }
    aCtx.stroke();
    hCtx.stroke();
  }

  const map = finalizeTexture(albedo, true, repeatX, repeatY, anisotropy);
  const roughnessMap = finalizeTexture(rough, false, repeatX, repeatY, anisotropy);
  const normalMap = heightCanvasToNormalTexture(height, 2.4, repeatX, repeatY, anisotropy);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Damp peeling institutional corridor walls with wainscoting and mold stains.
 */
export function createCorridorWallTextures(
  size: number,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
): PBRTextureSet {
  const rand = mulberry32(4419);

  const albedo = document.createElement('canvas');
  albedo.width = albedo.height = size;
  const aCtx = albedo.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = rough.height = size;
  const rCtx = rough.getContext('2d')!;

  const height = document.createElement('canvas');
  height.width = height.height = size;
  const hCtx = height.getContext('2d')!;

  // Upper peeling plaster
  aCtx.fillStyle = '#3a3b34';
  aCtx.fillRect(0, 0, size, size * 0.62);
  // Lower dark green-gray institutional paint
  aCtx.fillStyle = '#1f2824';
  aCtx.fillRect(0, size * 0.62, size, size * 0.38);

  // Chair rail molding
  aCtx.fillStyle = '#161714';
  aCtx.fillRect(0, size * 0.6, size, size * 0.03);

  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, size, size * 0.62);
  rCtx.fillStyle = '#909090';
  rCtx.fillRect(0, size * 0.62, size, size * 0.38);

  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#bcbcbc';
  hCtx.fillRect(0, size * 0.6, size, size * 0.03);

  // Mold & water-damage drips from ceiling
  for (let i = 0; i < 42; i++) {
    const x = rand() * size;
    const w = 8 + rand() * 34;
    const h = size * (0.2 + rand() * 0.65);
    const grad = aCtx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(14, 16, 12, 0.72)');
    grad.addColorStop(0.5, 'rgba(26, 28, 18, 0.38)');
    grad.addColorStop(1, 'rgba(26, 28, 18, 0)');
    aCtx.fillStyle = grad;
    aCtx.fillRect(x, 0, w, h);

    const rGrad = rCtx.createLinearGradient(0, 0, 0, h);
    rGrad.addColorStop(0, 'rgba(70, 70, 70, 0.6)');
    rGrad.addColorStop(1, 'rgba(200, 200, 200, 0)');
    rCtx.fillStyle = rGrad;
    rCtx.fillRect(x, 0, w, h);
  }

  // Peeling paint patches revealing concrete underneath
  for (let i = 0; i < 28; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const pw = 18 + rand() * 65;
    const ph = 14 + rand() * 48;
    aCtx.fillStyle = 'rgba(22, 22, 21, 0.75)';
    aCtx.fillRect(px, py, pw, ph);
    hCtx.fillStyle = 'rgba(35, 35, 35, 0.75)';
    hCtx.fillRect(px, py, pw, ph);
  }

  const map = finalizeTexture(albedo, true, repeatX, repeatY, anisotropy);
  const roughnessMap = finalizeTexture(rough, false, repeatX, repeatY, anisotropy);
  const normalMap = heightCanvasToNormalTexture(height, 2.0, repeatX, repeatY, anisotropy);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Diamond-plate / ribbed rubber elevator floor texture.
 */
export function createElevatorFloorTextures(
  size: number,
  anisotropy: number,
): PBRTextureSet {
  const rand = mulberry32(7712);

  const albedo = document.createElement('canvas');
  albedo.width = albedo.height = size;
  const aCtx = albedo.getContext('2d')!;

  const rough = document.createElement('canvas');
  rough.width = rough.height = size;
  const rCtx = rough.getContext('2d')!;

  const height = document.createElement('canvas');
  height.width = height.height = size;
  const hCtx = height.getContext('2d')!;

  aCtx.fillStyle = '#18191b';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#999999';
  rCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#707070';
  hCtx.fillRect(0, 0, size, size);

  const step = size / 16;
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const cx = (x + 0.5) * step;
      const cy = (y + 0.5) * step;
      const rot = (x + y) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4;

      for (const [ctx, col] of [
        [aCtx, '#2c2f33'],
        [rCtx, '#525252'],
        [hCtx, '#e2e2e2'],
      ] as const) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.fillStyle = col;
        ctx.fillRect(-step * 0.3, -step * 0.1, step * 0.6, step * 0.2);
        ctx.restore();
      }
    }
  }

  // Scuff / dried mud / rust spots
  for (let i = 0; i < 40; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 36;
    aCtx.fillStyle = 'rgba(42, 22, 12, 0.38)';
    aCtx.beginPath();
    aCtx.arc(x, y, r, 0, Math.PI * 2);
    aCtx.fill();
  }

  const map = finalizeTexture(albedo, true, 3, 3, anisotropy);
  const roughnessMap = finalizeTexture(rough, false, 3, 3, anisotropy);
  const normalMap = heightCanvasToNormalTexture(height, 2.5, 3, 3, anisotropy);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * Dynamic 7-segment LED elevator floor indicator canvas texture.
 */
export function createFloorDisplayTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  const update = (text: string, color = '#ef4444', arrow: 'up' | 'down' | 'none' = 'up') => {
    ctx.fillStyle = '#090506';
    ctx.fillRect(0, 0, 256, 128);

    // Subtle bezel grid
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 4, 248, 120);

    // Glow
    ctx.shadowColor = color;
    ctx.shadowBlur = 18;
    ctx.fillStyle = color;
    ctx.font = text.length >= 3 ? '700 54px "IBM Plex Mono", monospace' : '700 72px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 106, 66);

    // Arrow
    if (arrow !== 'none') {
      ctx.beginPath();
      if (arrow === 'up') {
        ctx.moveTo(205, 34);
        ctx.lineTo(226, 74);
        ctx.lineTo(184, 74);
      } else {
        ctx.moveTo(205, 94);
        ctx.lineTo(226, 54);
        ctx.lineTo(184, 54);
      }
      ctx.closePath();
      ctx.fill();
    }

    ctx.shadowBlur = 0;
    texture.needsUpdate = true;
  };

  update('01', '#ef4444', 'up');

  return { texture, update };
}

/**
 * Elevator industrial plaque ("SO'NGGI LIFT / YUK: 400 KG").
 */
export function createPlaqueTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#241e16';
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = '#927948';
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, 488, 232);

  ctx.fillStyle = '#d4b475';
  ctx.font = '700 32px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText("SO‘NGGI LIFT · № 09", 256, 72);

  ctx.fillStyle = '#a89060';
  ctx.font = '600 22px "IBM Plex Mono", monospace';
  ctx.fillText("MAKSIMAL YUK: 400 KG", 256, 124);
  ctx.fillText("XAVF SEZILSANGIZ ESHIKNI YOPING", 256, 168);

  ctx.fillStyle = '#991b1b';
  ctx.font = '700 18px "IBM Plex Mono", monospace';
  ctx.fillText("TASHQARIGA CHIQMANG", 256, 214);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/**
 * Soft radial shadow blob for grounding entities on wet floor.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  g.addColorStop(0, 'rgba(0,0,0,0.85)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.4)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}
