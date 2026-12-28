import { EXTENT, readTile, type Feature } from "./mvt";

/** What a vector tile means to the painter: OpenMapTiles classes boiled down to
 * the few things the pixel map draws. */

export type AreaKind = "park" | "wood" | "grass" | "graves" | "water" | "pool";
export type WayKind =
  | "highway"
  | "primary"
  | "secondary"
  | "tertiary"
  | "minor"
  | "service"
  | "aisle"
  | "path"
  | "rail"
  | "siding"
  | "river"
  | "creek"
  | "brook";

export interface Shape<K> {
  kind: K;
  parts: number[][];
  /** minX, minY, maxX, maxY in tile units, for culling when overzoomed. */
  box: [number, number, number, number];
  /** Stable per-feature number, for picking roof colors. */
  seed: number;
  ramp: boolean;
}

export interface Place {
  name: string;
  /** An OpenMapTiles place class, or "park". */
  kind: string;
  rank: number;
  /** For parks: side of a square with the park's area, in tile units. */
  size: number;
  /** Position inside the tile, in tile units. */
  x: number;
  y: number;
}

export interface Street {
  name: string;
  /** 0 for the biggest roads, up to 3 for side streets. */
  weight: number;
  /** Longest unbroken stretch, in tile units. */
  length: number;
  /** Flat [x, y, steep, ...]: points along the street that could hold its name. */
  spots: number[];
}

export interface Scene {
  areas: Shape<AreaKind>[];
  ways: Shape<WayKind>[];
  buildings: Shape<"building">[];
  places: Place[];
  streets: Street[];
}

const LAYERS = [
  "landcover",
  "landuse",
  "park",
  "water",
  "waterway",
  "transportation",
  "building",
  "place",
  "poi",
  "transportation_name",
] as const;

const STREETS: Record<string, number> = {
  motorway: 0,
  trunk: 0,
  primary: 0,
  secondary: 1,
  tertiary: 2,
  minor: 3,
};
/** Distance between the points that could hold a street's name, in tile units
 * (32 CSS px at zoom 16). */
const SPOT_STEP = 128;

const GREENS = new Set(["park", "garden", "village_green", "recreation_ground", "golf_course"]);
const WAYS: Record<string, WayKind> = {
  motorway: "highway",
  trunk: "highway",
  primary: "primary",
  secondary: "secondary",
  tertiary: "tertiary",
  minor: "minor",
  busway: "minor",
  service: "service",
  track: "path",
  path: "path",
  rail: "rail",
};

function areaKind(layer: string, f: Feature): AreaKind | null {
  const { class: cls, subclass } = f.props;
  if (layer === "park") return "park";
  if (layer === "water") return cls === "swimming_pool" ? "pool" : "water";
  if (layer === "landuse") return cls === "cemetery" ? "graves" : null;
  if (cls === "wood") return "wood";
  if (cls === "grass") return GREENS.has(String(subclass)) ? "park" : "grass";
  return null;
}

function wayKind(layer: string, f: Feature): WayKind | null {
  const p = f.props;
  if (p.brunnel === "tunnel") return null; // culverts and underpasses
  if (layer === "waterway") {
    if (p.class === "river") return "river";
    // Raleigh has a brook behind every cul-de-sac; only named ones get full billing.
    return p.name || p["name:latin"] || p.class === "canal" ? "creek" : "brook";
  }
  const kind = WAYS[String(p.class)] ?? null;
  if (kind === "rail" && p.service) return "siding";
  if (kind === "service" && p.service && p.service !== "alley") return "aisle";
  return kind;
}

function shape<K>(kind: K, f: Feature): Shape<K> {
  const box: Shape<K>["box"] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const part of f.parts) {
    for (let i = 0; i < part.length; i += 2) {
      if (part[i] < box[0]) box[0] = part[i];
      if (part[i] > box[2]) box[2] = part[i];
      if (part[i + 1] < box[1]) box[1] = part[i + 1];
      if (part[i + 1] > box[3]) box[3] = part[i + 1];
    }
  }
  const seed = f.id || Math.abs(Math.round(box[0] + box[2]) * 31 + Math.round(box[1] + box[3]));
  return { kind, parts: f.parts, box, seed, ramp: f.props.ramp === 1 || f.props.ramp === true };
}

