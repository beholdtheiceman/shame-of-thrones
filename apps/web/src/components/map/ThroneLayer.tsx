"use client";

import { memo, useCallback, useEffect, useMemo, useRef } from "react";
import { Marker, useMap } from "react-leaflet";
import L from "leaflet";
import { scoreBand } from "@sot/core";
import type { ThroneDTO } from "@/lib/api";
import { usePlainSpeech } from "@/lib/copy";
import { activate } from "./activate";
import { layoutThrones, revealSelected, splitZoom, unproject } from "./cluster";
import { castleIcon, throneIcon } from "./icons";
import { castleLabel, throneLabel } from "./labels";
import { useMapZoom } from "./useMapZoom";

/** At this zoom and below, sprites are drawn at half size. */
const SMALL_ZOOM = 11;

/** Room left around a castle's thrones when zooming in to them. */
const FIT_PADDING = 60;

export interface ThroneLayerProps {
  thrones: ThroneDTO[];
  selectedThroneId: string | null;
  /** Placing a new throne: lone thrones let the tap through to the map. */
  addMode: boolean;
  onSelectThrone: (id: string) => void;
}

/** A marker whose position and handlers only change when its data does, so
 * Leaflet leaves it alone on unrelated re-renders. */
const Piece = memo(function Piece<A>({
  lat,
  lng,
  icon,
  title,
  zIndexOffset,
  inert = false,
  arg,
  onActivate,
}: {
  lat: number;
  lng: number;
  icon: L.DivIcon;
  title: string;
  zIndexOffset: number;
  inert?: boolean;
  arg: A;
  onActivate: (arg: A) => void;
}) {
  const position = useMemo<[number, number]>(() => [lat, lng], [lat, lng]);
  const handlers = useMemo(() => activate(() => onActivate(arg)), [arg, onActivate]);
  return (
    <Marker
      position={position}
      icon={icon}
      title={title}
      zIndexOffset={zIndexOffset}
      interactive={!inert}
      keyboard={!inert}
      eventHandlers={handlers}
    />
  );
});

/** Every throne on the map, grouped into castles where they would overlap.
 * Draws in Leaflet's markerPane (z 600). */
export function ThroneLayer({ thrones, selectedThroneId, addMode, onSelectThrone }: ThroneLayerProps) {
  const map = useMap();
  const { zoom, unclusterZoom } = useMapZoom();
  const { plain } = usePlainSpeech();

  const selectRef = useRef(onSelectThrone);
  useEffect(() => {
    selectRef.current = onSelectThrone;
  });
  const select = useCallback((id: string) => selectRef.current(id), []);

  const zoomTo = useCallback(
    (members: ThroneDTO[]) => {
      const bounds = L.latLngBounds(members.map((t) => [t.lat, t.lng]));
      const split = splitZoom(members, zoom, unclusterZoom);
      const fit = map.getBoundsZoom(bounds, false, L.point(FIT_PADDING * 2, FIT_PADDING * 2));
      const animate = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      // The castle is about to vanish; don't let keyboard focus go with it.
      if (map.getContainer().contains(document.activeElement)) map.getContainer().focus();
      map.setView(bounds.getCenter(), Math.max(split, Math.min(fit, unclusterZoom)), { animate });
    },
    [map, zoom, unclusterZoom]
  );

  const groups = useMemo(() => {
    const layout = layoutThrones(thrones, zoom, unclusterZoom);
    return revealSelected(layout, selectedThroneId, zoom);
  }, [thrones, selectedThroneId, zoom, unclusterZoom]);

  const small = zoom <= SMALL_ZOOM;

  return (
    <>
      {groups.map((group) => {
        const [lat, lng] = unproject(group, zoom);
        const [first] = group.members;
        if (group.members.length > 1) {
          const label = castleLabel(group.members.length, plain);
          return (
            <Piece
              key={`castle:${first.id}:${group.members.length}`}
              lat={lat}
              lng={lng}
              icon={castleIcon({
                count: group.members.length,
                rated: group.members.some((t) => scoreBand(t.score) !== "unrated"),
                small,
                label,
              })}
              title={label}
              zIndexOffset={0}
              arg={group.members}
              onActivate={zoomTo as (arg: unknown) => void}
            />
          );
        }
        const selected = first.id === selectedThroneId;
        const band = scoreBand(first.score);
        const rumored = first.status === "rumored" && !first.settled;
        const label = throneLabel(first.name, band, rumored, selected, plain);
        return (
          <Piece
            key={`${first.id}:${addMode}`} // Leaflet reads `interactive` only on creation
            inert={addMode}
            lat={lat}
            lng={lng}
            icon={throneIcon({ band, rumored, selected, small, label })}
            title={label}
            zIndexOffset={selected ? 10000 : 0}
            arg={first.id}
            onActivate={select as (arg: unknown) => void}
          />
        );
      })}
    </>
  );
}
