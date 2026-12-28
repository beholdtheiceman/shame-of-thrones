import { EXTENT } from "./mvt";
import { paintTile } from "./paint";
import type { FromWorker, ToWorker } from "./protocol";
import { readScene, type Scene } from "./scene";

/** Downloads vector tiles and paints them off the main thread, so dragging the
 * map never waits on the painter. */

const TILEJSON_URL = "https://tiles.openfreemap.org/planet";
/** The service stops here; closer zooms magnify these tiles. */
const MAX_DATA_ZOOM = 14;
const TILEJSON_TIMEOUT = 8000;
const TILE_TIMEOUT = 15000;
/** Parsed tiles kept in memory. A phone screen shows about a dozen. */
const KEEP_SCENES = 32;

const send = (message: FromWorker, transfer: Transferable[] = []) =>
  (self as unknown as { postMessage(m: FromWorker, t: Transferable[]): void }).postMessage(message, transfer);

/** The tile address carries a build date and old builds expire, so it is read
 * from the TileJSON each time and read again if tiles start going missing. */
let template: Promise<string> | null = null;
let templateReadAt = 0;

async function readTemplate(): Promise<string> {
  templateReadAt = Date.now();
  const res = await fetch(TILEJSON_URL, { signal: AbortSignal.timeout(TILEJSON_TIMEOUT) });
  if (!res.ok) throw new Error(`TileJSON ${res.status}`);
  const url = (await res.json())?.tiles?.[0];
  if (typeof url !== "string") throw new Error("TileJSON lists no tiles");
  return url;
}

function getTemplate(): Promise<string> {
  template ??= readTemplate().catch((error) => {
    template = null;
    send({ type: "dead" });
    throw error;
  });
  return template;
}

interface Entry {
  scene: Promise<Scene>;
  ready: Scene | null;
  waiting: number;
  abort: AbortController;
}
const scenes = new Map<string, Entry>();

async function download(z: number, x: number, y: number, signal: AbortSignal): Promise<Scene> {
  const url = async () =>
    (await getTemplate()).replace("{z}", `${z}`).replace("{x}", `${x}`).replace("{y}", `${y}`);
  let res = await fetch(await url(), { signal });
  if ((res.status === 404 || res.status === 410) && Date.now() - templateReadAt > 60_000) {
    template = null;
    res = await fetch(await url(), { signal });
  }
  if (!res.ok) throw new Error(`tile ${res.status}`);
  const scene = readScene(await res.arrayBuffer());
  if (scene.places.length) {
    const n = 2 ** z;
    send({
      type: "names",
      names: scene.places.map((p) => {
        const my = Math.PI * (1 - (2 * (y + p.y / EXTENT)) / n);
        return {
          name: p.name,
          kind: p.kind,
          rank: p.rank,
          lat: (Math.atan(Math.sinh(my)) * 180) / Math.PI,
          lng: ((x + p.x / EXTENT) / n) * 360 - 180,
        };
      }),
    });
  }
  return scene;
}

function getEntry(z: number, x: number, y: number): Entry {
  const key = `${z}/${x}/${y}`;
  let entry = scenes.get(key);
  if (entry) {
    scenes.delete(key); // re-added below, so the map stays in least-recently-used order
  } else {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), TILE_TIMEOUT);
    const fresh: Entry = { ready: null, waiting: 0, abort, scene: download(z, x, y, abort.signal) };
    fresh.scene
      .then((scene) => (fresh.ready = scene))
      .catch(() => {
        if (scenes.get(key) === fresh) scenes.delete(key);
      })
      .finally(() => clearTimeout(timer));
    entry = fresh;
  }
  scenes.set(key, entry);
  for (const [oldKey, old] of scenes) {
    if (scenes.size <= KEEP_SCENES) break;
    if (old.ready) scenes.delete(oldKey);
  }
  return entry;
}

/** The nearest zoomed-out tile already in memory, for when the right one fails. */
function standIn(z: number, x: number, y: number): [Scene | null, number] {
  for (let up = z; up >= 0; up--) {
    const scene = scenes.get(`${up}/${x >> (z - up)}/${y >> (z - up)}`)?.ready;
    if (scene) return [scene, up];
  }
  return [null, z];
}

const jobs = new Map<number, Entry>();

async function paint(id: number, z: number, x: number, y: number) {
  const dataZoom = Math.min(z, MAX_DATA_ZOOM);
  const n = 2 ** dataZoom;
  const up = z - dataZoom;
  const dx = (((x >> up) % n) + n) % n;
  const dy = y >> up;
  const entry = getEntry(dataZoom, dx, dy);
  entry.waiting++;
  jobs.set(id, entry);
  let scene: Scene | null = null;
  let from = dataZoom;
  let ok = true;
  try {
    scene = await entry.scene;
  } catch {
    ok = false;
    [scene, from] = standIn(dataZoom, dx, dy);
  }
  if (!jobs.delete(id)) return; // scrolled away while loading
  entry.waiting--;
  let pixels: ArrayBuffer;
  try {
    pixels = paintTile(scene, z, x, y, from).buffer;
  } catch {
    // Odd data in one tile shouldn't leave a hole: bare ground, and no retry.
    pixels = paintTile(null, z, x, y, z).buffer;
  }
  send({ type: "tile", id, pixels, ok }, [pixels]);
}

self.onmessage = ({ data }: MessageEvent<ToWorker>) => {
  if (data.type === "paint") {
    void paint(data.id, data.z, data.x, data.y);
    return;
  }
  const entry = jobs.get(data.id);
  if (!entry) return;
  jobs.delete(data.id);
  // Nobody is looking at this tile any more, so stop spending data on it.
  if (--entry.waiting === 0 && !entry.ready) {
    entry.abort.abort();
    for (const [key, value] of scenes) if (value === entry) scenes.delete(key);
  }
};
