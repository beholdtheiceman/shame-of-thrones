/** Pure geometry for territory borders and banner spots, in world pixels. */

import type { Point } from "./cluster";

export interface Box extends Point {
  w: number;
  h: number;
}

export function center(ring: Point[]): Point {
  return {
    x: ring.reduce((sum, p) => sum + p.x, 0) / ring.length,
    y: ring.reduce((sum, p) => sum + p.y, 0) / ring.length,
  };
}

/** Distance from the center to the nearest edge. */
export function inradius(ring: Point[]): number {
  const c = center(ring);
  let best = Infinity;
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    const cross = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
    best = Math.min(best, cross / Math.hypot(b.x - a.x, b.y - a.y));
  });
  return best;
}

/** Shrink a (near regular) hexagon so each edge moves `by` px inwards. Borders
 * drawn this way stay inside their own fief, where a neighbour can't cover them. */
export function inset(ring: Point[], by: number): Point[] {
  const c = center(ring);
  const k = Math.max(0, 1 - by / inradius(ring));
  return ring.map((p) => ({ x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k }));
}

/** Each edge once, however many fiefs share it, so dashes don't fill each other in. */
export function uniqueEdges(rings: [number, number][][]): [number, number][][] {
  const edges = new Map<string, [number, number][]>();
  for (const ring of rings) {
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      const ends = [a, b].map((p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`).sort();
      edges.set(ends.join("|"), [a, b]);
    });
  }
  return [...edges.values()];
}

const overlap = (a: Box, b: Box) =>
  Math.max(0, (a.w + b.w) / 2 - Math.abs(a.x - b.x)) *
  Math.max(0, (a.h + b.h) / 2 - Math.abs(a.y - b.y));

/** A spot for a banner: the fief center if it is free, else the nearest clear
 * spot inside the fief, else wherever covers the least. */
export function placeBanner(
  ring: Point[],
  size: { w: number; h: number },
  markers: Box[]
): Point {
  const c = center(ring);
  // The banner's center may come as near an edge as half its narrow side.
  const reach = inradius(ring) - Math.min(size.w, size.h) / 2;
  let best = c;
  let bestCover = Infinity;
  for (let r = 0; r <= Math.max(0, reach); r += 8) {
    const steps = r === 0 ? 1 : 16;
    for (let i = 0; i < steps; i++) {
      // Start above the center and work round clockwise.
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / steps;
      const spot = { x: c.x + r * Math.cos(angle), y: c.y + r * Math.sin(angle) };
      const cover = markers.reduce((sum, m) => sum + overlap({ ...spot, ...size }, m), 0);
      if (cover === 0) return spot;
      if (cover < bestCover) {
        best = spot;
        bestCover = cover;
      }
    }
  }
  return best;
}
