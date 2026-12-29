import { NextResponse } from "next/server";
import { PLACE_TILE_ZOOM } from "@sot/core";
import { placesInTile } from "@/lib/server/placeTiles";

/** Everyday places in one map square. The same for everyone and slow to change,
 * so the CDN answers nearly every request. */
export async function GET(_req: Request, { params }: { params: Promise<{ x: string; y: string }> }) {
  const raw = await params;
  const valid = (v: string) => /^\d{1,5}$/.test(v) && Number(v) < 2 ** PLACE_TILE_ZOOM;
  if (!valid(raw.x) || !valid(raw.y)) return NextResponse.json({ error: "no such square" }, { status: 400 });
  try {
    const places = await placesInTile(Number(raw.x), Number(raw.y));
    return NextResponse.json(
      { places },
      { headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000" } }
    );
  } catch (error) {
    console.error("place tile failed", raw, error);
    return NextResponse.json({ error: "places unavailable" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
