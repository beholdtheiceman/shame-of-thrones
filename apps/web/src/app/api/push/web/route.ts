import { NextResponse } from "next/server";
import { z } from "zod";
import { sessionInfo } from "@/lib/server/session";
import { alertsPublicKey, removeSubscription, saveSubscription, sendModeratorAlert, subscriptionSchema } from "@/lib/server/webAlerts";

export const dynamic = "force-dynamic";

async function moderatorId(): Promise<string | null> {
  const info = await sessionInfo();
  return info.kind === "user" && info.user.role === "moderator" ? info.user.id : null;
}
const forbidden = () => NextResponse.json({ error: "forbidden" }, { status: 403 });

export async function GET() {
  if (!(await moderatorId())) return forbidden();
  return NextResponse.json({ publicKey: alertsPublicKey() });
}

/** Turn alerts on for this browser, and prove it with a first one. */
export async function POST(req: Request) {
  const id = await moderatorId();
  if (!id) return forbidden();
  const parsed = subscriptionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid body" }, { status: 400 });
  await saveSubscription(id, parsed.data);
  const sent = await sendModeratorAlert(
    { title: "Alerts are on", body: "You'll hear about new photos and feedback here.", link: "/moderation" },
    id
  );
  return NextResponse.json({ ok: true, sent });
}

export async function DELETE(req: Request) {
  const id = await moderatorId();
  if (!id) return forbidden();
  const parsed = z.object({ endpoint: z.string() }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid body" }, { status: 400 });
  await removeSubscription(id, parsed.data.endpoint);
  return NextResponse.json({ ok: true });
}
