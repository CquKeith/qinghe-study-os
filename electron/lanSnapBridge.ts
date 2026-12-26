// ============================================================================
// 青禾学律 · QingHe StudyOS — Zero-Dependency LAN Phone-Snap Bridge & QR Engine
// ============================================================================
// 1. Pure ISO/IEC 18004 Byte-Mode QR Code SVG Encoder (Versions 1-8, ECC-M)
//    with GF(256) Reed-Solomon parity, BCH(15,5) format info, BCH(18,6) version
//    info (V7-V8), optimal 8-mask penalty selection, and 4-module quiet zone.
// 2. Ephemeral local-LAN HTTP bridge (0.0.0.0:0) with 24-hex crypto token,
//    timingSafeEqual verification, 15-min auto-expiry, strict 10 MB cap,
//    magic-byte image validation (JPEG/PNG/WebP only), and zero disk writes.
// ============================================================================

import crypto from 'node:crypto';
import http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import os from 'node:os';
import type {
  LanSnapPhotoPayload,
  LanSnapSessionInfo,
  LanSnapTargetKind,
} from '../src/types/index';

export const LAN_SNAP_DEFAULT_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const LAN_SNAP_MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

// ============================================================================
// Part 1: Pure Zero-Dependency ISO/IEC 18004 QR Code Encoder (V1-V8, ECC-M)
// ============================================================================

interface QrVersionSpecM {
  version: number;
  size: number;
  totalDataCodewords: number;
  ecPerBlock: number;
  group1Blocks: number;
  group1DataCodewords: number;
  group2Blocks: number;
  group2DataCodewords: number;
  alignmentCoords: readonly number[];
}

// ISO/IEC 18004 Table 9 (ECC Level M) & Annex E Table E.1 (Alignment Coordinates)
const QR_VERSION_SPECS_M: readonly QrVersionSpecM[] = [
  {
    version: 1,
    size: 21,
    totalDataCodewords: 16,
    ecPerBlock: 10,
    group1Blocks: 1,
    group1DataCodewords: 16,
    group2Blocks: 0,
    group2DataCodewords: 0,
    alignmentCoords: [],
  },
  {
    version: 2,
    size: 25,
    totalDataCodewords: 28,
    ecPerBlock: 16,
    group1Blocks: 1,
    group1DataCodewords: 28,
    group2Blocks: 0,
    group2DataCodewords: 0,
    alignmentCoords: [6, 18],
  },
  {
    version: 3,
    size: 29,
    totalDataCodewords: 44,
    ecPerBlock: 26,
    group1Blocks: 1,
    group1DataCodewords: 44,
    group2Blocks: 0,
    group2DataCodewords: 0,
    alignmentCoords: [6, 22],
  },
  {
    version: 4,
    size: 33,
    totalDataCodewords: 64,
    ecPerBlock: 18,
    group1Blocks: 2,
    group1DataCodewords: 32,
    group2Blocks: 0,
    group2DataCodewords: 0,
    alignmentCoords: [6, 26],
  },
  {
    version: 5,
    size: 37,
    totalDataCodewords: 86,
    ecPerBlock: 24,
    group1Blocks: 2,
    group1DataCodewords: 43,
    group2Blocks: 0,
    group2DataCodewords: 0,
    alignmentCoords: [6, 30],
  },
  {
    version: 6,
    size: 41,
    totalDataCodewords: 108,
    ecPerBlock: 16,
    group1Blocks: 4,
    group1DataCodewords: 27,
    group2Blocks: 0,
    group2DataCodewords: 0,
    alignmentCoords: [6, 34],
  },
  {
    version: 7,
    size: 45,
    totalDataCodewords: 124,
    ecPerBlock: 18,
    group1Blocks: 4,
    group1DataCodewords: 31,
    group2Blocks: 0,
    group2DataCodewords: 0,
    alignmentCoords: [6, 22, 38],
  },
  {
    version: 8,
    size: 49,
    totalDataCodewords: 154,
    ecPerBlock: 22,
    group1Blocks: 2,
    group1DataCodewords: 38,
    group2Blocks: 2,
    group2DataCodewords: 39,
    alignmentCoords: [6, 24, 42],
  },
];

// GF(256) lookup tables with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(function initGaloisTables(): void {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) {
      x ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

const rsGenCache = new Map<number, Uint8Array>();

function getRsGeneratorPoly(ecCount: number): Uint8Array {
  const cached = rsGenCache.get(ecCount);
  if (cached) return cached;

  let poly = new Uint8Array([1]);
  for (let i = 0; i < ecCount; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }

  rsGenCache.set(ecCount, poly);
  return poly;
}

function computeRsRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = getRsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i] ^ rem[0];
    for (let j = 0; j < ecCount - 1; j += 1) {
      rem[j] = rem[j + 1];
    }
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j += 1) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function selectVersionM(byteLength: number): QrVersionSpecM {
  for (const spec of QR_VERSION_SPECS_M) {
    // Byte mode header for V1-V9: 4 mode bits + 8 count bits = 12 bits -> max bytes = totalDataCodewords - 2
    if (byteLength <= spec.totalDataCodewords - 2) {
      return spec;
    }
  }
  throw new RangeError(
    `QR payload too large (${byteLength} bytes; max 152 bytes for Version 1-8 ECC-M)`
  );
}

function encodeByteModeDataCodewords(
  payload: Uint8Array,
  spec: QrVersionSpecM
): Uint8Array {
  const capacityBits = spec.totalDataCodewords * 8;
  const bits: number[] = [];

  const pushBits = (value: number, bitCount: number): void => {
    for (let i = bitCount - 1; i >= 0; i -= 1) {
      bits.push((value >>> i) & 1);
    }
  };

  // Mode indicator: Byte mode (0100)
  pushBits(0b0100, 4);
  // Character count indicator: 8 bits for Versions 1-9
  pushBits(payload.length, 8);
  // Payload bytes
  for (let i = 0; i < payload.length; i += 1) {
    pushBits(payload[i], 8);
  }

  // Terminator: up to 4 zero bits
  const terminatorLen = Math.min(4, capacityBits - bits.length);
  for (let i = 0; i < terminatorLen; i += 1) {
    bits.push(0);
  }

  // Pad to byte boundary
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const codewords = new Uint8Array(spec.totalDataCodewords);
  const dataByteLen = bits.length / 8;
  for (let i = 0; i < dataByteLen; i += 1) {
    let byte = 0;
    for (let b = 0; b < 8; b += 1) {
      byte = (byte << 1) | bits[i * 8 + b];
    }
    codewords[i] = byte;
  }

  // Pad remaining codewords with alternating 0xEC and 0x11
  let padIndex = 0;
  for (let i = dataByteLen; i < spec.totalDataCodewords; i += 1) {
    codewords[i] = padIndex % 2 === 0 ? 0xec : 0x11;
    padIndex += 1;
  }

  return codewords;
}

