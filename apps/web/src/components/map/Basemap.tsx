"use client";

import { useEffect, useState } from "react";
import { TileLayer, useMap } from "react-leaflet";
import { GroundLayer, MAX_ZOOM, MIN_ZOOM } from "./basemap/GroundLayer";

/** The ground everything else sits on: a pixel-art map painted from
 * OpenFreeMap vector tiles, or plain OpenStreetMap images tinted dark when
 * those can't be had. Owns only Leaflet's tilePane (z 200). */
export function Basemap() {
  const map = useMap();
  const [outage, setOutage] = useState(false);

  useEffect(() => {
    const container = map.getContainer();
    container.classList.add("has-ground");
    map.attributionControl?.setPosition("topright").setPrefix(false);
    return () => container.classList.remove("has-ground");
  }, [map]);

  useEffect(() => {
    if (outage) {
      const retry = () => setOutage(false);
      window.addEventListener("online", retry);
      return () => window.removeEventListener("online", retry);
    }
    let live = true;
    const giveUp = () => live && setOutage(true);
    let ground: GroundLayer | null = null;
    try {
      ground = new GroundLayer(giveUp).addTo(map);
    } catch {
      queueMicrotask(giveUp);
    }
    return () => {
      live = false;
      ground?.remove();
    };
  }, [map, outage]);

  if (!outage) return null;
  return (
    <TileLayer
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>'
      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      className="ground-fallback"
      minZoom={MIN_ZOOM}
      maxZoom={MAX_ZOOM}
    />
  );
}
