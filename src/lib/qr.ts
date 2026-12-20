const DATA_WORDS = [19, 34, 55, 80, 108, 136, 156, 194, 232, 274];
const EC_WORDS = [7, 10, 15, 20, 26, 18, 20, 24, 30, 18];
const BLOCKS: number[][][] = [
  [[1, 19]],
  [[1, 34]],
  [[1, 55]],
  [[1, 80]],
  [[1, 108]],
  [[2, 68]],
  [[2, 78]],
  [[2, 97]],
  [[2, 116]],
  [[2, 68], [2, 69]],
];

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 256) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();

const mul = (a: number, b: number): number => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

const divisor = (degree: number): number[] => {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= mul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly.slice(1);
};

const remainder = (data: number[], degree: number): number[] => {
  const gen = divisor(degree);
  const out = new Array(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ (out.shift() as number);
    out.push(0);
    for (let i = 0; i < degree; i++) out[i] ^= mul(gen[i], factor);
  }
  return out;
};

const alignment = (version: number): number[] => {
  if (version === 1) return [];
  const size = version * 4 + 17;
  const count = Math.floor(version / 7) + 2;
  const step = Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
  const out = [6];
  for (let pos = size - 7; out.length < count; pos -= step) out.splice(1, 0, pos);
  return out;
};

const bit = (value: number, index: number): boolean => ((value >>> index) & 1) !== 0;

const penalty = (m: boolean[][]): number => {
  const size = m.length;
  let score = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let a = 0; a < size; a++) {
      let run = 1;
      const history: number[] = [];
      for (let b = 1; b <= size; b++) {
        const cur = pass ? m[b]?.[a] : m[a][b];
        const prev = pass ? m[b - 1][a] : m[a][b - 1];
        if (b < size && cur === prev) {
          run++;
        } else {
          if (run >= 5) score += run - 2;
          history.push(run);
          run = 1;
        }
      }
      for (let i = 0; i + 6 < history.length; i++) {
        const core = history[i + 1];
        if (
          core > 0 &&
          history[i + 2] === core &&
          history[i + 3] === core * 3 &&
          history[i + 4] === core &&
          history[i + 5] === core
        ) {
          score += 40;
        }
      }
    }
  }
  for (let y = 0; y < size - 1; y++) {
    for (let x = 0; x < size - 1; x++) {
      const c = m[y][x];
      if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) score += 3;
    }
  }
  let dark = 0;
  for (const row of m) for (const cell of row) if (cell) dark++;
  const total = size * size;
  score += Math.floor(Math.abs(dark * 20 - total * 10) / total) * 10;
  return score;
};

const MASKS: Array<(x: number, y: number) => boolean> = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

