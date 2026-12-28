"use client";

import { useMemo, useState } from "react";
import { Marker, Polygon, Polyline, useMap } from "react-leaflet";
import L from "leaflet";
import { HOUSE_BY_ID, fiefBoundary, type FiefControl, type HouseId } from "@sot/core";
import type { ThroneDTO } from "@/lib/api";
import { usePlainSpeech } from "@/lib/copy";
import { activate } from "./activate";
import { layoutThrones, project, unproject } from "./cluster";
import { SELECTED_SIZE, bannerIcon } from "./icons";
import { bannerLabel } from "./labels";
import { BANNER_SPRITE, SPRITE_SCALE } from "./sprites";
import { inradius, inset, placeBanner, uniqueEdges } from "./territory";
import { useMapZoom } from "./useMapZoom";

export interface FiefLayerProps {
  thrones: ThroneDTO[];
  /** Only fiefs with influence appear here; any other fief is unclaimed. */
  fiefs: FiefControl[];
  addMode: boolean;
  onSelectFief: (fiefId: string) => void;
}

/** Above the tints (overlayPane, 400), below the thrones (markerPane, 600). */
const BANNER_PANE = "sot-banners";

/** Banners are half size at this zoom and below, and gone below HIDE_ZOOM. */
const SMALL_ZOOM = 12;
const HIDE_ZOOM = 11;

/** Fiefs thinner than this (center to edge, px) get no contested stripes. */
const STRIPE_MIN_RADIUS = 24;

/** Fiefs smaller than this get one thin House border, so the tint still shows. */
const THIN_EDGE_RADIUS = 20;

/** How far past each screen edge territory is drawn, as a share of the screen.
 * Leaflet's default 0.1 leaves bare land at the edge until a drag ends. */
const OVERDRAW = 0.75;

/** Borders are drawn whole: clipping would make the stripes crawl on pan. */
const EDGE = { interactive: false, noClip: true, smoothFactor: 0, fill: false, opacity: 1 } as const;

/** Territory tints, borders and banners. Tints and borders draw in Leaflet's
 * overlayPane (z 400), banners in their own pane above it. */
export function FiefLayer({ thrones, fiefs, addMode, onSelectFief }: FiefLayerProps) {
  const map = useMap();
  const { zoom, unclusterZoom } = useMapZoom();
  const { plain } = usePlainSpeech();

  if (!map.getPane(BANNER_PANE)) map.createPane(BANNER_PANE).style.zIndex = "550";

  const [renderer] = useState(() => L.svg({ padding: OVERDRAW }));

  const lands = useMemo(() => {
    const ids = new Set([...thrones.map((t) => t.fiefId), ...fiefs.map((f) => f.fiefId)]);
    return [...ids].map((fiefId) => {
      const control = fiefs.find((f) => f.fiefId === fiefId);
      return {
        fiefId,
        ring: fiefBoundary(fiefId),
        house: control?.leader?.houseId ?? null,
        contested: Boolean(control?.leader && control.contested),
      };
    });
  }, [thrones, fiefs]);

  const unclaimedEdges = useMemo(
    () => uniqueEdges(lands.filter((l) => !l.house).map((l) => l.ring)),
    [lands]
  );

  // World-pixel outlines at this zoom, with the insets the borders need.
  const outlines = useMemo(
    () =>
      lands
        .filter((l) => l.house)
        .map((land) => {
          const ring = land.ring.map(([lat, lng]) => project(lat, lng, zoom));
          const by = (px: number) => inset(ring, px).map((p) => unproject(p, zoom));
          const thin = inradius(ring) < THIN_EDGE_RADIUS;
          return {
            ...land,
            thin,
            house: land.house as HouseId,
            points: ring,
            dark: by(1),
            colored: by(thin ? 2 : 4),
            stripe: land.contested && inradius(ring) >= STRIPE_MIN_RADIUS ? by(8.5) : null,
          };
        }),
    [lands, zoom]
  );

  const banners = useMemo(() => {
    if (zoom < HIDE_ZOOM) return [];
    const scale = zoom <= SMALL_ZOOM ? SPRITE_SCALE - 1 : SPRITE_SCALE;
    const flag = BANNER_SPRITE.flush;
    const drawn = { w: flag.w * scale, h: flag.h * scale };
    const markers = layoutThrones(thrones, zoom, unclusterZoom).map((g) => ({
      x: g.x,
      y: g.y,
      // A lone throne may get selected, so leave room for its frame's width.
      w: g.members.length > 1 ? 34 : SELECTED_SIZE.w / 2,
      h: 40,
    }));
    return outlines.map((land) => {
      const spot = placeBanner(land.points, drawn, markers);
      const label = bannerLabel(HOUSE_BY_ID[land.house].name, land.contested, plain);
      return {
        fiefId: land.fiefId,
        position: unproject(spot, zoom),
        icon: bannerIcon(land.house, scale, label),
        label,
      };
    });
  }, [outlines, thrones, zoom, unclusterZoom, plain]);

  return (
    <>
      {lands.map((land) => (
        // Leaflet reads className only on creation, hence the state in the key.
        <Polygon
          key={`fill:${land.fiefId}:${land.house}`}
          positions={land.ring}
          className={land.house ? `sot-tint sot-house-${land.house}` : "sot-wild"}
          renderer={renderer}
          stroke={false}
          noClip
          smoothFactor={0}
          eventHandlers={{
            click: (e) => {
              if (addMode) return;
              // Leaflet's stop helper is required because native stopPropagation runs too late for its internal dispatch.
              L.DomEvent.stopPropagation(e);
              onSelectFief(land.fiefId);
            },
          }}
        />
      ))}

      {unclaimedEdges.length > 0 && (
        <Polyline
          positions={unclaimedEdges}
          renderer={renderer}
          {...EDGE}
          className="sot-edge-wild"
          weight={2}
          dashArray="8 8"
          lineCap="butt"
        />
      )}

      {outlines.flatMap((land) => [
        <Polygon
          key={`dark:${land.fiefId}`}
          positions={land.dark}
          renderer={renderer}
          {...EDGE}
          className="sot-edge-dark"
          weight={2}
          lineJoin="miter"
        />,
        <Polygon
          key={`house:${land.fiefId}:${land.house}:${land.thin}`}
          positions={land.colored}
          renderer={renderer}
          {...EDGE}
          className={`sot-edge sot-house-${land.house}`}
          weight={land.thin ? 2 : 4}
          lineJoin="miter"
        />,
        ...(land.stripe
          ? [
              <Polygon
                key={`gold:${land.fiefId}`}
                positions={land.stripe}
                renderer={renderer}
          {...EDGE}
                className="sot-stripe-gold"
                weight={5}
                lineJoin="miter"
              />,
              <Polygon
                key={`red:${land.fiefId}`}
                positions={land.stripe}
                renderer={renderer}
          {...EDGE}
                className="sot-stripe-red"
                weight={5}
                dashArray="14 14"
                lineCap="butt"
                lineJoin="miter"
              />,
            ]
          : []),
      ])}

      {banners.map((b) => (
        // In add mode banners go inert, so the tap reaches the map underneath.
        <Marker
          key={`banner:${b.fiefId}:${addMode}`}
          pane={BANNER_PANE}
          position={b.position}
          icon={b.icon}
          title={b.label}
          interactive={!addMode}
          keyboard={!addMode}
          eventHandlers={activate(() => onSelectFief(b.fiefId))}
        />
      ))}
    </>
  );
}
