import L from "leaflet";
import { around, layoutNames, shortStreet, type Candidate, type Placed, type Rect, type Spot } from "./layout";
import { EXTENT } from "./mvt";
import type { Place, Street } from "./scene";

/** Names of places, parks and streets as DOM text, so they use the app's own
 * pixel font. Only names in or near the view are in the page. */

/** Lower comes first when two names compete for room. */
const WEIGHT: Record<string, number> = {
  city: 0,
  town: 1,
  suburb: 2,
  borough: 2,
  quarter: 3,
  village: 3,
  neighbourhood: 4,
  park: 5,
  hamlet: 6,
};
/** First and last zoom at which each kind of name helps. */
const ZOOMS: Record<string, [number, number]> = {
  city: [0, 12],
  town: [0, 13],
  suburb: [12, 18],
  borough: [12, 18],
  quarter: [13, 18],
  village: [12, 18],
  neighbourhood: [14, 18],
  park: [14, 18],
  hamlet: [14, 18],
};
/** A park is named once a square of its area would be this wide, in CSS px. */
const PARK_MIN_PX = 28;
/** The smallest streets named at each zoom; none before 16. */
const STREET_WEIGHT: Record<number, number> = { 16: 2, 17: 3, 18: 3 };

const TEXT_H = 14;
/** Advance of one VT323 character at 16px; place names add 1px of spacing. */
const CHAR = 6.4;
const SMALL_NUDGES = [
  [0, 0], [0, -10], [0, 10], [-10, 0], [10, 0], [0, -20], [0, 20], [-20, 0], [20, 0],
  [0, -30], [0, 30], [0, -40], [0, 40],
] as const;
const STREET_NUDGES = [[0, 0]] as const;
/** A short step clear of the pieces if one will do, else right beside them. */
function placeNudges(w: number): (readonly [number, number])[] {
  const aside = Math.min(72, w / 2 + 18);
  return [
    ...SMALL_NUDGES,
    ...[0, -10, 10, -20, 20].flatMap((dy): [number, number][] => [[aside, dy], [-aside, dy]]),
  ];
}

/** Above territory tints (overlayPane, 400) so names stay readable on claimed
 * land, below banners (550) and thrones (600). */
const PANE = "ground-names";
/** Panes whose markers must not cover a name. */
const PIECE_PANES = new Set(["markerPane", "sot-banners"]);
/** Marker boxes are finger-sized; thrones and castles are this much smaller. */
const TAP = 44;
const TAP_INSET = { x: 6, y: 3 };

/** How far past the view names are laid out, as a share of its size, and how
 * far a drag may go before they are laid out again. */
const MARGIN = 0.5;
const DRAG_REFRESH = 120;
/** Data tiles whose street names are remembered. */
const KEEP_TILES = 200;

interface Known extends Place {
  id: string;
  /** Position as a share of the world's width. */
  wx: number;
  wy: number;
  /** Side of a square with the park's area, as a share of the world's width. */
  span: number;
}

interface TileStreets {
  z: number;
  x: number;
  y: number;
  streets: Street[];
}

interface Shown {
  marker: L.Marker;
  x: number;
  y: number;
}

export class Names {
  private known = new Map<string, Known[]>();
  private tiles = new Map<string, TileStreets>();
  private shown = new Map<string, Shown>();
  private zoom = NaN;
  private laidOutAt: L.Point | null = null;
  private frame = 0;
  private zooming = false;
  private later?: ReturnType<typeof setTimeout>;
  private pane: HTMLElement;

  constructor(private map: L.Map) {
    this.pane = map.getPane(PANE) ?? map.createPane(PANE);
    this.pane.style.zIndex = "450";
    this.pane.style.pointerEvents = "none";
    // Thrones and castles already speak for themselves.
    this.pane.setAttribute("aria-hidden", "true");
    map.on(this.events);
    map.eachLayer((layer) => this.follow(layer));
    map.getContainer().addEventListener("click", this.onClick);
  }

