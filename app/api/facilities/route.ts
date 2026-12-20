import { pacificStart, currentDay, observation } from "@/lib/today";
import { roadById } from "@/lib/road-stops";
import { notifyMembers } from "@/lib/push";
import { z } from "zod";
import {
  admin,
  administratorAccess,
  ApiError,
  boundedBody,
  failure,
  json,
  notifyQueue,
  quota,
  sameOrigin,
  service,
  user,
} from "@/lib/supabase-server";
import { publicDirectory } from "@/lib/public-directory";
import {
  facilityDB,
  facilityData,
  type RequestRow,
} from "@/lib/facility-store";
import { badge, facility } from "@/lib/facility";
import { contributorStatus } from "@/lib/contributor";
const uuid = z.string().uuid();
const input = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("today"),
    venue: z.union([uuid, z.string().refine((id) => roadById.has(id))]),
    payload: observation,
  }),
  z.object({ kind: z.literal("profile"), venue: uuid, payload: facility }),
  z.object({
    kind: z.literal("pin"),
    venue: uuid,
    payload: z.object({
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
    }),
  }),
  z.object({
    kind: z.literal("claim"),
    venue: uuid,
    payload: z.string().trim().min(10).max(400),
  }),
  z.object({
    kind: z.literal("reply"),
    venue: uuid,
    review: uuid,
    payload: z.string().trim().min(2).max(500),
  }),
  z.object({ kind: z.literal("clean"), venue: uuid }),
  z.object({ kind: z.literal("compete"), enabled: z.boolean() }),
  z.object({
    kind: z.literal("decision"),
    id: uuid,
    state: z.enum(["approved", "rejected", "revoked"]),
    verified: z.boolean(),
  }),
]);
export async function GET(req: Request) {
  try {
    const queue = new URL(req.url).searchParams.has("queue");
    const who = queue ? await admin(req) : await user(req);
    const db = await facilityDB(),
      { venues, reviews, roots } = await publicDirectory();
    const { profiles, owners } = await facilityData(roots);
    if (queue) {
      const rows = await db
        .prepare(
          "SELECT * FROM place_updates WHERE state IN ('pending','approved') AND (kind!='today' OR created>=?) ORDER BY state DESC,created DESC LIMIT 200",
        )
        .bind(pacificStart())
        .all<RequestRow>();
      return json({
        rows: rows.results
          .filter((r) => r.kind !== "today" || currentDay(r.created + "Z"))
          .map((r) => ({
            ...r,
            place: roadById.has(r.venue)
              ? [
                  roadById.get(r.venue)?.name,
                  roadById.get(r.venue)?.direction,
                ].join(" ")
              : venues.find((v) => v.id === roots.get(r.venue))?.name,
          })),
        stats: {
          places: venues.length,
          reviews: reviews.length,
          photos: reviews.reduce((n, r) => n + r.photo_keys.length, 0),
          contributors: new Set(reviews.map((r) => r.user_id).filter(Boolean))
            .size,
          week: reviews.filter(
            (r) => Date.parse(r.created_at) > Date.now() - 7 * 86400000,
          ).length,
        },
      });
    }
    const opted = (
      await db
        .prepare("SELECT id FROM place_members WHERE compete=1")
        .all<{ id: string }>()
    ).results.map((r) => r.id);
    const names = new Map<string, string>();
    for (let i = 0; i < opted.length; i += 60) {
      const { data, error } = await service()
        .from("member_profiles")
        .select("user_id,display_name")
        .eq("is_public", true)
        .in("user_id", opted.slice(i, i + 60));
      if (error) throw error;
      for (const p of data) names.set(p.user_id, p.display_name);
    }
    const cities = new Map(
      venues.map((v) => [v.id, profiles.get(v.id)?.city || v.area]),
    );
    const scores = new Map<string, Set<string>>();
    for (const r of reviews) {
      if (!r.user_id || !names.has(r.user_id)) continue;
      const city = cities.get(r.venue_id);
      if (!city || city === "Outside Las Vegas") continue;
      const k = JSON.stringify([city, r.user_id]);
      const set = scores.get(k) ?? new Set<string>();
      set.add(r.venue_id);
      scores.set(k, set);
    }
    const board = Array.from(scores, ([k, v]) => {
      const [city, id] = JSON.parse(k);
      return {
        city,
        id,
        name: names.get(id),
        count: v.size,
        badge: badge(reviews.filter((r) => r.user_id === id).length),
      };
    }).sort((a, b) => b.count - a.count);
    const mine = who ? reviews.filter((r) => r.user_id === who.id).length : 0;
    return json({
      board,
      mine,
      badge: badge(mine),
      joined: who && opted.includes(who.id),
      signedIn: !!who,
      owned: who
        ? [...owners].filter(([, v]) => v === who.id).map(([k]) => k)
        : [],
    });
  } catch (e) {
    return failure(e);
  }
}
export async function POST(req: Request) {
  try {
    sameOrigin(req);
    const who = (await user(req, true))!;
    const parsed = input.safeParse(await (await boundedBody(req, 7000)).json());
    if (!parsed.success)
      throw new ApiError(400, "Check your details and opening times.");
    const p = parsed.data,
      db = await facilityDB();
    if (p.kind === "decision") {
      if (!(await administratorAccess(who)))
        throw new ApiError(403, "Moderator required.");
      const row = await db
        .prepare("SELECT * FROM place_updates WHERE id=?")
        .bind(p.id)
        .first<RequestRow>();
      if (
        !row ||
        (row.author === who.id && p.state === "approved") ||
        (p.state === "approved" && !p.verified)
      )
        throw new ApiError(
          403,
          "An independent moderator must verify this update.",
        );
      if (p.state === "approved") {
        const { venues, roots, reviews } = await publicDirectory();
        const { owners } = await facilityData(roots);
        if (
          (row.kind === "today" && !currentDay(row.created + "Z")) ||
          (!venues.some((v) => v.id === row.venue) &&
            !(row.kind === "today" && roadById.has(row.venue))) ||
          (row.kind === "claim" && owners.has(row.venue)) ||
          (["reply", "clean"].includes(row.kind) &&
            owners.get(row.venue) !== row.author) ||
          (row.kind === "reply" &&
            !reviews.some(
              (r) => r.id === row.review && r.venue_id === row.venue,
            ))
        )
          throw new ApiError(
            409,
            "Place or owner changed. Recheck before publishing.",
          );
      }
      const result = await db
        .prepare(
          "UPDATE place_updates SET state=?,moderator=?,decided=CURRENT_TIMESTAMP WHERE id=? AND state=? AND NOT (kind='claim' AND ?='approved' AND EXISTS(SELECT 1 FROM place_updates WHERE venue=? AND kind='claim' AND state='approved'))",
        )
        .bind(
          p.state,
          who.id,
          p.id,
          p.state === "revoked" ? "approved" : "pending",
          p.state,
          row.venue,
        )
        .run();
      if (!result.meta.changes)
        throw new ApiError(409, "Already handled. Refresh the queue.");
      try {
        const members = [row.author];
        if (row.kind === "reply" && p.state === "approved") {
          const { data } = await service()
            .from("community_reviews")
            .select("user_id")
            .eq("id", row.review)
            .maybeSingle();
          if (data?.user_id) members.push(data.user_id);
        }
        await notifyMembers(members);
      } catch {
        console.warn("Activity notification unavailable");
      }
      return json({ ok: true });
    }
    if (p.kind === "compete" && !p.enabled) {
      await db
        .prepare("DELETE FROM place_members WHERE id=?")
        .bind(who.id)
        .run();
      return json({ ok: true });
    }
    if (!who.email_confirmed_at || contributorStatus(who) === "paused")
      throw new ApiError(
        403,
        "Verify your account and check contribution access.",
      );
    if (p.kind === "compete") {
      await db
        .prepare("INSERT OR REPLACE INTO place_members(id,compete) VALUES(?,1)")
        .bind(who.id)
        .run();
      return json({ ok: true });
    }
    await quota("facility:" + who.id, 12, 3600);
    const { venues, roots, reviews } = await publicDirectory();
    if (
      !venues.some((v) => v.id === p.venue) &&
      !(p.kind === "today" && roadById.has(p.venue))
    )
      throw new ApiError(404, "Choose a current facility.");
    const { owners } = await facilityData(roots);
    if (p.kind === "claim" && owners.has(p.venue))
      throw new ApiError(409, "Already claimed.");
    if (
      (p.kind === "reply" || p.kind === "clean") &&
      owners.get(p.venue) !== who.id
    )
      throw new ApiError(403, "Verified facility manager required.");
    if (
      p.kind === "reply" &&
      !reviews.some((r) => r.venue_id === p.venue && r.id === p.review)
    )
      throw new ApiError(404, "Review unavailable.");
    await db
      .prepare(
        "INSERT INTO place_updates(id,venue,author,kind,review,payload) VALUES(?,?,?,?,?,?)",
      )
      .bind(
        crypto.randomUUID(),
        p.venue,
        who.id,
        p.kind,
        p.kind === "reply" ? p.review : "",
        JSON.stringify(p.kind === "clean" ? "Cleaning reported" : p.payload),
      )
      .run();
    await notifyQueue().catch(() => {});
    return json({ pending: true });
  } catch (e) {
    return failure(e);
  }
}
