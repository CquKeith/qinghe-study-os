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
  FlashcardDeckKind,
  LanCompanionAudioItem,
  LanCompanionMistakeInterval,
  LanCompanionMistakeItem,
  LanCompanionMistakeMutation,
  LanCompanionSnapshot,
  LanCompanionSyncBatchEvent,
  LanCompanionTaskItem,
  LanCompanionTaskMutation,
  LanFsrsDueCard,
  LanFsrsDueSnapshot,
  LanFsrsRatingKey,
  LanFsrsReviewedEvent,
  LanFsrsReviewItem,
  LanSnapPhotoPayload,
  LanSnapSessionInfo,
  LanSnapTargetKind,
  TaskCategory,
  TaskStatus,
} from '../src/types/index';

export const LAN_SNAP_DEFAULT_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const LAN_SNAP_MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
export const LAN_FSRS_MAX_SYNC_BYTES = 256 * 1024; // 256 KB
export const LAN_FSRS_MAX_BATCH_REVIEWS = 200;
export const LAN_FSRS_MAX_DUE_CARDS = 200;
export const LAN_COMPANION_MAX_SYNC_BYTES = 256 * 1024; // 256 KB
export const LAN_COMPANION_MAX_MISTAKES = 40;
export const LAN_COMPANION_MAX_TASKS = 25;
export const LAN_COMPANION_MAX_AUDIO_ITEMS = 40;
export const LAN_COMPANION_MAX_BATCH_MUTATIONS = 200;
const LAN_FSRS_MAX_DEDUPE_IDS = 5000;
const LAN_COMPANION_MAX_DEDUPE_IDS = 5000;
const VALID_LAN_FSRS_RATINGS = new Set<LanFsrsRatingKey>([
  'again',
  'hard',
  'good',
  'easy',
]);
const VALID_COMPANION_INTERVALS = new Set<LanCompanionMistakeInterval>([
  1,
  3,
  7,
  21,
]);
const VALID_TASK_STATUSES = new Set<TaskStatus>([
  'pending',
  'in_progress',
  'completed',
  'skipped',
  'overdue',
]);
const VALID_TASK_CATEGORIES = new Set<TaskCategory>([
  'new_learn',
  'review',
  'practice',
  'mistake',
]);
const VALID_FLASHCARD_DECKS = new Set<FlashcardDeckKind>([
  'english_vocab',
  'math_formula',
  'bio_term',
  'custom',
]);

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

function extractRequestToken(req: IncomingMessage, parsedUrl: URL): string {
  const fromQuery =
    parsedUrl.searchParams.get('t') || parsedUrl.searchParams.get('token') || '';
  if (fromQuery.trim()) {
    return fromQuery.trim();
  }
  const xLanToken = req.headers['x-lan-token'];
  if (typeof xLanToken === 'string' && xLanToken.trim()) {
    return xLanToken.trim();
  }
  const auth = req.headers.authorization;
  if (typeof auth === 'string') {
    const match = auth.match(/^Bearer\s+(.+)$/i);
    if (match?.[1]?.trim()) {
      return match[1].trim();
    }
  }
  return '';
}

function createEmptyFsrsSnapshot(): LanFsrsDueSnapshot {
  return {
    cards: [],
    totalDue: 0,
    reviewedToday: 0,
    dailyGoal: 30,
    streakDays: 0,
    updatedAt: new Date().toISOString(),
  };
}

function sanitizeLanFsrsCard(raw: unknown): LanFsrsDueCard | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Partial<LanFsrsDueCard>;
  const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 128) : '';
  const front = typeof obj.front === 'string' ? obj.front.trim().slice(0, 512) : '';
  const back = typeof obj.back === 'string' ? obj.back.trim().slice(0, 1024) : '';
  if (!id || !front || !back) return null;

  const validDecks = new Set(['english_vocab', 'math_formula', 'bio_term', 'custom']);
  const deck =
    typeof obj.deck === 'string' && validDecks.has(obj.deck)
      ? (obj.deck as LanFsrsDueCard['deck'])
      : 'custom';
  const validStates = new Set(['new', 'learning', 'review', 'relearning']);
  const state =
    typeof obj.state === 'string' && validStates.has(obj.state)
      ? (obj.state as LanFsrsDueCard['state'])
      : 'new';

  const cleanOpt = (val: unknown, maxLen: number): string | undefined => {
    if (typeof val !== 'string') return undefined;
    const trimmed = val.trim().slice(0, maxLen);
    return trimmed || undefined;
  };

  const tags = Array.isArray(obj.tags)
    ? obj.tags
        .filter((t): t is string => typeof t === 'string' && Boolean(t.trim()))
        .map((t) => t.trim().slice(0, 48))
        .slice(0, 6)
    : [];

  let intervals: Record<LanFsrsRatingKey, string> | undefined;
  if (obj.intervals && typeof obj.intervals === 'object' && !Array.isArray(obj.intervals)) {
    const rawInt = obj.intervals as Partial<Record<LanFsrsRatingKey, unknown>>;
    if (
      typeof rawInt.again === 'string' &&
      typeof rawInt.hard === 'string' &&
      typeof rawInt.good === 'string' &&
      typeof rawInt.easy === 'string'
    ) {
      intervals = {
        again: rawInt.again.trim().slice(0, 24),
        hard: rawInt.hard.trim().slice(0, 24),
        good: rawInt.good.trim().slice(0, 24),
        easy: rawInt.easy.trim().slice(0, 24),
      };
    }
  }

  return {
    id,
    deck,
    courseId: cleanOpt(obj.courseId, 64) || 'course-eng1',
    front,
    ...(cleanOpt(obj.phonetic, 96) ? { phonetic: cleanOpt(obj.phonetic, 96) } : {}),
    ...(cleanOpt(obj.pos, 48) ? { pos: cleanOpt(obj.pos, 48) } : {}),
    back,
    ...(cleanOpt(obj.secondaryMeaning, 320)
      ? { secondaryMeaning: cleanOpt(obj.secondaryMeaning, 320) }
      : {}),
    ...(cleanOpt(obj.mnemonic, 320) ? { mnemonic: cleanOpt(obj.mnemonic, 320) } : {}),
    ...(cleanOpt(obj.example, 512) ? { example: cleanOpt(obj.example, 512) } : {}),
    ...(cleanOpt(obj.exampleZh, 512) ? { exampleZh: cleanOpt(obj.exampleZh, 512) } : {}),
    ...(cleanOpt(obj.latex, 512) ? { latex: cleanOpt(obj.latex, 512) } : {}),
    tags,
    state,
    reps: Number.isFinite(obj.reps) ? Math.max(0, Math.floor(Number(obj.reps))) : 0,
    lapses: Number.isFinite(obj.lapses) ? Math.max(0, Math.floor(Number(obj.lapses))) : 0,
    ...(intervals ? { intervals } : {}),
  };
}

function sanitizeLanFsrsSnapshot(
  input: Partial<LanFsrsDueSnapshot> | null | undefined
): LanFsrsDueSnapshot {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return createEmptyFsrsSnapshot();
  }
  const cards: LanFsrsDueCard[] = [];
  const seenIds = new Set<string>();
  if (Array.isArray(input.cards)) {
    for (const raw of input.cards) {
      if (cards.length >= LAN_FSRS_MAX_DUE_CARDS) break;
      const clean = sanitizeLanFsrsCard(raw);
      if (!clean || seenIds.has(clean.id)) continue;
      seenIds.add(clean.id);
      cards.push(clean);
    }
  }

  const totalDue =
    typeof input.totalDue === 'number' && Number.isFinite(input.totalDue)
      ? Math.max(cards.length, Math.floor(input.totalDue))
      : cards.length;
  const reviewedToday =
    typeof input.reviewedToday === 'number' && Number.isFinite(input.reviewedToday)
      ? Math.max(0, Math.floor(input.reviewedToday))
      : 0;
  const dailyGoal =
    typeof input.dailyGoal === 'number' && Number.isFinite(input.dailyGoal)
      ? Math.max(1, Math.min(500, Math.floor(input.dailyGoal)))
      : 30;
  const streakDays =
    typeof input.streakDays === 'number' && Number.isFinite(input.streakDays)
      ? Math.max(0, Math.floor(input.streakDays))
      : 0;
  const updatedAt =
    typeof input.updatedAt === 'string' && Number.isFinite(Date.parse(input.updatedAt))
      ? input.updatedAt
      : new Date().toISOString();

  return {
    cards,
    totalDue,
    reviewedToday,
    dailyGoal,
    streakDays,
    updatedAt,
  };
}

function parseAndValidateFsrsSyncReviews(
  rawReviews: unknown
): { ok: true; reviews: LanFsrsReviewItem[] } | { ok: false; error: string } {
  if (!Array.isArray(rawReviews)) {
    return { ok: false, error: '请求体缺少有效的 reviews 数组。' };
  }
  if (rawReviews.length > LAN_FSRS_MAX_BATCH_REVIEWS) {
    return {
      ok: false,
      error: `单次同步记录数超过上限（最多 ${LAN_FSRS_MAX_BATCH_REVIEWS} 条）。`,
    };
  }

  const normalized: LanFsrsReviewItem[] = [];
  for (let i = 0; i < rawReviews.length; i += 1) {
    const item = rawReviews[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: `reviews[${i}] 格式无效，必须为对象。` };
    }
    const rec = item as Record<string, unknown>;
    const reviewId = typeof rec.reviewId === 'string' ? rec.reviewId.trim() : '';
    const cardId = typeof rec.cardId === 'string' ? rec.cardId.trim() : '';
    const rating = rec.rating;
    const reviewedAt = typeof rec.reviewedAt === 'string' ? rec.reviewedAt.trim() : '';

    if (!reviewId || reviewId.length > 128) {
      return { ok: false, error: `reviews[${i}].reviewId 缺失或超过长度限制。` };
    }
    if (!cardId || cardId.length > 128) {
      return { ok: false, error: `reviews[${i}].cardId 缺失或超过长度限制。` };
    }
    if (
      typeof rating !== 'string' ||
      !VALID_LAN_FSRS_RATINGS.has(rating as LanFsrsRatingKey)
    ) {
      return {
        ok: false,
        error: `reviews[${i}].rating 无效，仅允许 again / hard / good / easy。`,
      };
    }
    const parsedTs = Date.parse(reviewedAt);
    if (!reviewedAt || !Number.isFinite(parsedTs)) {
      return {
        ok: false,
        error: `reviews[${i}].reviewedAt 必须为合法 ISO 时间字符串。`,
      };
    }

    normalized.push({
      reviewId,
      cardId,
      rating: rating as LanFsrsRatingKey,
      reviewedAt: new Date(parsedTs).toISOString(),
    });
  }

  return { ok: true, reviews: normalized };
}

function createEmptyCompanionSnapshot(): LanCompanionSnapshot {
  return {
    mistakes: [],
    tasks: [],
    audioItems: [],
    stats: {
      dueMistakes: 0,
      todayTasksDone: 0,
      todayTasksTotal: 0,
      audioReadyCount: 0,
      streakDays: 0,
    },
    updatedAt: new Date().toISOString(),
  };
}

function sanitizeLanCompanionMistake(raw: unknown): LanCompanionMistakeItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Partial<LanCompanionMistakeItem>;
  const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 128) : '';
  const prompt = typeof obj.prompt === 'string' ? obj.prompt.trim().slice(0, 600) : '';
  if (!id || !prompt) return null;

  const cleanStr = (val: unknown, fallback: string, maxLen: number): string => {
    if (typeof val !== 'string') return fallback;
    const trimmed = val.trim().slice(0, maxLen);
    return trimmed || fallback;
  };

  const nextReviewDate =
    typeof obj.nextReviewDate === 'string' && obj.nextReviewDate.trim()
      ? obj.nextReviewDate.trim().slice(0, 32)
      : undefined;
  const stabilityDays =
    typeof obj.stabilityDays === 'number' && Number.isFinite(obj.stabilityDays)
      ? Math.max(1, Math.min(365, Math.floor(obj.stabilityDays)))
      : undefined;
  const reviewReps =
    typeof obj.reviewReps === 'number' && Number.isFinite(obj.reviewReps)
      ? Math.max(0, Math.floor(obj.reviewReps))
      : undefined;

  return {
    id,
    courseId: cleanStr(obj.courseId, 'course-general', 64),
    courseName: cleanStr(obj.courseName, '错题复刷', 64),
    nodeTitle: cleanStr(obj.nodeTitle, '核心考点', 128),
    prompt,
    correctAnswer: cleanStr(obj.correctAnswer, '参见解析', 400),
    explanation: cleanStr(obj.explanation, '复盘关键解题思路与易错条件。', 800),
    errorTag: cleanStr(obj.errorTag, '易错点', 48),
    wrongCount:
      typeof obj.wrongCount === 'number' && Number.isFinite(obj.wrongCount)
        ? Math.max(1, Math.floor(obj.wrongCount))
        : 1,
    ...(nextReviewDate ? { nextReviewDate } : {}),
    ...(stabilityDays !== undefined ? { stabilityDays } : {}),
    ...(reviewReps !== undefined ? { reviewReps } : {}),
    resolved: Boolean(obj.resolved),
  };
}

function sanitizeLanCompanionTask(raw: unknown): LanCompanionTaskItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Partial<LanCompanionTaskItem>;
  const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 128) : '';
  const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 200) : '';
  if (!id || !title) return null;

  const status: TaskStatus =
    typeof obj.status === 'string' && VALID_TASK_STATUSES.has(obj.status as TaskStatus)
      ? (obj.status as TaskStatus)
      : 'pending';
  const category: TaskCategory =
    typeof obj.category === 'string' &&
    VALID_TASK_CATEGORIES.has(obj.category as TaskCategory)
      ? (obj.category as TaskCategory)
      : 'review';

  return {
    id,
    courseId:
      typeof obj.courseId === 'string' && obj.courseId.trim()
        ? obj.courseId.trim().slice(0, 64)
        : 'course-general',
    courseName:
      typeof obj.courseName === 'string' && obj.courseName.trim()
        ? obj.courseName.trim().slice(0, 64)
        : '今日学习',
    title,
    date:
      typeof obj.date === 'string' && obj.date.trim()
        ? obj.date.trim().slice(0, 32)
        : new Date().toISOString().slice(0, 10),
    estimatedMinutes:
      typeof obj.estimatedMinutes === 'number' && Number.isFinite(obj.estimatedMinutes)
        ? Math.max(5, Math.min(480, Math.floor(obj.estimatedMinutes)))
        : 25,
    status,
    category,
  };
}

function sanitizeLanCompanionAudioItem(raw: unknown): LanCompanionAudioItem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Partial<LanCompanionAudioItem>;
  const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 128) : '';
  const speakText =
    typeof obj.speakText === 'string' ? obj.speakText.trim().slice(0, 600) : '';
  if (!id || !speakText) return null;

  const deck: FlashcardDeckKind =
    typeof obj.deck === 'string' &&
    VALID_FLASHCARD_DECKS.has(obj.deck as FlashcardDeckKind)
      ? (obj.deck as FlashcardDeckKind)
      : 'custom';
  const title =
    typeof obj.title === 'string' && obj.title.trim()
      ? obj.title.trim().slice(0, 160)
      : speakText.slice(0, 64);
  const translation =
    typeof obj.translation === 'string' && obj.translation.trim()
      ? obj.translation.trim().slice(0, 600)
      : undefined;
  const tags = Array.isArray(obj.tags)
    ? obj.tags
        .filter((t): t is string => typeof t === 'string' && Boolean(t.trim()))
        .map((t) => t.trim().slice(0, 48))
        .slice(0, 6)
    : [];

  return {
    id,
    deck,
    courseName:
      typeof obj.courseName === 'string' && obj.courseName.trim()
        ? obj.courseName.trim().slice(0, 64)
        : '夜间听背',
    title,
    speakText,
    ...(translation ? { translation } : {}),
    tags,
  };
}

