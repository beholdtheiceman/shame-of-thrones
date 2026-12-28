"use client";

import { useMemo } from "react";
import { Polygon } from "react-leaflet";
import L from "leaflet";
import { HOUSE_BY_ID, fiefBoundary, type FiefControl } from "@sot/core";
import type { ThroneDTO } from "@/lib/api";

export interface FiefLayerProps {
  thrones: ThroneDTO[];
  /** Only fiefs with influence appear here; any other fief is unclaimed. */
  fiefs: FiefControl[];
  addMode: boolean;
  onSelectFief: (fiefId: string) => void;
}

/** Territory tints and borders. Draws in Leaflet's overlayPane (z 400). */
export function FiefLayer({ thrones, fiefs, addMode, onSelectFief }: FiefLayerProps) {
  const fiefIds = useMemo(
    () => [...new Set(thrones.map((t) => t.fiefId))],
    [thrones]
  );

  return (
    <>
      {fiefIds.map((fiefId) => {
        const control = fiefs.find((fief) => fief.fiefId === fiefId);
        if (!control) return null;
        if (!control.leader) return null;
        const color = HOUSE_BY_ID[control.leader.houseId].colorVar;
        return (
          <Polygon
            key={fiefId}
            positions={fiefBoundary(fiefId)}
            pathOptions={{
              color: control.contested ? "var(--crimson)" : "var(--vellum-line)",
              weight: control.contested ? 3 : 2,
              fillColor: color,
              fillOpacity: 0.3 + control.leader.share * 0.3,
              dashArray: control.contested ? "6 4" : undefined,
            }}
            eventHandlers={{
              click: (e) => {
                if (addMode) return;
                // Leaflet's stop helper is required because native stopPropagation runs too late for its internal dispatch.
                L.DomEvent.stopPropagation(e);
                onSelectFief(fiefId);
              },
            }}
          />
        );
      })}
    </>
  );
}
