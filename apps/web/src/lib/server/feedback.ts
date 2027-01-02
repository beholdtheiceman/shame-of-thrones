import { and, desc, eq, gte, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { metricsEvents, users } from "@/db/schema";

/** Tester feedback. Kept as "feedback" events so the test phase needs no new
 * table; the note itself is in `meta`. */
const NAME = "feedback";
const MAX_PER_HOUR = 10;

export const FEEDBACK_KINDS = ["broken", "confusing", "idea", "love"] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

export const feedbackSchema = z.object({
  kind: z.enum(FEEDBACK_KINDS),
  text: z.string().trim().min(1).max(2000),
  device: z.string().max(300).optional(),
});

export interface FeedbackItem {
  id: string;
  kind: FeedbackKind;
  text: string;
  device: string | null;
  from: string;
  createdAt: number;
}

/** False when this player has sent too many in the last hour. */
export async function saveFeedback(userId: string, input: z.infer<typeof feedbackSchema>, now = Date.now()): Promise<boolean> {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(metricsEvents).where(and(
    eq(metricsEvents.name, NAME), eq(metricsEvents.userId, userId),
    gte(metricsEvents.createdAt, new Date(now - 3_600_000))
  ));
  if (n >= MAX_PER_HOUR) return false;
  await db.insert(metricsEvents).values({ name: NAME, userId, meta: { ...input }, createdAt: new Date(now) });
  return true;
}

export async function listFeedback(limit = 200): Promise<FeedbackItem[]> {
  const rows = await db.select({
    id: metricsEvents.id, meta: metricsEvents.meta, createdAt: metricsEvents.createdAt, from: users.displayName,
  }).from(metricsEvents).leftJoin(users, eq(users.id, metricsEvents.userId))
    .where(eq(metricsEvents.name, NAME)).orderBy(desc(metricsEvents.createdAt)).limit(limit);
  return rows.flatMap((row) => {
    const parsed = feedbackSchema.safeParse(row.meta);
    if (!parsed.success) return [];
    const { kind, text, device } = parsed.data;
    return [{ id: String(row.id), kind, text, device: device ?? null, from: row.from ?? "someone", createdAt: row.createdAt.getTime() }];
  });
}