/** Area of the green patch around a point, or 0 if it isn't on one. */
function parkSize(areas: Shape<AreaKind>[], x: number, y: number): number {
  let best = 0;
  for (const { kind, box, parts } of areas) {
    if (kind === "water" || kind === "pool" || kind === "graves") continue;
    if (x < box[0] || x > box[2] || y < box[1] || y > box[3]) continue;
    let inside = false;
    let area = 0;
    for (const p of parts) {
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        area += p[j] * p[i + 1] - p[i] * p[j + 1];
        if (p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) {
          inside = !inside;
        }
      }
    }
    if (inside) best = Math.max(best, Math.abs(area) / 2);
  }
  return Math.sqrt(best);
}

function addStreet(streets: Map<string, Street>, f: Feature, name: string, weight: number) {
  let street = streets.get(name);
  if (!street) streets.set(name, (street = { name, weight, length: 0, spots: [] }));
  street.weight = Math.min(street.weight, weight);
  for (const part of f.parts) {
    let walked = 0;
    let next = SPOT_STEP / 2;
    for (let i = 0; i + 3 < part.length; i += 2) {
      const dx = part[i + 2] - part[i];
      const dy = part[i + 3] - part[i + 1];
      const run = Math.hypot(dx, dy);
      for (; next <= walked + run; next += SPOT_STEP) {
        const t = (next - walked) / run;
        const x = part[i] + dx * t;
        const y = part[i + 1] + dy * t;
        // The buffer around a tile belongs to its neighbour.
        if (x < 0 || y < 0 || x >= EXTENT || y >= EXTENT) continue;
        street.spots.push(x, y, Math.abs(dy) > Math.abs(dx) * 2.4 ? 1 : 0);
      }
      walked += run;
    }
    street.length = Math.max(street.length, walked);
  }
}

export function readScene(data: ArrayBuffer): Scene {
  const layers = readTile(data, LAYERS);
  const scene: Scene = { areas: [], ways: [], buildings: [], places: [], streets: [] };
  for (const layer of ["landcover", "landuse", "park", "water"]) {
    for (const f of layers[layer] ?? []) {
      const kind = f.type === 3 ? areaKind(layer, f) : null;
      if (kind) scene.areas.push(shape(kind, f));
    }
  }
  for (const layer of ["waterway", "transportation"]) {
    for (const f of layers[layer] ?? []) {
      const kind = f.type === 2 ? wayKind(layer, f) : null;
      if (kind) scene.ways.push(shape(kind, f));
    }
  }
  for (const f of layers.building ?? []) {
    if (f.type === 3) scene.buildings.push(shape("building", f));
  }
  // Neighborhoods come from `place`. City parks are named in `poi`; nature
  // reserves and state parks in `park`, on points beside their polygons.
  for (const layer of ["place", "park", "poi"]) {
    for (const f of layers[layer] ?? []) {
      const name = f.props["name:latin"] || f.props.name;
      if (f.type !== 1 || !name || !f.parts.length) continue;
      if (layer === "poi" && f.props.subclass !== "park") continue;
      const [x, y] = f.parts[0];
      scene.places.push({
        name: String(name),
        kind: layer === "place" ? String(f.props.class) : "park",
        rank: Number(f.props.rank) || 99,
        size: layer === "place" ? 0 : parkSize(scene.areas, x, y),
        x,
        y,
      });
    }
  }
  const streets = new Map<string, Street>();
  for (const f of layers.transportation_name ?? []) {
    const name = f.props["name:latin"] || f.props.name;
    const weight = STREETS[String(f.props.class)];
    if (f.type === 2 && name && weight !== undefined) addStreet(streets, f, String(name), weight);
  }
  scene.streets = [...streets.values()].filter((street) => street.spots.length);
  return scene;
}
