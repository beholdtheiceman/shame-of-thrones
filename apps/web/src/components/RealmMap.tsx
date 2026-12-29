"use client";

import { useEffect } from "react";
import { AttributionControl, MapContainer, useMap, useMapEvents } from "react-leaflet";
import { REALM_CENTER, REALM_ZOOM, type FiefControl } from "@sot/core";
import type { ThroneDTO } from "@/lib/api";
import { Basemap } from "@/components/map/Basemap";
import { FiefLayer } from "@/components/map/FiefLayer";
import { ThroneLayer } from "@/components/map/ThroneLayer";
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

/** Where the map was left, so switching tabs doesn't lose your place. Lives as
 * long as the page does; a reload starts back at the Realm's center. */
let lastView: { center: [number, number]; zoom: number } | null = null;

function RememberView() {
  const map = useMap();
  useEffect(() => {
    const save = () => {
      const { lat, lng } = map.getCenter();
      lastView = { center: [lat, lng], zoom: map.getZoom() };
    };
    map.on("moveend", save);
    return () => {
      map.off("moveend", save);
    };
  }, [map]);
  return null;
}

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
  thrones: ThroneDTO[];
  fiefs: FiefControl[];
  selectedThroneId: string | null;
  onSelectThrone: (id: string) => void;
  onSelectFief: (fiefId: string) => void;
  onBackgroundClick: () => void;
  addMode: boolean;
  onMapClick: (lat: number, lng: number) => void;
  flyTarget: FlyTarget | null;
  /** Must be stable (a state setter wrapped in useCallback). */
  onFlown: () => void;
}

export default function RealmMap({
  thrones,
  fiefs,
  selectedThroneId,
  onSelectThrone,
  onSelectFief,
  onBackgroundClick,
  addMode,
  onMapClick,
  flyTarget,
  onFlown,
}: RealmMapProps) {
  return (
    <MapContainer
      center={lastView?.center ?? REALM_CENTER}
      zoom={lastView?.zoom ?? REALM_ZOOM}
      scrollWheelZoom
      zoomControl={false}
      attributionControl={false}
      className="h-full w-full"
    >
      {/* Top corner: the bottom of the map belongs to the buttons. */}
      <AttributionControl position="topright" prefix={false} />
      <Basemap />
      <FiefLayer thrones={thrones} fiefs={fiefs} addMode={addMode} onSelectFief={onSelectFief} />
      <ThroneLayer
        thrones={thrones}
        selectedThroneId={selectedThroneId}
        addMode={addMode}
        onSelectThrone={onSelectThrone}
      />
      <YouMarker />
      <RememberView />
      <KeepSelectedInView throne={flyTarget ? null : thrones.find((x) => x.id === selectedThroneId) ?? null} />
      <ClickHandler addMode={addMode} onAddClick={onMapClick} onBackgroundClick={onBackgroundClick} />
      <FlyToController target={flyTarget} onFlown={onFlown} />
    </MapContainer>
  );
}
