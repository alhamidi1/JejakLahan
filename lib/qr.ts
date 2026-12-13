// Zero-dependency ISO/IEC 18004 QR Code SVG generator (Byte mode, EC Level L, Versions 1-6).

interface VersionSpec {
  version: number;
  size: number;
  totalCodewords: number;
  dataCodewordsPerBlock: number;
  ecCodewordsPerBlock: number;
  blocks: number;
  alignmentCoords: number[];
  remainderBits: number;
}

const VERSION_SPECS: readonly VersionSpec[] = [
  {
    version: 1,
    size: 21,
    totalCodewords: 26,
    dataCodewordsPerBlock: 19,
    ecCodewordsPerBlock: 7,
    blocks: 1,
    alignmentCoords: [],
    remainderBits: 0,
  },
  {
    version: 2,
    size: 25,
    totalCodewords: 44,
    dataCodewordsPerBlock: 34,
    ecCodewordsPerBlock: 10,
    blocks: 1,
    alignmentCoords: [6, 18],
    remainderBits: 7,
  },
  {
    version: 3,
    size: 29,
    totalCodewords: 70,
    dataCodewordsPerBlock: 55,
    ecCodewordsPerBlock: 15,
    blocks: 1,
    alignmentCoords: [6, 22],
    remainderBits: 7,
  },
  {
    version: 4,
    size: 33,
    totalCodewords: 100,
    dataCodewordsPerBlock: 80,
    ecCodewordsPerBlock: 20,
    blocks: 1,
    alignmentCoords: [6, 26],
    remainderBits: 7,
  },
  {
    version: 5,
    size: 37,
    totalCodewords: 134,
    dataCodewordsPerBlock: 108,
    ecCodewordsPerBlock: 26,
    blocks: 1,
    alignmentCoords: [6, 30],
    remainderBits: 7,
  },
  {
    version: 6,
    size: 41,
    totalCodewords: 172,
    dataCodewordsPerBlock: 68,
    ecCodewordsPerBlock: 18,
    blocks: 2,
    alignmentCoords: [6, 34],
    remainderBits: 7,
  },
];

// GF(256) lookup tables with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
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
  if (a === 0 || b === 0) {
    return 0;
  }
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function buildGeneratorPoly(ecLength: number): number[] {
  let poly = [1];
  for (let i = 0; i < ecLength; i += 1) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function computeReedSolomon(data: number[], ecLength: number): number[] {
  const gen = buildGeneratorPoly(ecLength);
  const buffer = new Array<number>(data.length + ecLength).fill(0);
  for (let i = 0; i < data.length; i += 1) {
    buffer[i] = data[i];
  }

  for (let i = 0; i < data.length; i += 1) {
    const factor = buffer[i];
    if (factor !== 0) {
      for (let j = 0; j < gen.length; j += 1) {
        buffer[i + j] ^= gfMul(gen[j], factor);
      }
    }
  }

  return buffer.slice(data.length);
}

function selectVersion(byteLength: number): VersionSpec {
  // Byte mode overhead in Versions 1-6: 4-bit mode + 8-bit count + 4-bit terminator = 16 bits (2 bytes)
  const requiredDataCodewords = byteLength + 2;
  for (const spec of VERSION_SPECS) {
    const totalDataCodewords = spec.dataCodewordsPerBlock * spec.blocks;
    if (requiredDataCodewords <= totalDataCodewords) {
      return spec;
    }
  }
  throw new Error(
    `QR input exceeds Version 6 Level L capacity (${byteLength} bytes; max 134 bytes).`
  );
}

function encodeDataCodewords(bytes: Uint8Array, totalDataCodewords: number): number[] {
  const bits: number[] = [];
  const pushBits = (val: number, count: number) => {
    for (let i = count - 1; i >= 0; i -= 1) {
      bits.push((val >> i) & 1);
    }
  };

  // Mode indicator: Byte (0100)
  pushBits(0b0100, 4);
  // Character count indicator: 8 bits for Versions 1-9
  pushBits(bytes.length, 8);

  for (const b of bytes) {
    pushBits(b, 8);
  }

  const maxBits = totalDataCodewords * 8;
  const terminatorLen = Math.min(4, maxBits - bits.length);
  pushBits(0, terminatorLen);

  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let cw = 0;
    for (let j = 0; j < 8; j += 1) {
      cw = (cw << 1) | bits[i + j];
    }
    codewords.push(cw);
  }

  let padToggle = 0;
  while (codewords.length < totalDataCodewords) {
    codewords.push(padToggle % 2 === 0 ? 0xec : 0x11);
    padToggle += 1;
  }

  return codewords;
}

