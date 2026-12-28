"use client";

import { TileLayer } from "react-leaflet";

/** The ground everything else sits on. Owns only Leaflet's tilePane (z 200). */
export function Basemap() {
  return (
    <TileLayer
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
    />
  );
}
