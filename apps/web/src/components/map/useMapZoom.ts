import { useState } from "react";
import { useMap, useMapEvents } from "react-leaflet";
import { UNCLUSTER_ZOOM } from "./cluster";

/** The whole zoom level, and the zoom at which castles stop. Panning never
 * changes either, so layers that use this don't re-render while dragging. */
export function useMapZoom() {
  const map = useMap();
  const [zoom, setZoom] = useState(() => Math.round(map.getZoom()));
  useMapEvents({ zoomend: () => setZoom(Math.round(map.getZoom())) });
  // A basemap may stop short of UNCLUSTER_ZOOM; castles must end by then.
  return { zoom, unclusterZoom: Math.min(UNCLUSTER_ZOOM, map.getMaxZoom()) };
}
