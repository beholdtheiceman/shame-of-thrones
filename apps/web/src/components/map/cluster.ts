/** Where the throne markers go. Pure: everything is in Web Mercator "world
 * pixels" at a whole zoom level, so nothing here moves when the map is panned. */

export interface Point {
  x: number;
  y: number;
}

export interface Placed {
  id: string;
  lat: number;
  lng: number;
}

/** One marker: a lone throne, or a castle holding several. */
export interface MarkerGroup<T extends Placed> extends Point {
  members: T[];
}

/** From this zoom up there are no castles: every throne has its own marker. */
export const UNCLUSTER_ZOOM = 18;

/** Markers closer than this (both ways, CSS px) would draw over each other. */
const CLUSTER_DX = 40;
const CLUSTER_DY = 44;

/** Past castle zoom, thrones closer than this are fanned out so each can be tapped. */
const SPREAD_GAP = 30;

/** The selected throne's frame needs this much clear space around it. */
const SELECTED_DX = 54;
const SELECTED_DY = 60;

export function project(lat: number, lng: number, zoom: number): Point {
  const size = 256 * 2 ** zoom;
  const sin = Math.sin((lat * Math.PI) / 180);
  return {
    x: ((lng + 180) / 360) * size,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size,
  };
}

export function unproject({ x, y }: Point, zoom: number): [number, number] {
  const size = 256 * 2 ** zoom;
  const n = Math.PI * (1 - (2 * y) / size);
  return [(Math.atan(Math.sinh(n)) * 180) / Math.PI, (x / size) * 360 - 180];
}

const byId = (a: Placed, b: Placed) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** All index pairs (i < j) within dx/dy of each other, nearest first. */
function closePairs(points: Point[], dx: number, dy: number): [number, number][] {
  const cells = new Map<string, number[]>();
  const found: { i: number; j: number; d: number }[] = [];
  points.forEach((p, j) => {
    const cx = Math.floor(p.x / dx);
    const cy = Math.floor(p.y / dy);
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        for (const i of cells.get(`${cx + ox},${cy + oy}`) ?? []) {
          const ax = Math.abs(points[i].x - p.x);
          const ay = Math.abs(points[i].y - p.y);
          if (ax < dx && ay < dy) found.push({ i, j, d: (ax / dx) ** 2 + (ay / dy) ** 2 });
        }
      }
    }
    const key = `${cx},${cy}`;
    const cell = cells.get(key);
    if (cell) cell.push(j);
    else cells.set(key, [j]);
  });
  return found.sort((a, b) => a.d - b.d || a.i - b.i || a.j - b.j).map((f) => [f.i, f.j]);
}

function centroid(points: Point[]): Point {
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
  }
  return { x: x / points.length, y: y / points.length };
}

/** Merge the nearest overlapping markers until none overlap. */
function cluster<T extends Placed>(items: T[], zoom: number): MarkerGroup<T>[] {
  let groups: MarkerGroup<T>[] = items.map((t) => ({ ...project(t.lat, t.lng, zoom), members: [t] }));
  for (;;) {
    const pairs = closePairs(groups, CLUSTER_DX, CLUSTER_DY);
    if (pairs.length === 0) return groups;
    const used = new Set<number>();
    const merged: MarkerGroup<T>[] = [];
    for (const [i, j] of pairs) {
      if (used.has(i) || used.has(j)) continue;
      used.add(i).add(j);
      const a = groups[i];
      const b = groups[j];
      const n = a.members.length + b.members.length;
      merged.push({
        x: (a.x * a.members.length + b.x * b.members.length) / n,
        y: (a.y * a.members.length + b.y * b.members.length) / n,
        members: [...a.members, ...b.members].sort(byId),
      });
    }
    groups = [...groups.filter((_, i) => !used.has(i)), ...merged];
  }
}