function buildInterleavedBitStream(
  dataCodewords: Uint8Array,
  spec: QrVersionSpecM
): Uint8Array {
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;

  for (let b = 0; b < spec.group1Blocks; b += 1) {
    const slice = dataCodewords.subarray(
      offset,
      offset + spec.group1DataCodewords
    );
    dataBlocks.push(slice);
    ecBlocks.push(computeRsRemainder(slice, spec.ecPerBlock));
    offset += spec.group1DataCodewords;
  }

  for (let b = 0; b < spec.group2Blocks; b += 1) {
    const slice = dataCodewords.subarray(
      offset,
      offset + spec.group2DataCodewords
    );
    dataBlocks.push(slice);
    ecBlocks.push(computeRsRemainder(slice, spec.ecPerBlock));
    offset += spec.group2DataCodewords;
  }

  const maxDataLen = Math.max(
    spec.group1DataCodewords,
    spec.group2DataCodewords
  );
  const interleaved: number[] = [];

  for (let i = 0; i < maxDataLen; i += 1) {
    for (const block of dataBlocks) {
      if (i < block.length) {
        interleaved.push(block[i]);
      }
    }
  }

  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (const ec of ecBlocks) {
      interleaved.push(ec[i]);
    }
  }

  const bitStream = new Uint8Array(interleaved.length * 8);
  for (let i = 0; i < interleaved.length; i += 1) {
    const cw = interleaved[i];
    for (let bit = 0; bit < 8; bit += 1) {
      bitStream[i * 8 + bit] = (cw >>> (7 - bit)) & 1;
    }
  }
  return bitStream;
}

