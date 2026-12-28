"use client";

import { useEffect, useState } from "react";
import { TileLayer, useMap } from "react-leaflet";
import { GroundLayer, MAX_ZOOM, MIN_ZOOM } from "./basemap/GroundLayer";

/** The ground everything else sits on: a pixel-art map painted from
 * OpenFreeMap vector tiles. Until that has something to show on a bad day,
 * plain OpenStreetMap images tinted dark stand in underneath it. Tiles live in
 * Leaflet's tilePane (z 200), names in a pane of their own (z 450). */
export function Basemap() {
  const map = useMap();
  const [standIn, setStandIn] = useState(false);

  useEffect(() => {
    const container = map.getContainer();
    container.classList.add("has-ground");
    let live = true;
    let ground: GroundLayer | null = null;
    try {
      ground = new GroundLayer((needed) => live && setStandIn(needed)).addTo(map);
    } catch {
      // No web workers here, so the images are all there will be.
      queueMicrotask(() => live && setStandIn(true));
    }
    return () => {
      live = false;
      ground?.remove();
      container.classList.remove("has-ground");
    };
  }, [map]);

  if (!standIn) return null;
  return (
    <TileLayer
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>'
      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      className="ground-fallback"
      zIndex={0}
      minZoom={MIN_ZOOM}
      maxZoom={MAX_ZOOM}
    />
  );
}