function sanitizeLanCompanionSnapshot(
  input: Partial<LanCompanionSnapshot> | null | undefined
): LanCompanionSnapshot {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return createEmptyCompanionSnapshot();
  }

  const mistakes: LanCompanionMistakeItem[] = [];
  const seenMistakeIds = new Set<string>();
  if (Array.isArray(input.mistakes)) {
    for (const raw of input.mistakes) {
      if (mistakes.length >= LAN_COMPANION_MAX_MISTAKES) break;
      const clean = sanitizeLanCompanionMistake(raw);
      if (!clean || seenMistakeIds.has(clean.id)) continue;
      seenMistakeIds.add(clean.id);
      mistakes.push(clean);
    }
  }

  const tasks: LanCompanionTaskItem[] = [];
  const seenTaskIds = new Set<string>();
  if (Array.isArray(input.tasks)) {
    for (const raw of input.tasks) {
      if (tasks.length >= LAN_COMPANION_MAX_TASKS) break;
      const clean = sanitizeLanCompanionTask(raw);
      if (!clean || seenTaskIds.has(clean.id)) continue;
      seenTaskIds.add(clean.id);
      tasks.push(clean);
    }
  }

  const audioItems: LanCompanionAudioItem[] = [];
  const seenAudioIds = new Set<string>();
  if (Array.isArray(input.audioItems)) {
    for (const raw of input.audioItems) {
      if (audioItems.length >= LAN_COMPANION_MAX_AUDIO_ITEMS) break;
      const clean = sanitizeLanCompanionAudioItem(raw);
      if (!clean || seenAudioIds.has(clean.id)) continue;
      seenAudioIds.add(clean.id);
      audioItems.push(clean);
    }
  }

  const rawStats =
    input.stats && typeof input.stats === 'object' && !Array.isArray(input.stats)
      ? input.stats
      : undefined;
  const completedInTasks = tasks.filter((t) => t.status === 'completed').length;
  const dueMistakes =
    typeof rawStats?.dueMistakes === 'number' && Number.isFinite(rawStats.dueMistakes)
      ? Math.max(0, Math.floor(rawStats.dueMistakes))
      : mistakes.filter((m) => !m.resolved).length;
  const todayTasksTotal =
    typeof rawStats?.todayTasksTotal === 'number' &&
    Number.isFinite(rawStats.todayTasksTotal)
      ? Math.max(tasks.length, Math.floor(rawStats.todayTasksTotal))
      : tasks.length;
  const todayTasksDone =
    typeof rawStats?.todayTasksDone === 'number' &&
    Number.isFinite(rawStats.todayTasksDone)
      ? Math.max(0, Math.min(todayTasksTotal, Math.floor(rawStats.todayTasksDone)))
      : completedInTasks;
  const audioReadyCount =
    typeof rawStats?.audioReadyCount === 'number' &&
    Number.isFinite(rawStats.audioReadyCount)
      ? Math.max(audioItems.length, Math.floor(rawStats.audioReadyCount))
      : audioItems.length;
  const streakDays =
    typeof rawStats?.streakDays === 'number' && Number.isFinite(rawStats.streakDays)
      ? Math.max(0, Math.floor(rawStats.streakDays))
      : 0;
  const updatedAt =
    typeof input.updatedAt === 'string' && Number.isFinite(Date.parse(input.updatedAt))
      ? input.updatedAt
      : new Date().toISOString();

  return {
    mistakes,
    tasks,
    audioItems,
    stats: {
      dueMistakes,
      todayTasksDone,
      todayTasksTotal,
      audioReadyCount,
      streakDays,
    },
    updatedAt,
  };
}

function parseAndValidateCompanionMutations(
  rawMistakes: unknown,
  rawTasks: unknown
):
  | {
      ok: true;
      mistakeReviews: LanCompanionMistakeMutation[];
      taskUpdates: LanCompanionTaskMutation[];
    }
  | { ok: false; error: string } {
  if (rawMistakes === undefined && rawTasks === undefined) {
    return {
      ok: false,
      error: '请求体必须包含 mistakeReviews 或 taskUpdates 数组。',
    };
  }
  if (rawMistakes !== undefined && !Array.isArray(rawMistakes)) {
    return { ok: false, error: 'mistakeReviews 必须为数组。' };
  }
  if (rawTasks !== undefined && !Array.isArray(rawTasks)) {
    return { ok: false, error: 'taskUpdates 必须为数组。' };
  }

  const mistakesArr = Array.isArray(rawMistakes) ? rawMistakes : [];
  const tasksArr = Array.isArray(rawTasks) ? rawTasks : [];
  if (mistakesArr.length + tasksArr.length > LAN_COMPANION_MAX_BATCH_MUTATIONS) {
    return {
      ok: false,
      error: `单次伴侣同步记录数超过上限（最多 ${LAN_COMPANION_MAX_BATCH_MUTATIONS} 条）。`,
    };
  }

  const mistakeReviews: LanCompanionMistakeMutation[] = [];
  for (let i = 0; i < mistakesArr.length; i += 1) {
    const item = mistakesArr[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: `mistakeReviews[${i}] 格式无效，必须为对象。` };
    }
    const rec = item as Record<string, unknown>;
    const mutationId =
      typeof rec.mutationId === 'string' ? rec.mutationId.trim() : '';
    const mistakeId =
      typeof rec.mistakeId === 'string' ? rec.mistakeId.trim() : '';
    const intervalDays = rec.intervalDays;
    const reviewedAt =
      typeof rec.reviewedAt === 'string' ? rec.reviewedAt.trim() : '';

    if (!mutationId || mutationId.length > 128) {
      return {
        ok: false,
        error: `mistakeReviews[${i}].mutationId 缺失或超过长度限制。`,
      };
    }
    if (!mistakeId || mistakeId.length > 128) {
      return {
        ok: false,
        error: `mistakeReviews[${i}].mistakeId 缺失或超过长度限制。`,
      };
    }
    if (
      typeof intervalDays !== 'number' ||
      !VALID_COMPANION_INTERVALS.has(intervalDays as LanCompanionMistakeInterval)
    ) {
      return {
        ok: false,
        error: `mistakeReviews[${i}].intervalDays 无效，仅允许 1 / 3 / 7 / 21。`,
      };
    }
    if (rec.markResolved !== undefined && typeof rec.markResolved !== 'boolean') {
      return {
        ok: false,
        error: `mistakeReviews[${i}].markResolved 必须为布尔值。`,
      };
    }
    const parsedTs = Date.parse(reviewedAt);
    if (!reviewedAt || !Number.isFinite(parsedTs)) {
      return {
        ok: false,
        error: `mistakeReviews[${i}].reviewedAt 必须为合法 ISO 时间字符串。`,
      };
    }

    mistakeReviews.push({
      mutationId,
      mistakeId,
      intervalDays: intervalDays as LanCompanionMistakeInterval,
      ...(typeof rec.markResolved === 'boolean'
        ? { markResolved: rec.markResolved }
        : {}),
      reviewedAt: new Date(parsedTs).toISOString(),
    });
  }

  const taskUpdates: LanCompanionTaskMutation[] = [];
  for (let i = 0; i < tasksArr.length; i += 1) {
    const item = tasksArr[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: `taskUpdates[${i}] 格式无效，必须为对象。` };
    }
    const rec = item as Record<string, unknown>;
    const mutationId =
      typeof rec.mutationId === 'string' ? rec.mutationId.trim() : '';
    const taskId = typeof rec.taskId === 'string' ? rec.taskId.trim() : '';
    const completed = rec.completed;
    const updatedAt =
      typeof rec.updatedAt === 'string' ? rec.updatedAt.trim() : '';

    if (!mutationId || mutationId.length > 128) {
      return {
        ok: false,
        error: `taskUpdates[${i}].mutationId 缺失或超过长度限制。`,
      };
    }
    if (!taskId || taskId.length > 128) {
      return {
        ok: false,
        error: `taskUpdates[${i}].taskId 缺失或超过长度限制。`,
      };
    }
    if (typeof completed !== 'boolean') {
      return {
        ok: false,
        error: `taskUpdates[${i}].completed 必须为布尔值。`,
      };
    }
    const parsedTs = Date.parse(updatedAt);
    if (!updatedAt || !Number.isFinite(parsedTs)) {
      return {
        ok: false,
        error: `taskUpdates[${i}].updatedAt 必须为合法 ISO 时间字符串。`,
      };
    }

    taskUpdates.push({
      mutationId,
      taskId,
      completed,
      updatedAt: new Date(parsedTs).toISOString(),
    });
  }

  return { ok: true, mistakeReviews, taskUpdates };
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

type MobileCompanionTab = 'snap' | 'fsrs' | 'mistakes' | 'audio';

