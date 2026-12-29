import { and, desc, eq, gte, inArray, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { influenceEvents, ledgerEntries, notifications, ratings, thrones, users } from "@/db/schema";
import { HOUSE_BY_ID } from "@sot/core";
import { fiefIdForCoords } from "@sot/core";
import { INFLUENCE, rampedPoints, RATING_UPDATE_WINDOW_MS, underdogMultiplier } from "@sot/core";
import { notificationsFor } from "@sot/core";
import { fiefControl } from "@sot/core";
import { realmHouseShares } from "@sot/core";
import type { HouseId } from "@sot/core";
import { toGameEvent } from "./mappers";
import { sendPushToUser } from "./push";

export interface SubmitRatingInput {
  throneId: string;
  verdict: 1 | 2 | 3 | 4 | 5;
  tags: string[];
  verified: boolean;
  testimony?: string;
}

type UserRow = typeof users.$inferSelect;

export class RatingError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function submitRating(user: UserRow, input: SubmitRatingInput, now = Date.now()) {
  const result = await db.transaction(async (tx) => {
    const throne = await tx.query.thrones.findFirst({ where: eq(thrones.id, input.throneId) });
    if (!throne || throne.hiddenAt) throw new RatingError("no such throne", 404);

    const fiefId = fiefIdForCoords(throne.lat, throne.lng);

    // 24h window: a repeat visit updates the verdict, awards nothing.
    const [latest] = await tx.select().from(ratings)
      .where(and(eq(ratings.throneId, throne.id), eq(ratings.userId, user.id)))
      .orderBy(desc(ratings.createdAt)).limit(1);

    // The bonus goes to the first person to rate a throne while standing at it.
    // A rating from afar neither earns it nor uses it up.
    const winsFirstBonus =
      input.verified &&
      (await tx.select({ id: ratings.id }).from(ratings)
        .where(and(eq(ratings.throneId, throne.id), eq(ratings.verified, true), isNull(ratings.hiddenAt)))
        .limit(1)).length === 0;

    const repeat = !!latest && now - latest.createdAt.getTime() < RATING_UPDATE_WINDOW_MS;
    if (repeat) {
      await tx.update(ratings)
        .set({
          verdict: input.verdict, tags: input.tags,
          // Once you've been there, editing your rating from home doesn't undo it.
          verified: latest.verified || input.verified,
          ...(input.testimony !== undefined ? { testimony: input.testimony.trim() || null } : {}),
        })
        .where(eq(ratings.id, latest.id));
      if (!winsFirstBonus) {
        return {
          updated: true as const, influence: 0, flipped: false, firstOfName: false,
          ratingId: latest.id, blessed: false,
        };
      }
      // Rated from afar, then showed up the same day: still first in person.
    }

    // hideRating finds a rating's awards by their shared createdAt.
    const awardedAt = repeat ? latest.createdAt : new Date(now);
    const ratingId = repeat ? latest.id : (await tx.insert(ratings).values({
      throneId: throne.id, userId: user.id,
      verdict: input.verdict, tags: input.tags, verified: input.verified,
      testimony: input.testimony?.trim() || null,
      createdAt: awardedAt,
    }).returning())[0].id;

    const allEventRows = await tx.select().from(influenceEvents);
    const fiefEventRows = allEventRows.filter((e) => e.fiefId === fiefId);
    // No blessing on an empty Realm — nobody is trailing until influence exists.
    const shares = realmHouseShares(allEventRows.map(toGameEvent), now);
    const multiplier =
      allEventRows.length === 0 ? 1 : underdogMultiplier(shares.get(user.houseId) ?? 0);
    const blessed = multiplier !== 1;
    const before = fiefControl(fiefId, fiefEventRows.map(toGameEvent), now);

    const accountAgeMs = now - user.joinedAt.getTime();
    const base = repeat ? 0 : Math.ceil(
      rampedPoints(
        input.verified ? INFLUENCE.verifiedRating : INFLUENCE.hearsayRating,
        accountAgeMs
      ) * multiplier
    );
    // Paid in full even to new accounts: each throne can only give it once, and
    // on opening day everyone is new.
    const firstBonus = Math.ceil(INFLUENCE.firstOfNameBonus * multiplier);
    const newEvents = [
      ...(repeat
        ? []
        : [{
            fiefId, houseId: user.houseId, userId: user.id, points: base,
            reason: input.verified ? ("rating" as const) : ("hearsay" as const),
            throneId: throne.id, createdAt: awardedAt,
          }]),
      ...(winsFirstBonus
        ? [{
            fiefId, houseId: user.houseId, userId: user.id, points: firstBonus,
            reason: "first_of_name" as const, throneId: throne.id, createdAt: awardedAt,
          }]
        : []),
    ];
    const inserted = await tx.insert(influenceEvents).values(newEvents).returning();

    const after = fiefControl(fiefId, [...fiefEventRows, ...inserted].map(toGameEvent), now);
    const flipped = !!after.leader && (!before.leader || before.leader.houseId !== after.leader.houseId);
    const points = base + (winsFirstBonus ? firstBonus : 0);
    const houseName = HOUSE_BY_ID[user.houseId].name;

    const ledgerTexts: string[] = [];
    if (flipped && after.leader) {
      ledgerTexts.push(`🏰 **${HOUSE_BY_ID[after.leader.houseId].name}** has seized the Fief around **${throne.name}**!`);
    } else {
      ledgerTexts.push(`**${user.displayName}** struck a banner for **${houseName}** at **${throne.name}** (+${points} Influence).`);
    }

    if (winsFirstBonus) {
      ledgerTexts.push(`🏅 **${user.displayName}** earns "First of Their Name" — first to rate **${throne.name}** in person.`);
    }

    await tx.insert(ledgerEntries).values(ledgerTexts.map((text) => ({ text, createdAt: new Date(now) })));
    await tx.update(thrones).set({ lastConfirmedAt: new Date(now) }).where(eq(thrones.id, throne.id));

    return {
      updated: false as const, influence: points, flipped, firstOfName: winsFirstBonus, fief: after,
      ratingId,
      throne: { id: throne.id, lat: throne.lat, lng: throne.lng },
      blessed,
      notificationContext: {
        before,
        after,
        flipped,
        fiefId,
        contributors: [...fiefEventRows, ...inserted].map((event) => ({
          userId: event.userId,
          houseId: event.houseId,
        })),
      },
    };
  });

  if (result.updated) return result;

  // This side effect deliberately runs after the rating transaction commits:
  // a PostgreSQL statement error would otherwise poison the transaction even if caught.
  try {
    const { notificationContext, ...ratingResult } = result;
    const contributorsByHouse: Partial<Record<HouseId, string[]>> = {};
    for (const contributor of notificationContext.contributors) {
      const houseContributors = contributorsByHouse[contributor.houseId] ??= [];
      if (!houseContributors.includes(contributor.userId)) houseContributors.push(contributor.userId);
    }

    const recipientIds = [...new Set(Object.values(contributorsByHouse).flat())]
      .filter((userId) => userId !== user.id);
    if (recipientIds.length > 0) {
      const [recipientRows, recentRows] = await Promise.all([
        db.select({ id: users.id, notifyPrefs: users.notifyPrefs })
          .from(users)
          .where(inArray(users.id, recipientIds)),
        db.select({
          userId: notifications.userId,
          category: notifications.category,
          link: notifications.link,
        })
          .from(notifications)
          .where(and(
            inArray(notifications.userId, recipientIds),
            eq(notifications.link, notificationContext.fiefId),
            gte(notifications.createdAt, new Date(now - 86_400_000))
          )),
      ]);
      const prefsByUser = Object.fromEntries(
        recipientRows.map((recipient) => [recipient.id, recipient.notifyPrefs ?? {}])
      );
      const rows = notificationsFor({
        before: notificationContext.before,
        after: notificationContext.after,
        flipped: notificationContext.flipped,
        fiefId: notificationContext.fiefId,
        contributorsByHouse,
        actingUserId: user.id,
        prefsByUser,
        existingWithin24h: recentRows,
      });
      if (rows.length > 0) {
        await db.insert(notifications).values(rows.map((row) => ({ ...row, createdAt: new Date(now) })));
        // Push is an additional, best-effort transport over the same rows —
        // sendPushToUser never throws, so a send failure can't poison this block.
        await Promise.all(
          rows.map((row) =>
            sendPushToUser(row.userId, { title: row.title, body: row.body, data: { link: row.link } })
          )
        );
      }
    }
    return ratingResult;
  } catch (error) {
    console.error("notification generation failed after rating", error);
    const { notificationContext: _notificationContext, ...ratingResult } = result;
    void _notificationContext;
    return ratingResult;
  }
}
