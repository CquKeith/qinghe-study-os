// ============================================================================
// Pure Zero-Dependency ISO/IEC 18004 QR Code Encoder (V1-V8, ECC-M)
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
