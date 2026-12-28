import { EXTENT } from "./mvt";
import type { AreaKind, Scene, Shape, WayKind } from "./scene";

/** Paints one map tile as pixel art. No canvas, no antialiasing: every pixel is
 * set to a palette color by hand, so edges are hard by construction. Texture,
 * trees and roofs are picked by hashing world pixel coordinates, which pins
 * them to the ground and makes neighbouring tiles agree. */

/** Art pixels per 256 CSS px tile: 1 art pixel = 2 CSS px, like the sprites. */
export const TILE_ART = 128;
/** Painted border that is thrown away, so shapes can look past the tile edge. */
const PAD = 4;
const N = TILE_ART + PAD * 2;

const hex = (s: string) => {
  const n = parseInt(s, 16);
  // ImageData is RGBA bytes; every platform we run on is little-endian.
  return (0xff000000 | ((n & 0xff) << 16) | (n & 0xff00) | (n >> 16)) >>> 0;
};

const C = {
  ground: hex("2c3753"),
  groundHi: hex("334061"),
  groundLo: hex("26304a"),
  grass: hex("2a4252"),
  grassHi: hex("2f4b58"),
  park: hex("1f4d49"),
  parkHi: hex("27605a"),
  wood: hex("1b4442"),
  woodHi: hex("22534e"),
  graves: hex("27454f"),
  gravesHi: hex("2e5059"),
  water: hex("2f6fae"),
  waterHi: hex("6db4e8"),
  shore: hex("1e4a80"),
  faint: hex("3a4668"),
  minor: hex("46547a"),
  minorEdge: hex("232c46"),
  path: hex("5b6488"),
  sec: hex("a08f6b"),
  secEdge: hex("171c30"),
  main: hex("d9a850"),
  mainHi: hex("f0cd7e"),
  mainEdge: hex("14182a"),
  rail: hex("0c0f1d"),
  tie: hex("7780a6"),
  leafHi: hex("5dba87"),
  leafTop: hex("4aa277"),
  leaf: hex("2f7d5c"),
  leafLo: hex("1c5743"),
  trunk: hex("5b4030"),
  lane: hex("6f6650"),
  stone: hex("8b93ad"),
  stoneLo: hex("4c5670"),
};

export const PALETTE: ReadonlySet<number> = new Set([
  ...Object.values(C),
  ...["56628c", "3f4a70", "5d5a7c", "454264", "4d6484", "394c68"].map(hex),
  ...["38426a", "3e3b5b", "334560", "1f2740"].map(hex),
]);

/** Lit side, shaded side. */
const ROOFS = [
  [hex("56628c"), hex("3f4a70")],
  [hex("5d5a7c"), hex("454264")],
  [hex("4d6484"), hex("394c68")],
];
/** Tile courses and outline, for roofs big enough to show them. */
const ROOF_COURSE = [hex("38426a"), hex("3e3b5b"), hex("334560")];
const ROOF_SHADOW = hex("1f2740");

/** Stroke widths in art pixels for zooms 11 to 18. 0 = not drawn. */
const WIDTHS: Record<WayKind, readonly number[]> = {
  highway: [1, 2, 2, 3, 4, 5, 7, 9],
  primary: [1, 1, 1, 2, 3, 4, 6, 8],
  secondary: [1, 1, 1, 1, 2, 3, 5, 7],
  tertiary: [0, 1, 1, 1, 2, 3, 5, 7],
  minor: [0, 0, 1, 1, 1, 2, 4, 6],
  service: [0, 0, 0, 0, 0, 1, 2, 3],
  aisle: [0, 0, 0, 0, 0, 0, 1, 2],
  path: [0, 0, 0, 0, 0, 0, 1, 1],
  rail: [0, 1, 1, 1, 1, 1, 1, 2],
  siding: [0, 0, 0, 0, 0, 1, 1, 2],
  river: [1, 2, 2, 3, 4, 6, 9, 14],
  creek: [0, 1, 1, 2, 2, 3, 4, 6],
  brook: [0, 0, 0, 1, 1, 2, 2, 3],
};
const FIRST_ZOOM = 11;

