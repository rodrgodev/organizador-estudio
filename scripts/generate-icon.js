"use strict";

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const ASSETS_DIR = path.resolve(__dirname, "..", "assets");
const PNG_PATH = path.join(ASSETS_DIR, "icon.png");
const ICO_PATH = path.join(ASSETS_DIR, "icon.ico");

// =========================================================
// UTILIDADES DE COLOR Y FORMA
// =========================================================
function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function mixRgb(a, b, t) {
  const k = clamp(t, 0, 1);
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k
  ];
}

function blendOver(dst, srcRgb, alpha) {
  const a = clamp(alpha, 0, 1);
  return [
    dst[0] * (1 - a) + srcRgb[0] * a,
    dst[1] * (1 - a) + srcRgb[1] * a,
    dst[2] * (1 - a) + srcRgb[2] * a
  ];
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Distancia con signo a un rectángulo redondeado centrado en (0.5, 0.5)
function sdRoundedBox(px, py, halfW, halfH, radius) {
  const dx = Math.abs(px - 0.5) - (halfW - radius);
  const dy = Math.abs(py - 0.5) - (halfH - radius);
  const outDist = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inDist = Math.min(Math.max(dx, dy), 0);
  return outDist + inDist - radius;
}

// =========================================================
// RENDERIZADOR VECTORIAL 4x4 SUPERSAMPLED (256x256)
// =========================================================
function samplePixel(u, v) {
  // Marco crema suave exterior (#FAF6EF) y lienzo interior redondeado
  const outerHalf = 0.46;
  const outerRadius = 0.115;
  const distOuter = sdRoundedBox(u, v, outerHalf, outerHalf, outerRadius);
  const pxScale = 1 / 256;

  // Anti-aliasing en el borde exterior
  const outerAlpha = 1 - smoothstep(-pxScale * 0.75, pxScale * 0.75, distOuter);
  if (outerAlpha <= 0.001) {
    return [0, 0, 0, 0];
  }

  // Marco crema cálido + borde interior
  const frameColor = [250, 246, 239];
  const borderColor = [232, 219, 200];

  const innerHalf = 0.425;
  const innerRadius = 0.092;
  const distInner = sdRoundedBox(u, v, innerHalf, innerHalf, innerRadius);
  const innerCoverage = 1 - smoothstep(-pxScale * 0.75, pxScale * 0.75, distInner);

  // Degradado de cielo de amanecer: melocotón pastel (#F8C99B) -> crema cálido (#FDE9C9)
  const skyT = clamp((v - 0.075) / 0.85, 0, 1);
  const skyTop = [245, 189, 152];
  const skyMid = [248, 209, 165];
  const skyBot = [253, 234, 202];
  let scene = skyT < 0.5
    ? mixRgb(skyTop, skyMid, skyT * 2)
    : mixRgb(skyMid, skyBot, (skyT - 0.5) * 2);

  // Halo solar suave
  const sunCx = 0.5;
  const sunCy = 0.425;
  const sunDist = Math.hypot(u - sunCx, v - sunCy);
  const glow = Math.exp(-Math.pow(sunDist / 0.25, 2)) * 0.45;
  scene = blendOver(scene, [255, 242, 198], glow);

  // Sol cálido luminoso (#FFD97D -> #F4A582)
  const sunR = 0.155;
  const sunCov = 1 - smoothstep(sunR - pxScale * 0.9, sunR + pxScale * 0.9, sunDist);
  if (sunCov > 0) {
    const radialT = clamp(sunDist / sunR, 0, 1);
    const sunColor = mixRgb([255, 241, 184], [250, 196, 120], radialT);
    scene = blendOver(scene, sunColor, sunCov);
  }

  // Colina lejana (salvia pastel #9AC2A0)
  const hill1Y = 0.635 + 0.055 * Math.sin((u - 0.12) * Math.PI * 1.45);
  const hill1Cov = smoothstep(hill1Y - pxScale * 0.9, hill1Y + pxScale * 0.9, v);
  if (hill1Cov > 0) {
    const hill1Color = mixRgb([155, 196, 161], [136, 180, 143], clamp((v - 0.58) / 0.35, 0, 1));
    scene = blendOver(scene, hill1Color, hill1Cov);
  }

  // Colina delantera (salvia profundo #6E9C77)
  const hill2Y = 0.72 + 0.048 * Math.cos((u - 0.18) * Math.PI * 1.65);
  const hill2Cov = smoothstep(hill2Y - pxScale * 0.9, hill2Y + pxScale * 0.9, v);
  if (hill2Cov > 0) {
    const hill2Color = mixRgb([114, 162, 122], [93, 140, 102], clamp((v - 0.66) / 0.3, 0, 1));
    scene = blendOver(scene, hill2Color, hill2Cov);
  }

  // Composición dentro del marco crema con borde sutil
  const borderRing = smoothstep(-pxScale * 1.5, 0, distOuter) * (1 - smoothstep(0, pxScale * 1.5, distOuter));
  let finalRgb = mixRgb(frameColor, borderColor, borderRing * 0.65);
  finalRgb = blendOver(finalRgb, scene, innerCoverage);

  return [
    Math.round(clamp(finalRgb[0], 0, 255)),
    Math.round(clamp(finalRgb[1], 0, 255)),
    Math.round(clamp(finalRgb[2], 0, 255)),
    Math.round(clamp(outerAlpha * 255, 0, 255))
  ];
}

function generateBase256() {
  const size = 256;
  const rgba = Buffer.alloc(size * size * 4);
  const sub = 4;
  const invSub2 = 1 / (sub * sub);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;

      for (let sy = 0; sy < sub; sy++) {
        const v = (y + (sy + 0.5) / sub) / size;
        for (let sx = 0; sx < sub; sx++) {
          const u = (x + (sx + 0.5) / sub) / size;
          const s = samplePixel(u, v);
          r += s[0] * (s[3] / 255);
          g += s[1] * (s[3] / 255);
          b += s[2] * (s[3] / 255);
          a += s[3];
        }
      }

      const avgA = a * invSub2;
      const idx = (y * size + x) * 4;
      if (avgA > 0.5) {
        const weight = avgA / 255;
        rgba[idx] = Math.round(clamp((r * invSub2) / weight, 0, 255));
        rgba[idx + 1] = Math.round(clamp((g * invSub2) / weight, 0, 255));
        rgba[idx + 2] = Math.round(clamp((b * invSub2) / weight, 0, 255));
        rgba[idx + 3] = Math.round(clamp(avgA, 0, 255));
      } else {
        rgba[idx] = 0;
        rgba[idx + 1] = 0;
        rgba[idx + 2] = 0;
        rgba[idx + 3] = 0;
      }
    }
  }
  return rgba;
}

