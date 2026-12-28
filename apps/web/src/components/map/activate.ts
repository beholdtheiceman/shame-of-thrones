import type { LeafletKeyboardEvent, LeafletMouseEvent } from "leaflet";
import L from "leaflet";

/** Click, tap, Enter and Space for a marker. Leaflet makes markers focusable
 * but does not turn a key press into a click. */
export function activate(run: () => void) {
  return {
    click: (e: LeafletMouseEvent) => {
      L.DomEvent.stopPropagation(e);
      run();
    },
    keydown: (e: LeafletKeyboardEvent) => {
      const key = e.originalEvent.key;
      if (key !== "Enter" && key !== " ") return;
      L.DomEvent.stop(e.originalEvent);
      run();
    },
  };
}
