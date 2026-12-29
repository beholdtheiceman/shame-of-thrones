"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AttributionControl, MapContainer, useMap, useMapEvents } from "react-leaflet";
import type { RealmDTO, ThroneDTO } from "@/lib/api";
import { PLACES_MIN_ZOOM, squaresIn, usePlaces } from "@/lib/places";
import { rememberView, useStartView, type View } from "@/lib/startView";
import { Basemap } from "@/components/map/Basemap";
import { FiefLayer } from "@/components/map/FiefLayer";
import { ThroneLayer } from "@/components/map/ThroneLayer";
import { useMapZoom } from "@/components/map/useMapZoom";
import { YouMarker } from "@/components/map/YouMarker";

export interface FlyTarget {
  center: [number, number];
  zoom: number;
}

function FlyToController({ target, onFlown }: { target: FlyTarget | null; onFlown: () => void }) {
  const map = useMap();
  useEffect(() => {
    if (!target) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) map.setView(target.center, target.zoom, { animate: false });
    else map.flyTo(target.center, target.zoom, { duration: 0.8 });
    onFlown(); // one trip per request, or coming back to this tab would repeat it
  }, [target, map, onFlown]);
  return null;
}

function RememberView() {
  const map = useMap();
  useEffect(() => {
    const save = () => {
      const { lat, lng } = map.getCenter();
      rememberView({ center: [lat, lng], zoom: map.getZoom() });
    };
    save();
    map.on("moveend", save);
    return () => {
      map.off("moveend", save);
    };
  }, [map]);
  return null;
}

/** A better starting point that turned up after the map opened. Ignored once
 * the player has moved the map themselves. */
function LateStart({ late }: { late: View | null }) {
  const map = useMap();
  const touched = useRef(false);
  useMapEvents({
    dragstart: () => { touched.current = true; },
    click: () => { touched.current = true; },
    zoomstart: () => { touched.current = true; },
  });
  useEffect(() => {
    if (late && !touched.current) map.setView(late.center, late.zoom, { animate: false });
  }, [late, map]);
  return null;
}

/** Which map squares are on screen. Changes only when the set of squares does. */
function useSquares() {
  const map = useMap();
  const read = useCallback(
    () => (map.getZoom() < PLACES_MIN_ZOOM ? [] : squaresIn(map.getBounds())),
    [map]
  );
  const [squares, setSquares] = useState(read);
  const update = useCallback(() => {
    setSquares((old) => {
      const next = read();
      const key = (list: typeof next) => list.map((s) => `${s.x}/${s.y}`).sort().join();
      return key(old) === key(next) ? old : next;
    });
  }, [read]);
  useMapEvents({ moveend: update, zoomend: update, resize: update });
  return squares;
}

/** Thrones, everyday places and territory, all laid out together. */
function Pieces({
  realm, selected, addMode, onSelectThrone, onSelectFief,
}: {
  realm: RealmDTO | null;
  selected: ThroneDTO | null;
  addMode: boolean;
  onSelectThrone: (throne: ThroneDTO) => void;
  onSelectFief: (fiefId: string) => void;
}) {
  const { zoom } = useMapZoom();
  const places = usePlaces(useSquares(), zoom, realm);
  const pieces = useMemo(() => {
    const all = [...(realm?.thrones ?? []), ...places];
    // A place picked by Nearest Worthy may be too small to show at this zoom.
    return selected && !all.some((t) => t.id === selected.id) ? [...all, selected] : all;
  }, [realm, places, selected]);
  const select = useCallback(
    (id: string) => {
      const throne = pieces.find((t) => t.id === id);
      if (throne) onSelectThrone(throne);
    },
    [pieces, onSelectThrone]
  );
  return (
    <>
      <FiefLayer thrones={pieces} fiefs={realm?.fiefs ?? NO_FIEFS} addMode={addMode} onSelectFief={onSelectFief} />
      <ThroneLayer thrones={pieces} selectedThroneId={selected?.id ?? null} addMode={addMode} onSelectThrone={select} />
    </>
  );
}
const NO_FIEFS: RealmDTO["fiefs"] = [];

/** The throne card covers the lower part of a phone screen. Slide the map so the
 * throne you tapped stays in view above it. */
function KeepSelectedInView({ throne }: { throne: ThroneDTO | null }) {
  const map = useMap();
  const id = throne?.id;
  useEffect(() => {
    if (!throne) return;
    const size = map.getSize();
    if (size.x >= 640) return; // wide screens center the card instead
    const at = map.latLngToContainerPoint([throne.lat, throne.lng]);
    const want = size.y * 0.2;
    if (at.y <= size.y * 0.28 && at.y > 30) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.panBy([0, at.y - want], { animate: !still });
    // Only when a different throne is picked, not on every data refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, map]);
  return null;
}

function ClickHandler({
  addMode,
  onAddClick,
  onBackgroundClick,
}: {
  addMode: boolean;
  onAddClick: (lat: number, lng: number) => void;
  onBackgroundClick: () => void;
}) {
  useMapEvents({
    click(e) {
      if (addMode) onAddClick(e.latlng.lat, e.latlng.lng);
      else onBackgroundClick();
    },
  });
  return null;
}

export interface RealmMapProps {
  realm: RealmDTO | null;
  selected: ThroneDTO | null;
  onSelectThrone: (throne: ThroneDTO) => void;
  onSelectFief: (fiefId: string) => void;
  onBackgroundClick: () => void;
  addMode: boolean;
  onMapClick: (lat: number, lng: number) => void;
  flyTarget: FlyTarget | null;
  /** Must be stable (a state setter wrapped in useCallback). */
  onFlown: () => void;
}

export default function RealmMap({
  realm,
  selected,
  onSelectThrone,
  onSelectFief,
  onBackgroundClick,
  addMode,
  onMapClick,
  flyTarget,
  onFlown,
}: RealmMapProps) {
  const { start, late } = useStartView();
  if (!start) {
    return (
      <div className="flex h-full items-center justify-center font-mono text-[17px] text-ink-soft">
        Finding your spot on the map…
      </div>
    );
  }
  return (
    <MapContainer
      center={start.center}
      zoom={start.zoom}
      scrollWheelZoom
      zoomControl={false}
      attributionControl={false}
      className="h-full w-full"
    >
      {/* Top corner: the bottom of the map belongs to the buttons. */}
      <AttributionControl position="topright" prefix={false} />
      <Basemap />
      <Pieces
        realm={realm}
        selected={selected}
        addMode={addMode}
        onSelectThrone={onSelectThrone}
        onSelectFief={onSelectFief}
      />
      <YouMarker />
      <RememberView />
      <LateStart late={late} />
      <KeepSelectedInView throne={flyTarget ? null : selected} />
      <ClickHandler addMode={addMode} onAddClick={onMapClick} onBackgroundClick={onBackgroundClick} />
      <FlyToController target={flyTarget} onFlown={onFlown} />
    </MapContainer>
  );
}
