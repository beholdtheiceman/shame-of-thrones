/** Decides which names fit on the map and where. Pure: positions are world
 * pixels at the current zoom, and nothing here touches Leaflet or the DOM. */

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Spot {
  /** Unique across the whole map; a name keeps its spot while this stays put. */
  id: string;
  x: number;
  y: number;
  /** Text runs bottom to top, along a street that does. */
  steep?: boolean;
}

export interface Candidate {
  name: string;
  /** Best first. */
  spots: Spot[];
  /** Size of the text, lying flat. */
  w: number;
  h: number;
  /** Clear ground wanted between this and any other name. */
  gapX: number;
  gapY: number;
  /** Shifts [x, y] to try, in order, when a spot is covered. */
  nudges: readonly (readonly [number, number])[];
  /** Distance after which the name may appear again; Infinity for once only. */
  repeat: number;
}

export interface Placed extends Spot {
  candidate: Candidate;
}

export const around = (x: number, y: number, w: number, h: number): Rect => ({
  x0: x - w / 2,
  y0: y - h / 2,
  x1: x + w / 2,
  y1: y + h / 2,
});

export const overlaps = (a: Rect, b: Rect, gapX = 0, gapY = 0) =>
  a.x0 < b.x1 + gapX && b.x0 < a.x1 + gapX && a.y0 < b.y1 + gapY && b.y0 < a.y1 + gapY;

/** Places candidates in order, so earlier ones win. Names stay clear of
 * `obstacles` (thrones, castles, banners) and of each other. Spots outside
 * `view` are ignored. */
export function layoutNames(candidates: Candidate[], obstacles: Rect[], view: Rect): Placed[] {
  const near = obstacles.filter((o) => overlaps(o, view, 200, 50));
  const placed: (Placed & { rect: Rect })[] = [];
  for (const c of candidates) {
    const mine: Spot[] = [];
    for (const spot of c.spots) {
      if (spot.x < view.x0 || spot.x > view.x1 || spot.y < view.y0 || spot.y > view.y1) continue;
      if (mine.some((m) => Math.hypot(m.x - spot.x, m.y - spot.y) < c.repeat)) continue;
      for (const [dx, dy] of c.nudges) {
        const x = spot.x + dx;
        const y = spot.y + dy;
        const rect = spot.steep ? around(x, y, c.h, c.w) : around(x, y, c.w, c.h);
        if (near.some((o) => overlaps(rect, o, 1, 1))) continue;
        const crowded = placed.some((p) =>
          overlaps(rect, p.rect, Math.max(c.gapX, p.candidate.gapX), Math.max(c.gapY, p.candidate.gapY))
        );
        if (crowded) continue;
        placed.push({ ...spot, x, y, rect, candidate: c });
        mine.push(spot);
        break;
      }
    }
  }
  return placed;
}

const ENDINGS: Record<string, string> = {
  Street: "St",
  Avenue: "Ave",
  Road: "Rd",
  Drive: "Dr",
  Boulevard: "Blvd",
  Lane: "Ln",
  Court: "Ct",
  Place: "Pl",
  Circle: "Cir",
  Parkway: "Pkwy",
  Highway: "Hwy",
  Freeway: "Fwy",
  Expressway: "Expy",
  Terrace: "Ter",
  Trail: "Trl",
};
const SIDES: Record<string, string> = { North: "N", South: "S", East: "E", West: "W" };

/** "South Wilmington Street" -> "S Wilmington St". "South Street" -> "South St". */
export function shortStreet(name: string): string {
  const words = name.trim().split(/\s+/);
  let last = words.length - 1;
  if (last > 1 && words[last] in SIDES) words[last] = SIDES[words[last--]];
  if (last > 0 && words[last] in ENDINGS) words[last] = ENDINGS[words[last]];
  if (last > 1 && words[0] in SIDES) words[0] = SIDES[words[0]];
  return words.join(" ");
}