export function qrMatrix(text: string): boolean[][] {
  const bytes = [...new TextEncoder().encode(text)];
  let version = 0;
  for (let v = 1; v <= 9; v++) {
    const bits = 4 + (v < 10 ? 8 : 16) + bytes.length * 8;
    if (Math.ceil(bits / 8) <= DATA_WORDS[v - 1]) {
      version = v;
      break;
    }
  }
  if (!version) throw new Error('too long');
  const capacity = DATA_WORDS[version - 1];

  const bitsOut: number[] = [];
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bitsOut.push((value >>> i) & 1);
  };
  push(4, 4);
  push(bytes.length, version < 10 ? 8 : 16);
  for (const byte of bytes) push(byte, 8);
  push(0, Math.min(4, capacity * 8 - bitsOut.length));
  while (bitsOut.length % 8) bitsOut.push(0);
  const data: number[] = [];
  for (let i = 0; i < bitsOut.length; i += 8) {
    data.push(parseInt(bitsOut.slice(i, i + 8).join(''), 2));
  }
  for (let pad = 0xec; data.length < capacity; pad ^= 0xec ^ 0x11) data.push(pad);

  const blocks: number[][] = [];
  let cursor = 0;
  for (const [count, size] of BLOCKS[version - 1]) {
    for (let i = 0; i < count; i++) {
      blocks.push(data.slice(cursor, cursor + size));
      cursor += size;
    }
  }
  const ec = blocks.map((block) => remainder(block, EC_WORDS[version - 1]));
  const stream: number[] = [];
  const longest = Math.max(...blocks.map((block) => block.length));
  for (let i = 0; i < longest; i++) {
    for (const block of blocks) if (i < block.length) stream.push(block[i]);
  }
  for (let i = 0; i < EC_WORDS[version - 1]; i++) for (const block of ec) stream.push(block[i]);

  const size = version * 4 + 17;
  const grid: boolean[][] = Array.from({ length: size }, () => new Array(size).fill(false));
  const fixed: boolean[][] = Array.from({ length: size }, () => new Array(size).fill(false));
  const put = (x: number, y: number, value: boolean) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    grid[y][x] = value;
    fixed[y][x] = true;
  };

  for (let i = 0; i < size; i++) {
    put(6, i, i % 2 === 0);
    put(i, 6, i % 2 === 0);
  }
  const finder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        put(cx + dx, cy + dy, dist !== 2 && dist !== 4);
      }
    }
  };
  finder(3, 3);
  finder(size - 4, 3);
  finder(3, size - 4);
  const spots = alignment(version);
  for (let i = 0; i < spots.length; i++) {
    for (let j = 0; j < spots.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === spots.length - 1) || (i === spots.length - 1 && j === 0)) {
        continue;
      }
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          put(spots[i] + dx, spots[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
        }
      }
    }
  }

  const format = (mask: number) => {
    const value = (1 << 3) | mask;
    let rem = value;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((value << 10) | rem) ^ 0x5412;
    for (let i = 0; i <= 5; i++) put(8, i, bit(bits, i));
    put(8, 7, bit(bits, 6));
    put(8, 8, bit(bits, 7));
    put(7, 8, bit(bits, 8));
    for (let i = 9; i < 15; i++) put(14 - i, 8, bit(bits, i));
    for (let i = 0; i < 8; i++) put(size - 1 - i, 8, bit(bits, i));
    for (let i = 8; i < 15; i++) put(8, size - 15 + i, bit(bits, i));
    put(8, size - 8, true);
  };
  format(0);

  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      put(a, b, bit(bits, i));
      put(b, a, bit(bits, i));
    }
  }

  let index = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!fixed[y][x] && index < stream.length * 8) {
          grid[y][x] = bit(stream[index >>> 3], 7 - (index & 7));
          index++;
        }
      }
    }
  }

  let best: boolean[][] = grid;
  let bestScore = Infinity;
  let bestMask = 0;
  for (let mask = 0; mask < 8; mask++) {
    const trial = grid.map((row) => row.slice());
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (!fixed[y][x] && MASKS[mask](x, y)) trial[y][x] = !trial[y][x];
      }
    }
    const score = penalty(trial);
    if (score < bestScore) {
      bestScore = score;
      best = trial;
      bestMask = mask;
    }
  }
  const final = best.map((row) => row.slice());
  const keep = fixed.map((row) => row.slice());
  const apply = (x: number, y: number, value: boolean) => {
    final[y][x] = value;
    keep[y][x] = true;
  };
  const value = (1 << 3) | bestMask;
  let rem = value;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const bits = ((value << 10) | rem) ^ 0x5412;
  for (let i = 0; i <= 5; i++) apply(8, i, bit(bits, i));
  apply(8, 7, bit(bits, 6));
  apply(8, 8, bit(bits, 7));
  apply(7, 8, bit(bits, 8));
  for (let i = 9; i < 15; i++) apply(14 - i, 8, bit(bits, i));
  for (let i = 0; i < 8; i++) apply(size - 1 - i, 8, bit(bits, i));
  for (let i = 8; i < 15; i++) apply(8, size - 15 + i, bit(bits, i));
  apply(8, size - 8, true);
  return final;
}
