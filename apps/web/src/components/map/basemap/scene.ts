import { readTile, type Feature } from "./mvt";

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
  kind: string;
  rank: number;
  /** Position inside the tile, in tile units. */
  x: number;
  y: number;
}

export interface Scene {
  areas: Shape<AreaKind>[];
  ways: Shape<WayKind>[];
  buildings: Shape<"building">[];
  places: Place[];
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
] as const;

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

export function readScene(data: ArrayBuffer): Scene {
  const layers = readTile(data, LAYERS);
  const scene: Scene = { areas: [], ways: [], buildings: [], places: [] };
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
  for (const f of layers.place ?? []) {
    const name = f.props["name:latin"] || f.props.name;
    if (f.type !== 1 || !name || !f.parts.length) continue;
    scene.places.push({
      name: String(name),
      kind: String(f.props.class),
      rank: Number(f.props.rank) || 99,
      x: f.parts[0][0],
      y: f.parts[0][1],
    });
  }
  return scene;
}
