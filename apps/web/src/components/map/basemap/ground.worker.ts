import { paintTile } from "./paint";
import type { FromWorker, ToWorker } from "./protocol";
import type { Trouble } from "./retry";
import { readScene, type Scene } from "./scene";

/** Downloads vector tiles and paints them off the main thread, so dragging the
 * map never waits on the painter. */

const TILEJSON_URL = "https://tiles.openfreemap.org/planet";
/** The service stops here; closer zooms magnify these tiles. */
const MAX_DATA_ZOOM = 14;
/** Give up on a download when nothing has arrived for this long. A slow one
 * that is still trickling in is left alone. */
const STALL = 15_000;
/** Parsed tiles kept in memory. A phone screen shows about a dozen. */
const KEEP_SCENES = 32;

const send = (message: FromWorker, transfer: Transferable[] = []) =>
  (self as unknown as { postMessage(m: FromWorker, t: Transferable[]): void }).postMessage(message, transfer);

/** The service answered, but not with what we asked for. */
class ServerError extends Error {}

async function get(url: string, abort = new AbortController()): Promise<{ status: number; body: Uint8Array<ArrayBuffer> }> {
  let timer: ReturnType<typeof setTimeout>;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => abort.abort(), STALL);
  };
  alive();
  try {
    const res = await fetch(url, { signal: abort.signal });
    const chunks: Uint8Array[] = [];
    let size = 0;
    const reader = res.body?.getReader();
    while (reader) {
      alive();
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
    }
    const body = new Uint8Array(size);
    let at = 0;
    for (const chunk of chunks) {
      body.set(chunk, at);
      at += chunk.length;
    }
    return { status: res.status, body };
  } finally {
    clearTimeout(timer!);
  }
}

/** The tile address carries a build date and old builds expire, so it is read
 * from the TileJSON each time and read again if tiles start going missing. */
let template: Promise<string> | null = null;
let templateReadAt = 0;

async function readTemplate(): Promise<string> {
  templateReadAt = Date.now();
  const { status, body } = await get(TILEJSON_URL);
  if (status !== 200) throw new ServerError(`TileJSON ${status}`);
  let url: unknown;
  try {
    url = JSON.parse(new TextDecoder().decode(body))?.tiles?.[0];
  } catch {
    // A hotel sign-in page, say. Reported below.
  }
  if (typeof url !== "string") throw new ServerError("TileJSON lists no tiles");
  return url;
}

function getTemplate(): Promise<string> {
  template ??= readTemplate().catch((error) => {
    template = null;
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

async function download(z: number, x: number, y: number, abort: AbortController): Promise<Scene> {
  const url = async () =>
    (await getTemplate()).replace("{z}", `${z}`).replace("{x}", `${x}`).replace("{y}", `${y}`);
  let res = await get(await url(), abort);
  if ((res.status === 404 || res.status === 410) && Date.now() - templateReadAt > 60_000) {
    template = null;
    res = await get(await url(), abort);
  }
  if (res.status < 200 || res.status > 299) throw new ServerError(`tile ${res.status}`);
  const scene = readScene(res.body.buffer);
  if (scene.places.length || scene.streets.length) {
    send({ type: "names", z, x, y, places: scene.places, streets: scene.streets });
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
    const fresh: Entry = { ready: null, waiting: 0, abort, scene: download(z, x, y, abort) };
    fresh.scene
      .then((scene) => (fresh.ready = scene))
      .catch(() => {
        if (scenes.get(key) === fresh) scenes.delete(key);
      });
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
  let trouble: Trouble | null = null;
  try {
    scene = await entry.scene;
  } catch (error) {
    trouble = error instanceof ServerError ? "server" : "network";
    [scene, from] = standIn(dataZoom, dx, dy);
  }
  if (!jobs.delete(id)) return; // scrolled away while loading
  entry.waiting--;
  if (trouble && !scene) {
    send({ type: "tile", id, ok: false, pixels: null, trouble });
    return;
  }
  let pixels: ArrayBuffer;
  try {
    pixels = paintTile(scene, z, x, y, from).buffer;
  } catch {
    // Odd data in one tile shouldn't leave a hole: bare ground, and no retry.
    pixels = paintTile(null, z, x, y, z).buffer;
  }
  send(trouble ? { type: "tile", id, ok: false, pixels, trouble } : { type: "tile", id, ok: true, pixels }, [pixels]);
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
