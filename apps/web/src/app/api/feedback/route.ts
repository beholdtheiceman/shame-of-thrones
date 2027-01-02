import { NextResponse } from "next/server";
import { feedbackSchema, saveFeedback } from "@/lib/server/feedback";
import { sessionInfo } from "@/lib/server/session";
import { alertModerators } from "@/lib/server/webAlerts";

export async function POST(req: Request) {
  const info = await sessionInfo();
  if (info.kind !== "user") return NextResponse.json({ error: "Sign in to send feedback." }, { status: 401 });
  const parsed = feedbackSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Write something first." }, { status: 400 });
  if (!(await saveFeedback(info.user.id, parsed.data))) {
    return NextResponse.json({ error: "That's a lot of feedback. Try again in an hour." }, { status: 429 });
  }
  alertModerators({
    title: `Feedback from ${info.user.displayName}`,
    body: parsed.data.text.slice(0, 140),
    link: "/feedback",
  });
  return NextResponse.json({ ok: true }, { status: 201 });
}
