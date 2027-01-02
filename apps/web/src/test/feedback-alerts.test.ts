import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/db/client";
import { metricsEvents, pushTokens } from "@/db/schema";
import { resetDb } from "./db";
import { makeUser } from "./fixtures";

vi.mock("@/auth", () => ({ auth: vi.fn() }));
// Keep the real module's shape, so a wrong import name fails here too.
vi.mock("web-push", async (original) => ({ ...(await original<typeof import("web-push")>()), sendNotification: vi.fn() }));
import { sendNotification } from "web-push";
import { auth } from "@/auth";
import { POST as postFeedback } from "@/app/api/feedback/route";
import { GET as getKey, POST as subscribe, DELETE as unsubscribe } from "@/app/api/push/web/route";
import { listFeedback } from "@/lib/server/feedback";
import { sendPushToUser } from "@/lib/server/push";
import { alertsPublicKey, saveSubscription, sendModeratorAlert } from "@/lib/server/webAlerts";

const send = vi.mocked(sendNotification);
const sub = (id: string) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${id}`, keys: { p256dh: "p", auth: "a" } });
const req = (body: unknown, method = "POST") => new Request("http://test/", { method, body: JSON.stringify(body) });
const signIn = (user: { googleSubject: string } | null) =>
  vi.mocked(auth).mockResolvedValue((user && { googleSubject: user.googleSubject }) as never);
const alert = { title: "t", body: "b", link: "/moderation" };

beforeEach(async () => {
  await resetDb();
  await db.delete(metricsEvents);
  vi.stubEnv("AUTH_SECRET", "throwaway-test-value");
  vi.mocked(auth).mockReset();
  send.mockReset().mockResolvedValue({} as never);
});

describe("feedback", () => {
  it("needs a signed-in player", async () => {
    signIn(null);
    expect((await postFeedback(req({ kind: "idea", text: "hi" }))).status).toBe(401);
  });

  it("saves the note with who sent it and alerts moderators", async () => {
    const mod = await makeUser({ role: "moderator" });
    await saveSubscription(mod.id, sub("mod"));
    const player = await makeUser({ displayName: "ser.flush" });
    signIn(player);
    expect((await postFeedback(req({ kind: "broken", text: "  map froze ", device: "Pixel" }))).status).toBe(201);
    expect(await listFeedback()).toMatchObject([{ kind: "broken", text: "map froze", device: "Pixel", from: "ser.flush" }]);
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(JSON.parse(send.mock.calls[0][1] as string)).toEqual({ title: "Feedback from ser.flush", body: "map froze", link: "/feedback" });
  });

  it("refuses empty notes and unknown kinds", async () => {
    signIn(await makeUser());
    expect((await postFeedback(req({ kind: "idea", text: "   " }))).status).toBe(400);
    expect((await postFeedback(req({ kind: "rant", text: "x" }))).status).toBe(400);
  });

  it("stops a player after ten in an hour", async () => {
    signIn(await makeUser());
    for (let i = 0; i < 10; i++) expect((await postFeedback(req({ kind: "idea", text: `${i}` }))).status).toBe(201);
    expect((await postFeedback(req({ kind: "idea", text: "more" }))).status).toBe(429);
  });
});

describe("moderator alerts", () => {
  it("are for moderators only", async () => {
    signIn(await makeUser());
    expect((await getKey()).status).toBe(403);
    expect((await subscribe(req(sub("x")))).status).toBe(403);
    expect((await unsubscribe(req({ endpoint: "x" }, "DELETE"))).status).toBe(403);
  });

  it("turn on with a first alert, and off again", async () => {
    signIn(await makeUser({ role: "moderator" }));
    expect((await (await getKey()).json()).publicKey).toHaveLength(87);
    expect(await (await subscribe(req(sub("phone")))).json()).toEqual({ ok: true, sent: 1 });
    await unsubscribe(req({ endpoint: sub("phone").endpoint }, "DELETE"));
    expect(await db.select().from(pushTokens)).toHaveLength(0);
  });

  it("only accept a real push service address", async () => {
    signIn(await makeUser({ role: "moderator" }));
    for (const endpoint of ["http://fcm.googleapis.com/x", "https://169.254.169.254/", "https://fcm.googleapis.com.evil.test/", "https://evil.test/fcm.googleapis.com"]) {
      expect((await subscribe(req({ ...sub("x"), endpoint }))).status).toBe(400);
    }
  });

  it("skip people who are no longer moderators", async () => {
    const user = await makeUser();
    await saveSubscription(user.id, sub("old"));
    expect(await sendModeratorAlert(alert)).toBe(0);
    expect(send).not.toHaveBeenCalled();
  });

  it("drop a dead subscription, keep one that failed for now, and never throw", async () => {
    const mod = await makeUser({ role: "moderator" });
    await saveSubscription(mod.id, sub("gone"));
    await saveSubscription(mod.id, sub("busy"));
    send.mockImplementation(async (s) => { throw Object.assign(new Error("x"), { statusCode: s.endpoint.endsWith("gone") ? 410 : 503 }); });
    expect(await sendModeratorAlert(alert)).toBe(0);
    const left = await db.select().from(pushTokens);
    expect(left).toHaveLength(1);
    expect(left[0].token).toContain("busy");
  });

  it("keep the same key between calls, and never go through Expo", async () => {
    expect(alertsPublicKey()).toBe(alertsPublicKey());
    const mod = await makeUser({ role: "moderator" });
    await saveSubscription(mod.id, sub("web"));
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await sendPushToUser(mod.id, { title: "t", body: "b" });
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