function buildCodewordStream(bytes: Uint8Array, spec: VersionSpec): number[] {
  const totalDataCodewords = spec.dataCodewordsPerBlock * spec.blocks;
  const dataCodewords = encodeDataCodewords(bytes, totalDataCodewords);

  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];

  for (let b = 0; b < spec.blocks; b += 1) {
    const start = b * spec.dataCodewordsPerBlock;
    const block = dataCodewords.slice(start, start + spec.dataCodewordsPerBlock);
    dataBlocks.push(block);
    ecBlocks.push(computeReedSolomon(block, spec.ecCodewordsPerBlock));
  }

  const stream: number[] = [];
  for (let i = 0; i < spec.dataCodewordsPerBlock; i += 1) {
    for (let b = 0; b < spec.blocks; b += 1) {
      stream.push(dataBlocks[b][i]);
    }
  }
  for (let i = 0; i < spec.ecCodewordsPerBlock; i += 1) {
    for (let b = 0; b < spec.blocks; b += 1) {
      stream.push(ecBlocks[b][i]);
    }
  }

  return stream;
}

function maskBit(maskId: number, r: number, c: number): boolean {
  switch (maskId) {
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

function computeFormatBits(maskId: number): number {
  // EC Level L = 01
  const data = (0b01 << 3) | (maskId & 0x7);
  let rem = data << 10;
  for (let i = 14; i >= 10; i -= 1) {
    if ((rem >> i) & 1) {
      rem ^= 0x537 << (i - 10);
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function createBaseMatrix(spec: VersionSpec): {
  modules: boolean[][];
  isFunction: boolean[][];
} {
  const { size, alignmentCoords } = spec;
  const modules = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const isFunction = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      modules[r][c] = dark;
      isFunction[r][c] = true;
    }
  };

  const drawFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunc(r, c, inOuter && (onBorder || inCenter));
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  for (const rCenter of alignmentCoords) {
    for (const cCenter of alignmentCoords) {
      if (isFunction[rCenter][cCenter]) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(rCenter + dr, cCenter + dc, dist === 0 || dist === 2);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    if (!isFunction[6][i]) setFunc(6, i, i % 2 === 0);
    if (!isFunction[i][6]) setFunc(i, 6, i % 2 === 0);
  }

  // Dark module
  setFunc(size - 8, 8, true);

  // Reserve format info cells
  for (let i = 0; i < 9; i += 1) {
    if (!isFunction[8][i]) isFunction[8][i] = true;
    if (!isFunction[i][8]) isFunction[i][8] = true;
  }
  for (let i = 0; i < 8; i += 1) {
    if (!isFunction[8][size - 1 - i]) isFunction[8][size - 1 - i] = true;
    if (i < 7 && !isFunction[size - 1 - i][8]) isFunction[size - 1 - i][8] = true;
  }

  return { modules, isFunction };
}

function applyFormatInfo(modules: boolean[][], size: number, maskId: number): void {
  const format = computeFormatBits(maskId);
  const bit = (idx: number) => ((format >> idx) & 1) === 1;

  // Top-left copy
  const topLeftCoords: [number, number][] = [
    [8, 0],
    [8, 1],
    [8, 2],
    [8, 3],
    [8, 4],
    [8, 5],
    [8, 7],
    [8, 8],
    [7, 8],
    [5, 8],
    [4, 8],
    [3, 8],
    [2, 8],
    [1, 8],
    [0, 8],
  ];
  for (let i = 0; i < 15; i += 1) {
    const [r, c] = topLeftCoords[i];
    modules[r][c] = bit(14 - i);
  }

  // Split copy (bottom-left and top-right)
  for (let i = 0; i < 7; i += 1) {
    modules[size - 1 - i][8] = bit(14 - i);
  }
  for (let i = 0; i < 8; i += 1) {
    modules[8][size - 8 + i] = bit(7 - i);
  }
}

function placeDataAndMask(
  spec: VersionSpec,
  stream: number[],
  maskId: number
): boolean[][] {
  const { modules, isFunction } = createBaseMatrix(spec);
  const { size, remainderBits } = spec;

  const bits: number[] = [];
  for (const cw of stream) {
    for (let b = 7; b >= 0; b -= 1) {
      bits.push((cw >> b) & 1);
    }
  }
  for (let i = 0; i < remainderBits; i += 1) {
    bits.push(0);
  }

  let bitIdx = 0;
  let dir = -1;
  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) {
      rightCol = 5;
    }
    for (let step = 0; step < size; step += 1) {
      const r = dir === -1 ? size - 1 - step : step;
      for (const c of [rightCol, rightCol - 1]) {
        if (!isFunction[r][c]) {
          const raw = bitIdx < bits.length ? bits[bitIdx] === 1 : false;
          bitIdx += 1;
          modules[r][c] = maskBit(maskId, r, c) ? !raw : raw;
        }
      }
    }
    dir = -dir;
  }

  applyFormatInfo(modules, size, maskId);
  return modules;
}

function evaluatePenalty(modules: boolean[][]): number {
  const size = modules.length;
  let penalty = 0;

  const countRuns = (getCell: (i: number, j: number) => boolean) => {
    for (let i = 0; i < size; i += 1) {
      let runColor = getCell(i, 0);
      let runLen = 1;
      for (let j = 1; j < size; j += 1) {
        const cell = getCell(i, j);
        if (cell === runColor) {
          runLen += 1;
        } else {
          if (runLen >= 5) penalty += 3 + (runLen - 5);
          runColor = cell;
          runLen = 1;
        }
      }
      if (runLen >= 5) penalty += 3 + (runLen - 5);

      // Rule 3: finder-like 1:1:3:1:1 pattern with 4 light modules on either side
      for (let j = 0; j <= size - 11; j += 1) {
        const p1 =
          getCell(i, j) &&
          !getCell(i, j + 1) &&
          getCell(i, j + 2) &&
          getCell(i, j + 3) &&
          getCell(i, j + 4) &&
          !getCell(i, j + 5) &&
          getCell(i, j + 6) &&
          !getCell(i, j + 7) &&
          !getCell(i, j + 8) &&
          !getCell(i, j + 9) &&
          !getCell(i, j + 10);
        const p2 =
          !getCell(i, j) &&
          !getCell(i, j + 1) &&
          !getCell(i, j + 2) &&
          !getCell(i, j + 3) &&
          getCell(i, j + 4) &&
          !getCell(i, j + 5) &&
          getCell(i, j + 6) &&
          getCell(i, j + 7) &&
          getCell(i, j + 8) &&
          !getCell(i, j + 9) &&
          getCell(i, j + 10);
        if (p1 || p2) penalty += 40;
      }
    }
  };

  countRuns((r, c) => modules[r][c]);
  countRuns((c, r) => modules[r][c]);

  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const v = modules[r][c];
      if (
        modules[r][c + 1] === v &&
        modules[r + 1][c] === v &&
        modules[r + 1][c + 1] === v
      ) {
        penalty += 3;
      }
    }
  }

  // Rule 4: dark ratio
  let darkCount = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (modules[r][c]) darkCount += 1;
    }
  }
  const darkPct = (darkCount * 100) / (size * size);
  const k = Math.floor(Math.abs(darkPct - 50) / 5);
  penalty += k * 10;

  return penalty;
}

