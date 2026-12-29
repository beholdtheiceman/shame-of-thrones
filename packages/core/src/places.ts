import { haversineMeters } from "./geo";
import type { ThroneCategory } from "./types";

/** Everyday places that may have a restroom, read from the same OpenStreetMap
 * tiles the map is drawn from. Nothing about them is stored until a player
 * rates one or reports that it has no restroom. */

/** Place data comes in map squares of this zoom. */
export const PLACE_TILE_ZOOM = 14;

export interface Place {
  /** Stable OpenStreetMap-based id. */
  id: string;
  name: string;
  lat: number;
  lng: number;
  category: ThroneCategory;
  /** Worth showing before you zoom in to street level. */
  major: boolean;
}

const KINDS: Record<string, [ThroneCategory, boolean]> = {
  toilets: ["other", true],
  fuel: ["gas_station", true],
  library: ["library", true],
  supermarket: ["retail", true],
  mall: ["retail", true],
  department_store: ["retail", true],
  doityourself: ["retail", true],
  park: ["park", true],
  townhall: ["municipal", true],
  community_centre: ["municipal", true],
  bus_station: ["transit", true],
  ferry_terminal: ["transit", true],
  station: ["transit", true],
  museum: ["other", true],
  zoo: ["other", true],
  cinema: ["other", true],
  theatre: ["other", true],
  convenience: ["retail", false],
  hardware: ["retail", false],
  books: ["retail", false],
  arts_centre: ["other", false],
  cafe: ["cafe", false],
  fast_food: ["restaurant", false],
  food_court: ["restaurant", false],
  restaurant: ["restaurant", false],
  bar: ["other", false],
  pub: ["other", false],
  biergarten: ["other", false],
};

export const placeKind = (subclass: string): [ThroneCategory, boolean] | null =>
  Object.hasOwn(KINDS, subclass) ? KINDS[subclass] : null;

const PLACE_REF = /^place:(\d{1,5})\/(\d{1,5})\/([a-z]\d{1,20})$/;

/** What a place is called before it becomes a throne: its map square and id, so
 * the server can look it up again instead of trusting the browser. */
export const placeRef = (x: number, y: number, id: string): string => `place:${x}/${y}/${id}`;

export function parsePlaceRef(ref: string): { x: number; y: number; id: string } | null {
  const m = PLACE_REF.exec(ref);
  if (!m) return null;
  const [x, y] = [Number(m[1]), Number(m[2])];
  const n = 2 ** PLACE_TILE_ZOOM;
  return x < n && y < n ? { x, y, id: m[3] } : null;
}

const plainName = (name: string) =>
  name.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/^the\s+/, "").replace(/[^\p{L}\p{N}]/gu, "");

export function samePlaceName(a: string, b: string): boolean {
  const [x, y] = [plainName(a), plainName(b)];
  if (!x || !y) return false;
  if (x === y) return true;
  const [short, long] = x.length < y.length ? [x, y] : [y, x];
  return short.length >= 5 && long.includes(short);
}

const SAME_NAME_M = 120;
const UNNAMED = "Public restroom";
const UNNAMED_M = 30;

/** Is this place already on the map as a throne, or known to have no restroom? */
export function isKnownPlace(
  place: Pick<Place, "id" | "name" | "lat" | "lng">,
  known: { placeId?: string | null; name: string; lat: number; lng: number }[]
): boolean {
  return known.some((k) => {
    if (k.placeId && k.placeId === place.id) return true;
    // Cheap reject before the trigonometry: about 200 m either way.
    if (Math.abs(k.lat - place.lat) > 0.002 || Math.abs(k.lng - place.lng) > 0.004) return false;
    const meters = haversineMeters(k, place);
    if (place.name === UNNAMED) return meters <= UNNAMED_M;
    return meters <= SAME_NAME_M && samePlaceName(k.name, place.name);
  });
}

/** How close counts as being there. Big places are one dot in the middle of
 * their map data, and the restroom can be a good walk from that dot. */
export function proximityRadius(throne: { category: ThroneCategory; listed?: boolean }): number {
  if (!throne.listed) return 75; // a player put this pin right on it
  if (throne.category === "park") return 400;
  if (throne.category === "retail" || throne.category === "transit") return 150;
  return 75;
}