/** Repeatable noise in 0..1 for a world pixel. */
function noise(x: number, y: number, salt: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(salt, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

interface View {
  px: Uint32Array;
  /** Tile units to art pixels, and the offset of this tile (padding included). */
  scale: number;
  dx: number;
  dy: number;
  /** World art-pixel coordinates of the buffer's corner. */
  wx: number;
  wy: number;
}

function visible(v: View, shape: Shape<unknown>, margin: number): boolean {
  const [x0, y0, x1, y1] = shape.box;
  return (
    x1 * v.scale + v.dx > -margin &&
    y1 * v.scale + v.dy > -margin &&
    x0 * v.scale + v.dx < N + margin &&
    y0 * v.scale + v.dy < N + margin
  );
}

/** Even-odd scanline fill; a pixel is in when its center is. */
function fill(v: View, shape: Shape<unknown>, set: (i: number) => void) {
  const { scale, dx, dy } = v;
  const top = Math.max(0, Math.ceil(shape.box[1] * scale + dy - 0.5));
  const bottom = Math.min(N - 1, Math.floor(shape.box[3] * scale + dy - 0.5));
  if (bottom < top) return;
  const rows: number[][] = Array.from({ length: bottom - top + 1 }, () => []);
  for (const part of shape.parts) {
    const n = part.length;
    for (let i = 0; i < n; i += 2) {
      const j = (i + 2) % n;
      const ay = part[i + 1] * scale + dy;
      const by = part[j + 1] * scale + dy;
      if (ay === by) continue;
      const ax = part[i] * scale + dx;
      const slope = (part[j] * scale + dx - ax) / (by - ay);
      const from = Math.max(top, Math.ceil(Math.min(ay, by) - 0.5));
      const to = Math.min(bottom, Math.ceil(Math.max(ay, by) - 0.5) - 1);
      for (let y = from; y <= to; y++) rows[y - top].push(ax + (y + 0.5 - ay) * slope);
    }
  }
  for (let r = 0; r < rows.length; r++) {
    const xs = rows[r].sort((a, b) => a - b);
    const row = (top + r) * N;
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const from = Math.max(0, Math.ceil(xs[k] - 0.5));
      const to = Math.min(N - 1, Math.ceil(xs[k + 1] - 0.5) - 1);
      for (let x = from; x <= to; x++) set(row + x);
    }
  }
}

/** Walks a line one art pixel at a time. Sampling at whole pixels along the
 * longer axis means two tiles sharing a clipped road step in the same places.
 * `visit` also gets which axis was longer. */
function walk(v: View, part: number[], width: number, visit: (x: number, y: number, flat: boolean) => void) {
  const { scale } = v;
  const dx = v.dx - (width - 1) / 2;
  const dy = v.dy - (width - 1) / 2;
  const lo = -width - 2;
  const hi = N + width + 2;
  // The last two pixels are held back so the inside corner of an L can be dropped.
  let ax = NaN, ay = 0, af = false;
  let bx = NaN, by = 0, bf = false;
  const push = (x: number, y: number, flat: boolean) => {
    if (x === bx && y === by) return;
    if (Math.abs(x - ax) === 1 && Math.abs(y - ay) === 1 && (bx === ax || by === ay)) {
      bx = x; by = y; bf = flat;
      return;
    }
    if (ax === ax) visit(ax, ay, af);
    ax = bx; ay = by; af = bf;
    bx = x; by = y; bf = flat;
  };
  for (let i = 0; i + 3 < part.length; i += 2) {
    const x0 = part[i] * scale + dx;
    const y0 = part[i + 1] * scale + dy;
    const x1 = part[i + 2] * scale + dx;
    const y1 = part[i + 3] * scale + dy;
    if (Math.max(x0, x1) < lo || Math.max(y0, y1) < lo || Math.min(x0, x1) > hi || Math.min(y0, y1) > hi) continue;
    const flat = Math.abs(x1 - x0) >= Math.abs(y1 - y0);
    const [a0, b0, a1, b1] = flat ? [x0, y0, x1, y1] : [y0, x0, y1, x1];
    const slope = a1 === a0 ? 0 : (b1 - b0) / (a1 - a0);
    const step = a1 >= a0 ? 1 : -1;
    const clamp = (n: number) => Math.min(hi, Math.max(lo, Math.floor(n)));
    const end = clamp(a1);
    for (let a = clamp(a0); step > 0 ? a <= end : a >= end; a += step) {
      const at = Math.min(Math.max(a0, a1), Math.max(Math.min(a0, a1), a + 0.5));
      const b = Math.floor(b0 + (at - a0) * slope);
      if (flat) push(a, b, true);
      else push(b, a, false);
    }
  }
  if (ax === ax) visit(ax, ay, af);
  if (bx === bx) visit(bx, by, bf);
}

const brushes = new Map<number, [number, number][]>();
/** Offsets of a round-ish dot `width` pixels across. */
function brush(width: number): [number, number][] {
  let dots = brushes.get(width);
  if (!dots) {
    dots = [];
    const mid = (width - 1) / 2;
    const reach = width < 4 ? width : width / 2 + 0.1;
    for (let y = 0; y < width; y++) {
      for (let x = 0; x < width; x++) {
        if (Math.hypot(x - mid, y - mid) <= reach) dots.push([x, y]);
      }
    }
    brushes.set(width, dots);
  }
  return dots;
}

function stroke(v: View, way: Shape<WayKind>, width: number, color: number) {
  const dots = brush(width);
  for (const part of way.parts) {
    walk(v, part, width, (x, y) => {
      for (const [ox, oy] of dots) {
        const X = x + ox;
        const Y = y + oy;
        if (X >= 0 && Y >= 0 && X < N && Y < N) v.px[Y * N + X] = color;
      }
    });
  }
}

/** Splits 128 pixels into cells 4 or 5 wide in a shuffled order, so roofs
 * don't line up like a spreadsheet yet never straddle a tile edge. */
function cuts(seed: number, salt: number): number[] {
  const out = [0];
  let fives = 16;
  let left = 28;
  while (left > 0) {
    const five = noise(seed, left, salt) < fives / left;
    out.push(out[out.length - 1] + (five ? 5 : 4));
    if (five) fives--;
    left--;
  }
  return out;
}

/** `dataZoom` is the zoom of the vector tile holding this scene. Below the
 * requested zoom it is magnified, which is how zooms past 14 work. */
export function paintTile(scene: Scene | null, z: number, x: number, y: number, dataZoom: number): Uint32Array<ArrayBuffer> {
  const px = new Uint32Array(N * N);
  const parts = 2 ** Math.max(0, z - dataZoom);
  const v: View = {
    px,
    scale: (TILE_ART * parts) / EXTENT,
    dx: PAD - (x % parts) * TILE_ART,
    dy: PAD - (y % parts) * TILE_ART,
    wx: x * TILE_ART - PAD,
    wy: y * TILE_ART - PAD,
  };

  px.fill(C.ground);
  const roofs = new Uint32Array(N * N); // 1 + index of the building covering a pixel
  if (scene) {
    const areas = (kinds: AreaKind[], color: number) => {
      for (const a of scene.areas) {
        if (kinds.includes(a.kind) && visible(v, a, 0)) fill(v, a, (i) => (px[i] = color));
      }
    };
    areas(["grass"], C.grass);
    areas(["park"], C.park);
    areas(["graves"], C.graves);
    areas(["wood"], C.wood);
    areas(z >= 16 ? ["water", "pool"] : ["water"], C.water);

    const level = Math.min(7, Math.max(0, z - FIRST_ZOOM));
    const ways = (kinds: WayKind[], extra: number, color: number) => {
      for (const w of scene.ways) {
        let width = kinds.includes(w.kind) ? WIDTHS[w.kind][level] : 0;
        if (!width) continue;
        if (w.ramp) width = Math.max(1, width - 1 - (width >> 2));
        if (visible(v, w, width + 4)) stroke(v, w, width + extra, color);
      }
    };
    
    ways(["brook", "creek", "river"], 0, C.water);

    if (z >= 17) {
      for (const w of scene.ways) {
        if (w.kind !== "path" || !visible(v, w, 2)) continue;
        for (const part of w.parts) {
          walk(v, part, 1, (X, Y, flat) => {
            if (X < 0 || Y < 0 || X >= N || Y >= N) return;
            if (((flat ? X + v.wx : Y + v.wy) & 3) < 2) px[Y * N + X] = C.path;
          });
        }
      }
    }
    if (z >= 16) ways(["service", "aisle"], 0, C.faint);
    if (z >= 16) ways(["minor"], 2, C.minorEdge);
    if (z <= 12) ways(["tertiary"], 0, C.faint);
    ways(["minor"], 0, z >= 14 ? C.minor : C.faint);

    const tan: WayKind[] = z <= 12 ? ["secondary"] : ["secondary", "tertiary"];
    if (z >= 13) ways(tan, 2, C.secEdge);
    ways(tan, 0, C.sec);

    for (const pass of ["ties", "track"]) {
      for (const w of scene.ways) {
        if (w.kind !== "rail" && w.kind !== "siding") continue;
        const width = WIDTHS[w.kind][level];
        if (!width || !visible(v, w, 6)) continue;
        if (pass === "track") {
          stroke(v, w, width, C.rail);
          continue;
        }
        const gap = z <= 12 ? 5 : 4;
        for (const part of w.parts) {
          walk(v, part, width, (X, Y, flat) => {
            if ((flat ? X + v.wx : Y + v.wy) % gap) return;
            for (let o = -1; o <= width; o++) {
              const tx = flat ? X : X + o;
              const ty = flat ? Y + o : Y;
              if (tx >= 0 && ty >= 0 && tx < N && ty < N) px[ty * N + tx] = C.tie;
            }
          });
        }
      }
    }

    ways(["primary", "highway"], 2, C.mainEdge);
    ways(["primary", "highway"], 0, C.main);

    if (z >= 17) lanes(v, scene, level);

    if (z >= 13) {
      scene.buildings.forEach((b, index) => {
        if (!visible(v, b, 0)) return;
        fill(v, b, (i) => (roofs[i] = index + 1));
        if (z >= 16) return;
        // From up here a house can slip between pixel centers, so pin its middle.
        const X = Math.floor(((b.box[0] + b.box[2]) / 2) * v.scale + v.dx);
        const Y = Math.floor(((b.box[1] + b.box[3]) / 2) * v.scale + v.dy);
        if (X >= 0 && Y >= 0 && X < N && Y < N) roofs[Y * N + X] = index + 1;
      });
    }
  }

  texture(v);
  if (scene) {
    if (z >= 16) footprints(v, scene, roofs, z >= 17);
    else if (z >= 13) cottages(v, roofs, x, y, z);
    if (z >= 13) scatter(v, z >= 17);
  }

  const out = new Uint32Array(TILE_ART * TILE_ART);
  for (let row = 0; row < TILE_ART; row++) {
    const from = (row + PAD) * N + PAD;
    out.set(px.subarray(from, from + TILE_ART), row * TILE_ART);
  }
  return out;
}

/** Dashes down the middle of roads wide enough to carry them. */
function lanes(v: View, scene: Scene, level: number) {
  for (const w of scene.ways) {
    const gold = w.kind === "highway" || w.kind === "primary";
    if (w.ramp || !(gold || w.kind === "secondary" || w.kind === "tertiary")) continue;
    if (!visible(v, w, 2)) continue;
    const under = gold ? C.main : C.sec;
    for (const part of w.parts) {
      walk(v, part, WIDTHS[w.kind][level] % 2 ? 1 : 2, (X, Y, flat) => {
        if (X < 0 || Y < 0 || X >= N || Y >= N) return;
        const i = Y * N + X;
        if (((flat ? X + v.wx : Y + v.wy) & 7) < 4 && v.px[i] === under) v.px[i] = gold ? C.mainHi : C.lane;
      });
    }
  }
}

function texture({ px, wx, wy }: View) {
  for (let y = 0, i = 0; y < N; y++) {
    for (let x = 0; x < N; x++, i++) {
      const X = wx + x;
      const Y = wy + y;
      const color = px[i];
      if (color === C.ground) {
        const n = noise(X, Y, 1);
        if (n > 0.86) px[i] = C.groundHi;
        else if (n < 0.07) px[i] = C.groundLo;
      } else if (color === C.main) {
        if ((X * 3 + Y * 5) % 11 === 0) px[i] = C.mainHi;
      } else if (color === C.water) {
        if (y > 0 && px[i - N] !== C.water && px[i - N] !== C.waterHi && y < N - 1 && px[i + N] === C.water && x > 0 && x < N - 1 && px[i - 1] === C.water && px[i + 1] === C.water) px[i] = C.shore;
        else if ((X + Y * 2) % 7 === 0 && noise(X, Y, 2) > 0.35) px[i] = C.waterHi;
      } else if (color === C.park) {
        if (noise(X, Y, 1) > 0.8) px[i] = C.parkHi;
      } else if (color === C.wood) {
        if (noise(X, Y, 1) > 0.8) px[i] = C.woodHi;
      } else if (color === C.graves) {
        if (noise(X, Y, 1) > 0.8) px[i] = C.gravesHi;
      } else if (color === C.grass) {
        if (noise(X, Y, 1) > 0.8) px[i] = C.grassHi;
      }
    }
  }
}

const isOpen = (c: number) =>
  c === C.ground || c === C.groundHi || c === C.groundLo || c === C.grass || c === C.grassHi;
const isPark = (c: number) => c === C.park || c === C.parkHi;
const isWood = (c: number) => c === C.wood || c === C.woodHi;
const isGraves = (c: number) => c === C.graves || c === C.gravesHi;

/** Zooms 13 to 15: a building is smaller than a roof sprite, so each patch of
 * ground that holds one gets a single 3x3 cottage. */
function cottages({ px, wx, wy }: View, roofs: Uint32Array, tx: number, ty: number, z: number) {
  const size = z === 13 ? 2 : 3;
  const keep = z === 13 ? 0.45 : z === 14 ? 0.62 : 0.85;
  const bands = cuts(ty, 3);
  for (let r = 0; r + 1 < bands.length; r++) {
    const cells = cuts(tx * 57 + ty * 131 + r, 4);
    for (let c = 0; c + 1 < cells.length; c++) {
      const x0 = cells[c] + PAD;
      const y0 = bands[r] + PAD;
      const x1 = cells[c + 1] + PAD;
      const y1 = bands[r + 1] + PAD;
      let lived = false;
      for (let y = y0; y < y1 && !lived; y++) {
        for (let x = x0; x < x1 && !lived; x++) lived = roofs[y * N + x] > 0;
      }
      if (!lived || noise(wx + x0, wy + y0, 5) > keep) continue;
      let clear = true;
      for (let y = y0 - 1; y <= y0 + size && clear; y++) {
        for (let x = x0 - 1; x <= x0 + size && clear; x++) {
          const color = px[y * N + x];
          // Neighbouring roofs may touch the margin; roads and creeks may not.
          clear = isOpen(color) || ROOFS.some((roof) => roof.includes(color));
        }
      }
      if (!clear) continue;
      const [lit, shade] = ROOFS[Math.floor(noise(wx + x0, wy + y0, 6) * 3)];
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) px[(y0 + y) * N + x0 + x] = y ? shade : lit;
      }
    }
  }
}