export function encodeQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const spec = selectVersion(bytes.length);
  const stream = buildCodewordStream(bytes, spec);

  let bestMatrix: boolean[][] | null = null;
  let bestPenalty = Number.POSITIVE_INFINITY;

  for (let maskId = 0; maskId < 8; maskId += 1) {
    const candidate = placeDataAndMask(spec, stream, maskId);
    const penalty = evaluatePenalty(candidate);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMatrix = candidate;
    }
  }

  return bestMatrix!;
}

export interface QrSvgOptions {
  size?: number;
  margin?: number;
  fg?: string;
  bg?: string;
}

export function generateQrSvg(text: string, options: QrSvgOptions = {}): string {
  const matrix = encodeQrMatrix(text);
  const margin = options.margin ?? 4;
  const sizePx = options.size ?? 220;
  const fg = options.fg ?? '#000000';
  const bg = options.bg ?? '#ffffff';

  const moduleCount = matrix.length;
  const viewBoxSize = moduleCount + margin * 2;
  const paths: string[] = [];

  for (let r = 0; r < moduleCount; r += 1) {
    for (let c = 0; c < moduleCount; c += 1) {
      if (matrix[r][c]) {
        paths.push(`M${c + margin},${r + margin}h1v1h-1z`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${sizePx}" height="${sizePx}" viewBox="0 0 ${viewBoxSize} ${viewBoxSize}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="100%" height="100%" fill="${bg}"/><path d="${paths.join('')}" fill="${fg}"/></svg>`;
}
