"use client";

import { useEffect } from "react";
import { AttributionControl, MapContainer, useMap, useMapEvents } from "react-leaflet";
import { REALM_CENTER, REALM_ZOOM, type FiefControl } from "@sot/core";
import type { ThroneDTO } from "@/lib/api";
import { Basemap } from "@/components/map/Basemap";
import { FiefLayer } from "@/components/map/FiefLayer";
import { ThroneLayer } from "@/components/map/ThroneLayer";

function FlyToController({ target }: { target: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (!target) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) map.setView(target, 17, { animate: false });
    else map.flyTo(target, 17, { duration: 0.8 });
  }, [target, map]);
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
  flyTarget: [number, number] | null;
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
}: RealmMapProps) {
  return (
    <MapContainer
      center={REALM_CENTER}
      zoom={REALM_ZOOM}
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
        onSelectThrone={onSelectThrone}
      />
      <ClickHandler addMode={addMode} onAddClick={onMapClick} onBackgroundClick={onBackgroundClick} />
      <FlyToController target={flyTarget} />
    </MapContainer>
  );
}
