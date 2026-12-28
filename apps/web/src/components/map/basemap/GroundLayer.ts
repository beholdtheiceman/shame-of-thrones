import L from "leaflet";
import { Names } from "./names";
import { TILE_ART } from "./paint";
import type { FromWorker, ToWorker } from "./protocol";
import { RetryRounds, type Trouble } from "./retry";

/** How long the map may stay bare before something else should be shown. */
const PATIENCE = 12_000;
/** Or this many failed tiles before the first good one. */
const EARLY_FAILURES = 4;
/** Share of the view that must be ready before we take over from a stand-in. */
const ENOUGH = 0.75;
/** Keep in step with the .ground-tiles transition in globals.css. */
const FADE = 400;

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
  failed: boolean;
}

/** An ordinary Leaflet tile layer whose tiles are little 128px canvases, so
 * Leaflet itself keeps them lined up with the thrones through every drag,
 * pinch and fly-to.
 *
 * It never gives up. If the first ground is slow or fails it calls
 * `onStandIn(true)`, hides, and keeps trying; when it has most of the view it
 * fades in and calls `onStandIn(false)`. Once shown, it stays. */
export class GroundLayer extends L.GridLayer {
  private worker: Worker | null = null;
  private names: Names | null = null;
  /** Tiles still wanted, and tiles painted from real data. */
  private jobs = new Map<number, Job>();
  private ready = new Map<number, L.Coords>();
  private ids = new WeakMap<HTMLElement, number>();
  private nextId = 1;
  private painted = false;
  private waiting = false;
  private patience?: ReturnType<typeof setTimeout>;
  private handover?: ReturnType<typeof setTimeout>;
  private rounds = new RetryRounds(
    (probe) => this.retry(probe),
    () => !document.hidden
  );

  /** Throws where workers are missing. A layer is for one use: removing it
   * from the map ends its worker. */
  constructor(private onStandIn: (needed: boolean) => void) {
    super({
      className: "ground-tiles",
      minZoom: MIN_ZOOM,
      maxZoom: MAX_ZOOM,
      keepBuffer: 3,
      // Load during a drag even on phones; painting happens off the main thread.
      updateWhenIdle: false,
      // ...but not for every zoom level a fly-to passes through.
      updateWhenZooming: false,
    });
    this.startWorker();
    this.on("tileunload", ({ tile }: L.TileEvent) => this.forget(tile));
  }

  onAdd(map: L.Map): this {
    this.patience = setTimeout(() => this.standAside(), PATIENCE);
    this.names = new Names(map);
    map.attributionControl?.addAttribution(CREDITS);
    map.on("moveend", this.nudge);
    window.addEventListener("online", this.nudge);
    document.addEventListener("visibilitychange", this.nudge);
    return super.onAdd(map);
  }

  onRemove(map: L.Map): this {
    map.off("moveend", this.nudge);
    window.removeEventListener("online", this.nudge);
    document.removeEventListener("visibilitychange", this.nudge);
    clearTimeout(this.patience);
    clearTimeout(this.handover);
    this.rounds.stop();
    this.worker?.terminate();
    this.worker = null;
    this.names?.remove();
    this.names = null;
    this.jobs.clear();
    if (!this.waiting) map.attributionControl?.removeAttribution(CREDITS);
    return super.onRemove(map);
  }

  protected createTile(coords: L.Coords, done: L.DoneCallback): HTMLElement {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = TILE_ART;
    const id = this.nextId++;
    this.ids.set(canvas, id);
    this.jobs.set(id, { canvas, coords, done, failed: false });
    this.request(id);
    return canvas;
  }

  private startWorker() {
    const worker = new Worker(new URL("./ground.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<FromWorker>) => this.receive(data);
    // The script itself didn't arrive. The next request starts a new one.
    worker.onerror = () => {
      worker.terminate();
      if (this.worker !== worker) return;
      this.worker = null;
      for (const job of this.jobs.values()) this.setBack(job, "network");
    };
    this.worker = worker;
  }

  private post(message: ToWorker) {
    this.worker?.postMessage(message);
  }

  private request(id: number) {
    const job = this.jobs.get(id);
    if (!job) return;
    job.failed = false;
    if (!this.worker) this.startWorker();
    const { z, x, y } = job.coords;
    this.post({ type: "paint", id, z, x, y });
  }

  private forget(tile: HTMLElement) {
    const id = this.ids.get(tile);
    if (id === undefined) return;
    this.ready.delete(id);
    if (this.jobs.delete(id)) this.post({ type: "cancel", id });
  }

  private receive(message: FromWorker) {
    if (message.type === "names") {
      this.names?.add(message.z, message.x, message.y, message.places, message.streets);
      return;
    }
    const job = this.jobs.get(message.id);
    if (!job) return;
    // With no pixels at all the tile stays unfinished, and Leaflet keeps
    // whatever it had there from another zoom.
    if (message.pixels) {
      job.canvas
        .getContext("2d")
        ?.putImageData(new ImageData(new Uint8ClampedArray(message.pixels), TILE_ART, TILE_ART), 0, 0);
      job.done?.(undefined, job.canvas);
      job.done = null;
    }
    if (!message.ok) {
      this.setBack(job, message.trouble);
      return;
    }
    this.jobs.delete(message.id);
    this.ready.set(message.id, job.coords);
    this.painted = true;
    clearTimeout(this.patience);
    this.rounds.succeeded();
    if (this.waiting) this.takeOver();
  }

  private setBack(job: Job, trouble: Trouble) {
    job.failed = true;
    this.rounds.failed(trouble, this.painted);
    if (this.painted) return;
    const failed = [...this.jobs.values()].filter((j) => j.failed).length;
    if (failed >= Math.min(EARLY_FAILURES, this.jobs.size)) this.standAside();
  }

  private retry(probe: boolean) {
    const zoom = this._map?.getZoom();
    const failed = [...this.jobs].filter(([, job]) => job.failed);
    // Leaflet asks for the middle of the view first, so the first is a good probe.
    const best = failed.find(([, job]) => job.coords.z === zoom) ?? failed[0];
    for (const [id] of probe && best ? [best] : failed) this.request(id);
  }

  private nudge = () => {
    if (!document.hidden) this.rounds.nudge();
  };

  /** Nothing to show yet: let another map have the screen, and keep trying. */
  private standAside() {
    clearTimeout(this.patience);
    if (this.waiting || this.painted || !this._map) return;
    this.waiting = true;
    this.setOpacity(0);
    this.names?.setVisible(false);
    this._map.attributionControl?.removeAttribution(CREDITS);
    this.onStandIn(true);
  }

  private takeOver() {
    const zoom = this._map.getZoom();
    const ready = [...this.ready.values()].filter((c) => c.z === zoom).length;
    const wanted = [...this.jobs.values()].filter((j) => j.coords.z === zoom).length;
    if (ready < (ready + wanted) * ENOUGH) return;
    this.waiting = false;
    this.setOpacity(1);
    this.names?.setVisible(true);
    this._map.attributionControl?.addAttribution(CREDITS);
    // The stand-in goes only once it is fully covered.
    this.handover = setTimeout(() => this.onStandIn(false), FADE);
  }
}