/** Zoom 16 and up: real footprints with a lit edge and a shadow below. Up close
 * they also get rows of tiles. */
function footprints({ px, wy }: View, scene: Scene, roofs: Uint32Array, close: boolean) {
  const solid = new Uint8Array(N * N);
  for (let i = 0; i < roofs.length; i++) {
    solid[i] = roofs[i] && (isOpen(px[i]) || isPark(px[i]) || isWood(px[i]) || isGraves(px[i])) ? 1 : 0;
  }
  const depth = close ? 2 : 1;
  for (let y = 1; y < N - 1; y++) {
    for (let x = 1; x < N - 1; x++) {
      const i = y * N + x;
      if (!solid[i]) {
        const cast = solid[i - N] || (close && (solid[i - 1] || solid[i + 1] || solid[i + N] || (y > 1 && solid[i - 2 * N])));
        if (cast && (isOpen(px[i]) || isPark(px[i]))) px[i] = ROOF_SHADOW;
        continue;
      }
      const same = (j: number) => solid[j] && roofs[j] === roofs[i];
      const tone = scene.buildings[roofs[i] - 1].seed % ROOFS.length;
      const lit = !same(i - N) || !same(i - 1) || (depth > 1 && y > 1 && !same(i - 2 * N));
      const course = close && ((wy + y) % 4 === 0 || !same(i + N));
      px[i] = lit ? ROOFS[tone][0] : course ? ROOF_COURSE[tone] : ROOFS[tone][1];
    }
  }
}

