"use client";

import { useEffect, useMemo, useState } from "react";
import { Marker } from "react-leaflet";
import L from "leaflet";
import { SPRITE_SCALE, YOU_SPRITE } from "./sprites";

const W = YOU_SPRITE.w * SPRITE_SCALE;
const H = YOU_SPRITE.h * SPRITE_SCALE;
/** A fix this vague (a whole neighborhood) would mislead more than help. */
const MAX_ACCURACY_M = 500;

/** The traveler's own spot. Never asks for location: it appears only when
 * permission was already given, for example through Nearest Worthy Throne. */
export function YouMarker() {
  const [at, setAt] = useState<[number, number] | null>(null);

  useEffect(() => {
    if (!("geolocation" in navigator) || !navigator.permissions?.query) return;
    let live = true;
    let watch: number | null = null;
    let status: PermissionStatus | null = null;

    const stop = () => {
      if (watch !== null) navigator.geolocation.clearWatch(watch);
      watch = null;
    };
    const follow = () => {
      if (!live) return;
      if (status?.state !== "granted") {
        stop();
        setAt(null);
        return;
      }
      if (watch !== null) return;
      watch = navigator.geolocation.watchPosition(
        ({ coords }) => {
          if (live && coords.accuracy <= MAX_ACCURACY_M) setAt([coords.latitude, coords.longitude]);
        },
        () => {}, // keep the last known spot; a fresh fix will move it
        { enableHighAccuracy: false, maximumAge: 15_000 }
      );
    };

    navigator.permissions
      .query({ name: "geolocation" })
      .then((s) => {
        if (!live) return;
        status = s;
        s.addEventListener("change", follow);
        follow();
      })
      .catch(() => {});
    return () => {
      live = false;
      stop();
      status?.removeEventListener("change", follow);
    };
  }, []);

  const icon = useMemo(
    () =>
      L.divIcon({
        className: "sot-you",
        iconSize: [W, H],
        iconAnchor: [W / 2, H],
        html: `<img src="${YOU_SPRITE.src}" alt="You are here" style="width:${W}px;height:${H}px"><span aria-hidden="true">YOU</span>`,
      }),
    []
  );

  if (!at) return null;
  return <Marker position={at} icon={icon} interactive={false} keyboard={false} zIndexOffset={5000} />;
}
