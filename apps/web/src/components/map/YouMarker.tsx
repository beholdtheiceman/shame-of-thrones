"use client";

import { useEffect, useMemo } from "react";
import { Circle, Marker } from "react-leaflet";
import L from "leaflet";
import { allowedToLocate, followHere, useHere } from "@/lib/here";
import { SPRITE_SCALE, YOU_SPRITE } from "./sprites";

const W = YOU_SPRITE.w * SPRITE_SCALE;
const H = YOU_SPRITE.h * SPRITE_SCALE;
/** A figure standing on one spot would mislead if the fix is vaguer than this. */
const MAX_ACCURACY_M = 500;
/** Worth drawing how unsure the fix is. */
const SHOW_CIRCLE_M = 30;

/** The traveler's own spot. Never asks for location: it appears only once
 * permission was given, through the find-me button for example. */
export function YouMarker() {
  const here = useHere();

  useEffect(() => {
    let live = true;
    void allowedToLocate().then((yes) => {
      if (live && yes) followHere();
    });
    return () => {
      live = false;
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

  if (!here) return null;
  const at: [number, number] = [here.lat, here.lng];
  return (
    <>
      {here.accuracy > SHOW_CIRCLE_M && here.accuracy <= 5_000 && (
        <Circle
          center={at}
          radius={here.accuracy}
          interactive={false}
          pathOptions={{ color: "#f6e9c8", weight: 2, opacity: 0.7, fillColor: "#f6e9c8", fillOpacity: 0.1 }}
        />
      )}
      {here.accuracy <= MAX_ACCURACY_M && (
        <Marker position={at} icon={icon} interactive={false} keyboard={false} zIndexOffset={5000} />
      )}
    </>
  );
}
