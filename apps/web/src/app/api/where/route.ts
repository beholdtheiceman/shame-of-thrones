import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** A rough guess at the visitor's city from their connection, so a first visit
 * opens somewhere useful without asking for location. Never stored. */
export function GET(req: Request) {
  const lat = Number(req.headers.get("x-vercel-ip-latitude") ?? NaN);
  const lng = Number(req.headers.get("x-vercel-ip-longitude") ?? NaN);
  const known = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 85 && Math.abs(lng) <= 180;
  return NextResponse.json(known ? { lat, lng } : { lat: null, lng: null }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
