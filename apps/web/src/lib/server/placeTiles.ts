import { PLACE_TILE_ZOOM, placeKind, samePlaceName, haversineMeters, type Place } from "@sot/core";
import { EXTENT, readTile } from "@/components/map/basemap/mvt";

const TILEJSON_URL = "https://tiles.openfreemap.org/planet";
const TEMPLATE_TTL_MS = 60 * 60 * 1000;
const TIMEOUT_MS = 8_000;

/** Tile addresses carry a build date and old builds expire, so re-read hourly. */
let template: { url: string; at: number } | null = null;

async function getTemplate(fresh = false): Promise<string> {
  if (!fresh && template && Date.now() - template.at < TEMPLATE_TTL_MS) return template.url;
  const res = await fetch(TILEJSON_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`TileJSON ${res.status}`);
  const url: unknown = (await res.json())?.tiles?.[0];
  if (typeof url !== "string") throw new Error("TileJSON lists no tiles");
  template = { url, at: Date.now() };
  return url;
}

const NAMES_M = 80;

/** Everyday places in one map square. Exported apart from the download for tests. */
export function readPlaces(data: ArrayBuffer, x: number, y: number): Place[] {
  const size = 2 ** PLACE_TILE_ZOOM;
  const places: Place[] = [];
  for (const { id, props, parts } of readTile(data, ["poi"]).poi ?? []) {
    const subclass = String(props.subclass ?? "");
    const kind = placeKind(subclass);
    const [px, py] = parts[0] ?? [];
    if (!kind || !id || px === undefined) continue;
    // Squares overlap a little at the edges; each place belongs to one.
    if (px < 0 || py < 0 || px >= EXTENT || py >= EXTENT) continue;
    const named = String(props["name:latin"] ?? props.name ?? "").trim().slice(0, 80);
    const name = named || (subclass === "toilets" ? "Public restroom" : subclass === "fuel" ? "Gas station" : "");
    if (!name) continue;
    const n = Math.PI * (1 - (2 * (y + py / EXTENT)) / size);
    const place: Place = {
      id: `n${id}`,
      name,
      lat: Number(((Math.atan(Math.sinh(n)) * 180) / Math.PI).toFixed(6)),
      lng: Number((((x + px / EXTENT) / size) * 360 - 180).toFixed(6)),
      category: kind[0],
      major: kind[1],
    };
    // A shop is often mapped twice, as a point and as its building.
    const twin = places.some((p) => haversineMeters(p, place) <= NAMES_M && samePlaceName(p.name, place.name));
    if (!twin || subclass === "toilets") places.push(place);
  }
  return places;
}

export async function placesInTile(x: number, y: number): Promise<Place[]> {
  const get = async (fresh: boolean) => {
    const url = (await getTemplate(fresh))
      .replace("{z}", `${PLACE_TILE_ZOOM}`).replace("{x}", `${x}`).replace("{y}", `${y}`);
    return fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  };
  let res = await get(false);
  if (res.status === 404 || res.status === 410) res = await get(true);
  if (res.status === 204) return [];
  if (!res.ok) throw new Error(`tile ${res.status}`);
  return readPlaces(await res.arrayBuffer(), x, y);
}
