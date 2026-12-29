import { useEffect, useMemo, useState } from "react";
import type { LatLngBounds } from "leaflet";
import { fiefIdForCoords, isKnownPlace, placeRef, PLACE_TILE_ZOOM, type Place } from "@sot/core";
import { api, type RealmDTO, type ThroneDTO } from "./api";

/** Below this zoom only thrones players have touched are shown. */
export const PLACES_MIN_ZOOM = 14;
/** Shops you'd only care about on the street you're on appear from here in. */
const EVERY_PLACE_ZOOM = 16;
/** A wide desktop window at the lowest zoom needs about this many squares. */
const MAX_SQUARES = 48;

interface Square {
  x: number;
  y: number;
}
const loaded = new Map<string, { square: Square; places: Place[] }>();
const loading = new Map<string, Promise<void>>();

const n = 2 ** PLACE_TILE_ZOOM;
const toX = (lng: number) => Math.floor(((lng + 180) / 360) * n);
const toY = (lat: number) => {
  const sin = Math.sin((lat * Math.PI) / 180);
  return Math.floor((0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * n);
};
const keyOf = ({ x, y }: Square) => `${x}/${y}`;

function load(square: Square): Promise<void> {
  const key = keyOf(square);
  if (loaded.has(key)) return Promise.resolve();
  let job = loading.get(key);
  if (!job) {
    job = api
      .places(square.x, square.y)
      .then(({ places }) => void loaded.set(key, { square, places }))
      .catch(() => {}) // asked for again the next time the map moves
      .finally(() => loading.delete(key));
    loading.set(key, job);
  }
  return job;
}

const NO_AMENITIES = { accessible: false, babyChanging: false, genderNeutral: false, freeAccess: false, open24h: false };

function toThrone(place: Place, { x, y }: Square): ThroneDTO {
  return {
    id: placeRef(x, y, place.id), placeId: place.id, place: true, listed: true,
    name: place.name, lat: place.lat, lng: place.lng, category: place.category, status: "verified",
    amenities: NO_AMENITIES, addedBy: "", addedAt: 0, lastConfirmedAt: 0,
    fiefId: fiefIdForCoords(place.lat, place.lng), score: null, ratingCount: 0, photoCount: 0,
  };
}

/** Squares covering these bounds, nearest the middle first. */
export function squaresIn(bounds: Pick<LatLngBounds, "getNorth" | "getSouth" | "getWest" | "getEast">): Square[] {
  const [x0, x1] = [toX(bounds.getWest()), toX(bounds.getEast())];
  const [y0, y1] = [toY(bounds.getNorth()), toY(bounds.getSouth())];
  const squares: Square[] = [];
  for (let x = x0; x <= x1; x++) {
    for (let y = Math.max(0, y0); y <= Math.min(n - 1, y1); y++) squares.push({ x: ((x % n) + n) % n, y });
  }
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  return squares
    .sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))
    .slice(0, MAX_SQUARES);
}

function known(realm: RealmDTO | null) {
  return [...(realm?.thrones ?? []), ...(realm?.closed ?? [])];
}

/** Everyday places for the squares on screen, minus those already in the realm. */
export function usePlaces(squares: Square[], zoom: number, realm: RealmDTO | null): ThroneDTO[] {
  const [arrivals, setArrivals] = useState(0);
  useEffect(() => {
    let live = true;
    for (const square of squares) {
      if (!loaded.has(keyOf(square))) void load(square).then(() => live && setArrivals((c) => c + 1));
    }
    return () => {
      live = false;
    };
  }, [squares]);

  return useMemo(() => {
    void arrivals; // recompute as squares come in
    const taken = known(realm);
    const every = zoom >= EVERY_PLACE_ZOOM;
    return squares.flatMap((s) => {
      const got = loaded.get(keyOf(s));
      if (!got) return [];
      return got.places.filter((p) => (every || p.major) && !isKnownPlace(p, taken)).map((p) => toThrone(p, s));
    });
  }, [squares, zoom, realm, arrivals]);
}

/** Everyday places around a point, for finding the nearest one. */
export async function placesNear(lat: number, lng: number, realm: RealmDTO | null): Promise<ThroneDTO[]> {
  const [x, y] = [toX(lng), toY(lat)];
  const squares = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => ({ x: (x + dx + n) % n, y: y + dy })))
    .filter((s) => s.y >= 0 && s.y < n);
  await Promise.all(squares.map(load));
  const taken = known(realm);
  return squares.flatMap((s) =>
    (loaded.get(keyOf(s))?.places ?? []).filter((p) => !isKnownPlace(p, taken)).map((p) => toThrone(p, s))
  );
}