function downsampleRgba(srcRgba, srcSize, dstSize) {
  if (dstSize === srcSize) return srcRgba;
  const dst = Buffer.alloc(dstSize * dstSize * 4);
  const scale = srcSize / dstSize;

  for (let y = 0; y < dstSize; y++) {
    const y0 = y * scale;
    const y1 = (y + 1) * scale;
    const iy0 = Math.floor(y0);
    const iy1 = Math.min(srcSize - 1, Math.floor(y1 - 1e-6));

    for (let x = 0; x < dstSize; x++) {
      const x0 = x * scale;
      const x1 = (x + 1) * scale;
      const ix0 = Math.floor(x0);
      const ix1 = Math.min(srcSize - 1, Math.floor(x1 - 1e-6));

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumA = 0;
      let sumW = 0;

      for (let sy = iy0; sy <= iy1; sy++) {
        const wy = Math.min(y1, sy + 1) - Math.max(y0, sy);
        for (let sx = ix0; sx <= ix1; sx++) {
          const wx = Math.min(x1, sx + 1) - Math.max(x0, sx);
          const w = wx * wy;
          const si = (sy * srcSize + sx) * 4;
          const alpha = srcRgba[si + 3] / 255;
          sumR += srcRgba[si] * alpha * w;
          sumG += srcRgba[si + 1] * alpha * w;
          sumB += srcRgba[si + 2] * alpha * w;
          sumA += srcRgba[si + 3] * w;
          sumW += w;
        }
      }

      const avgA = sumW > 0 ? sumA / sumW : 0;
      const di = (y * dstSize + x) * 4;
      if (avgA > 0.5) {
        const aNorm = avgA / 255;
        dst[di] = Math.round(clamp((sumR / sumW) / aNorm, 0, 255));
        dst[di + 1] = Math.round(clamp((sumG / sumW) / aNorm, 0, 255));
        dst[di + 2] = Math.round(clamp((sumB / sumW) / aNorm, 0, 255));
        dst[di + 3] = Math.round(clamp(avgA, 0, 255));
      } else {
        dst[di] = 0;
        dst[di + 1] = 0;
        dst[di + 2] = 0;
        dst[di + 3] = 0;
      }
    }
  }
  return dst;
}