/** No castles: fan out any thrones that sit (nearly) on the same spot. */
function spread<T extends Placed>(items: T[], zoom: number): MarkerGroup<T>[] {
  const truth = items.map((t) => project(t.lat, t.lng, zoom));
  const at = truth.map((p) => ({ ...p }));
  const parent = items.map((_, i) => i);
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])));

  // A fan can land on a bystander, which then joins it on the next pass.
  for (let pass = 0; pass < 6; pass++) {
    let changed = false;
    for (const [i, j] of closePairs(at, SPREAD_GAP, SPREAD_GAP)) {
      if (root(i) !== root(j)) {
        parent[root(j)] = root(i);
        changed = true;
      }
    }
    if (!changed) break;
    const fans = new Map<number, number[]>();
    items.forEach((_, i) => {
      const r = root(i);
      fans.set(r, [...(fans.get(r) ?? []), i]);
    });
    for (const fan of fans.values()) {
      if (fan.length < 2) continue;
      fan.sort((a, b) => byId(items[a], items[b]));
      const c = centroid(fan.map((i) => truth[i]));
      // Neighbours on the ring end up a little over SPREAD_GAP apart.
      const radius = (SPREAD_GAP * 1.2) / (2 * Math.sin(Math.PI / fan.length));
      fan.forEach((i, k) => {
        const angle = (2 * Math.PI * k) / fan.length;
        at[i] = { x: c.x + radius * Math.cos(angle), y: c.y + radius * Math.sin(angle) };
      });
    }
  }
  return items.map((t, i) => ({ ...at[i], members: [t] }));
}

const cache = new WeakMap<readonly Placed[], Map<string, MarkerGroup<Placed>[]>>();

/** Markers for every throne at this zoom. Cached per data set, so the throne
 * and banner layers share one answer and panning costs nothing. */
export function layoutThrones<T extends Placed>(
  thrones: T[],
  zoom: number,
  unclusterZoom: number = UNCLUSTER_ZOOM
): MarkerGroup<T>[] {
  let byZoom = cache.get(thrones);
  if (!byZoom) cache.set(thrones, (byZoom = new Map()));
  const key = `${zoom}/${unclusterZoom}`;
  let groups = byZoom.get(key) as MarkerGroup<T>[] | undefined;
  if (!groups) {
    const sorted = [...thrones].sort(byId);
    groups = zoom >= unclusterZoom ? spread(sorted, zoom) : cluster(sorted, zoom);
    byZoom.set(key, groups as MarkerGroup<Placed>[]);
  }
  return groups;
}

/** Pull the selected throne out of its castle, and move what is left of the
 * castle clear of the selection frame. Other markers stay exactly put. */
export function revealSelected<T extends Placed>(
  groups: MarkerGroup<T>[],
  selectedId: string | null,
  zoom: number
): MarkerGroup<T>[] {
  const home = groups.find((g) => g.members.some((m) => m.id === selectedId));
  if (!home || home.members.length === 1) return groups;
  const selected = home.members.find((m) => m.id === selectedId)!;
  const rest = home.members.filter((m) => m !== selected);
  const at = project(selected.lat, selected.lng, zoom);
  let { x, y } = rest.length === 1 ? project(rest[0].lat, rest[0].lng, zoom) : home;
  const dx = x - at.x;
  const dy = y - at.y;
  if (Math.abs(dx) < SELECTED_DX && Math.abs(dy) < SELECTED_DY) {
    // Push straight out along the current direction (rightwards if stacked).
    const [ux, uy] = dx === 0 && dy === 0 ? [1, 0] : [dx, dy];
    const k = Math.min(SELECTED_DX / Math.abs(ux), SELECTED_DY / Math.abs(uy));
    x = at.x + ux * k;
    y = at.y + uy * k;
  }
  return [
    ...groups.filter((g) => g !== home),
    { x, y, members: rest },
    { ...at, members: [selected] },
  ];
}

/** The first zoom past `zoom` at which these thrones are no longer one castle. */
export function splitZoom(
  members: Placed[],
  zoom: number,
  unclusterZoom: number = UNCLUSTER_ZOOM
): number {
  for (let z = zoom + 1; z < unclusterZoom; z++) {
    if (cluster(members, z).length > 1) return z;
  }
  return Math.max(unclusterZoom, zoom + 1);
}
