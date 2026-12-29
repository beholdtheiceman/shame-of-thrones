import { NextResponse } from "next/server";
import { z } from "zod";
import { parsePlaceRef } from "@sot/core";
import { AgeGateError, requireAgeGate } from "@/lib/server/ageGate";
import { reportNoRestroom, throneIdFor } from "@/lib/server/places";
import { sessionInfo } from "@/lib/server/session";
import { enforceHardCeiling, evaluateSignals, RateLimitError } from "@/lib/server/signals";
import { requireGoodStanding, StandingError } from "@/lib/server/standing";
import { ThroneError } from "@/lib/server/thrones";
import { scheduleTriage } from "@/lib/server/triage";

const bodySchema = z.object({
  throneId: z.string().uuid().or(z.string().refine((s) => parsePlaceRef(s) !== null)),
  verified: z.literal(true), // only from someone who is there
});

export async function POST(req: Request) {
  const info = await sessionInfo();
  if (info.kind !== "user") return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid body" }, { status: 400 });
  try {
    await requireAgeGate(info.user.googleSubject);
    requireGoodStanding(info.user);
    await enforceHardCeiling(info.user.id);
    const now = Date.now();
    const throneId = await throneIdFor(parsed.data.throneId);
    const { points } = await reportNoRestroom(info.user, throneId, now);
    const row = await evaluateSignals({ kind: "confirmation", subjectId: throneId, user: info.user }, now);
    if (row) scheduleTriage(row.id);
    return NextResponse.json({ ok: true, points });
  } catch (e) {
    if (e instanceof AgeGateError) return NextResponse.json({ error: e.code }, { status: e.status });
    if (e instanceof StandingError) return NextResponse.json({ error: e.code, until: e.until ?? null }, { status: e.status });
    if (e instanceof RateLimitError || e instanceof ThroneError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    throw e;
  }
}
