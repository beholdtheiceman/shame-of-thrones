import { createECDH, hkdfSync } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { after } from "next/server";
import { sendNotification, type PushSubscription } from "web-push";
import { z } from "zod";
import { db } from "@/db/client";
import { pushTokens, users } from "@/db/schema";

/** Phone alerts for moderators, sent straight to their browser (Web Push). */

/** The server calls whatever address a subscription names, so only accept the
 * browsers' own push services. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];

function isPushService(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && !url.port && PUSH_HOSTS.some((host) => host.test(url.hostname));
  } catch {
    return false;
  }
}

export const subscriptionSchema = z.object({
  endpoint: z.string().max(1000).refine(isPushService),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

/** Key pair that identifies this server to push services. Derived from the
 * sign-in secret so there is no extra secret to set up; changing that secret
 * means turning alerts on again. */
function keys(): { publicKey: string; privateKey: string } | null {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return null;
  const ecdh = createECDH("prime256v1");
  const seed = Buffer.from(hkdfSync("sha256", secret, "shame-of-thrones", "web-push-vapid-v1", 32));
  ecdh.setPrivateKey(seed);
  return { publicKey: ecdh.getPublicKey().toString("base64url"), privateKey: seed.toString("base64url") };
}

export const alertsPublicKey = (): string | null => keys()?.publicKey ?? null;

export async function saveSubscription(userId: string, subscription: PushSubscription): Promise<void> {
  const token = JSON.stringify({ endpoint: subscription.endpoint, keys: subscription.keys });
  await db.insert(pushTokens).values({ userId, token, platform: "web" })
    .onConflictDoUpdate({ target: pushTokens.token, set: { userId, platform: "web" } });
}

export async function removeSubscription(userId: string, endpoint: string): Promise<void> {
  const rows = await db.select({ id: pushTokens.id, token: pushTokens.token }).from(pushTokens)
    .where(and(eq(pushTokens.userId, userId), eq(pushTokens.platform, "web")));
  for (const row of rows) {
    if (parse(row.token)?.endpoint === endpoint) await db.delete(pushTokens).where(eq(pushTokens.id, row.id));
  }
}

function parse(token: string) {
  try {
    return subscriptionSchema.parse(JSON.parse(token));
  } catch {
    return null;
  }
}

export interface Alert {
  title: string;
  body: string;
  /** Path to open when tapped. */
  link: string;
}

/** Best effort: never throws, so a failed alert can't break what caused it. */
export async function sendModeratorAlert(alert: Alert, onlyUserId?: string): Promise<number> {
  const pair = keys();
  if (!pair) return 0;
  try {
    const rows = await db.select({ id: pushTokens.id, token: pushTokens.token }).from(pushTokens)
      .innerJoin(users, eq(users.id, pushTokens.userId))
      .where(and(
        eq(pushTokens.platform, "web"), eq(users.role, "moderator"),
        onlyUserId ? eq(users.id, onlyUserId) : undefined
      ));
    const sent = await Promise.all(rows.map(async (row) => {
      const subscription = parse(row.token);
      if (!subscription) return false;
      try {
        await sendNotification(subscription, JSON.stringify(alert), {
          vapidDetails: { subject: "https://shame-of-thrones.vercel.app", ...pair },
          TTL: 86_400, urgency: "high", timeout: 10_000,
        });
        return true;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        // The browser dropped this subscription; stop trying it.
        if (status === 404 || status === 410) await db.delete(pushTokens).where(eq(pushTokens.id, row.id));
        else console.error("moderator alert failed", status ?? error);
        return false;
      }
    }));
    return sent.filter(Boolean).length;
  } catch (error) {
    console.error("moderator alert failed", error);
    return 0;
  }
}

/** Send once the player already has their answer. */
export function alertModerators(alert: Alert): void {
  try {
    after(() => sendModeratorAlert(alert));
  } catch {
    // Outside a request (tests) there is nothing to wait for.
    void sendModeratorAlert(alert);
  }
}