function buildMobileSnapHtml(
  token: string,
  targetKind: LanSnapTargetKind,
  expiresAtIso: string,
  initialTabOverride?: MobileCompanionTab
): string {
  const isScratchpad = targetKind === 'scratchpad_grade';
  const defaultTab: MobileCompanionTab =
    initialTabOverride ||
    (targetKind === 'fsrs_flashcards'
      ? 'fsrs'
      : targetKind === 'companion_hub'
        ? 'mistakes'
        : 'snap');
  const heading = isScratchpad
    ? '拍摄草稿演算纸 · 直传 AI 批改'
    : '拍摄纸质错题 · 直传电脑入库';
  const subtitle = isScratchpad
    ? '将手机对准手写演算纸拍摄，照片将在局域网内即时传回当前大题作答框。'
    : '将手机对准教辅或真题卷错题拍摄，照片将在局域网内即时传回错题录入窗。';
  const primaryBtnLabel = isScratchpad ? '打开相机拍摄演草纸' : '打开相机拍摄纸质错题';
  const safeTokenJson = JSON.stringify(token);
  const safeExpiresJson = JSON.stringify(expiresAtIso);
  const safeDefaultTabJson = JSON.stringify(defaultTab);

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="color-scheme" content="light dark" />
<title>青禾学律 · 局域网手机伴侣</title>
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
    --warn: #B4690E;
    --warn-bg: #FEF6E7;
    --warn-border: #F2D6A2;
    --info: #0E6B8A;
    --info-bg: #E8F5FA;
    --info-border: #B3DCEB;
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
      --warn: #F0B45A;
      --warn-bg: rgba(240, 180, 90, 0.16);
      --warn-border: rgba(240, 180, 90, 0.38);
      --info: #56C4E8;
      --info-bg: rgba(86, 196, 232, 0.16);
      --info-border: rgba(86, 196, 232, 0.36);
      --danger: #EB6464;
      --danger-bg: rgba(235, 100, 100, 0.16);
      --danger-border: rgba(235, 100, 100, 0.38);
      --shadow: 0 12px 34px rgba(0, 0, 0, 0.45);
    }
  }
  * { box-sizing: border-box; margin: 0; padding: 0; -webkit-tap-highlight-color: transparent; }
  html, body {
    min-height: 100%;
    max-width: 100%;
    overflow-x: hidden;
    background: var(--canvas);
    color: var(--ink);
    font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  body {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-start;
    padding: 16px 14px max(24px, env(safe-area-inset-bottom));
  }
  .shell {
    width: 100%;
    max-width: 460px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 18px;
    box-shadow: var(--shadow);
    padding: 18px 18px 18px;
  }
  .brand-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 14px;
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
  .tab-bar {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
    padding: 4px;
    border-radius: 13px;
    background: var(--subtle);
    border: 1px solid var(--border);
    margin-bottom: 16px;
  }
  .tab-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 40px;
    padding: 8px 10px;
    border: 1px solid transparent;
    border-radius: 10px;
    background: transparent;
    color: var(--ink-2);
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
  }
  .tab-btn.active {
    background: var(--surface);
    color: var(--accent-ink);
    border-color: var(--accent-border);
    box-shadow: 0 2px 8px rgba(20, 36, 30, 0.06);
  }
  .tab-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 18px;
    padding: 0 6px;
    border-radius: 999px;
    background: var(--accent);
    color: #FFFFFF;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-variant-numeric: tabular-nums;
    font-size: 11px;
    font-weight: 700;
  }
  .tab-badge.zero {
    background: var(--border);
    color: var(--ink-2);
  }
  .tab-panel { display: none; }
  .tab-panel.active { display: block; }
  h1 {
    font-size: 19px;
    font-weight: 700;
    line-height: 1.35;
    color: var(--ink);
  }
  .subtitle {
    margin-top: 7px;
    font-size: 13px;
    line-height: 1.6;
    color: var(--ink-2);
  }
  .actions {
    margin-top: 18px;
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
    min-height: 52px;
    padding: 13px 16px;
    border: none;
    background: var(--accent);
    color: #FFFFFF;
  }
  .btn-primary:active { transform: scale(0.985); }
  .btn-secondary {
    min-height: 44px;
    padding: 10px 14px;
    border: 1px solid var(--border);
    background: var(--subtle);
    color: var(--ink);
    font-size: 13.5px;
  }
  .btn-secondary:active { transform: scale(0.985); }
  .btn-disabled {
    opacity: 0.55;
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
    margin-top: 14px;
    padding: 13px;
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
    font-size: 13.5px;
    margin-bottom: 3px;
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
    max-height: 250px;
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
  /* Tab 2: FSRS Flashcard Companion Styles */
  .fsrs-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
  }
  .fsrs-metrics {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-variant-numeric: tabular-nums;
    font-size: 12px;
    color: var(--ink-2);
  }
  .fsrs-metrics strong { color: var(--accent-ink); font-weight: 700; }
  .btn-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 6px 10px;
    border-radius: 9px;
    border: 1px solid var(--border);
    background: var(--subtle);
    color: var(--ink);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .btn-chip:active { transform: scale(0.97); }
  .progress-track {
    width: 100%;
    height: 7px;
    border-radius: 999px;
    background: var(--subtle);
    border: 1px solid var(--border);
    overflow: hidden;
    margin-bottom: 12px;
  }
  .progress-fill {
    height: 100%;
    width: 0%;
    background: var(--accent);
    border-radius: 999px;
    transition: width 0.25s ease;
  }
  .deck-filters {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 12px;
  }
  .deck-pill {
    padding: 5px 10px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--subtle);
    color: var(--ink-2);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .deck-pill.active {
    background: var(--accent-tint);
    border-color: var(--accent-border);
    color: var(--accent-ink);
  }
  .flashcard-stage {
    position: relative;
    min-height: 236px;
    border-radius: 16px;
    border: 1px solid var(--border);
    background: linear-gradient(180deg, var(--surface) 0%, var(--subtle) 100%);
    padding: 16px;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 12px;
    transition: border-color 0.15s ease, transform 0.12s ease;
  }
  .flashcard-stage:active { transform: scale(0.992); }
  .flashcard-stage.flipped { border-color: var(--accent-border); }
  .card-meta-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .card-badges {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .card-badge {
    padding: 3px 8px;
    border-radius: 999px;
    background: var(--accent-tint);
    border: 1px solid var(--accent-border);
    color: var(--accent-ink);
    font-size: 11px;
    font-weight: 600;
  }
  .card-badge.muted {
    background: var(--surface);
    border-color: var(--border);
    color: var(--ink-2);
  }
  .speak-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 6px 10px;
    border-radius: 999px;
    border: 1px solid var(--accent-border);
    background: var(--surface);
    color: var(--accent-ink);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .speak-btn:active { transform: scale(0.96); }
  .card-body {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 8px;
    padding: 6px 2px;
  }
  .card-front-text {
    font-size: 24px;
    font-weight: 700;
    line-height: 1.3;
    color: var(--ink);
    word-break: break-word;
  }
  .card-phonetic {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 13px;
    color: var(--ink-2);
  }
  .card-divider {
    height: 1px;
    background: var(--border);
    margin: 4px 0;
  }
  .card-back-text {
    font-size: 16px;
    font-weight: 600;
    line-height: 1.55;
    color: var(--ink);
    word-break: break-word;
  }
  .card-extra {
    font-size: 12.5px;
    line-height: 1.55;
    color: var(--ink-2);
    padding: 8px 10px;
    border-radius: 10px;
    background: var(--surface);
    border: 1px solid var(--border);
    word-break: break-word;
  }
  .card-extra.secondary {
    background: var(--warn-bg);
    border-color: var(--warn-border);
    color: var(--warn);
  }
  .card-extra.formula {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    color: var(--ink);
  }
  .card-example-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
  }
  .card-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
  }
  .card-tag {
    padding: 2px 7px;
    border-radius: 6px;
    background: var(--surface);
    border: 1px solid var(--border);
    color: var(--ink-3);
    font-size: 11px;
  }
  .flip-hint {
    text-align: center;
    font-size: 12px;
    color: var(--ink-3);
  }
  .rating-grid {
    margin-top: 12px;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 7px;
  }
  .rate-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    min-height: 58px;
    padding: 8px 4px;
    border-radius: 12px;
    border: 1px solid var(--border);
    cursor: pointer;
    user-select: none;
    transition: transform 0.12s ease, opacity 0.15s ease;
  }
  .rate-btn:active { transform: scale(0.96); }
  .rate-label { font-size: 13.5px; font-weight: 700; line-height: 1.2; }
  .rate-sub {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-variant-numeric: tabular-nums;
    font-size: 10.5px;
    opacity: 0.88;
  }
  .rate-again { background: var(--danger-bg); border-color: var(--danger-border); color: var(--danger); }
  .rate-hard { background: var(--warn-bg); border-color: var(--warn-border); color: var(--warn); }
  .rate-good { background: var(--accent-tint); border-color: var(--accent-border); color: var(--accent-ink); }
  .rate-easy { background: var(--info-bg); border-color: var(--info-border); color: var(--info); }
  .sync-bar {
    margin-top: 12px;
    padding: 10px 12px;
    border-radius: 12px;
    border: 1px solid var(--border);
    background: var(--subtle);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .sync-info {
    font-size: 12px;
    line-height: 1.45;
    color: var(--ink-2);
    flex: 1;
    min-width: 150px;
  }
  .sync-info strong { color: var(--ink); }
  .sync-now-btn {
    padding: 7px 12px;
    border-radius: 9px;
    border: none;
    background: var(--accent);
    color: #FFFFFF;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
  }
  .sync-now-btn:disabled { opacity: 0.5; cursor: default; }
  .empty-card {
    text-align: center;
    padding: 28px 16px;
    border-radius: 16px;
    border: 1px solid var(--accent-border);
    background: var(--accent-tint);
    color: var(--accent-ink);
  }
  .empty-card h2 { font-size: 17px; margin-bottom: 6px; }
  .empty-card p { font-size: 13px; color: var(--ink-2); line-height: 1.55; margin-bottom: 14px; }
  /* Tab 3: Mistake Quick-Review + Today Tasks */
  .mistake-stage {
    border-radius: 16px;
    border: 1px solid var(--border);
    background: linear-gradient(180deg, var(--surface) 0%, var(--subtle) 100%);
    padding: 15px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .mistake-prompt {
    font-size: 15.5px;
    font-weight: 600;
    line-height: 1.6;
    color: var(--ink);
    word-break: break-word;
  }
  .mistake-answer-box {
    border-radius: 12px;
    border: 1px solid var(--accent-border);
    background: var(--accent-tint);
    padding: 11px 12px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .mistake-answer-label {
    font-size: 11px;
    font-weight: 700;
    color: var(--accent-ink);
    letter-spacing: 0.02em;
  }
  .mistake-answer-text {
    font-size: 14.5px;
    font-weight: 700;
    line-height: 1.5;
    color: var(--ink);
    word-break: break-word;
  }
  .mistake-explain {
    font-size: 12.5px;
    line-height: 1.6;
    color: var(--ink-2);
    padding-top: 6px;
    border-top: 1px solid var(--accent-border);
    word-break: break-word;
  }
  .tasks-card {
    margin-top: 14px;
    border-radius: 14px;
    border: 1px solid var(--border);
    background: var(--subtle);
    overflow: hidden;
  }
  .tasks-header {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 11px 13px;
    border: none;
    background: transparent;
    color: var(--ink);
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    text-align: left;
  }
  .tasks-header-left {
    display: inline-flex;
    align-items: center;
    gap: 7px;
  }
  .tasks-list {
    display: flex;
    flex-direction: column;
    gap: 7px;
    padding: 0 11px 11px;
  }
  .tasks-list.collapsed { display: none; }
  .task-item {
    width: 100%;
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 10px 11px;
    border-radius: 11px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--ink);
    cursor: pointer;
    text-align: left;
    transition: border-color 0.15s ease, opacity 0.15s ease;
  }
  .task-item.done {
    border-color: var(--accent-border);
    background: var(--accent-tint);
    opacity: 0.85;
  }
  .task-check {
    width: 19px;
    height: 19px;
    margin-top: 1px;
    border-radius: 6px;
    border: 1.5px solid var(--border);
    background: var(--surface);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    color: #FFFFFF;
  }
  .task-item.done .task-check {
    border-color: var(--accent);
    background: var(--accent);
  }
  .task-body { flex: 1; min-width: 0; }
  .task-title {
    font-size: 13px;
    font-weight: 600;
    line-height: 1.45;
    word-break: break-word;
  }
  .task-item.done .task-title {
    text-decoration: line-through;
    color: var(--ink-2);
  }
  .task-meta {
    margin-top: 3px;
    font-size: 11px;
    color: var(--ink-3);
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-variant-numeric: tabular-nums;
  }
  /* Tab 4: Nighttime Ear-Training Audio Player */
  .audio-hero {
    border-radius: 16px;
    border: 1px solid var(--accent-border);
    background: linear-gradient(180deg, var(--surface) 0%, var(--subtle) 100%);
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .audio-title {
    font-size: 20px;
    font-weight: 700;
    line-height: 1.35;
    color: var(--ink);
    word-break: break-word;
  }
  .audio-speak-text {
    font-size: 13.5px;
    line-height: 1.6;
    color: var(--ink-2);
    word-break: break-word;
  }
  .audio-translation {
    font-size: 13px;
    line-height: 1.55;
    color: var(--accent-ink);
    padding: 9px 11px;
    border-radius: 10px;
    border: 1px solid var(--accent-border);
    background: var(--accent-tint);
    word-break: break-word;
  }
  .audio-controls {
    display: grid;
    grid-template-columns: 1fr 1.6fr 1fr;
    gap: 8px;
    margin-top: 12px;
  }
  .audio-btn-main {
    min-height: 48px;
    border-radius: 13px;
    border: none;
    background: var(--accent);
    color: #FFFFFF;
    font-size: 14px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    cursor: pointer;
  }
  .audio-btn-main:active { transform: scale(0.98); }
  .audio-btn-sub {
    min-height: 48px;
    border-radius: 13px;
    border: 1px solid var(--border);
    background: var(--subtle);
    color: var(--ink);
    font-size: 13px;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    cursor: pointer;
  }
  .audio-btn-sub:active { transform: scale(0.98); }
  .audio-btn-main:disabled, .audio-btn-sub:disabled { opacity: 0.45; cursor: default; }
  .audio-settings-card {
    margin-top: 12px;
    padding: 11px 12px;
    border-radius: 13px;
    border: 1px solid var(--border);
    background: var(--subtle);
    display: flex;
    flex-direction: column;
    gap: 9px;
  }
  .audio-setting-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .audio-setting-label {
    font-size: 12px;
    font-weight: 600;
    color: var(--ink-2);
  }
  .audio-pill-group {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    flex-wrap: wrap;
  }
  .audio-playlist {
    margin-top: 12px;
    max-height: 180px;
    overflow-y: auto;
    border-radius: 12px;
    border: 1px solid var(--border);
    background: var(--subtle);
    padding: 6px;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .audio-track {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 10px;
    border-radius: 9px;
    border: 1px solid transparent;
    background: var(--surface);
    color: var(--ink);
    font-size: 12.5px;
    cursor: pointer;
    text-align: left;
  }
  .audio-track.active {
    border-color: var(--accent-border);
    background: var(--accent-tint);
    color: var(--accent-ink);
    font-weight: 700;
  }
  .audio-track-title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .audio-track-course {
    font-size: 11px;
    color: var(--ink-3);
    flex-shrink: 0;
  }
  .privacy-note {
    margin-top: 16px;
    padding-top: 13px;
    border-top: 1px solid var(--border);
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 11.5px;
    line-height: 1.5;
    color: var(--ink-3);
  }
  .icon { width: 17px; height: 17px; flex-shrink: 0; }
  .icon-sm { width: 15px; height: 15px; flex-shrink: 0; }
</style>
</head>
<body>
  <main class="shell">
    <div class="brand-row">
      <span class="brand-pill"><span class="dot"></span>青禾学律 · 局域网全能伴侣</span>
      <span id="ttlLabel" class="ttl">有效期内</span>
    </div>

    <div class="tab-bar" role="tablist" aria-label="手机伴侣四合一功能切换">
      <button id="tabBtnSnap" type="button" class="tab-btn" role="tab" aria-selected="true" data-tab="snap">
        <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
          <circle cx="12" cy="13" r="4"/>
        </svg>
        <span>拍照传图</span>
      </button>
      <button id="tabBtnFsrs" type="button" class="tab-btn" role="tab" aria-selected="false" data-tab="fsrs">
        <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="2" y="5" width="16" height="14" rx="2"/>
          <path d="M22 9v8a2 2 0 0 1-2 2H8"/>
        </svg>
        <span>FSRS 闪卡</span>
        <span id="fsrsTabBadge" class="tab-badge zero">0</span>
      </button>
      <button id="tabBtnMistakes" type="button" class="tab-btn" role="tab" aria-selected="false" data-tab="mistakes">
        <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M9 11l3 3L22 4"/>
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
        </svg>
        <span>错题快刷</span>
        <span id="mistakesTabBadge" class="tab-badge zero">0</span>
      </button>
      <button id="tabBtnAudio" type="button" class="tab-btn" role="tab" aria-selected="false" data-tab="audio">
        <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 18v-6a9 9 0 0 1 18 0v6"/>
          <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/>
        </svg>
        <span>磨耳朵听背</span>
        <span id="audioTabBadge" class="tab-badge zero">0</span>
      </button>
    </div>

    <!-- Tab 1: Photo Snap (Preserved 100%) -->
    <section id="panelSnap" class="tab-panel" role="tabpanel" aria-labelledby="tabBtnSnap">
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
    </section>

    <!-- Tab 2: Mobile FSRS Flashcards Companion -->
    <section id="panelFsrs" class="tab-panel" role="tabpanel" aria-labelledby="tabBtnFsrs">
      <div class="fsrs-top">
        <div id="fsrsMetrics" class="fsrs-metrics">正在拉取今日到期闪卡...</div>
        <button id="fsrsRefreshBtn" type="button" class="btn-chip">刷新队列</button>
      </div>

      <div class="progress-track" aria-hidden="true">
        <div id="fsrsProgressFill" class="progress-fill"></div>
      </div>

      <div id="fsrsDeckFilters" class="deck-filters"></div>

      <div id="fsrsStageRoot"></div>

      <div id="fsrsActionArea"></div>

      <div class="sync-bar">
        <div id="fsrsSyncInfo" class="sync-info">等待开始刷卡，评分后将自动同步回电脑端。</div>
        <button id="fsrsSyncNowBtn" type="button" class="sync-now-btn" disabled>一键同步回电脑</button>
      </div>

      <div id="fsrsStatusBox" class="status-box" role="status" aria-live="polite">
        <div id="fsrsStatusTitle" class="status-title"></div>
        <div id="fsrsStatusDetail"></div>
      </div>
    </section>

    <!-- Tab 3: Mistake Quick-Review + Today Tasks Bidirectional Sync -->
    <section id="panelMistakes" class="tab-panel" role="tabpanel" aria-labelledby="tabBtnMistakes">
      <div class="fsrs-top">
        <div id="companionMetrics" class="fsrs-metrics">正在拉取错题与今日任务...</div>
        <button id="companionRefreshBtn" type="button" class="btn-chip">刷新队列</button>
      </div>

      <div id="mistakeStageRoot"></div>
      <div id="mistakeActionArea"></div>

      <div class="tasks-card">
        <button id="tasksToggleBtn" type="button" class="tasks-header" aria-expanded="true">
          <span class="tasks-header-left">
            <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <line x1="8" y1="6" x2="21" y2="6"/>
              <line x1="8" y1="12" x2="21" y2="12"/>
              <line x1="8" y1="18" x2="21" y2="18"/>
              <line x1="3" y1="6" x2="3.01" y2="6"/>
              <line x1="3" y1="12" x2="3.01" y2="12"/>
              <line x1="3" y1="18" x2="3.01" y2="18"/>
            </svg>
            <span>今日任务快勾</span>
          </span>
          <span id="tasksProgressBadge" class="card-badge muted">0/0</span>
        </button>
        <div id="tasksListRoot" class="tasks-list"></div>
      </div>

      <div class="sync-bar">
        <div id="companionSyncInfo" class="sync-info">错题复习与任务勾选将自动双向同步回电脑端。</div>
        <button id="companionSyncNowBtn" type="button" class="sync-now-btn" disabled>一键同步回电脑</button>
      </div>

      <div id="companionStatusBox" class="status-box" role="status" aria-live="polite">
        <div id="companionStatusTitle" class="status-title"></div>
        <div id="companionStatusDetail"></div>
      </div>
    </section>

    <!-- Tab 4: Nighttime Ear-Training Audio Player -->
    <section id="panelAudio" class="tab-panel" role="tabpanel" aria-labelledby="tabBtnAudio">
      <div class="fsrs-top">
        <div id="audioMetrics" class="fsrs-metrics">正在加载夜间磨耳朵听背词条...</div>
        <button id="audioRefreshBtn" type="button" class="btn-chip">刷新词条</button>
      </div>

      <div id="audioUnsupportedBox" class="status-box error" role="alert">
        <div class="status-title">当前浏览器暂不支持 Web Speech 语音合成</div>
        <div>您仍可在下方浏览今日听背词条与译文；建议在 iOS Safari、Android Chrome 或 Edge 中开启夜间磨耳朵朗读。</div>
      </div>

      <div id="audioStageRoot"></div>

      <div class="audio-controls">
        <button id="audioPrevBtn" type="button" class="audio-btn-sub" aria-label="上一条">
          <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="19 20 9 12 19 4 19 20"/>
            <line x1="5" y1="19" x2="5" y2="5"/>
          </svg>
          <span>上一条</span>
        </button>
        <button id="audioPlayPauseBtn" type="button" class="audio-btn-main" aria-label="播放或暂停">
          <svg id="audioPlayIcon" class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="5 3 19 12 5 21 5 3"/>
          </svg>
          <span id="audioPlayPauseText">开始听背</span>
        </button>
        <button id="audioNextBtn" type="button" class="audio-btn-sub" aria-label="下一条">
          <span>下一条</span>
          <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="5 4 15 12 5 20 5 4"/>
            <line x1="19" y1="5" x2="19" y2="19"/>
          </svg>
        </button>
      </div>

      <div class="audio-settings-card">
        <div class="audio-setting-row">
          <span class="audio-setting-label">播报语速</span>
          <div id="audioSpeedGroup" class="audio-pill-group">
            <button type="button" class="deck-pill" data-rate="0.85">0.85×</button>
            <button type="button" class="deck-pill active" data-rate="1">1.0×</button>
            <button type="button" class="deck-pill" data-rate="1.25">1.25×</button>
          </div>
        </div>
        <div class="audio-setting-row">
          <span class="audio-setting-label">睡眠定时 <span id="audioSleepBadge" class="ttl"></span></span>
          <div id="audioSleepGroup" class="audio-pill-group">
            <button type="button" class="deck-pill" data-sleep="15">15m</button>
            <button type="button" class="deck-pill" data-sleep="30">30m</button>
            <button type="button" class="deck-pill active" data-sleep="0">关</button>
          </div>
        </div>
        <div class="audio-setting-row">
          <span class="audio-setting-label">播放模式</span>
          <button id="audioLoopToggleBtn" type="button" class="deck-pill active">列表循环：开</button>
        </div>
      </div>

      <div id="audioPlaylistRoot" class="audio-playlist"></div>

      <div id="audioStatusBox" class="status-box" role="status" aria-live="polite">
        <div id="audioStatusTitle" class="status-title"></div>
        <div id="audioStatusDetail"></div>
      </div>
    </section>

    <div class="privacy-note">
      <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
        <polyline points="9 12 11 14 15 10"/>
      </svg>
      <span>纯局域网本地直连 · 拍照、闪卡、错题、任务与听背均不经第三方云端 · 关窗立即销毁临时端口</span>
    </div>
  </main>

<script>
(function () {
  var TOKEN = ${safeTokenJson};
  var EXPIRES_AT = Date.parse(${safeExpiresJson});
  var DEFAULT_TAB = ${safeDefaultTabJson};
  var MAX_DIM = 1600;
  var JPEG_QUALITY = 0.88;
  var QUEUE_STORAGE_KEY = 'qh_lan_fsrs_queue_v1';
  var COMPANION_QUEUE_STORAGE_KEY = 'qh_lan_companion_queue_v1';

  var ttlLabel = document.getElementById('ttlLabel');
  var tabBtnSnap = document.getElementById('tabBtnSnap');
  var tabBtnFsrs = document.getElementById('tabBtnFsrs');
  var tabBtnMistakes = document.getElementById('tabBtnMistakes');
  var tabBtnAudio = document.getElementById('tabBtnAudio');
  var panelSnap = document.getElementById('panelSnap');
  var panelFsrs = document.getElementById('panelFsrs');
  var panelMistakes = document.getElementById('panelMistakes');
  var panelAudio = document.getElementById('panelAudio');
  var fsrsTabBadge = document.getElementById('fsrsTabBadge');
  var mistakesTabBadge = document.getElementById('mistakesTabBadge');
  var audioTabBadge = document.getElementById('audioTabBadge');

  // Tab 1 refs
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
  var previewObjectUrl = null;

  // Tab 2 refs
  var fsrsMetrics = document.getElementById('fsrsMetrics');
  var fsrsRefreshBtn = document.getElementById('fsrsRefreshBtn');
  var fsrsProgressFill = document.getElementById('fsrsProgressFill');
  var fsrsDeckFilters = document.getElementById('fsrsDeckFilters');
  var fsrsStageRoot = document.getElementById('fsrsStageRoot');
  var fsrsActionArea = document.getElementById('fsrsActionArea');
  var fsrsSyncInfo = document.getElementById('fsrsSyncInfo');
  var fsrsSyncNowBtn = document.getElementById('fsrsSyncNowBtn');
  var fsrsStatusBox = document.getElementById('fsrsStatusBox');
  var fsrsStatusTitle = document.getElementById('fsrsStatusTitle');
  var fsrsStatusDetail = document.getElementById('fsrsStatusDetail');

  // Tab 3 refs
  var companionMetrics = document.getElementById('companionMetrics');
  var companionRefreshBtn = document.getElementById('companionRefreshBtn');
  var mistakeStageRoot = document.getElementById('mistakeStageRoot');
  var mistakeActionArea = document.getElementById('mistakeActionArea');
  var tasksToggleBtn = document.getElementById('tasksToggleBtn');
  var tasksProgressBadge = document.getElementById('tasksProgressBadge');
  var tasksListRoot = document.getElementById('tasksListRoot');
  var companionSyncInfo = document.getElementById('companionSyncInfo');
  var companionSyncNowBtn = document.getElementById('companionSyncNowBtn');
  var companionStatusBox = document.getElementById('companionStatusBox');
  var companionStatusTitle = document.getElementById('companionStatusTitle');
  var companionStatusDetail = document.getElementById('companionStatusDetail');

  // Tab 4 refs
  var audioMetrics = document.getElementById('audioMetrics');
  var audioRefreshBtn = document.getElementById('audioRefreshBtn');
  var audioUnsupportedBox = document.getElementById('audioUnsupportedBox');
  var audioStageRoot = document.getElementById('audioStageRoot');
  var audioPrevBtn = document.getElementById('audioPrevBtn');
  var audioPlayPauseBtn = document.getElementById('audioPlayPauseBtn');
  var audioPlayPauseText = document.getElementById('audioPlayPauseText');
  var audioNextBtn = document.getElementById('audioNextBtn');
  var audioSpeedGroup = document.getElementById('audioSpeedGroup');
  var audioSleepGroup = document.getElementById('audioSleepGroup');
  var audioSleepBadge = document.getElementById('audioSleepBadge');
  var audioLoopToggleBtn = document.getElementById('audioLoopToggleBtn');
  var audioPlaylistRoot = document.getElementById('audioPlaylistRoot');
  var audioStatusBox = document.getElementById('audioStatusBox');
  var audioStatusTitle = document.getElementById('audioStatusTitle');
  var audioStatusDetail = document.getElementById('audioStatusDetail');

  var sessionExpired = false;
  var VALID_TABS = { snap: true, fsrs: true, mistakes: true, audio: true };
  var activeTab = VALID_TABS[DEFAULT_TAB] ? DEFAULT_TAB : 'snap';

  function switchTab(nextTab) {
    activeTab = VALID_TABS[nextTab] ? nextTab : 'snap';
    var pairs = [
      ['snap', tabBtnSnap, panelSnap],
      ['fsrs', tabBtnFsrs, panelFsrs],
      ['mistakes', tabBtnMistakes, panelMistakes],
      ['audio', tabBtnAudio, panelAudio]
    ];
    for (var i = 0; i < pairs.length; i += 1) {
      var isCurrent = activeTab === pairs[i][0];
      pairs[i][1].classList.toggle('active', isCurrent);
      pairs[i][1].setAttribute('aria-selected', String(isCurrent));
      pairs[i][2].classList.toggle('active', isCurrent);
    }
    if (activeTab === 'fsrs' && !fsrsLoadedOnce) {
      fetchDueCards(false);
    }
    if ((activeTab === 'mistakes' || activeTab === 'audio') && !companionLoadedOnce) {
      fetchCompanionSnapshot(false);
    }
  }

  tabBtnSnap.addEventListener('click', function () { switchTab('snap'); });
  tabBtnFsrs.addEventListener('click', function () { switchTab('fsrs'); });
  tabBtnMistakes.addEventListener('click', function () { switchTab('mistakes'); });
  tabBtnAudio.addEventListener('click', function () { switchTab('audio'); });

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

  function showFsrsStatus(kind, title, detail) {
    if (!title && !detail) {
      fsrsStatusBox.className = 'status-box';
      return;
    }
    fsrsStatusBox.className = 'status-box visible' + (kind ? ' ' + kind : '');
    fsrsStatusTitle.textContent = title;
    fsrsStatusDetail.textContent = detail;
  }

  function showCompanionStatus(kind, title, detail) {
    if (!title && !detail) {
      companionStatusBox.className = 'status-box';
      return;
    }
    companionStatusBox.className = 'status-box visible' + (kind ? ' ' + kind : '');
    companionStatusTitle.textContent = title;
    companionStatusDetail.textContent = detail;
  }

  function showAudioStatus(kind, title, detail) {
    if (!title && !detail) {
      audioStatusBox.className = 'status-box';
      return;
    }
    audioStatusBox.className = 'status-box visible' + (kind ? ' ' + kind : '');
    audioStatusTitle.textContent = title;
    audioStatusDetail.textContent = detail;
  }

  function updateCountdown() {
    if (Number.isFinite(EXPIRES_AT)) {
      var remSec = Math.max(0, Math.floor((EXPIRES_AT - Date.now()) / 1000));
      var mm = String(Math.floor(remSec / 60)).padStart(2, '0');
      var ss = String(remSec % 60).padStart(2, '0');
      ttlLabel.textContent = remSec > 0 ? '剩余 ' + mm + ':' + ss : '会话已过期';
      if (remSec === 0 && !sessionExpired) {
        sessionExpired = true;
        setBusy(true);
        showStatus('error', '临时传图通道已过期', '请在电脑端青禾学律中重新生成新的扫码二维码。');
        showFsrsStatus('error', '局域网同步会话已过期', '未同步的本地队列已保存在手机浏览器中，重新扫码后可继续同步。');
        showCompanionStatus('error', '局域网同步会话已过期', '错题复习与任务勾选举已暂存至本地浏览器，重新扫码后可一键回传。');
      }
    }
    updateSleepTimerTick();
  }
  updateCountdown();
  setInterval(updateCountdown, 1000);

  // ---------------- Tab 1: Photo Snap ----------------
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

  // ---------------- Tab 2: FSRS Flashcards Companion ----------------
  var fsrsLoadedOnce = false;
  var fsrsCards = [];
  var fsrsInitialCount = 0;
  var fsrsReviewedToday = 0;
  var fsrsDailyGoal = 30;
  var fsrsSelectedDeck = 'all';
  var fsrsFlipped = false;
  var fsrsSessionSyncedCount = 0;
  var fsrsIsSyncing = false;
  var fsrsAutoSyncTimer = null;
  var fsrsPendingQueue = loadPendingQueue();

  var DECK_LABELS = {
    all: '全部',
    english_vocab: '英语一',
    math_formula: '数二公式',
    bio_term: '南大生物',
    custom: '自建卡'
  };

  var STATE_LABELS = {
    new: '新卡',
    learning: '初学',
    review: '到期复习',
    relearning: '重学巩固'
  };

  function loadPendingQueue() {
    try {
      var raw = window.localStorage && window.localStorage.getItem(QUEUE_STORAGE_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (item) {
        return item && typeof item.reviewId === 'string' && typeof item.cardId === 'string' && typeof item.rating === 'string' && typeof item.reviewedAt === 'string';
      }).slice(0, 200);
    } catch (_err) {
      return [];
    }
  }

  function savePendingQueue() {
    try {
      if (window.localStorage) {
        window.localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(fsrsPendingQueue.slice(0, 200)));
      }
    } catch (_err) {
      // Ignore Safari private-mode storage errors
    }
  }

  function makeReviewId() {
    return 'lanrev-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  }

  function stripLatexWrappers(text) {
    return String(text || '').replace(/\\$\\$([\\s\\S]*?)\\$\\$/g, '$1').replace(/\\$([^$]+)\\$/g, '$1').trim();
  }

  function speakText(rawText) {
    var clean = stripLatexWrappers(rawText);
    if (!clean) return;
    if (typeof window.speechSynthesis === 'undefined' || typeof window.SpeechSynthesisUtterance === 'undefined') {
      showFsrsStatus('error', '当前浏览器不支持语音朗读', '可改用 iOS Safari 或 Android Chrome 开启 Web Speech API 发音。');
      return;
    }
    try {
      window.speechSynthesis.cancel();
      var utter = new window.SpeechSynthesisUtterance(clean);
      var asciiLetters = (clean.match(/[A-Za-z]/g) || []).length;
      utter.lang = asciiLetters >= Math.max(3, clean.length * 0.45) ? 'en-US' : 'zh-CN';
      utter.rate = utter.lang === 'en-US' ? 0.94 : 1.0;
      window.speechSynthesis.speak(utter);
    } catch (_err) {
      showFsrsStatus('error', '语音播放暂不可用', '请检查手机静音开关或浏览器语音权限。');
    }
  }

  function getFilteredCards() {
    if (fsrsSelectedDeck === 'all') return fsrsCards;
    return fsrsCards.filter(function (c) { return c.deck === fsrsSelectedDeck; });
  }

  function updateTabBadge() {
    var count = fsrsCards.length;
    fsrsTabBadge.textContent = String(count);
    fsrsTabBadge.classList.toggle('zero', count === 0);
  }

  function updateSyncBarUi() {
    var pending = fsrsPendingQueue.length;
    fsrsSyncNowBtn.disabled = fsrsIsSyncing || pending === 0 || sessionExpired;
    if (fsrsIsSyncing) {
      fsrsSyncNowBtn.textContent = '同步中...';
      fsrsSyncInfo.textContent = '正在将 ' + pending + ' 条 FSRS 复习记录回传至电脑...';
    } else if (pending > 0) {
      fsrsSyncNowBtn.textContent = '一键同步 (' + pending + ')';
      fsrsSyncInfo.textContent = '本地暂存 ' + pending + ' 条待同步 · 本次已成功回传 ' + fsrsSessionSyncedCount + ' 条';
    } else if (fsrsSessionSyncedCount > 0) {
      fsrsSyncNowBtn.textContent = '已全部同步';
      fsrsSyncInfo.textContent = '双向闭合完成 · 本次已同步 ' + fsrsSessionSyncedCount + ' 条至电脑 FSRS 曲线';
    } else {
      fsrsSyncNowBtn.textContent = '一键同步回电脑';
      fsrsSyncInfo.textContent = '等待开始刷卡，评分后将自动同步回电脑端。';
    }
  }

  function renderDeckFilters() {
    fsrsDeckFilters.textContent = '';
    var counts = { all: fsrsCards.length, english_vocab: 0, math_formula: 0, bio_term: 0, custom: 0 };
    for (var i = 0; i < fsrsCards.length; i += 1) {
      var d = fsrsCards[i].deck;
      if (Object.prototype.hasOwnProperty.call(counts, d)) counts[d] += 1;
    }
    var keys = ['all', 'english_vocab', 'math_formula', 'bio_term', 'custom'];
    for (var k = 0; k < keys.length; k += 1) {
      var key = keys[k];
      if (key !== 'all' && counts[key] === 0 && fsrsSelectedDeck !== key) continue;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'deck-pill' + (fsrsSelectedDeck === key ? ' active' : '');
      btn.textContent = DECK_LABELS[key] + ' (' + counts[key] + ')';
      btn.setAttribute('data-deck', key);
      btn.addEventListener('click', (function (targetDeck) {
        return function () {
          fsrsSelectedDeck = targetDeck;
          fsrsFlipped = false;
          renderFsrsView();
        };
      })(key));
      fsrsDeckFilters.appendChild(btn);
    }
  }

  function renderFsrsView() {
    updateTabBadge();
    renderDeckFilters();
    updateSyncBarUi();

    var filtered = getFilteredCards();
    var doneInSession = Math.max(0, fsrsInitialCount - fsrsCards.length);
    var denom = Math.max(1, fsrsInitialCount);
    var pct = fsrsInitialCount === 0 ? 100 : Math.min(100, Math.round((doneInSession / denom) * 100));
    fsrsProgressFill.style.width = pct + '%';

    fsrsMetrics.textContent = '';
    var seg1 = document.createTextNode('剩余 ');
    var strongRem = document.createElement('strong');
    strongRem.textContent = String(filtered.length);
    var seg2 = document.createTextNode(' 张 · 今日已刷 ');
    var strongRev = document.createElement('strong');
    strongRev.textContent = String(fsrsReviewedToday) + '/' + String(fsrsDailyGoal);
    fsrsMetrics.appendChild(seg1);
    fsrsMetrics.appendChild(strongRem);
    fsrsMetrics.appendChild(seg2);
    fsrsMetrics.appendChild(strongRev);

    fsrsStageRoot.textContent = '';
    fsrsActionArea.textContent = '';

    if (filtered.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'empty-card';
      var h2 = document.createElement('h2');
      h2.textContent = fsrsCards.length === 0 ? '今日到期闪卡已全部刷完！' : '当前分卡组已刷完';
      var p = document.createElement('p');
      p.textContent = fsrsCards.length === 0
        ? '本次已在手机端同步 ' + fsrsSessionSyncedCount + ' 条复习记录，电脑端 FSRS 记忆曲线与今日打卡已实时更新。'
        : '其他学科卡组还有 ' + fsrsCards.length + ' 张到期卡，可切换「全部」继续刷卡。';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-secondary';
      btn.textContent = fsrsCards.length === 0 ? '重新从电脑拉取到期卡' : '查看全部剩余到期卡';
      btn.addEventListener('click', function () {
        if (fsrsCards.length === 0) {
          fetchDueCards(true);
        } else {
          fsrsSelectedDeck = 'all';
          fsrsFlipped = false;
          renderFsrsView();
        }
      });
      empty.appendChild(h2);
      empty.appendChild(p);
      empty.appendChild(btn);
      fsrsStageRoot.appendChild(empty);
      return;
    }

    var card = filtered[0];
    var stage = document.createElement('div');
    stage.className = 'flashcard-stage' + (fsrsFlipped ? ' flipped' : '');
    stage.setAttribute('role', 'button');
    stage.setAttribute('tabindex', '0');
    stage.setAttribute('aria-label', fsrsFlipped ? '点击翻回正面' : '点击翻转查看答案');

    var toggleFlip = function () {
      fsrsFlipped = !fsrsFlipped;
      renderFsrsView();
    };
    stage.addEventListener('click', toggleFlip);
    stage.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        toggleFlip();
      }
    });

    var metaRow = document.createElement('div');
    metaRow.className = 'card-meta-row';
    var badges = document.createElement('div');
    badges.className = 'card-badges';
    var deckBadge = document.createElement('span');
    deckBadge.className = 'card-badge';
    deckBadge.textContent = DECK_LABELS[card.deck] || '闪卡';
    var stateBadge = document.createElement('span');
    stateBadge.className = 'card-badge muted';
    stateBadge.textContent = STATE_LABELS[card.state] || '复习';
    badges.appendChild(deckBadge);
    badges.appendChild(stateBadge);

    var speakBtn = document.createElement('button');
    speakBtn.type = 'button';
    speakBtn.className = 'speak-btn';
    speakBtn.textContent = '朗读发音';
    speakBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      speakText(card.front);
    });

    metaRow.appendChild(badges);
    metaRow.appendChild(speakBtn);
    stage.appendChild(metaRow);

    var body = document.createElement('div');
    body.className = 'card-body';

    var frontEl = document.createElement('div');
    frontEl.className = 'card-front-text';
    frontEl.textContent = stripLatexWrappers(card.front);
    body.appendChild(frontEl);

    if (card.phonetic || card.pos) {
      var phonEl = document.createElement('div');
      phonEl.className = 'card-phonetic';
      phonEl.textContent = [card.pos || '', card.phonetic || ''].filter(Boolean).join('  ');
      body.appendChild(phonEl);
    }

    if (fsrsFlipped) {
      var divider = document.createElement('div');
      divider.className = 'card-divider';
      body.appendChild(divider);

      var backEl = document.createElement('div');
      backEl.className = 'card-back-text';
      backEl.textContent = stripLatexWrappers(card.back);
      body.appendChild(backEl);

      if (card.secondaryMeaning) {
        var secEl = document.createElement('div');
        secEl.className = 'card-extra secondary';
        secEl.textContent = '熟词僻义：' + card.secondaryMeaning;
        body.appendChild(secEl);
      }

      if (card.latex) {
        var latexEl = document.createElement('div');
        latexEl.className = 'card-extra formula';
        latexEl.textContent = '公式：' + stripLatexWrappers(card.latex);
        body.appendChild(latexEl);
      }

      if (card.mnemonic) {
        var mnEl = document.createElement('div');
        mnEl.className = 'card-extra';
        mnEl.textContent = '助记：' + card.mnemonic;
        body.appendChild(mnEl);
      }

      if (card.example) {
        var exEl = document.createElement('div');
        exEl.className = 'card-extra';
        var exRow = document.createElement('div');
        exRow.className = 'card-example-row';
        var exText = document.createElement('div');
        exText.textContent = card.example + (card.exampleZh ? '\\n' + card.exampleZh : '');
        exText.style.whiteSpace = 'pre-line';
        exRow.appendChild(exText);
        var exSpeak = document.createElement('button');
        exSpeak.type = 'button';
        exSpeak.className = 'btn-chip';
        exSpeak.textContent = '读例句';
        exSpeak.addEventListener('click', function (ev) {
          ev.stopPropagation();
          speakText(card.example);
        });
        exRow.appendChild(exSpeak);
        exEl.appendChild(exRow);
        body.appendChild(exEl);
      }
    }

    if (Array.isArray(card.tags) && card.tags.length > 0) {
      var tagWrap = document.createElement('div');
      tagWrap.className = 'card-tags';
      for (var t = 0; t < Math.min(4, card.tags.length); t += 1) {
        var tagEl = document.createElement('span');
        tagEl.className = 'card-tag';
        tagEl.textContent = '#' + card.tags[t];
        tagWrap.appendChild(tagEl);
      }
      body.appendChild(tagWrap);
    }

    stage.appendChild(body);

    var hint = document.createElement('div');
    hint.className = 'flip-hint';
    hint.textContent = fsrsFlipped ? '已展开背面 · 请在下方按真实回忆程度评分' : '轻点卡片翻转查看释义与例句';
    stage.appendChild(hint);

    fsrsStageRoot.appendChild(stage);

    if (!fsrsFlipped) {
      var revealBtn = document.createElement('button');
      revealBtn.type = 'button';
      revealBtn.className = 'btn-primary';
      revealBtn.style.marginTop = '12px';
      revealBtn.textContent = '翻转查看答案';
      revealBtn.addEventListener('click', toggleFlip);
      fsrsActionArea.appendChild(revealBtn);
    } else {
      var grid = document.createElement('div');
      grid.className = 'rating-grid';
      var defs = [
        { key: 'again', label: '重来', fallbackSub: '12 小时', cls: 'rate-again' },
        { key: 'hard', label: '困难', fallbackSub: '1 天', cls: 'rate-hard' },
        { key: 'good', label: '记得', fallbackSub: '3 天', cls: 'rate-good' },
        { key: 'easy', label: '简单', fallbackSub: '6 天', cls: 'rate-easy' }
      ];
      for (var r = 0; r < defs.length; r += 1) {
        var def = defs[r];
        var rBtn = document.createElement('button');
        rBtn.type = 'button';
        rBtn.className = 'rate-btn ' + def.cls;
        var lSpan = document.createElement('span');
        lSpan.className = 'rate-label';
        lSpan.textContent = def.label;
        var sSpan = document.createElement('span');
        sSpan.className = 'rate-sub';
        sSpan.textContent = (card.intervals && card.intervals[def.key]) ? card.intervals[def.key] : def.fallbackSub;
        rBtn.appendChild(lSpan);
        rBtn.appendChild(sSpan);
        rBtn.addEventListener('click', (function (targetCard, ratingKey) {
          return function () { handleRateCard(targetCard, ratingKey); };
        })(card, def.key));
        grid.appendChild(rBtn);
      }
      fsrsActionArea.appendChild(grid);
    }
  }

  function handleRateCard(card, ratingKey) {
    if (!card) return;
    var review = {
      reviewId: makeReviewId(),
      cardId: card.id,
      rating: ratingKey,
      reviewedAt: new Date().toISOString()
    };
    fsrsPendingQueue.push(review);
    savePendingQueue();

    fsrsCards = fsrsCards.filter(function (c) { return c.id !== card.id; });
    fsrsReviewedToday += 1;
    fsrsFlipped = false;
    showFsrsStatus('', '', '');
    renderFsrsView();
    scheduleAutoSync();
  }

  function scheduleAutoSync() {
    if (fsrsAutoSyncTimer) clearTimeout(fsrsAutoSyncTimer);
    fsrsAutoSyncTimer = setTimeout(function () {
      fsrsAutoSyncTimer = null;
      syncPendingReviews(false);
    }, 150);
  }

  function syncPendingReviews(isManual) {
    if (fsrsIsSyncing || sessionExpired || fsrsPendingQueue.length === 0) {
      updateSyncBarUi();
      return;
    }
    var batch = fsrsPendingQueue.slice(0, 200);
    var batchIds = {};
    for (var i = 0; i < batch.length; i += 1) {
      batchIds[batch[i].reviewId] = true;
    }

    fsrsIsSyncing = true;
    updateSyncBarUi();
    var startedAt = Date.now();

    fetch('/api/fsrs/sync?token=' + encodeURIComponent(TOKEN), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'X-Lan-Token': TOKEN
      },
      body: JSON.stringify({ reviews: batch })
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok || !data.ok) {
          throw new Error(data.error || ('同步失败（HTTP ' + res.status + '）'));
        }
        fsrsPendingQueue = fsrsPendingQueue.filter(function (item) { return !batchIds[item.reviewId]; });
        savePendingQueue();
        fsrsSessionSyncedCount += Number(data.accepted || 0);
        if (typeof data.reviewedToday === 'number') {
          fsrsReviewedToday = Math.max(fsrsReviewedToday, data.reviewedToday);
        }
        var elapsed = Math.max(1, Date.now() - startedAt);
        if (isManual) {
          showFsrsStatus(
            'success',
            '已同步 ' + (data.accepted || 0) + ' 条复习记录至电脑',
            '耗时 ' + elapsed + ' ms · 电脑端剩余到期 ' + (typeof data.remainingDue === 'number' ? data.remainingDue : fsrsCards.length) + ' 张。'
          );
        }
      });
    }).catch(function (err) {
      var msg = (err && err.message) ? err.message : 'Wi-Fi 连接波动，记录已安全暂存在手机本地，稍后点「一键同步」重试。';
      showFsrsStatus('error', '同步暂未完成（已本地暂存）', msg);
    }).finally(function () {
      fsrsIsSyncing = false;
      renderFsrsView();
      if (fsrsPendingQueue.length > 0 && !sessionExpired && isManual) {
        syncPendingReviews(false);
      }
    });
  }

  function fetchDueCards(showToastOnDone) {
    if (sessionExpired) return;
    fsrsRefreshBtn.disabled = true;
    fetch('/api/fsrs/due?token=' + encodeURIComponent(TOKEN), {
      method: 'GET',
      headers: { 'X-Lan-Token': TOKEN }
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok || !data.ok) {
          throw new Error(data.error || ('拉取失败（HTTP ' + res.status + '）'));
        }
        fsrsLoadedOnce = true;
        var pendingCardIds = {};
        for (var p = 0; p < fsrsPendingQueue.length; p += 1) {
          pendingCardIds[fsrsPendingQueue[p].cardId] = true;
        }
        var incoming = Array.isArray(data.cards) ? data.cards : [];
        fsrsCards = incoming.filter(function (c) { return !pendingCardIds[c.id]; });
        fsrsInitialCount = Math.max(fsrsCards.length, fsrsInitialCount || fsrsCards.length);
        if (typeof data.reviewedToday === 'number') fsrsReviewedToday = data.reviewedToday;
        if (typeof data.dailyGoal === 'number' && data.dailyGoal > 0) fsrsDailyGoal = data.dailyGoal;
        fsrsFlipped = false;
        if (showToastOnDone) {
          showFsrsStatus('success', '已刷新今日到期闪卡队列', '电脑端当前待复习 ' + fsrsCards.length + ' 张，可直接开始翻卡。');
        }
        renderFsrsView();
        if (fsrsPendingQueue.length > 0) {
          syncPendingReviews(false);
        }
      });
    }).catch(function (err) {
      var msg = (err && err.message) ? err.message : '无法连接电脑端青禾学律，请确认仍在同一局域网 Wi-Fi。';
      fsrsMetrics.textContent = '拉取今日到期卡失败';
      showFsrsStatus('error', '未能获取今日到期闪卡', msg);
      renderFsrsView();
    }).finally(function () {
      fsrsRefreshBtn.disabled = false;
    });
  }

  fsrsRefreshBtn.addEventListener('click', function () { fetchDueCards(true); });
  fsrsSyncNowBtn.addEventListener('click', function () { syncPendingReviews(true); });

  // ---------------- Tab 3 & Tab 4: Companion Mistakes, Tasks & Audio ----------------
  var companionLoadedOnce = false;
  var companionMistakes = [];
  var companionTasks = [];
  var companionAudioItems = [];
  var companionStats = { dueMistakes: 0, todayTasksDone: 0, todayTasksTotal: 0, audioReadyCount: 0, streakDays: 0 };
  var mistakeAnswerRevealed = false;
  var tasksCollapsed = false;
  var companionIsSyncing = false;
  var companionAutoSyncTimer = null;
  var companionSessionSyncedCount = 0;
  var companionQueue = loadCompanionQueue();

  var TASK_CAT_LABELS = {
    new_learn: '新学',
    review: '复习',
    practice: '刷题',
    mistake: '错题'
  };

  function loadCompanionQueue() {
    try {
      var raw = window.localStorage && window.localStorage.getItem(COMPANION_QUEUE_STORAGE_KEY);
      if (!raw) return { mistakeReviews: [], taskUpdates: [] };
      var parsed = JSON.parse(raw);
      return {
        mistakeReviews: Array.isArray(parsed && parsed.mistakeReviews) ? parsed.mistakeReviews.slice(0, 150) : [],
        taskUpdates: Array.isArray(parsed && parsed.taskUpdates) ? parsed.taskUpdates.slice(0, 150) : []
      };
    } catch (_err) {
      return { mistakeReviews: [], taskUpdates: [] };
    }
  }

  function saveCompanionQueue() {
    try {
      if (window.localStorage) {
        window.localStorage.setItem(COMPANION_QUEUE_STORAGE_KEY, JSON.stringify({
          mistakeReviews: companionQueue.mistakeReviews.slice(0, 150),
          taskUpdates: companionQueue.taskUpdates.slice(0, 150)
        }));
      }
    } catch (_err) {
      // Ignore private-mode storage restrictions
    }
  }

  function makeMutationId(prefix) {
    return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  }

  function getCompanionPendingTotal() {
    return companionQueue.mistakeReviews.length + companionQueue.taskUpdates.length;
  }

  function updateCompanionBadges() {
    var mCount = companionMistakes.length;
    mistakesTabBadge.textContent = String(mCount);
    mistakesTabBadge.classList.toggle('zero', mCount === 0);

    var aCount = companionAudioItems.length;
    audioTabBadge.textContent = String(aCount);
    audioTabBadge.classList.toggle('zero', aCount === 0);
  }

  function updateCompanionSyncBar() {
    var pending = getCompanionPendingTotal();
    companionSyncNowBtn.disabled = companionIsSyncing || pending === 0 || sessionExpired;
    if (companionIsSyncing) {
      companionSyncNowBtn.textContent = '同步中...';
      companionSyncInfo.textContent = '正在回传 ' + pending + ' 条错题/任务更新至电脑...';
    } else if (pending > 0) {
      companionSyncNowBtn.textContent = '一键同步回电脑 (' + pending + ')';
      companionSyncInfo.textContent = '离线队列暂存 ' + pending + ' 条 · 本次已双向同步 ' + companionSessionSyncedCount + ' 条';
    } else if (companionSessionSyncedCount > 0) {
      companionSyncNowBtn.textContent = '已全部同步';
      companionSyncInfo.textContent = '双向同步完成 · 本次已回写 ' + companionSessionSyncedCount + ' 条错题与任务记录';
    } else {
      companionSyncNowBtn.textContent = '一键同步回电脑';
      companionSyncInfo.textContent = '错题复习与任务勾选将自动双向同步回电脑端。';
    }
  }

  function renderMistakeView() {
    updateCompanionBadges();
    updateCompanionSyncBar();

    var doneTasks = 0;
    for (var ti = 0; ti < companionTasks.length; ti += 1) {
      if (companionTasks[ti].status === 'completed') doneTasks += 1;
    }
    var totalTasks = Math.max(companionTasks.length, companionStats.todayTasksTotal || 0);
    tasksProgressBadge.textContent = doneTasks + '/' + totalTasks;

    companionMetrics.textContent = '';
    var mSeg1 = document.createTextNode('待刷错题 ');
    var mStrong1 = document.createElement('strong');
    mStrong1.textContent = String(companionMistakes.length);
    var mSeg2 = document.createTextNode(' 道 · 今日任务 ');
    var mStrong2 = document.createElement('strong');
    mStrong2.textContent = doneTasks + '/' + totalTasks;
    companionMetrics.appendChild(mSeg1);
    companionMetrics.appendChild(mStrong1);
    companionMetrics.appendChild(mSeg2);
    companionMetrics.appendChild(mStrong2);

    mistakeStageRoot.textContent = '';
    mistakeActionArea.textContent = '';

    if (companionMistakes.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'empty-card';
      var h2 = document.createElement('h2');
      h2.textContent = '当前待刷错题已全部清零';
      var p = document.createElement('p');
      p.textContent = '本次已在手机端同步 ' + companionSessionSyncedCount + ' 条记录，可在下方勾选今日任务或切至「磨耳朵听背」。';
      var rBtn = document.createElement('button');
      rBtn.type = 'button';
      rBtn.className = 'btn-secondary';
      rBtn.textContent = '从电脑重新拉取错题';
      rBtn.addEventListener('click', function () { fetchCompanionSnapshot(true); });
      empty.appendChild(h2);
      empty.appendChild(p);
      empty.appendChild(rBtn);
      mistakeStageRoot.appendChild(empty);
    } else {
      var item = companionMistakes[0];
      var stage = document.createElement('div');
      stage.className = 'mistake-stage';

      var metaRow = document.createElement('div');
      metaRow.className = 'card-meta-row';
      var badges = document.createElement('div');
      badges.className = 'card-badges';
      var cBadge = document.createElement('span');
      cBadge.className = 'card-badge';
      cBadge.textContent = item.courseName || '错题';
      var tBadge = document.createElement('span');
      tBadge.className = 'card-badge muted';
      tBadge.textContent = item.errorTag || '易错点';
      var wBadge = document.createElement('span');
      wBadge.className = 'card-badge muted';
      wBadge.textContent = '错 ' + (item.wrongCount || 1) + ' 次';
      badges.appendChild(cBadge);
      badges.appendChild(tBadge);
      badges.appendChild(wBadge);

      var nodeSpan = document.createElement('span');
      nodeSpan.className = 'ttl';
      nodeSpan.textContent = item.nodeTitle || '';
      metaRow.appendChild(badges);
      metaRow.appendChild(nodeSpan);
      stage.appendChild(metaRow);

      var promptEl = document.createElement('div');
      promptEl.className = 'mistake-prompt';
      promptEl.textContent = item.prompt || '';
      stage.appendChild(promptEl);

      if (mistakeAnswerRevealed) {
        var ansBox = document.createElement('div');
        ansBox.className = 'mistake-answer-box';
        var ansLbl = document.createElement('div');
        ansLbl.className = 'mistake-answer-label';
        ansLbl.textContent = '参考答案与错因解析';
        var ansText = document.createElement('div');
        ansText.className = 'mistake-answer-text';
        ansText.textContent = item.correctAnswer || '参见解析';
        var expText = document.createElement('div');
        expText.className = 'mistake-explain';
        expText.textContent = item.explanation || '';
        ansBox.appendChild(ansLbl);
        ansBox.appendChild(ansText);
        if (item.explanation) ansBox.appendChild(expText);
        stage.appendChild(ansBox);
      }

      mistakeStageRoot.appendChild(stage);

      if (!mistakeAnswerRevealed) {
        var revealBtn = document.createElement('button');
        revealBtn.type = 'button';
        revealBtn.className = 'btn-primary';
        revealBtn.style.marginTop = '12px';
        revealBtn.textContent = '点击查看答案与解析';
        revealBtn.addEventListener('click', function () {
          mistakeAnswerRevealed = true;
          renderMistakeView();
        });
        mistakeActionArea.appendChild(revealBtn);
      } else {
        var grid = document.createElement('div');
        grid.className = 'rating-grid';
        var intervalDefs = [
          { days: 1, label: '1天重练', sub: '未掌握', cls: 'rate-again', resolve: false },
          { days: 3, label: '3天巩固', sub: '有卡顿', cls: 'rate-hard', resolve: false },
          { days: 7, label: '7天掌握', sub: '较熟练', cls: 'rate-good', resolve: false },
          { days: 21, label: '21天已斩', sub: '彻底攻克', cls: 'rate-easy', resolve: true }
        ];
        for (var d = 0; d < intervalDefs.length; d += 1) {
          var def = intervalDefs[d];
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'rate-btn ' + def.cls;
          var lSpan = document.createElement('span');
          lSpan.className = 'rate-label';
          lSpan.textContent = def.label;
          var sSpan = document.createElement('span');
          sSpan.className = 'rate-sub';
          sSpan.textContent = def.sub;
          b.appendChild(lSpan);
          b.appendChild(sSpan);
          b.addEventListener('click', (function (targetItem, ivDays, markRes) {
            return function () { handleMistakeInterval(targetItem, ivDays, markRes); };
          })(item, def.days, def.resolve));
          grid.appendChild(b);
        }
        mistakeActionArea.appendChild(grid);
      }
    }

    renderTasksList();
  }

  function renderTasksList() {
    tasksListRoot.classList.toggle('collapsed', tasksCollapsed);
    tasksToggleBtn.setAttribute('aria-expanded', String(!tasksCollapsed));
    tasksListRoot.textContent = '';

    if (companionTasks.length === 0) {
      var emptyRow = document.createElement('div');
      emptyRow.className = 'flip-hint';
      emptyRow.style.padding = '8px 4px';
      emptyRow.textContent = '今日暂无待勾选计划任务，可在电脑端排期后刷新。';
      tasksListRoot.appendChild(emptyRow);
      return;
    }

    for (var i = 0; i < companionTasks.length; i += 1) {
      var task = companionTasks[i];
      var isDone = task.status === 'completed';
      var rowBtn = document.createElement('button');
      rowBtn.type = 'button';
      rowBtn.className = 'task-item' + (isDone ? ' done' : '');

      var checkBox = document.createElement('span');
      checkBox.className = 'task-check';
      if (isDone) {
        var svgNS = 'http://www.w3.org/2000/svg';
        var svgEl = document.createElementNS(svgNS, 'svg');
        svgEl.setAttribute('viewBox', '0 0 24 24');
        svgEl.setAttribute('width', '13');
        svgEl.setAttribute('height', '13');
        svgEl.setAttribute('fill', 'none');
        svgEl.setAttribute('stroke', 'currentColor');
        svgEl.setAttribute('stroke-width', '3');
        svgEl.setAttribute('stroke-linecap', 'round');
        svgEl.setAttribute('stroke-linejoin', 'round');
        svgEl.setAttribute('aria-hidden', 'true');
        var poly = document.createElementNS(svgNS, 'polyline');
        poly.setAttribute('points', '20 6 9 17 4 12');
        svgEl.appendChild(poly);
        checkBox.appendChild(svgEl);
      }

      var body = document.createElement('div');
      body.className = 'task-body';
      var titleEl = document.createElement('div');
      titleEl.className = 'task-title';
      titleEl.textContent = task.title || '';
      var metaEl = document.createElement('div');
      metaEl.className = 'task-meta';
      var catLabel = TASK_CAT_LABELS[task.category] || '学习';
      metaEl.textContent = (task.courseName || '计划') + ' · ' + catLabel + ' · ' + (task.estimatedMinutes || 25) + ' 分钟';

      body.appendChild(titleEl);
      body.appendChild(metaEl);
      rowBtn.appendChild(checkBox);
      rowBtn.appendChild(body);
      rowBtn.addEventListener('click', (function (targetTask) {
        return function () { handleToggleTask(targetTask); };
      })(task));
      tasksListRoot.appendChild(rowBtn);
    }
  }

  function handleMistakeInterval(item, intervalDays, markResolved) {
    if (!item) return;
    companionQueue.mistakeReviews.push({
      mutationId: makeMutationId('mrev'),
      mistakeId: item.id,
      intervalDays: intervalDays,
      markResolved: Boolean(markResolved),
      reviewedAt: new Date().toISOString()
    });
    saveCompanionQueue();

    companionMistakes = companionMistakes.filter(function (m) { return m.id !== item.id; });
    companionStats.dueMistakes = Math.max(0, (companionStats.dueMistakes || 1) - 1);
    mistakeAnswerRevealed = false;
    showCompanionStatus('', '', '');
    renderMistakeView();
    scheduleCompanionAutoSync();
  }

  function handleToggleTask(task) {
    if (!task) return;
    var nextCompleted = task.status !== 'completed';
    task.status = nextCompleted ? 'completed' : 'pending';
    companionQueue.taskUpdates.push({
      mutationId: makeMutationId('tupd'),
      taskId: task.id,
      completed: nextCompleted,
      updatedAt: new Date().toISOString()
    });
    saveCompanionQueue();
    showCompanionStatus('', '', '');
    renderMistakeView();
    scheduleCompanionAutoSync();
  }

  function scheduleCompanionAutoSync() {
    if (companionAutoSyncTimer) clearTimeout(companionAutoSyncTimer);
    companionAutoSyncTimer = setTimeout(function () {
      companionAutoSyncTimer = null;
      syncCompanionQueue(false);
    }, 180);
  }

  function syncCompanionQueue(isManual) {
    var pendingTotal = getCompanionPendingTotal();
    if (companionIsSyncing || sessionExpired || pendingTotal === 0) {
      updateCompanionSyncBar();
      return;
    }

    var mBatch = companionQueue.mistakeReviews.slice(0, 100);
    var tBatch = companionQueue.taskUpdates.slice(0, 100);
    var mIds = {};
    var tIds = {};
    for (var i = 0; i < mBatch.length; i += 1) mIds[mBatch[i].mutationId] = true;
    for (var j = 0; j < tBatch.length; j += 1) tIds[tBatch[j].mutationId] = true;

    companionIsSyncing = true;
    updateCompanionSyncBar();
    var startedAt = Date.now();

    fetch('/api/companion/sync?token=' + encodeURIComponent(TOKEN), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'X-Lan-Token': TOKEN
      },
      body: JSON.stringify({
        mistakeReviews: mBatch,
        taskUpdates: tBatch
      })
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok || !data.ok) {
          throw new Error(data.error || ('伴侣同步失败（HTTP ' + res.status + '）'));
        }
        companionQueue.mistakeReviews = companionQueue.mistakeReviews.filter(function (x) { return !mIds[x.mutationId]; });
        companionQueue.taskUpdates = companionQueue.taskUpdates.filter(function (x) { return !tIds[x.mutationId]; });
        saveCompanionQueue();

        var acceptedM = Number(data.acceptedMistakes || 0);
        var acceptedT = Number(data.acceptedTasks || 0);
        companionSessionSyncedCount += acceptedM + acceptedT;
        if (data.stats && typeof data.stats === 'object') {
          companionStats = data.stats;
        }
        var elapsed = Math.max(1, Date.now() - startedAt);
        if (isManual) {
          showCompanionStatus(
            'success',
            '已同步 ' + (acceptedM + acceptedT) + ' 条变更回电脑端',
            '错题 ' + acceptedM + ' 条 · 任务 ' + acceptedT + ' 条 · 耗时 ' + elapsed + ' ms。'
          );
        }
      });
    }).catch(function (err) {
      var msg = (err && err.message) ? err.message : 'Wi-Fi 波动，变更已安全暂存于手机本地，稍后点「一键同步回电脑」。';
      showCompanionStatus('error', '同步暂未完成（已本地暂存）', msg);
    }).finally(function () {
      companionIsSyncing = false;
      renderMistakeView();
      if (getCompanionPendingTotal() > 0 && !sessionExpired && isManual) {
        syncCompanionQueue(false);
      }
    });
  }

  // ---------------- Tab 4: Nighttime Ear-Training Audio Player ----------------
  var hasSpeechSupport =
    typeof window.speechSynthesis !== 'undefined' &&
    typeof window.SpeechSynthesisUtterance !== 'undefined';
  var audioIndex = 0;
  var audioPlaying = false;
  var audioRate = 1.0;
  var audioLoop = true;
  var audioPlayToken = 0;
  var audioGapTimer = null;
  var audioSleepMinutes = 0;
  var audioSleepEndsAt = 0;

  if (!hasSpeechSupport && audioUnsupportedBox) {
    audioUnsupportedBox.classList.add('visible');
  }

  function stopAudioSpeech(keepPlayingFlag) {
    audioPlayToken += 1;
    if (audioGapTimer) {
      clearTimeout(audioGapTimer);
      audioGapTimer = null;
    }
    if (!keepPlayingFlag) {
      audioPlaying = false;
    }
    if (hasSpeechSupport) {
      try {
        window.speechSynthesis.cancel();
      } catch (_err) {
        // Ignore cancel errors
      }
    }
  }

  function updateSleepTimerTick() {
    if (!audioSleepBadge) return;
    if (!audioSleepEndsAt) {
      audioSleepBadge.textContent = '';
      return;
    }
    var remSec = Math.max(0, Math.floor((audioSleepEndsAt - Date.now()) / 1000));
    if (remSec <= 0) {
      audioSleepEndsAt = 0;
      audioSleepMinutes = 0;
      syncSleepPillActive();
      if (audioPlaying) {
        stopAudioSpeech(false);
        renderAudioView();
        showAudioStatus('success', '睡眠定时已到 · 自动暂停听背', '祝晚安好眠，明日继续高效率复盘。');
      } else {
        audioSleepBadge.textContent = '';
      }
      return;
    }
    var mm = String(Math.floor(remSec / 60)).padStart(2, '0');
    var ss = String(remSec % 60).padStart(2, '0');
    audioSleepBadge.textContent = '（剩余 ' + mm + ':' + ss + '）';
  }

  function syncSleepPillActive() {
    var btns = audioSleepGroup.querySelectorAll('button[data-sleep]');
    for (var i = 0; i < btns.length; i += 1) {
      var val = Number(btns[i].getAttribute('data-sleep'));
      btns[i].classList.toggle('active', val === audioSleepMinutes);
    }
  }

  function syncSpeedPillActive() {
    var btns = audioSpeedGroup.querySelectorAll('button[data-rate]');
    for (var i = 0; i < btns.length; i += 1) {
      var val = Number(btns[i].getAttribute('data-rate'));
      btns[i].classList.toggle('active', Math.abs(val - audioRate) < 0.01);
    }
  }

  function speakCurrentAudioItem() {
    if (!hasSpeechSupport || companionAudioItems.length === 0) {
      audioPlaying = false;
      renderAudioView();
      return;
    }
    if (audioIndex < 0 || audioIndex >= companionAudioItems.length) {
      audioIndex = 0;
    }
    stopAudioSpeech(true);
    audioPlaying = true;
    var myToken = audioPlayToken;
    var item = companionAudioItems[audioIndex];
    renderAudioView();

    try {
      var utter = new window.SpeechSynthesisUtterance(item.speakText || item.title);
      var asciiLetters = ((item.speakText || '').match(/[A-Za-z]/g) || []).length;
      utter.lang =
        item.deck === 'english_vocab' || asciiLetters >= Math.max(4, (item.speakText || '').length * 0.45)
          ? 'en-US'
          : 'zh-CN';
      utter.rate = audioRate;
      utter.onend = function () {
        if (myToken !== audioPlayToken || !audioPlaying) return;
        audioGapTimer = setTimeout(function () {
          audioGapTimer = null;
          if (myToken !== audioPlayToken || !audioPlaying) return;
          if (audioIndex + 1 < companionAudioItems.length) {
            audioIndex += 1;
            speakCurrentAudioItem();
          } else if (audioLoop && companionAudioItems.length > 0) {
            audioIndex = 0;
            speakCurrentAudioItem();
          } else {
            audioPlaying = false;
            renderAudioView();
            showAudioStatus('success', '本轮磨耳朵听背已播完', '可点击开始听背再听一轮。');
          }
        }, 900);
      };
      utter.onerror = function () {
        if (myToken !== audioPlayToken) return;
        audioPlaying = false;
        renderAudioView();
        showAudioStatus('error', '语音播报受限', '请确认手机未静音，并点击「开始听背」重新触发播放。');
      };
      window.speechSynthesis.speak(utter);
    } catch (_err) {
      audioPlaying = false;
      renderAudioView();
      showAudioStatus('error', '语音播报启动失败', '当前浏览器暂不允许后台连续合成，请手动点击播放。');
    }
  }

  function renderAudioView() {
    updateCompanionBadges();
    var total = companionAudioItems.length;
    if (audioIndex >= total) audioIndex = 0;

    audioMetrics.textContent = '';
    var seg1 = document.createTextNode('夜间听背词条 ');
    var st = document.createElement('strong');
    st.textContent = total > 0 ? (audioIndex + 1) + ' / ' + total : '0';
    var seg2 = document.createTextNode(audioPlaying ? ' · 正在循环播报' : ' · 已暂停');
    audioMetrics.appendChild(seg1);
    audioMetrics.appendChild(st);
    audioMetrics.appendChild(seg2);

    var controlsDisabled = total === 0 || !hasSpeechSupport;
    audioPrevBtn.disabled = total <= 1;
    audioNextBtn.disabled = total <= 1;
    audioPlayPauseBtn.disabled = controlsDisabled;
    audioPlayPauseText.textContent = audioPlaying ? '暂停听背' : '开始听背';
    audioLoopToggleBtn.textContent = audioLoop ? '列表循环：开' : '列表循环：关';
    audioLoopToggleBtn.classList.toggle('active', audioLoop);

    audioStageRoot.textContent = '';
    audioPlaylistRoot.textContent = '';

    if (total === 0) {
      var empty = document.createElement('div');
      empty.className = 'empty-card';
      var h2 = document.createElement('h2');
      h2.textContent = '暂无到期听背词条';
      var p = document.createElement('p');
      p.textContent = '电脑端同步英语、南大生物或政治到期闪卡后，即可开启夜间闭眼磨耳朵。';
      empty.appendChild(h2);
      empty.appendChild(p);
      audioStageRoot.appendChild(empty);
      return;
    }

    var current = companionAudioItems[audioIndex];
    var hero = document.createElement('div');
    hero.className = 'audio-hero';

    var metaRow = document.createElement('div');
    metaRow.className = 'card-meta-row';
    var badges = document.createElement('div');
    badges.className = 'card-badges';
    var cBadge = document.createElement('span');
    cBadge.className = 'card-badge';
    cBadge.textContent = current.courseName || '夜间听背';
    var dBadge = document.createElement('span');
    dBadge.className = 'card-badge muted';
    dBadge.textContent = DECK_LABELS[current.deck] || '词条';
    badges.appendChild(cBadge);
    badges.appendChild(dBadge);
    metaRow.appendChild(badges);
    hero.appendChild(metaRow);

    var titleEl = document.createElement('div');
    titleEl.className = 'audio-title';
    titleEl.textContent = current.title || '';
    hero.appendChild(titleEl);

    if (current.speakText && current.speakText !== current.title) {
      var spEl = document.createElement('div');
      spEl.className = 'audio-speak-text';
      spEl.textContent = current.speakText;
      hero.appendChild(spEl);
    }

    if (current.translation) {
      var trEl = document.createElement('div');
      trEl.className = 'audio-translation';
      trEl.textContent = current.translation;
      hero.appendChild(trEl);
    }

    if (Array.isArray(current.tags) && current.tags.length > 0) {
      var tWrap = document.createElement('div');
      tWrap.className = 'card-tags';
      for (var k = 0; k < Math.min(4, current.tags.length); k += 1) {
        var tg = document.createElement('span');
        tg.className = 'card-tag';
        tg.textContent = '#' + current.tags[k];
        tWrap.appendChild(tg);
      }
      hero.appendChild(tWrap);
    }

    audioStageRoot.appendChild(hero);

    for (var idx = 0; idx < total; idx += 1) {
      var track = companionAudioItems[idx];
      var trBtn = document.createElement('button');
      trBtn.type = 'button';
      trBtn.className = 'audio-track' + (idx === audioIndex ? ' active' : '');
      var trTitle = document.createElement('span');
      trTitle.className = 'audio-track-title';
      trTitle.textContent = (idx + 1) + '. ' + (track.title || '');
      var trCourse = document.createElement('span');
      trCourse.className = 'audio-track-course';
      trCourse.textContent = track.courseName || '';
      trBtn.appendChild(trTitle);
      trBtn.appendChild(trCourse);
      trBtn.addEventListener('click', (function (targetIdx) {
        return function () {
          audioIndex = targetIdx;
          if (hasSpeechSupport) {
            speakCurrentAudioItem();
          } else {
            renderAudioView();
          }
        };
      })(idx));
      audioPlaylistRoot.appendChild(trBtn);
    }
  }

  function fetchCompanionSnapshot(showToast) {
    if (sessionExpired) return;
    companionRefreshBtn.disabled = true;
    audioRefreshBtn.disabled = true;
    fetch('/api/companion/snapshot?token=' + encodeURIComponent(TOKEN), {
      method: 'GET',
      headers: { 'X-Lan-Token': TOKEN }
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok || !data.ok) {
          throw new Error(data.error || ('拉取伴侣数据失败（HTTP ' + res.status + '）'));
        }
        companionLoadedOnce = true;

        var pendingMistakeIds = {};
        for (var i = 0; i < companionQueue.mistakeReviews.length; i += 1) {
          pendingMistakeIds[companionQueue.mistakeReviews[i].mistakeId] = true;
        }
        var pendingTaskStates = {};
        for (var j = 0; j < companionQueue.taskUpdates.length; j += 1) {
          var tu = companionQueue.taskUpdates[j];
          pendingTaskStates[tu.taskId] = tu.completed ? 'completed' : 'pending';
        }

        var rawMistakes = Array.isArray(data.mistakes) ? data.mistakes : [];
        companionMistakes = rawMistakes.filter(function (m) { return !pendingMistakeIds[m.id]; });

        var rawTasks = Array.isArray(data.tasks) ? data.tasks : [];
        companionTasks = rawTasks.map(function (t) {
          var copy = Object.assign({}, t);
          if (Object.prototype.hasOwnProperty.call(pendingTaskStates, copy.id)) {
            copy.status = pendingTaskStates[copy.id];
          }
          return copy;
        });

        companionAudioItems = Array.isArray(data.audioItems) ? data.audioItems : [];
        if (data.stats && typeof data.stats === 'object') {
          companionStats = data.stats;
        }
        mistakeAnswerRevealed = false;
        if (showToast) {
          showCompanionStatus('success', '已刷新错题、今日任务与听背词条', '待刷错题 ' + companionMistakes.length + ' 道 · 今日任务 ' + companionTasks.length + ' 项 · 听背 ' + companionAudioItems.length + ' 条。');
        }
        renderMistakeView();
        renderAudioView();
        if (getCompanionPendingTotal() > 0) {
          syncCompanionQueue(false);
        }
      });
    }).catch(function (err) {
      var msg = (err && err.message) ? err.message : '无法连接电脑端青禾学律，请确认仍在同一局域网 Wi-Fi。';
      companionMetrics.textContent = '拉取错题与任务失败';
      showCompanionStatus('error', '未能获取伴侣快照', msg);
      renderMistakeView();
      renderAudioView();
    }).finally(function () {
      companionRefreshBtn.disabled = false;
      audioRefreshBtn.disabled = false;
    });
  }

  tasksToggleBtn.addEventListener('click', function () {
    tasksCollapsed = !tasksCollapsed;
    renderTasksList();
  });
  companionRefreshBtn.addEventListener('click', function () { fetchCompanionSnapshot(true); });
  audioRefreshBtn.addEventListener('click', function () { fetchCompanionSnapshot(true); });
  companionSyncNowBtn.addEventListener('click', function () { syncCompanionQueue(true); });

  audioPlayPauseBtn.addEventListener('click', function () {
    if (audioPlaying) {
      stopAudioSpeech(false);
      renderAudioView();
    } else {
      showAudioStatus('', '', '');
      speakCurrentAudioItem();
    }
  });
  audioPrevBtn.addEventListener('click', function () {
    if (companionAudioItems.length === 0) return;
    audioIndex = (audioIndex - 1 + companionAudioItems.length) % companionAudioItems.length;
    if (audioPlaying) speakCurrentAudioItem(); else renderAudioView();
  });
  audioNextBtn.addEventListener('click', function () {
    if (companionAudioItems.length === 0) return;
    audioIndex = (audioIndex + 1) % companionAudioItems.length;
    if (audioPlaying) speakCurrentAudioItem(); else renderAudioView();
  });
  audioLoopToggleBtn.addEventListener('click', function () {
    audioLoop = !audioLoop;
    renderAudioView();
  });
  audioSpeedGroup.addEventListener('click', function (ev) {
    var target = ev.target && ev.target.closest ? ev.target.closest('button[data-rate]') : null;
    if (!target) return;
    var nextRate = Number(target.getAttribute('data-rate'));
    if (!Number.isFinite(nextRate) || nextRate <= 0) return;
    audioRate = nextRate;
    syncSpeedPillActive();
    if (audioPlaying) speakCurrentAudioItem();
  });
  audioSleepGroup.addEventListener('click', function (ev) {
    var target = ev.target && ev.target.closest ? ev.target.closest('button[data-sleep]') : null;
    if (!target) return;
    var mins = Number(target.getAttribute('data-sleep'));
    if (!Number.isFinite(mins) || mins < 0) return;
    audioSleepMinutes = mins;
    audioSleepEndsAt = mins > 0 ? Date.now() + mins * 60000 : 0;
    syncSleepPillActive();
    updateSleepTimerTick();
  });

  switchTab(activeTab);
  fetchDueCards(false);
  fetchCompanionSnapshot(false);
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
  onFsrsReviewed?: (payload: LanFsrsReviewedEvent) => void;
  onCompanionMutation?: (payload: LanCompanionSyncBatchEvent) => void;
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
  private readonly onFsrsReviewed?: (payload: LanFsrsReviewedEvent) => void;
  private readonly onCompanionMutation?: (
    payload: LanCompanionSyncBatchEvent
  ) => void;
  private readonly sessionTtlMs: number;
  private readonly maxUploadBytes: number;
  private active: ActiveLanSnapRuntime | null = null;
  private fsrsSnapshot: LanFsrsDueSnapshot = createEmptyFsrsSnapshot();
  private readonly processedReviewIds = new Set<string>();
  private companionSnapshot: LanCompanionSnapshot = createEmptyCompanionSnapshot();
  private readonly processedCompanionMutationIds = new Set<string>();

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
      this.onFsrsReviewed = optionsOrCallback?.onFsrsReviewed;
      this.onCompanionMutation = optionsOrCallback?.onCompanionMutation;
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

  public syncDueCards(
    snapshot: Partial<LanFsrsDueSnapshot> | null | undefined
  ): { ok: boolean; dueCount: number } {
    this.fsrsSnapshot = sanitizeLanFsrsSnapshot(snapshot);
    return {
      ok: true,
      dueCount: this.fsrsSnapshot.totalDue,
    };
  }

  public getDueSnapshot(): LanFsrsDueSnapshot {
    return {
      ...this.fsrsSnapshot,
      cards: this.fsrsSnapshot.cards.map((c) => ({ ...c, tags: [...c.tags] })),
    };
  }

  public syncCompanionSnapshot(
    snapshot: Partial<LanCompanionSnapshot> | null | undefined
  ): { ok: boolean; dueMistakes: number; taskCount: number } {
    this.companionSnapshot = sanitizeLanCompanionSnapshot(snapshot);
    return {
      ok: true,
      dueMistakes: this.companionSnapshot.stats.dueMistakes,
      taskCount: this.companionSnapshot.tasks.length,
    };
  }

  public getCompanionSnapshot(): LanCompanionSnapshot {
    return {
      mistakes: this.companionSnapshot.mistakes.map((m) => ({ ...m })),
      tasks: this.companionSnapshot.tasks.map((t) => ({ ...t })),
      audioItems: this.companionSnapshot.audioItems.map((a) => ({
        ...a,
        tags: [...a.tags],
      })),
      stats: { ...this.companionSnapshot.stats },
      updatedAt: this.companionSnapshot.updatedAt,
    };
  }

  private rememberReviewId(reviewId: string): void {
    this.processedReviewIds.add(reviewId);
    if (this.processedReviewIds.size > LAN_FSRS_MAX_DEDUPE_IDS) {
      const oldest = this.processedReviewIds.values().next().value;
      if (typeof oldest === 'string') {
        this.processedReviewIds.delete(oldest);
      }
    }
  }

  private rememberCompanionMutationId(mutationId: string): void {
    this.processedCompanionMutationIds.add(mutationId);
    if (this.processedCompanionMutationIds.size > LAN_COMPANION_MAX_DEDUPE_IDS) {
      const oldest = this.processedCompanionMutationIds.values().next().value;
      if (typeof oldest === 'string') {
        this.processedCompanionMutationIds.delete(oldest);
      }
    }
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
      targetKind === 'scratchpad_grade' ||
      targetKind === 'fsrs_flashcards' ||
      targetKind === 'companion_hub'
        ? targetKind
        : 'paper_mistake';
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

    const method = (req.method || 'GET').toUpperCase();
    const pathname = parsedUrl.pathname;
    const providedToken = extractRequestToken(req, parsedUrl);

    if (pathname === '/api/fsrs/due') {
      if (!providedToken) {
        this.sendJson(res, 401, { ok: false, error: '缺少访问令牌。' });
        return;
      }
      if (!tokensMatch(providedToken, current.info.token)) {
        this.sendJson(res, 403, { ok: false, error: '访问令牌无效。' });
        return;
      }
      if (method !== 'GET') {
        this.sendJson(res, 405, { ok: false, error: '仅支持 GET 请求。' });
        return;
      }
      this.sendJson(res, 200, {
        ok: true,
        sessionId: current.info.sessionId,
        cards: this.fsrsSnapshot.cards,
        totalDue: this.fsrsSnapshot.totalDue,
        remainingDue: this.fsrsSnapshot.totalDue,
        reviewedToday: this.fsrsSnapshot.reviewedToday,
        dailyGoal: this.fsrsSnapshot.dailyGoal,
        streakDays: this.fsrsSnapshot.streakDays,
        updatedAt: this.fsrsSnapshot.updatedAt,
      });
      return;
    }

    if (pathname === '/api/fsrs/sync') {
      if (providedToken && !tokensMatch(providedToken, current.info.token)) {
        this.sendJson(res, 403, { ok: false, error: '访问令牌无效。' });
        return;
      }
      if (method !== 'POST') {
        this.sendJson(res, 405, { ok: false, error: '仅支持 POST 请求。' });
        return;
      }
      this.handleFsrsSync(req, res, current, Boolean(providedToken));
      return;
    }

    if (pathname === '/api/companion/snapshot') {
      if (!providedToken || !tokensMatch(providedToken, current.info.token)) {
        this.sendJson(res, 401, { ok: false, error: '访问令牌无效或缺失。' });
        return;
      }
      if (method !== 'GET') {
        this.sendJson(res, 405, { ok: false, error: '仅支持 GET 请求。' });
        return;
      }
      const snap = this.getCompanionSnapshot();
      this.sendJson(res, 200, {
        ok: true,
        sessionId: current.info.sessionId,
        mistakes: snap.mistakes,
        tasks: snap.tasks,
        audioItems: snap.audioItems,
        stats: snap.stats,
        updatedAt: snap.updatedAt,
      });
      return;
    }

    if (pathname === '/api/companion/sync') {
      if (providedToken && !tokensMatch(providedToken, current.info.token)) {
        this.sendJson(res, 401, { ok: false, error: '访问令牌无效。' });
        return;
      }
      if (method !== 'POST') {
        this.sendJson(res, 405, { ok: false, error: '仅支持 POST 请求。' });
        return;
      }
      this.handleCompanionSync(req, res, current, Boolean(providedToken));
      return;
    }

    if (!tokensMatch(providedToken, current.info.token)) {
      this.sendJson(res, 403, { ok: false, error: '访问令牌无效或缺失。' });
      return;
    }

    if (method === 'GET' && (pathname === '/snap' || pathname === '/')) {
      const requestedTab = parsedUrl.searchParams.get('tab');
      const initialTabOverride: MobileCompanionTab | undefined =
        requestedTab === 'fsrs' ||
        requestedTab === 'snap' ||
        requestedTab === 'mistakes' ||
        requestedTab === 'audio'
          ? requestedTab
          : undefined;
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
          current.info.expiresAt,
          initialTabOverride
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
        dueFlashcards: this.fsrsSnapshot.cards.length,
        dueMistakes: this.companionSnapshot.stats.dueMistakes,
        todayTasks: this.companionSnapshot.tasks.length,
        audioItems: this.companionSnapshot.audioItems.length,
      });
      return;
    }

    if (method === 'POST' && pathname === '/upload') {
      this.handleUpload(req, res, current);
      return;
    }

    this.sendJson(res, 404, { ok: false, error: '未找到对应接口。' });
  }

  private handleFsrsSync(
    req: IncomingMessage,
    res: ServerResponse,
    runtime: ActiveLanSnapRuntime,
    tokenAlreadyVerified: boolean
  ): void {
    const contentLengthHeader = req.headers['content-length'];
    if (contentLengthHeader) {
      const declaredLen = Number(contentLengthHeader);
      if (Number.isFinite(declaredLen) && declaredLen > LAN_FSRS_MAX_SYNC_BYTES) {
        this.sendJson(res, 413, {
          ok: false,
          error: '同步请求体超过 256 KB 安全上限，已拒绝接收。',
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
      if (totalBytes > LAN_FSRS_MAX_SYNC_BYTES) {
        aborted = true;
        this.sendJson(res, 413, {
          ok: false,
          error: '同步请求体超过 256 KB 安全上限，已拒绝接收。',
        });
        req.destroy();
        return;
      }
      chunks.push(buf);
    });

    req.on('error', () => {
      if (aborted) return;
      aborted = true;
      this.sendJson(res, 400, { ok: false, error: '接收 FSRS 同步请求体失败。' });
    });

    req.on('end', () => {
      if (aborted) return;

      if (!this.active || this.active.info.sessionId !== runtime.info.sessionId) {
        this.sendJson(res, 403, { ok: false, error: '同步会话已关闭。' });
        return;
      }

      const rawText = Buffer.concat(chunks, totalBytes).toString('utf8').trim();
      let parsed: unknown;
      try {
        parsed = rawText ? JSON.parse(rawText) : null;
      } catch {
        if (!tokenAlreadyVerified) {
          this.sendJson(res, 401, { ok: false, error: '缺少访问令牌。' });
          return;
        }
        this.sendJson(res, 400, { ok: false, error: '请求体必须为合法 JSON 对象。' });
        return;
      }

      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        if (!tokenAlreadyVerified) {
          this.sendJson(res, 401, { ok: false, error: '缺少访问令牌。' });
          return;
        }
        this.sendJson(res, 400, { ok: false, error: '请求体必须为 JSON 对象。' });
        return;
      }

      const bodyObj = parsed as Record<string, unknown>;
      if (!tokenAlreadyVerified) {
        const bodyToken = typeof bodyObj.token === 'string' ? bodyObj.token.trim() : '';
        if (!bodyToken) {
          this.sendJson(res, 401, { ok: false, error: '缺少访问令牌。' });
          return;
        }
        if (!tokensMatch(bodyToken, runtime.info.token)) {
          this.sendJson(res, 403, { ok: false, error: '访问令牌无效。' });
          return;
        }
      }

      const validation = parseAndValidateFsrsSyncReviews(bodyObj.reviews);
      if (!validation.ok) {
        this.sendJson(res, 400, { ok: false, error: validation.error });
        return;
      }

      const freshReviews: LanFsrsReviewItem[] = [];
      let duplicate = 0;
      for (const review of validation.reviews) {
        if (this.processedReviewIds.has(review.reviewId)) {
          duplicate += 1;
          continue;
        }
        this.rememberReviewId(review.reviewId);
        freshReviews.push(review);
      }

      const accepted = freshReviews.length;
      const receivedAt = new Date().toISOString();

      if (accepted > 0) {
        const reviewedCardIds = new Set(freshReviews.map((r) => r.cardId));
        const prevLen = this.fsrsSnapshot.cards.length;
        const nextCards = this.fsrsSnapshot.cards.filter(
          (card) => !reviewedCardIds.has(card.id)
        );
        const removedCount = prevLen - nextCards.length;
        this.fsrsSnapshot = {
          ...this.fsrsSnapshot,
          cards: nextCards,
          totalDue: Math.max(nextCards.length, this.fsrsSnapshot.totalDue - removedCount),
          reviewedToday: this.fsrsSnapshot.reviewedToday + accepted,
          updatedAt: receivedAt,
        };

        const eventPayload: LanFsrsReviewedEvent = {
          sessionId: runtime.info.sessionId,
          reviews: freshReviews,
          receivedAt,
        };
        try {
          this.onFsrsReviewed?.(eventPayload);
        } catch {
          // Never crash LAN bridge if renderer callback throws
        }
      }

      this.sendJson(res, 200, {
        ok: true,
        sessionId: runtime.info.sessionId,
        accepted,
        duplicate,
        remainingDue: this.fsrsSnapshot.totalDue,
        totalDue: this.fsrsSnapshot.totalDue,
        reviewedToday: this.fsrsSnapshot.reviewedToday,
        syncedAt: receivedAt,
      });
    });
  }

  private handleCompanionSync(
    req: IncomingMessage,
    res: ServerResponse,
    runtime: ActiveLanSnapRuntime,
    tokenAlreadyVerified: boolean
  ): void {
    const contentLengthHeader = req.headers['content-length'];
    if (contentLengthHeader) {
      const declaredLen = Number(contentLengthHeader);
      if (Number.isFinite(declaredLen) && declaredLen > LAN_COMPANION_MAX_SYNC_BYTES) {
        this.sendJson(res, 413, {
          ok: false,
          error: '伴侣同步请求体超过 256 KB 安全上限，已拒绝接收。',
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
      if (totalBytes > LAN_COMPANION_MAX_SYNC_BYTES) {
        aborted = true;
        this.sendJson(res, 413, {
          ok: false,
          error: '伴侣同步请求体超过 256 KB 安全上限，已拒绝接收。',
        });
        req.destroy();
        return;
      }
      chunks.push(buf);
    });

    req.on('error', () => {
      if (aborted) return;
      aborted = true;
      this.sendJson(res, 400, { ok: false, error: '接收伴侣同步请求体失败。' });
    });

    req.on('end', () => {
      if (aborted) return;

      if (!this.active || this.active.info.sessionId !== runtime.info.sessionId) {
        this.sendJson(res, 403, { ok: false, error: '同步会话已关闭。' });
        return;
      }

      const rawText = Buffer.concat(chunks, totalBytes).toString('utf8').trim();
      let parsed: unknown;
      try {
        parsed = rawText ? JSON.parse(rawText) : null;
      } catch {
        if (!tokenAlreadyVerified) {
          this.sendJson(res, 401, { ok: false, error: '缺少访问令牌。' });
          return;
        }
        this.sendJson(res, 400, { ok: false, error: '请求体必须为合法 JSON 对象。' });
        return;
      }

      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        if (!tokenAlreadyVerified) {
          this.sendJson(res, 401, { ok: false, error: '缺少访问令牌。' });
          return;
        }
        this.sendJson(res, 400, { ok: false, error: '请求体必须为 JSON 对象。' });
        return;
      }

      const bodyObj = parsed as Record<string, unknown>;
      if (!tokenAlreadyVerified) {
        const bodyToken = typeof bodyObj.token === 'string' ? bodyObj.token.trim() : '';
        if (!bodyToken || !tokensMatch(bodyToken, runtime.info.token)) {
          this.sendJson(res, 401, { ok: false, error: '访问令牌无效或缺失。' });
          return;
        }
      }

      const validation = parseAndValidateCompanionMutations(
        bodyObj.mistakeReviews,
        bodyObj.taskUpdates
      );
      if (!validation.ok) {
        this.sendJson(res, 400, { ok: false, error: validation.error });
        return;
      }

      const freshMistakes: LanCompanionMistakeMutation[] = [];
      let duplicateMistakes = 0;
      for (const rev of validation.mistakeReviews) {
        if (this.processedCompanionMutationIds.has(rev.mutationId)) {
          duplicateMistakes += 1;
          continue;
        }
        this.rememberCompanionMutationId(rev.mutationId);
        freshMistakes.push(rev);
      }

      const freshTasks: LanCompanionTaskMutation[] = [];
      let duplicateTasks = 0;
      for (const upd of validation.taskUpdates) {
        if (this.processedCompanionMutationIds.has(upd.mutationId)) {
          duplicateTasks += 1;
          continue;
        }
        this.rememberCompanionMutationId(upd.mutationId);
        freshTasks.push(upd);
      }

      const acceptedMistakes = freshMistakes.length;
      const acceptedTasks = freshTasks.length;
      const receivedAt = new Date().toISOString();

      if (acceptedMistakes > 0 || acceptedTasks > 0) {
        let nextMistakes = this.companionSnapshot.mistakes;
        let nextDueMistakes = this.companionSnapshot.stats.dueMistakes;

        if (acceptedMistakes > 0) {
          const reviewedIds = new Set(freshMistakes.map((r) => r.mistakeId));
          const prevLen = nextMistakes.length;
          nextMistakes = nextMistakes.filter((m) => !reviewedIds.has(m.id));
          const removed = prevLen - nextMistakes.length;
          nextDueMistakes = Math.max(0, nextDueMistakes - removed);
        }

        let nextTasks = this.companionSnapshot.tasks;
        let nextTasksDone = this.companionSnapshot.stats.todayTasksDone;
        const tasksTotal = this.companionSnapshot.stats.todayTasksTotal;

        if (acceptedTasks > 0) {
          const taskUpdateById = new Map<string, boolean>();
          for (const upd of freshTasks) {
            taskUpdateById.set(upd.taskId, upd.completed);
          }
          nextTasks = nextTasks.map((t) => {
            const desired = taskUpdateById.get(t.id);
            if (desired === undefined) return t;
            const wasDone = t.status === 'completed';
            if (desired && !wasDone) {
              nextTasksDone = Math.min(tasksTotal, nextTasksDone + 1);
            } else if (!desired && wasDone) {
              nextTasksDone = Math.max(0, nextTasksDone - 1);
            }
            return {
              ...t,
              status: desired ? 'completed' : 'pending',
            };
          });
        }

        this.companionSnapshot = {
          ...this.companionSnapshot,
          mistakes: nextMistakes,
          tasks: nextTasks,
          stats: {
            ...this.companionSnapshot.stats,
            dueMistakes: nextDueMistakes,
            todayTasksDone: nextTasksDone,
          },
          updatedAt: receivedAt,
        };

        const eventPayload: LanCompanionSyncBatchEvent = {
          sessionId: runtime.info.sessionId,
          mistakeReviews: freshMistakes,
          taskUpdates: freshTasks,
          receivedAt,
        };
        try {
          this.onCompanionMutation?.(eventPayload);
        } catch {
          // Never crash LAN bridge if renderer callback throws
        }
      }

      this.sendJson(res, 200, {
        ok: true,
        sessionId: runtime.info.sessionId,
        acceptedMistakes,
        duplicateMistakes,
        acceptedTasks,
        duplicateTasks,
        stats: this.companionSnapshot.stats,
        syncedAt: receivedAt,
      });
    });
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