function computeFormatBitsM(maskPattern: number): number {
  // ECC Level M format indicator is 00 (0b00)
  const data = (0b00 << 3) | (maskPattern & 0b111);
  let rem = data << 10;
  for (let i = 4; i >= 0; i -= 1) {
    if (rem & (1 << (i + 10))) {
      rem ^= 0x537 << i;
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function computeVersionBits(version: number): number {
  let rem = version << 12;
  for (let i = 5; i >= 0; i -= 1) {
    if (rem & (1 << (i + 12))) {
      rem ^= 0x1f25 << i;
    }
  }
  return (version << 12) | rem;
}

function evaluateMaskCondition(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return false;
  }
}

function writeFormatBits(
  modules: Uint8Array,
  size: number,
  formatBits: number
): void {
  const set = (r: number, c: number, bit: number): void => {
    modules[r * size + c] = bit;
  };

  // Copy 1: around top-left finder
  for (let i = 0; i <= 5; i += 1) {
    set(i, 8, (formatBits >>> i) & 1);
  }
  set(7, 8, (formatBits >>> 6) & 1);
  set(8, 8, (formatBits >>> 7) & 1);
  set(8, 7, (formatBits >>> 8) & 1);
  for (let i = 9; i <= 14; i += 1) {
    set(8, 14 - i, (formatBits >>> i) & 1);
  }

  // Copy 2: top-right (bits 0..7) & bottom-left (bits 8..14)
  for (let i = 0; i <= 7; i += 1) {
    set(8, size - 1 - i, (formatBits >>> i) & 1);
  }
  for (let i = 8; i <= 14; i += 1) {
    set(size - 15 + i, 8, (formatBits >>> i) & 1);
  }
}

function calculatePenaltyScore(modules: Uint8Array, size: number): number {
  let penalty = 0;
  const at = (r: number, c: number): number => modules[r * size + c];

  // Rule 1: Adjacent modules in row/column with same color (5+ -> 3 + runLen - 5)
  for (let r = 0; r < size; r += 1) {
    let runColor = at(r, 0);
    let runLen = 1;
    for (let c = 1; c < size; c += 1) {
      const color = at(r, c);
      if (color === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = color;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  for (let c = 0; c < size; c += 1) {
    let runColor = at(0, c);
    let runLen = 1;
    for (let r = 1; r < size; r += 1) {
      const color = at(r, c);
      if (color === runColor) {
        runLen += 1;
      } else {
        if (runLen >= 5) penalty += 3 + (runLen - 5);
        runColor = color;
        runLen = 1;
      }
    }
    if (runLen >= 5) penalty += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 blocks of same color
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const v = at(r, c);
      if (v === at(r, c + 1) && v === at(r + 1, c) && v === at(r + 1, c + 1)) {
        penalty += 3;
      }
    }
  }

  // Rule 3: Finder-like 1:1:3:1:1 patterns with 4 light modules on either side
  const isFinderLike = (
    getter: (i: number) => number,
    start: number
  ): boolean => {
    const a =
      getter(start) === 1 &&
      getter(start + 1) === 0 &&
      getter(start + 2) === 1 &&
      getter(start + 3) === 1 &&
      getter(start + 4) === 1 &&
      getter(start + 5) === 0 &&
      getter(start + 6) === 1 &&
      getter(start + 7) === 0 &&
      getter(start + 8) === 0 &&
      getter(start + 9) === 0 &&
      getter(start + 10) === 0;
    if (a) return true;
    return (
      getter(start) === 0 &&
      getter(start + 1) === 0 &&
      getter(start + 2) === 0 &&
      getter(start + 3) === 0 &&
      getter(start + 4) === 1 &&
      getter(start + 5) === 0 &&
      getter(start + 6) === 1 &&
      getter(start + 7) === 1 &&
      getter(start + 8) === 1 &&
      getter(start + 9) === 0 &&
      getter(start + 10) === 1
    );
  };

  for (let r = 0; r < size; r += 1) {
    const rowGetter = (c: number) => at(r, c);
    for (let c = 0; c <= size - 11; c += 1) {
      if (isFinderLike(rowGetter, c)) penalty += 40;
    }
  }

  for (let c = 0; c < size; c += 1) {
    const colGetter = (r: number) => at(r, c);
    for (let r = 0; r <= size - 11; r += 1) {
      if (isFinderLike(colGetter, r)) penalty += 40;
    }
  }

  // Rule 4: Balance of dark vs light modules
  let darkCount = 0;
  for (let i = 0; i < modules.length; i += 1) {
    darkCount += modules[i];
  }
  const total = size * size;
  const k = Math.floor(Math.abs(darkCount * 20 - total * 10) / total);
  penalty += k * 10;

  return penalty;
}

export interface QrMatrixResult {
  version: number;
  size: number;
  mask: number;
  modules: Uint8Array;
}

export function encodeQrMatrixM(text: string): QrMatrixResult {
  const payload = Buffer.from(text, 'utf8');
  const spec = selectVersionM(payload.length);
  const size = spec.size;

  const dataCodewords = encodeByteModeDataCodewords(payload, spec);
  const bitStream = buildInterleavedBitStream(dataCodewords, spec);

  const baseModules = new Uint8Array(size * size);
  const isFunction = new Uint8Array(size * size);

  const setFn = (r: number, c: number, dark: number): void => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    baseModules[r * size + c] = dark;
    isFunction[r * size + c] = 1;
  };

  // 1. Finder patterns (7x7) + 1-module white separator around each corner
  const drawFinder = (centerRow: number, centerCol: number): void => {
    for (let dr = -4; dr <= 4; dr += 1) {
      for (let dc = -4; dc <= 4; dc += 1) {
        const r = centerRow + dr;
        const c = centerCol + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const dist = Math.max(Math.abs(dr), Math.abs(dc));
        const dark = dist !== 2 && dist !== 4 ? 1 : 0;
        setFn(r, c, dark);
      }
    }
  };
  drawFinder(3, 3);
  drawFinder(3, size - 4);
  drawFinder(size - 4, 3);

  // 2. Timing patterns (row 6 and col 6 between finders)
  for (let i = 8; i < size - 8; i += 1) {
    const dark = i % 2 === 0 ? 1 : 0;
    setFn(6, i, dark);
    setFn(i, 6, dark);
  }

  // 3. Alignment patterns (5x5, Versions 2-8)
  for (const cy of spec.alignmentCoords) {
    for (const cx of spec.alignmentCoords) {
      const overlapsFinder =
        (cy <= 8 && cx <= 8) ||
        (cy <= 8 && cx >= size - 9) ||
        (cy >= size - 9 && cx <= 8);
      if (overlapsFinder) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFn(cy + dr, cx + dc, dist !== 1 ? 1 : 0);
        }
      }
    }
  }

  // 4. Dark module at (4*version + 9, 8) = (size - 8, 8)
  setFn(size - 8, 8, 1);

  // 5. Reserve format info areas as function modules (values written per mask)
  for (let i = 0; i <= 8; i += 1) {
    if (i !== 6) {
      isFunction[8 * size + i] = 1;
      isFunction[i * size + 8] = 1;
    }
  }
  for (let i = size - 8; i < size; i += 1) {
    isFunction[8 * size + i] = 1;
  }
  for (let i = size - 7; i < size; i += 1) {
    isFunction[i * size + 8] = 1;
  }

  // 6. Version information blocks (Versions 7-8)
  if (spec.version >= 7) {
    const versionBits = computeVersionBits(spec.version);
    for (let i = 0; i < 18; i += 1) {
      const bit = (versionBits >>> i) & 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFn(a, b, bit); // bottom-left 3x6
      setFn(b, a, bit); // top-right 6x3
    }
  }

  // 7. Place data + EC bits in 2-column upward/downward zig-zag (skipping col 6)
  let bitIdx = 0;
  let upward = true;
  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) {
      rightCol -= 1;
    }
    for (let vert = 0; vert < size; vert += 1) {
      const row = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j += 1) {
        const col = rightCol - j;
        const idx = row * size + col;
        if (!isFunction[idx]) {
          baseModules[idx] = bitIdx < bitStream.length ? bitStream[bitIdx] : 0;
          bitIdx += 1;
        }
      }
    }
    upward = !upward;
  }

  // 8. Evaluate all 8 mask patterns and choose lowest ISO 18004 penalty score
  let bestMask = 0;
  let bestPenalty = Number.POSITIVE_INFINITY;
  let bestModules = new Uint8Array(size * size);

  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = new Uint8Array(baseModules);
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        const idx = r * size + c;
        if (!isFunction[idx] && evaluateMaskCondition(mask, r, c)) {
          candidate[idx] ^= 1;
        }
      }
    }
    writeFormatBits(candidate, size, computeFormatBitsM(mask));
    const penalty = calculatePenaltyScore(candidate, size);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMask = mask;
      bestModules = candidate;
    }
  }

  return {
    version: spec.version,
    size,
    mask: bestMask,
    modules: bestModules,
  };
}

export function generateQrSvg(text: string): string {
  const { size, modules } = encodeQrMatrixM(text);
  const quietZone = 4;
  const viewSize = size + quietZone * 2;

  // Compact run-length merged path per row for fast rendering and sharp edges
  const pathParts: string[] = [];
  for (let r = 0; r < size; r += 1) {
    let c = 0;
    while (c < size) {
      if (modules[r * size + c] === 1) {
        const start = c;
        while (c < size && modules[r * size + c] === 1) {
          c += 1;
        }
        const runLen = c - start;
        pathParts.push(`M${start + quietZone} ${r + quietZone}h${runLen}v1h-${runLen}z`);
      } else {
        c += 1;
      }
    }
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}" ` +
    `role="img" aria-label="QingHe LAN Snap QR Code" shape-rendering="crispEdges">` +
    `<rect width="${viewSize}" height="${viewSize}" fill="#FFFFFF"/>` +
    `<path fill="#0D1512" d="${pathParts.join('')}"/>` +
    `</svg>`
  );
}

// ============================================================================
// Part 2: LAN IPv4 Selection, Magic-Byte Image Validation & Mobile Web UI
// ============================================================================