  add(z: number, x: number, y: number, places: Place[], streets: Street[]) {
    const n = 2 ** z;
    for (const p of places) {
      if (!(p.kind in WEIGHT)) continue;
      const wx = (x + p.x / EXTENT) / n;
      const wy = (y + p.y / EXTENT) / n;
      const span = p.size / EXTENT / n;
      const namesakes = this.known.get(p.name) ?? [];
      // The same place comes with every tile and zoom level that touches it.
      const seen = namesakes.find((k) => Math.hypot(k.wx - wx, k.wy - wy) < 5e-5);
      if (seen) {
        // Tiles cut parks into pieces; go by the largest.
        seen.span = Math.max(seen.span, span);
        continue;
      }
      namesakes.push({ ...p, wx, wy, span, id: `${p.name}#${namesakes.length}` });
      this.known.set(p.name, namesakes);
    }
    if (streets.length) {
      this.tiles.set(`${z}/${x}/${y}`, { z, x, y, streets });
      if (this.tiles.size > KEEP_TILES) this.tiles.delete(this.tiles.keys().next().value!);
    }
    this.schedule();
  }

  setVisible(visible: boolean) {
    this.pane.style.display = visible ? "" : "none";
  }

  remove() {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.later);
    this.map.off(this.events);
    this.map.getContainer().removeEventListener("click", this.onClick);
    this.map.eachLayer((layer) => layer.off("move", this.schedule));
    for (const { marker } of this.shown.values()) marker.remove();
    this.shown.clear();
    this.setVisible(true);
  }

  private onZoomStart = () => {
    this.zooming = true;
  };
  private onZoomEnd = () => {
    this.zooming = false;
    this.schedule();
  };
  private onMove = () => {
    if (this.zooming || !this.laidOutAt) return;
    if (this.map.getPixelBounds().getCenter().distanceTo(this.laidOutAt) > DRAG_REFRESH) this.schedule();
  };
  /** A tap may select a throne, which then grows without any map event. */
  private onClick = () => {
    clearTimeout(this.later);
    this.later = setTimeout(this.schedule, 100);
  };
  private isPiece(layer: L.Layer): layer is L.Marker {
    return layer instanceof L.Marker && PIECE_PANES.has(layer.options.pane ?? "");
  }
  /** Castles can move without being replaced when the zoom changes. */
  private follow(layer: L.Layer) {
    if (this.isPiece(layer)) layer.on("move", this.schedule);
  }

  private schedule: () => void = () => {
    // Many reasons to lay out again often come at once; once a frame is enough.
    this.frame ||= requestAnimationFrame(() => {
      this.frame = 0;
      if (!this.zooming) this.layout();
    });
  };

  private events: L.LeafletEventHandlerFnMap = {
    zoomstart: this.onZoomStart,
    zoomend: this.onZoomEnd,
    moveend: this.schedule,
    move: this.onMove,
    resize: this.schedule,
    layeradd: ({ layer }) => {
      this.follow(layer);
      if (this.isPiece(layer)) this.schedule();
    },
    layerremove: ({ layer }) => {
      if (!this.isPiece(layer)) return;
      layer.off("move", this.schedule);
      this.schedule();
    },
  };

  /** Where thrones, castles and banners are drawn, in world pixels. */
  private pieces(): Rect[] {
    const out: Rect[] = [];
    this.map.eachLayer((layer) => {
      if (!this.isPiece(layer)) return;
      const size = layer.options.icon?.options.iconSize;
      if (!size) return;
      const { x: w, y: h } = L.point(size as L.PointTuple);
      const anchor = layer.options.icon?.options.iconAnchor;
      const { x: ax, y: ay } = anchor ? L.point(anchor as L.PointTuple) : L.point(w / 2, h / 2);
      const { x, y } = this.map.project(layer.getLatLng());
      const roomy = w <= TAP && layer.options.pane === "markerPane";
      const ix = roomy ? TAP_INSET.x : 0;
      const iy = roomy ? TAP_INSET.y : 0;
      out.push({ x0: x - ax + ix, y0: y - ay + iy, x1: x - ax + w - ix, y1: y - ay + h - iy });
    });
    return out;
  }

  private places(zoom: number, world: number): Candidate[] {
    const list: Known[] = [];
    for (const namesakes of this.known.values()) {
      for (const k of namesakes) {
        const [from, to] = ZOOMS[k.kind];
        if (zoom < from || zoom > to) continue;
        if (k.kind === "park" && k.span * world < PARK_MIN_PX) continue;
        list.push(k);
      }
    }
    const isShown = (k: Known) => (this.shown.has(k.id) ? 0 : 1);
    list.sort(
      (a, b) =>
        // Names already up go first, so they don't swap places during a pan.
        isShown(a) - isShown(b) ||
        WEIGHT[a.kind] - WEIGHT[b.kind] ||
        b.span - a.span ||
        a.rank - b.rank ||
        (a.id < b.id ? -1 : 1)
    );
    return list.map((k) => {
      const w = k.name.length * (CHAR + 1);
      return {
        name: k.name,
        spots: [{ id: k.id, x: k.wx * world, y: k.wy * world }],
        w,
        h: TEXT_H,
        gapX: 30,
        gapY: 40,
        nudges: placeNudges(w),
        repeat: Infinity,
      };
    });
  }

  private streets(zoom: number, world: number, view: Rect): Candidate[] {
    const limit = STREET_WEIGHT[zoom];
    if (limit === undefined) return [];
    const middle = { x: (view.x0 + view.x1) / 2, y: (view.y0 + view.y1) / 2 };
    const found = new Map<string, Candidate & { weight: number }>();
    for (const [key, tile] of this.tiles) {
      const side = world / 2 ** tile.z;
      const left = tile.x * side;
      const top = tile.y * side;
      if (left > view.x1 || left + side < view.x0 || top > view.y1 || top + side < view.y0) continue;
      for (const street of tile.streets) {
        if (street.weight > limit) continue;
        const name = shortStreet(street.name);
        const w = name.length * CHAR;
        if ((street.length / EXTENT) * side < w) continue; // the name would outrun the street
        let c = found.get(name);
        if (!c) {
          c = {
            name,
            weight: street.weight,
            spots: [],
            w,
            h: TEXT_H,
            gapX: zoom === 16 ? 32 : 24,
            gapY: zoom === 16 ? 48 : 34,
            nudges: STREET_NUDGES,
            repeat: 340,
          };
          found.set(name, c);
        }
        c.weight = Math.min(c.weight, street.weight);
        for (let i = 0; i < street.spots.length; i += 3) {
          const x = left + (street.spots[i] / EXTENT) * side;
          const y = top + (street.spots[i + 1] / EXTENT) * side;
          if (x < view.x0 || x > view.x1 || y < view.y0 || y > view.y1) continue;
          c.spots.push({ id: `${key}/${name}/${i}`, x, y, steep: street.spots[i + 2] === 1 });
        }
      }
    }
    const order = (s: Spot) =>
      (this.shown.has(s.id) ? 0 : 1e6) + Math.hypot(s.x - middle.x, s.y - middle.y);
    const list = [...found.values()].filter((c) => c.spots.length);
    for (const c of list) c.spots.sort((a, b) => order(a) - order(b));
    return list.sort((a, b) => a.weight - b.weight || order(a.spots[0]) - order(b.spots[0]));
  }

  private layout() {
    const zoom = Math.round(this.map.getZoom());
    if (zoom !== this.zoom) {
      // Spots are relative to a zoom, so nothing has a claim to its old one.
      this.clear();
      this.zoom = zoom;
    }
    const bounds = this.map.getPixelBounds();
    const center = bounds.getCenter();
    const size = bounds.getSize().multiplyBy(1 + MARGIN * 2);
    const view = around(center.x, center.y, size.x, size.y);
    const world = 256 * 2 ** this.map.getZoom();
    this.laidOutAt = center;

    const placed = layoutNames(
      [...this.places(zoom, world), ...this.streets(zoom, world, view)],
      this.pieces(),
      view
    );
    const keep = new Set(placed.map((p) => p.id));
    for (const [id, { marker }] of this.shown) {
      if (keep.has(id)) continue;
      marker.remove();
      this.shown.delete(id);
    }
    for (const p of placed) {
      const at = this.shown.get(p.id);
      if (!at) this.show(p);
      else if (at.x !== p.x || at.y !== p.y) {
        at.marker.setLatLng(this.map.unproject([p.x, p.y]));
        at.x = p.x;
        at.y = p.y;
      }
    }
  }

  private clear() {
    for (const { marker } of this.shown.values()) marker.remove();
    this.shown.clear();
  }

  private show(p: Placed) {
    const text = document.createElement("span");
    text.textContent = p.candidate.name;
    const street = p.candidate.repeat < Infinity;
    const park = !street && this.known.get(p.candidate.name)?.some((k) => k.id === p.id && k.kind === "park");
    const className = ["ground-name", street && "ground-street", park && "ground-park", p.steep && "ground-steep"]
      .filter(Boolean)
      .join(" ");
    const marker = L.marker(this.map.unproject([p.x, p.y]), {
      icon: L.divIcon({ className, html: text, iconSize: [0, 0] }),
      pane: PANE,
      interactive: false,
      keyboard: false,
    }).addTo(this.map);
    this.shown.set(p.id, { marker, x: p.x, y: p.y });
  }
}