// =========================================================
// CODIFICADOR PNG Y ICO ESTÁNDAR WINDOWS
// =========================================================
const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    tbl[n] = c >>> 0;
  }
  return tbl;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(rgba, width, height) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", compressed),
    makePngChunk("IEND", Buffer.alloc(0))
  ]);
}

function encodeIcoEntryDib(rgba, size) {
  const headerSize = 40;
  const xorSize = size * size * 4;
  const andRowStride = Math.ceil(size / 32) * 4;
  const andSize = andRowStride * size;
  const buf = Buffer.alloc(headerSize + xorSize + andSize);

  // BITMAPINFOHEADER (altura duplicada para incluir máscara AND)
  buf.writeUInt32LE(headerSize, 0);
  buf.writeInt32LE(size, 4);
  buf.writeInt32LE(size * 2, 8);
  buf.writeUInt16LE(1, 12); // biPlanes
  buf.writeUInt16LE(32, 14); // biBitCount
  buf.writeUInt32LE(0, 16); // BI_RGB
  buf.writeUInt32LE(xorSize, 20);

  // Pixeles BGRA bottom-up
  let offset = headerSize;
  for (let y = size - 1; y >= 0; y--) {
    for (let x = 0; x < size; x++) {
      const si = (y * size + x) * 4;
      buf[offset++] = rgba[si + 2]; // B
      buf[offset++] = rgba[si + 1]; // G
      buf[offset++] = rgba[si];     // R
      buf[offset++] = rgba[si + 3]; // A
    }
  }

  // Máscara AND bottom-up (1 bit por píxel, 1 = transparente)
  const andStart = headerSize + xorSize;
  for (let y = size - 1; y >= 0; y--) {
    const rowOffset = andStart + (size - 1 - y) * andRowStride;
    for (let x = 0; x < size; x++) {
      const alpha = rgba[(y * size + x) * 4 + 3];
      if (alpha < 128) {
        const byteIdx = rowOffset + (x >> 3);
        buf[byteIdx] |= 0x80 >> (x & 7);
      }
    }
  }

  return buf;
}

function encodeIco(entries) {
  const count = entries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // tipo 1 = ICO
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let currentOffset = 6 + count * 16;

  for (const entry of entries) {
    const dir = Buffer.alloc(16);
    dir[0] = entry.size >= 256 ? 0 : entry.size;
    dir[1] = entry.size >= 256 ? 0 : entry.size;
    dir[2] = 0;
    dir[3] = 0;
    dir.writeUInt16LE(1, 4);
    dir.writeUInt16LE(32, 6);
    dir.writeUInt32LE(entry.dib.length, 8);
    dir.writeUInt32LE(currentOffset, 12);
    dirEntries.push(dir);
    currentOffset += entry.dib.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.dib)]);
}

function main() {
  fs.mkdirSync(ASSETS_DIR, { recursive: true });
  const base256 = generateBase256();

  const pngBuf = encodePng(base256, 256, 256);
  fs.writeFileSync(PNG_PATH, pngBuf);

  const icoSizes = [16, 32, 48, 64, 128, 256];
  const entries = icoSizes.map((size) => {
    const resized = downsampleRgba(base256, 256, size);
    return { size, dib: encodeIcoEntryDib(resized, size) };
  });
  const icoBuf = encodeIco(entries);
  fs.writeFileSync(ICO_PATH, icoBuf);

  console.log(`Iconos generados: ${PNG_PATH} (${pngBuf.length} bytes), ${ICO_PATH} (${icoBuf.length} bytes)`);
}

main();