const VIRTUAL_IFACE_RE =
  /^(lo|utun|tun|tap|awdl|llw|anpi|bridge|docker|br-|veth|vmnet|vbox|virbr|tailscale|zt|ham|wsl|vethernet)|virtual|vmware|virtualbox|hyper-v|docker|loopback|tailscale|zerotier/i;
const PREFERRED_IFACE_RE = /^(en0|en1|wlan|wi-fi|wifi|eth0|ethernet)|无线|以太网/i;

function privateIpv4Tier(address: string): number {
  const parts = address.split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return 0;
  }
  const [a, b] = parts;
  // Skip loopback (127.0.0.0/8), link-local (169.254.0.0/16), and 0.0.0.0/8
  if (a === 127 || a === 0 || (a === 169 && b === 254)) {
    return 0;
  }
  if (a === 192 && b === 168) return 3;
  if (a === 10) return 2;
  if (a === 172 && b >= 16 && b <= 31) return 1;
  return 0;
}

export function pickBestLanIpv4(): string {
  const interfaces = os.networkInterfaces();
  let bestAddress = '';
  let bestScore = -1;

  for (const [ifaceName, entries] of Object.entries(interfaces)) {
    if (!entries) continue;
    const isVirtual = VIRTUAL_IFACE_RE.test(ifaceName);
    const isPreferred = PREFERRED_IFACE_RE.test(ifaceName);

    for (const entry of entries) {
      const family = String(entry.family);
      if (family !== 'IPv4' && family !== '4') continue;
      if (entry.internal) continue;

      const tier = privateIpv4Tier(entry.address);
      if (tier === 0) continue;

      let score = tier * 100;
      if (!isVirtual) score += 50;
      if (isPreferred) score += 20;

      if (score > bestScore) {
        bestScore = score;
        bestAddress = entry.address;
      }
    }
  }

  return bestAddress || '127.0.0.1';
}

export type SupportedLanSnapMime = 'image/jpeg' | 'image/png' | 'image/webp';

