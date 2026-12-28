import L from "leaflet";
import type { PlacedName } from "./protocol";

/** Place names as DOM text, so they use the app's own pixel font. A name is
 * shown only if it keeps clear of every more important one. */

/** Lower comes first when two names compete for room. */
const WEIGHT: Record<string, number> = {
  city: 0,
  town: 1,
  suburb: 2,
  borough: 2,
  quarter: 3,
  village: 3,
  neighbourhood: 4,
  hamlet: 5,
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
  hamlet: [14, 18],
};
/** Above territory tints (overlayPane, 400) so names stay readable on claimed
 * land, below banners (550) and thrones (600). */
const PANE = "ground-names";
/** Clear ground around each name, in CSS px. */
const GAP_X = 36;
const GAP_Y = 84;
const CHAR = 8;

interface Known extends PlacedName {
  at: L.LatLng;
}

export class Names {
  private known: Known[] = [];
  private shown = new Map<Known, L.Marker>();
  private frame = 0;

  constructor(private map: L.Map) {
    if (!map.getPane(PANE)) {
      const pane = map.createPane(PANE);
      pane.style.zIndex = "450";
      pane.style.pointerEvents = "none";
    }
    map.on("zoomend", this.schedule);
  }

  add(names: PlacedName[]) {
    let news = false;
    for (const n of names) {
      if (!(n.kind in WEIGHT)) continue;
      // The same place comes with every tile and zoom level that touches it.
      const seen = this.known.some(
        (k) => k.name === n.name && Math.abs(k.lat - n.lat) < 0.02 && Math.abs(k.lng - n.lng) < 0.02
      );
      if (seen) continue;
      this.known.push({ ...n, at: L.latLng(n.lat, n.lng) });
      news = true;
    }
    if (!news) return;
    this.known.sort((a, b) => WEIGHT[a.kind] - WEIGHT[b.kind] || a.rank - b.rank || (a.name < b.name ? -1 : 1));
    this.schedule();
  }

  remove() {
    cancelAnimationFrame(this.frame);
    this.map.off("zoomend", this.schedule);
    for (const marker of this.shown.values()) marker.remove();
    this.shown.clear();
  }

  private schedule = () => {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(this.layout);
  };

  private layout = () => {
    const zoom = Math.round(this.map.getZoom());
    const placed: { x: number; y: number; half: number }[] = [];
    const keep = new Set<Known>();
    const place = (k: Known) => {
      const [from, to] = ZOOMS[k.kind];
      if (zoom < from || zoom > to) return;
      const { x, y } = this.map.project(k.at, zoom);
      const half = (k.name.length * CHAR) / 2;
      const clash = placed.some((p) => Math.abs(p.x - x) < p.half + half + GAP_X && Math.abs(p.y - y) < GAP_Y);
      if (clash) return;
      placed.push({ x, y, half });
      keep.add(k);
    };
    this.known.forEach(place);
    for (const [k, marker] of this.shown) {
      if (keep.has(k)) continue;
      marker.remove();
      this.shown.delete(k);
    }
    for (const k of keep) {
      if (this.shown.has(k)) continue;
      const text = document.createElement("span");
      text.textContent = k.name;
      const icon = L.divIcon({ className: "ground-name", html: text, iconSize: [0, 0] });
      const marker = L.marker(k.at, {
        icon,
        pane: PANE,
        interactive: false,
        keyboard: false,
      });
      this.shown.set(k, marker.addTo(this.map));
    }
  };
}