const LEAVES: Record<string, number> = {
  o: C.leafLo,
  l: C.leaf,
  t: C.leafTop,
  h: C.leafHi,
  b: C.trunk,
};
const SMALL_TREE = [".ttt.", "lhhll", "lllll", ".ooo.", "..b.."];
const BIG_TREE = [
  "...ttt...",
  "..thhtt..",
  ".thhtttl.",
  ".thttltl.",
  "lttltlllo",
  "ltlllllol",
  ".lllolloo",
  ".olllooo.",
  "..ooooo..",
  "....bb...",
  "....bb...",
];

/** Trees and headstones: at most one per cell, only where it fits whole. */
function scatter({ px, wx, wy }: View, close: boolean) {
  const tree = close ? BIG_TREE : SMALL_TREE;
  const cell = close ? 16 : 8;
  const wide = tree[0].length;
  const tall = tree.length;
  for (let cy = PAD; cy < N - PAD; cy += cell) {
    for (let cx = PAD; cx < N - PAD; cx += cell) {
      const roll = noise(wx + cx, wy + cy, 7);
      const x = cx + Math.floor(noise(wx + cx, wy + cy, 8) * (cell - wide + 1));
      const y = cy + Math.floor(noise(wx + cx, wy + cy, 9) * (cell - tall + 1));
      const at = (y + (tall >> 1)) * N + x + (wide >> 1);
      if (isWood(px[at]) ? roll < 0.92 : isPark(px[at]) && roll < 0.62) {
        const each = (visit: (i: number, leaf: string) => boolean) =>
          tree.every((row, r) => [...row].every((leaf, c) => visit((y + r) * N + x + c, leaf)));
        if (!each((i) => isPark(px[i]) || isWood(px[i]))) continue;
        each((i, leaf) => {
          if (leaf !== ".") px[i] = LEAVES[leaf];
          return true;
        });
      } else if (isGraves(px[at]) && roll < 0.7) {
        if (![0, 1, N, N + 1, 2 * N, 2 * N + 1].every((o) => isGraves(px[at + o]))) continue;
        px[at] = px[at + 1] = px[at + N] = C.stone;
        px[at + N + 1] = px[at + 2 * N] = px[at + 2 * N + 1] = C.stoneLo;
      }
    }
  }
}