export function detectImageMimeFromMagicBytes(
  buf: Buffer
): SupportedLanSnapMime | null {
  if (!Buffer.isBuffer(buf) || buf.length < 12) {
    // Allow tiny valid JPEG/PNG only if header length suffices
    if (
      Buffer.isBuffer(buf) &&
      buf.length >= 3 &&
      buf[0] === 0xff &&
      buf[1] === 0xd8 &&
      buf[2] === 0xff
    ) {
      return 'image/jpeg';
    }
    if (
      Buffer.isBuffer(buf) &&
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    ) {
      return 'image/png';
    }
    return null;
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP: RIFF .... WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

function mimeToExt(mime: SupportedLanSnapMime): string {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return 'jpg';
}

function sanitizeFileName(raw: string | undefined, mime: SupportedLanSnapMime): string {
  const fallback = `lan-snap-${Date.now()}.${mimeToExt(mime)}`;
  if (!raw) return fallback;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  const cleaned = decoded
    .replace(/[\r\n\0\\/:*?"<>|]/g, '_')
    .trim()
    .slice(0, 96);
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return fallback;
  }
  return cleaned;
}

function tokensMatch(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function extractMultipartFile(
  rawBody: Buffer,
  contentType: string
): { fileBuffer: Buffer; fileName?: string } | null {
  const match = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  const boundary = match?.[1] || match?.[2];
  if (!boundary) return null;

  const delim = Buffer.from(`--${boundary}`, 'utf8');
  const headerSep = Buffer.from('\r\n\r\n', 'utf8');
  let pos = rawBody.indexOf(delim);
  if (pos < 0) return null;

  while (pos >= 0) {
    const partStart = pos + delim.length;
    if (
      rawBody[partStart] === 0x2d &&
      rawBody[partStart + 1] === 0x2d
    ) {
      break; // closing boundary --
    }
    const contentStart =
      rawBody[partStart] === 0x0d && rawBody[partStart + 1] === 0x0a
        ? partStart + 2
        : partStart;
    const nextBoundary = rawBody.indexOf(delim, contentStart);
    if (nextBoundary < 0) break;

    const headerEnd = rawBody.indexOf(headerSep, contentStart);
    if (headerEnd >= 0 && headerEnd < nextBoundary) {
      const headersText = rawBody
        .subarray(contentStart, headerEnd)
        .toString('utf8');
      const bodyStart = headerEnd + 4;
      let bodyEnd = nextBoundary;
      if (
        bodyEnd >= bodyStart + 2 &&
        rawBody[bodyEnd - 2] === 0x0d &&
        rawBody[bodyEnd - 1] === 0x0a
      ) {
        bodyEnd -= 2;
      }
      const fileBuffer = rawBody.subarray(bodyStart, bodyEnd);
      const nameMatch = headersText.match(/filename="([^"]+)"/i);
      if (fileBuffer.length > 0 && (nameMatch || /image\//i.test(headersText))) {
        return {
          fileBuffer,
          fileName: nameMatch?.[1],
        };
      }
    }

    pos = nextBoundary;
  }

  return null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildMobileSnapHtml(
  token: string,
  targetKind: LanSnapTargetKind,
  expiresAtIso: string
): string {
  const isScratchpad = targetKind === 'scratchpad_grade';
  const heading = isScratchpad
    ? '拍摄草稿演算纸 · 直传 AI 批改'
    : '拍摄纸质错题 · 直传电脑入库';
  const subtitle = isScratchpad
    ? '将手机对准手写演算纸拍摄，照片将在局域网内即时传回当前大题作答框。'
    : '将手机对准教辅或真题卷错题拍摄，照片将在局域网内即时传回错题录入窗。';
  const primaryBtnLabel = isScratchpad ? '打开相机拍摄演草纸' : '打开相机拍摄纸质错题';
  const safeTokenJson = JSON.stringify(token);
  const safeExpiresJson = JSON.stringify(expiresAtIso);

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="color-scheme" content="light dark" />
<title>青禾学律 · 局域网扫码传图</title>
<style>
  :root {
    --canvas: #F7F9F7;
    --surface: #FFFFFF;
    --subtle: #EFF4F0;
    --border: #DCE5DF;
    --ink: #14241E;
    --ink-2: #52665E;
    --ink-3: #7C8F87;
    --accent: #1B7F5C;
    --accent-hover: #15694B;
    --accent-tint: #E7F4EE;
    --accent-border: #B9DEC9;
    --accent-ink: #15694B;
    --danger: #C43131;
    --danger-bg: #FCECEC;
    --danger-border: #F3BEBE;
    --shadow: 0 8px 28px rgba(20, 36, 30, 0.08);
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --canvas: #0D1512;
      --surface: #14201B;
      --subtle: #1B2B24;
      --border: #273C33;
      --ink: #EBF3EF;
      --ink-2: #A6BDB2;
      --ink-3: #6F897D;
      --accent: #2EA87B;
      --accent-hover: #3BBD8D;
      --accent-tint: rgba(46, 168, 123, 0.16);
      --accent-border: rgba(46, 168, 123, 0.36);
      --accent-ink: #5AD4A4;
      --danger: #EB6464;
      --danger-bg: rgba(235, 100, 100, 0.16);
      --danger-border: rgba(235, 100, 100, 0.38);
      --shadow: 0 12px 34px rgba(0, 0, 0, 0.45);
    }
  }
  * { box-sizing: border-box; margin: 0; padding: 0; -webkit-tap-highlight-color: transparent; }
  html, body {
    min-height: 100%;
    background: var(--canvas);
    color: var(--ink);
    font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  body {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 20px 16px max(24px, env(safe-area-inset-bottom));
  }
  .shell {
    width: 100%;
    max-width: 440px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 18px;
    box-shadow: var(--shadow);
    padding: 22px 20px 20px;
  }
  .brand-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 16px;
  }
  .brand-pill {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 5px 11px;
    border-radius: 999px;
    background: var(--accent-tint);
    border: 1px solid var(--accent-border);
    color: var(--accent-ink);
    font-size: 12px;
    font-weight: 600;
  }
  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--accent);
  }
  .ttl {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-variant-numeric: tabular-nums;
    font-size: 12px;
    color: var(--ink-3);
  }
  h1 {
    font-size: 20px;
    font-weight: 700;
    line-height: 1.35;
    color: var(--ink);
  }
  .subtitle {
    margin-top: 8px;
    font-size: 13.5px;
    line-height: 1.6;
    color: var(--ink-2);
  }
  .actions {
    margin-top: 20px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .btn-primary, .btn-secondary {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 9px;
    width: 100%;
    border-radius: 13px;
    font-size: 15px;
    font-weight: 600;
    cursor: pointer;
    user-select: none;
    transition: transform 0.12s ease, opacity 0.15s ease, background-color 0.15s ease;
  }
  .btn-primary {
    min-height: 54px;
    padding: 14px 18px;
    border: none;
    background: var(--accent);
    color: #FFFFFF;
  }
  .btn-primary:active { transform: scale(0.985); }
  .btn-secondary {
    min-height: 46px;
    padding: 11px 16px;
    border: 1px solid var(--border);
    background: var(--subtle);
    color: var(--ink);
    font-size: 14px;
  }
  .btn-secondary:active { transform: scale(0.985); }
  .btn-disabled {
    opacity: 0.6;
    pointer-events: none;
  }
  input[type="file"] {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
    pointer-events: none;
  }
  .status-box {
    display: none;
    margin-top: 16px;
    padding: 14px;
    border-radius: 13px;
    border: 1px solid var(--border);
    background: var(--subtle);
    font-size: 13px;
    line-height: 1.55;
  }
  .status-box.visible { display: block; }
  .status-box.success {
    background: var(--accent-tint);
    border-color: var(--accent-border);
    color: var(--accent-ink);
  }
  .status-box.error {
    background: var(--danger-bg);
    border-color: var(--danger-border);
    color: var(--danger);
  }
  .status-title {
    font-weight: 700;
    font-size: 14px;
    margin-bottom: 4px;
  }
  .preview-wrap {
    display: none;
    margin-top: 14px;
    border-radius: 12px;
    overflow: hidden;
    border: 1px solid var(--border);
    background: var(--subtle);
  }
  .preview-wrap.visible { display: block; }
  .preview-wrap img {
    display: block;
    width: 100%;
    max-height: 260px;
    object-fit: contain;
    background: #FFFFFF;
  }
  .preview-meta {
    padding: 8px 12px;
    font-size: 12px;
    color: var(--ink-2);
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-variant-numeric: tabular-nums;
    display: flex;
    justify-content: space-between;
    gap: 8px;
  }
  .privacy-note {
    margin-top: 18px;
    padding-top: 14px;
    border-top: 1px solid var(--border);
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    line-height: 1.5;
    color: var(--ink-3);
  }
  .icon { width: 18px; height: 18px; flex-shrink: 0; }
</style>
</head>
<body>
  <main class="shell">
    <div class="brand-row">
      <span class="brand-pill"><span class="dot"></span>青禾学律 · 局域网直传</span>
      <span id="ttlLabel" class="ttl">有效期内</span>
    </div>

    <h1>${escapeHtml(heading)}</h1>
    <p class="subtitle">${escapeHtml(subtitle)}</p>

    <div class="actions">
      <label id="cameraBtn" class="btn-primary" for="cameraInput">
        <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
          <circle cx="12" cy="13" r="4"/>
        </svg>
        <span id="cameraBtnText">${escapeHtml(primaryBtnLabel)}</span>
      </label>
      <input id="cameraInput" type="file" accept="image/*" capture="environment" />

      <label id="galleryBtn" class="btn-secondary" for="galleryInput">
        <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
          <circle cx="8.5" cy="8.5" r="1.5"/>
          <polyline points="21 15 16 10 5 21"/>
        </svg>
        <span>从手机相册选取已有照片</span>
      </label>
      <input id="galleryInput" type="file" accept="image/jpeg,image/png,image/webp,image/*" />
    </div>

    <div id="statusBox" class="status-box" role="status" aria-live="polite">
      <div id="statusTitle" class="status-title"></div>
      <div id="statusDetail"></div>
    </div>

    <div id="previewWrap" class="preview-wrap">
      <img id="previewImg" alt="已拍摄预览" />
      <div class="preview-meta">
        <span id="previewName">-</span>
        <span id="previewSize">-</span>
      </div>
    </div>

    <div class="privacy-note">
      <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
        <polyline points="9 12 11 14 15 10"/>
      </svg>
      <span>纯局域网本地传输 · 不经第三方云端 · 电脑关闭扫码窗口后立即销毁临时端口</span>
    </div>
  </main>

<script>
(function () {
  var TOKEN = ${safeTokenJson};
  var EXPIRES_AT = Date.parse(${safeExpiresJson});
  var MAX_DIM = 1600;
  var JPEG_QUALITY = 0.88;

  var cameraInput = document.getElementById('cameraInput');
  var galleryInput = document.getElementById('galleryInput');
  var cameraBtn = document.getElementById('cameraBtn');
  var galleryBtn = document.getElementById('galleryBtn');
  var cameraBtnText = document.getElementById('cameraBtnText');
  var statusBox = document.getElementById('statusBox');
  var statusTitle = document.getElementById('statusTitle');
  var statusDetail = document.getElementById('statusDetail');
  var previewWrap = document.getElementById('previewWrap');
  var previewImg = document.getElementById('previewImg');
  var previewName = document.getElementById('previewName');
  var previewSize = document.getElementById('previewSize');
  var ttlLabel = document.getElementById('ttlLabel');
  var previewObjectUrl = null;

  function setBusy(busy) {
    cameraBtn.classList.toggle('btn-disabled', busy);
    galleryBtn.classList.toggle('btn-disabled', busy);
    cameraInput.disabled = busy;
    galleryInput.disabled = busy;
  }

  function showStatus(kind, title, detail) {
    statusBox.className = 'status-box visible' + (kind ? ' ' + kind : '');
    statusTitle.textContent = title;
    statusDetail.textContent = detail;
  }

  function updateCountdown() {
    if (!Number.isFinite(EXPIRES_AT)) return;
    var remSec = Math.max(0, Math.floor((EXPIRES_AT - Date.now()) / 1000));
    var mm = String(Math.floor(remSec / 60)).padStart(2, '0');
    var ss = String(remSec % 60).padStart(2, '0');
    ttlLabel.textContent = remSec > 0 ? '剩余 ' + mm + ':' + ss : '会话已过期';
    if (remSec === 0) {
      setBusy(true);
      showStatus('error', '临时传图通道已过期', '请在电脑端青禾学律中重新生成新的扫码二维码。');
    }
  }
  updateCountdown();
  setInterval(updateCountdown, 1000);

  function compressToJpegBlob(file) {
    return new Promise(function (resolve) {
      var finishRaw = function () { resolve({ blob: file, mime: file.type || 'image/jpeg', name: file.name || 'snap.jpg' }); };
      try {
        var drawToCanvas = function (source, width, height) {
          var scale = Math.min(1, MAX_DIM / Math.max(width || 1, height || 1));
          var targetW = Math.max(1, Math.round(width * scale));
          var targetH = Math.max(1, Math.round(height * scale));
          var canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          var ctx = canvas.getContext('2d');
          if (!ctx) { finishRaw(); return; }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(source, 0, 0, targetW, targetH);
          canvas.toBlob(function (blob) {
            if (blob && blob.size > 0) {
              var baseName = (file.name || 'lan-snap').replace(/\\.[^.]+$/, '');
              resolve({ blob: blob, mime: 'image/jpeg', name: baseName + '.jpg' });
            } else {
              finishRaw();
            }
          }, 'image/jpeg', JPEG_QUALITY);
        };

        if (typeof createImageBitmap === 'function') {
          createImageBitmap(file, { imageOrientation: 'from-image' }).then(function (bmp) {
            try {
              drawToCanvas(bmp, bmp.width, bmp.height);
            } finally {
              if (bmp && typeof bmp.close === 'function') bmp.close();
            }
          }).catch(function () {
            var reader = new FileReader();
            reader.onload = function () {
              var img = new Image();
              img.onload = function () { drawToCanvas(img, img.naturalWidth || img.width, img.naturalHeight || img.height); };
              img.onerror = finishRaw;
              img.src = String(reader.result || '');
            };
            reader.onerror = finishRaw;
            reader.readAsDataURL(file);
          });
        } else {
          var reader = new FileReader();
          reader.onload = function () {
            var img = new Image();
            img.onload = function () { drawToCanvas(img, img.naturalWidth || img.width, img.naturalHeight || img.height); };
            img.onerror = finishRaw;
            img.src = String(reader.result || '');
          };
          reader.onerror = finishRaw;
          reader.readAsDataURL(file);
        }
      } catch (_err) {
        finishRaw();
      }
    });
  }

  function handleFileSelected(file) {
    if (!file) return;
    var startedAt = Date.now();
    setBusy(true);
    showStatus('', '正在优化清晰度并局域网回传...', '自动压缩至 1600px 以内高清 JPEG，预计耗时不足 1 秒。');

    compressToJpegBlob(file).then(function (prepared) {
      if (prepared.blob.size > 10 * 1024 * 1024) {
        throw new Error('图片体积超过 10 MB 上限，请重新拍摄或裁剪后再试。');
      }
      if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl = URL.createObjectURL(prepared.blob);
      previewImg.src = previewObjectUrl;
      previewName.textContent = prepared.name;
      previewSize.textContent = Math.max(1, Math.round(prepared.blob.size / 1024)) + ' KB';
      previewWrap.classList.add('visible');

      return fetch('/upload?t=' + encodeURIComponent(TOKEN), {
        method: 'POST',
        headers: {
          'Content-Type': prepared.mime || 'image/jpeg',
          'X-File-Name': encodeURIComponent(prepared.name || 'lan-snap.jpg')
        },
        body: prepared.blob
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok || !data.ok) {
            throw new Error(data.error || ('传输失败（HTTP ' + res.status + '）'));
          }
          var elapsedMs = Math.max(1, Date.now() - startedAt);
          var kb = Math.max(1, Math.round((data.sizeBytes || prepared.blob.size) / 1024));
          showStatus(
            'success',
            '已成功传回电脑端青禾学律',
            '耗时 ' + elapsedMs + ' ms · ' + kb + ' KB · 可直接回到电脑端查看，或点击上方按钮重拍覆盖。'
          );
          cameraBtnText.textContent = '重新拍摄并替换照片';
        });
      });
    }).catch(function (err) {
      var msg = (err && err.message) ? err.message : '局域网连接中断，请确认手机与电脑仍在同一 Wi-Fi 下。';
      showStatus('error', '传图未成功', msg);
    }).finally(function () {
      setBusy(false);
      cameraInput.value = '';
      galleryInput.value = '';
    });
  }

  cameraInput.addEventListener('change', function () {
    handleFileSelected(cameraInput.files && cameraInput.files[0]);
  });
  galleryInput.addEventListener('change', function () {
    handleFileSelected(galleryInput.files && galleryInput.files[0]);
  });
})();
</script>
</body>
</html>`;
}

// ============================================================================
// Part 3: LanSnapBridgeManager (Ephemeral LAN HTTP Server Lifecycle)
// ============================================================================

export interface LanSnapBridgeManagerOptions {
  onPhotoReceived?: (payload: LanSnapPhotoPayload) => void;
  sessionTtlMs?: number;
  maxUploadBytes?: number;
}

interface ActiveLanSnapRuntime {
  info: LanSnapSessionInfo;
  server: http.Server;
  sockets: Set<Socket>;
  expiryTimer: ReturnType<typeof setTimeout>;
  expiresAtMs: number;
}

export class LanSnapBridgeManager {
  private readonly onPhotoReceived?: (payload: LanSnapPhotoPayload) => void;
  private readonly sessionTtlMs: number;
  private readonly maxUploadBytes: number;
  private active: ActiveLanSnapRuntime | null = null;

  constructor(
    optionsOrCallback?:
      | LanSnapBridgeManagerOptions
      | ((payload: LanSnapPhotoPayload) => void)
  ) {
    if (typeof optionsOrCallback === 'function') {
      this.onPhotoReceived = optionsOrCallback;
      this.sessionTtlMs = LAN_SNAP_DEFAULT_TTL_MS;
      this.maxUploadBytes = LAN_SNAP_MAX_UPLOAD_BYTES;
    } else {
      this.onPhotoReceived = optionsOrCallback?.onPhotoReceived;
      this.sessionTtlMs = Math.max(
        10_000,
        optionsOrCallback?.sessionTtlMs ?? LAN_SNAP_DEFAULT_TTL_MS
      );
      this.maxUploadBytes = Math.max(
        64 * 1024,
        optionsOrCallback?.maxUploadBytes ?? LAN_SNAP_MAX_UPLOAD_BYTES
      );
    }
  }

  public getActiveSession(): LanSnapSessionInfo | null {
    return this.active ? { ...this.active.info } : null;
  }

  public async start(
    targetKind: LanSnapTargetKind
  ): Promise<{ ok: boolean; session?: LanSnapSessionInfo; error?: string }> {
    return this.startSession(targetKind);
  }

  public async startSession(
    targetKind: LanSnapTargetKind
  ): Promise<{ ok: boolean; session?: LanSnapSessionInfo; error?: string }> {
    // Always tear down any existing ephemeral bridge before opening a fresh one
    await this.stopSession();

    const safeTargetKind: LanSnapTargetKind =
      targetKind === 'scratchpad_grade' ? 'scratchpad_grade' : 'paper_mistake';
    const sessionId = `lan-${crypto.randomBytes(6).toString('hex')}`;
    const token = crypto.randomBytes(12).toString('hex'); // 24-hex crypto random token
    const lanIp = pickBestLanIpv4();
    const nowMs = Date.now();
    const expiresAtMs = nowMs + this.sessionTtlMs;
    const startedAt = new Date(nowMs).toISOString();
    const expiresAt = new Date(expiresAtMs).toISOString();

    const sockets = new Set<Socket>();

    const server = http.createServer((req, res) => {
      this.handleHttpRequest(req, res, sessionId);
    });

    server.on('connection', (socket: Socket) => {
      sockets.add(socket);
      socket.on('close', () => {
        sockets.delete(socket);
      });
    });

    try {
      const boundPort = await new Promise<number>((resolve, reject) => {
        const onError = (err: Error) => {
          server.removeListener('listening', onListening);
          reject(err);
        };
        const onListening = () => {
          server.removeListener('error', onError);
          const addr = server.address() as AddressInfo | null;
          if (!addr || typeof addr.port !== 'number' || addr.port <= 0) {
            reject(new Error('无法获取临时局域网监听端口。'));
            return;
          }
          resolve(addr.port);
        };

        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(0, '0.0.0.0');
      });

      const url = `http://${lanIp}:${boundPort}/snap?t=${token}`;
      const qrSvg = generateQrSvg(url);

      const info: LanSnapSessionInfo = {
        sessionId,
        url,
        lanIp,
        port: boundPort,
        token,
        targetKind: safeTargetKind,
        startedAt,
        expiresAt,
        qrSvg,
        isDesktopLive: true,
      };

      const expiryTimer = setTimeout(() => {
        void this.stopSession(sessionId);
      }, this.sessionTtlMs);
      expiryTimer.unref();

      this.active = {
        info,
        server,
        sockets,
        expiryTimer,
        expiresAtMs,
      };

      return { ok: true, session: { ...info } };
    } catch (error) {
      try {
        server.close();
      } catch {
        // Ignore close error on failed bind
      }
      for (const socket of sockets) {
        try {
          socket.destroy();
        } catch {
          // Ignore destroy error
        }
      }
      sockets.clear();

      const detail = error instanceof Error ? error.message : String(error);
      return {
        ok: false,
        error: `局域网扫码传图服务启动失败：${detail}`,
      };
    }
  }

  public async stop(sessionId?: string): Promise<{ ok: boolean }> {
    return this.stopSession(sessionId);
  }

  public async stopSession(sessionId?: string): Promise<{ ok: boolean }> {
    const current = this.active;
    if (!current) {
      return { ok: true };
    }
    if (sessionId && current.info.sessionId !== sessionId) {
      return { ok: true };
    }

    this.active = null;
    clearTimeout(current.expiryTimer);

    for (const socket of current.sockets) {
      try {
        socket.destroy();
      } catch {
        // Ignore socket destroy error
      }
    }
    current.sockets.clear();

    await new Promise<void>((resolve) => {
      try {
        if (typeof current.server.closeAllConnections === 'function') {
          current.server.closeAllConnections();
        }
        current.server.close(() => resolve());
      } catch {
        resolve();
      }
    });

    return { ok: true };
  }

  public stopSync(): void {
    const current = this.active;
    if (!current) return;
    this.active = null;
    clearTimeout(current.expiryTimer);

    for (const socket of current.sockets) {
      try {
        socket.destroy();
      } catch {
        // Ignore socket destroy error
      }
    }
    current.sockets.clear();

    try {
      if (typeof current.server.closeAllConnections === 'function') {
        current.server.closeAllConnections();
      }
      current.server.close();
    } catch {
      // Ignore sync close error
    }
  }

  private setSecurityHeaders(res: ServerResponse): void {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
  }

  private sendJson(
    res: ServerResponse,
    statusCode: number,
    payload: Record<string, unknown>
  ): void {
    if (res.writableEnded || res.destroyed) return;
    this.setSecurityHeaders(res);
    res.statusCode = statusCode;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(payload));
  }

  private handleHttpRequest(
    req: IncomingMessage,
    res: ServerResponse,
    boundSessionId: string
  ): void {
    const current = this.active;
    if (!current || current.info.sessionId !== boundSessionId) {
      this.sendJson(res, 403, { ok: false, error: '传图会话已关闭。' });
      return;
    }

    if (Date.now() > current.expiresAtMs) {
      void this.stopSession(boundSessionId);
      this.sendJson(res, 403, { ok: false, error: '传图会话已过期，请在电脑端重新生成二维码。' });
      return;
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(req.url || '/', 'http://127.0.0.1');
    } catch {
      this.sendJson(res, 400, { ok: false, error: '无效请求地址。' });
      return;
    }

    const providedToken = parsedUrl.searchParams.get('t') || '';
    if (!tokensMatch(providedToken, current.info.token)) {
      this.sendJson(res, 403, { ok: false, error: '访问令牌无效或缺失。' });
      return;
    }

    const method = (req.method || 'GET').toUpperCase();
    const pathname = parsedUrl.pathname;

    if (method === 'GET' && (pathname === '/snap' || pathname === '/')) {
      this.setSecurityHeaders(res);
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src blob: data:; connect-src 'self';"
      );
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(
        buildMobileSnapHtml(
          current.info.token,
          current.info.targetKind,
          current.info.expiresAt
        )
      );
      return;
    }

    if (method === 'GET' && pathname === '/health') {
      this.sendJson(res, 200, {
        ok: true,
        sessionId: current.info.sessionId,
        targetKind: current.info.targetKind,
        expiresAt: current.info.expiresAt,
      });
      return;
    }

    if (method === 'POST' && pathname === '/upload') {
      this.handleUpload(req, res, current);
      return;
    }

    this.sendJson(res, 404, { ok: false, error: '未找到对应接口。' });
  }

  private handleUpload(
    req: IncomingMessage,
    res: ServerResponse,
    runtime: ActiveLanSnapRuntime
  ): void {
    const contentLengthHeader = req.headers['content-length'];
    if (contentLengthHeader) {
      const declaredLen = Number(contentLengthHeader);
      if (Number.isFinite(declaredLen) && declaredLen > this.maxUploadBytes) {
        this.sendJson(res, 413, {
          ok: false,
          error: '图片体积超过 10 MB 安全上限，已拒绝接收。',
        });
        req.resume();
        return;
      }
    }

    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let aborted = false;

    req.on('data', (chunk: Buffer | string) => {
      if (aborted) return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > this.maxUploadBytes) {
        aborted = true;
        this.sendJson(res, 413, {
          ok: false,
          error: '图片体积超过 10 MB 安全上限，已拒绝接收。',
        });
        req.destroy();
        return;
      }
      chunks.push(buf);
    });

    req.on('error', () => {
      if (aborted) return;
      aborted = true;
      this.sendJson(res, 400, { ok: false, error: '接收图片数据流失败。' });
    });

    req.on('end', () => {
      if (aborted) return;

      // Re-verify session is still live after upload completes
      if (!this.active || this.active.info.sessionId !== runtime.info.sessionId) {
        this.sendJson(res, 403, { ok: false, error: '传图会话已关闭。' });
        return;
      }

      const rawBuffer = Buffer.concat(chunks, totalBytes);
      if (rawBuffer.length === 0) {
        this.sendJson(res, 400, { ok: false, error: '上传内容为空，请选择有效图片。' });
        return;
      }

      const contentType = String(req.headers['content-type'] || '');
      let imageBuffer: Buffer = rawBuffer;
      let headerFileName =
        typeof req.headers['x-file-name'] === 'string'
          ? req.headers['x-file-name']
          : undefined;

      if (/^multipart\/form-data\b/i.test(contentType)) {
        const extracted = extractMultipartFile(rawBuffer, contentType);
        if (!extracted) {
          this.sendJson(res, 400, {
            ok: false,
            error: '无法解析表单中的图片文件，请重试。',
          });
          return;
        }
        imageBuffer = extracted.fileBuffer;
        if (!headerFileName && extracted.fileName) {
          headerFileName = extracted.fileName;
        }
      }

      const detectedMime = detectImageMimeFromMagicBytes(imageBuffer);
      if (!detectedMime) {
        this.sendJson(res, 400, {
          ok: false,
          error: '仅支持 JPEG / PNG / WebP 格式图片（魔数校验未通过）。',
        });
        return;
      }

      const fileName = sanitizeFileName(headerFileName, detectedMime);
      const receivedAt = new Date().toISOString();
      const imageDataUrl = `data:${detectedMime};base64,${imageBuffer.toString('base64')}`;

      const payload: LanSnapPhotoPayload = {
        sessionId: runtime.info.sessionId,
        targetKind: runtime.info.targetKind,
        imageDataUrl,
        fileName,
        mimeType: detectedMime,
        sizeBytes: imageBuffer.length,
        receivedAt,
      };

      try {
        this.onPhotoReceived?.(payload);
      } catch {
        // Never crash the LAN bridge if renderer callback throws
      }

      this.sendJson(res, 200, {
        ok: true,
        sessionId: payload.sessionId,
        fileName: payload.fileName,
        mimeType: payload.mimeType,
        sizeBytes: payload.sizeBytes,
        receivedAt: payload.receivedAt,
      });
    });
  }
}
