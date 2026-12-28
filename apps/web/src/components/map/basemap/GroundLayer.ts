import L from "leaflet";
import { Names } from "./names";
import { TILE_ART } from "./paint";
import type { FromWorker, ToWorker } from "./protocol";

/** How long the first bit of ground may take before we call it an outage. */
const FIRST_TILE_TIMEOUT = 12_000;
/** This many failed tiles in a row, with nothing in between, is an outage too. */
const MAX_FAILURES = 8;
const RETRY_DELAYS = [3_000, 10_000, 30_000, 60_000];

export const MIN_ZOOM = 11;
export const MAX_ZOOM = 18;

const link = (href: string, text: string) => `<a href="${href}" target="_blank" rel="noreferrer">${text}</a>`;
const CREDITS = [
  link("https://openfreemap.org", "OpenFreeMap"),
  link("https://www.openmaptiles.org/", "&copy; OpenMapTiles"),
  "Data from " + link("https://www.openstreetmap.org/copyright", "OpenStreetMap"),
].join(" ");

interface Job {
  canvas: HTMLCanvasElement;
  coords: L.Coords;
  /** Set until Leaflet has been told the tile is ready. */
  done: L.DoneCallback | null;
  tries: number;
  timer?: ReturnType<typeof setTimeout>;
}

/** An ordinary Leaflet tile layer whose tiles are little 128px canvases, so
 * Leaflet itself keeps them lined up with the thrones through every drag,
 * pinch and fly-to. Calls `onOutage` once if the map data can't be had. */
export class GroundLayer extends L.GridLayer {
  private worker: Worker | null;
  private names: Names | null = null;
  private jobs = new Map<number, Job>();
  private ids = new WeakMap<HTMLElement, number>();
  private nextId = 1;
  private painted = false;
  private failures = 0;
  private deadline?: ReturnType<typeof setTimeout>;

  /** Throws where workers are missing. A layer is for one use: removing it
   * from the map ends its worker. */
  constructor(private onOutage: () => void) {
    super({
      attribution: CREDITS,
      className: "ground-tiles",
      minZoom: MIN_ZOOM,
      maxZoom: MAX_ZOOM,
      keepBuffer: 3,
      // Load during a drag even on phones; painting happens off the main thread.
      updateWhenIdle: false,
      // ...but not for every zoom level a fly-to passes through.
      updateWhenZooming: false,
    });
    this.worker = new Worker(new URL("./ground.worker.ts", import.meta.url), { type: "module" });
    this.worker.onmessage = ({ data }: MessageEvent<FromWorker>) => this.receive(data);
    this.worker.onerror = () => this.fail();
    this.on("tileunload", ({ tile }: L.TileEvent) => this.forget(tile));
  }

  onAdd(map: L.Map): this {
    this.deadline = setTimeout(() => this.fail(), FIRST_TILE_TIMEOUT);
    this.names = new Names(map);
    window.addEventListener("online", this.retryAll);
    return super.onAdd(map);
  }

  onRemove(map: L.Map): this {
    window.removeEventListener("online", this.retryAll);
    clearTimeout(this.deadline);
    this.worker?.terminate();
    this.worker = null;
    this.names?.remove();
    this.names = null;
    for (const job of this.jobs.values()) clearTimeout(job.timer);
    this.jobs.clear();
    return super.onRemove(map);
  }

  protected createTile(coords: L.Coords, done: L.DoneCallback): HTMLElement {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = TILE_ART;
    const id = this.nextId++;
    this.ids.set(canvas, id);
    this.jobs.set(id, { canvas, coords, done, tries: 0 });
    this.request(id);
    return canvas;
  }

  private post(message: ToWorker) {
    this.worker?.postMessage(message);
  }

  private request(id: number) {
    const job = this.jobs.get(id);
    if (!job) return;
    clearTimeout(job.timer);
    job.timer = undefined;
    const { z, x, y } = job.coords;
    this.post({ type: "paint", id, z, x, y });
  }

  private forget(tile: HTMLElement) {
    const id = this.ids.get(tile);
    if (id === undefined) return;
    clearTimeout(this.jobs.get(id)?.timer);
    if (this.jobs.delete(id)) this.post({ type: "cancel", id });
  }

  private receive(message: FromWorker) {
    if (message.type === "names") {
      this.names?.add(message.names);
      return;
    }
    if (message.type === "dead") {
      // Once there is ground on screen, a missing service only means retrying.
      if (!this.painted) this.fail();
      return;
    }
    const job = this.jobs.get(message.id);
    if (!job) return;
    job.canvas
      .getContext("2d")
      ?.putImageData(new ImageData(new Uint8ClampedArray(message.pixels), TILE_ART, TILE_ART), 0, 0);
    job.done?.(undefined, job.canvas);
    job.done = null;
    if (message.ok) {
      this.painted = true;
      this.failures = 0;
      clearTimeout(this.deadline);
      this.jobs.delete(message.id);
      return;
    }
    // Offline is not an outage: the street map couldn't load either.
    if (++this.failures >= MAX_FAILURES && navigator.onLine) {
      this.fail();
      return;
    }
    const delay = RETRY_DELAYS[Math.min(job.tries++, RETRY_DELAYS.length - 1)];
    job.timer = setTimeout(() => this.request(message.id), delay);
  }

  private retryAll = () => {
    this.failures = 0;
    for (const [id, job] of this.jobs) if (job.timer) this.request(id);
  };

  private fail() {
    clearTimeout(this.deadline);
    // Not from inside a Leaflet or worker callback: this ends in our own removal.
    if (this.worker) queueMicrotask(this.onOutage);
  }
}
