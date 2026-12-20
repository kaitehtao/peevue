import { GET as reports } from "../reports/route";
import { database } from "@/lib/storage";
import {
  admin,
  ApiError,
  boundedBody,
  json,
  failure,
  sameOrigin,
} from "@/lib/supabase-server";
import { publicDirectory } from "@/lib/public-directory";
import { record } from "@/lib/location-ledger";
import { activeChanges } from "@/lib/location-groups";
import { z } from "zod";
export async function GET(req: Request) {
  try {
    await admin(req);
    const { venues, bathrooms, reviews, log, all, rooms } =
      await publicDirectory();
    const labels = Object.fromEntries([
      ...all.map((v) => [v.id, v.name + " · " + v.address]),
      ...rooms.map((b) => [b.id, b.location + " · " + b.gender]),
      ...reviews.map((r) => [r.id, r.visited + " · " + r.id.slice(0, 8)]),
    ]);
    if (new URL(req.url).searchParams.has("tools")) {
      const places = venues.map((v) => ({ id: v.id, label: labels[v.id] }));
      const roomsList = bathrooms.map((b) => ({
        id: b.id,
        label: labels[b.venue_id] + " · " + labels[b.id],
        parent: b.venue_id,
      }));
      const visits = reviews.map((r) => ({
        id: r.id,
        label:
          labels[r.venue_id] +
          " · " +
          labels[r.id] +
          " · " +
          r.body.slice(0, 50),
        parent: r.bathroom_id,
      }));
      const undo = activeChanges(log).map((e) => ({
        id: String(e.seq),
        label: e.kind + " · " + labels[e.source] + " → " + labels[e.target],
      }));
      const reportResponse = await reports(req);
      if (!reportResponse.ok) return reportResponse;
      const { reports: messages, content } = (await reportResponse.json()) as {
        reports: {
          reason: string;
          member_messages?: { sender: string; body: string };
        }[];
        content: { kind: string; reason: string; target: string }[] | null;
      };
      const issues = [
        ...messages.map((m) => ({
          label: m.reason + " · " + (m.member_messages?.body || "Unavailable"),
          member: m.member_messages?.sender,
        })),
        ...(content ?? []).map((c) => {
          const r = reviews.find((r) => r.id === c.target);
          return {
            label:
              c.kind +
              " · " +
              c.reason +
              " · " +
              (r ? labels[r.venue_id] + " · " + r.body : c.target),
            member: c.kind === "member" ? c.target : r?.user_id,
          };
        }),
      ];
      if (!content)
        issues.push({
          label: "Content reports unavailable. Refresh to retry.",
          member: null,
        });
      return json({
        issues,
        version: log.at(-1)?.seq ?? 0,
        stats:
          venues.length +
          " facilities · " +
          bathrooms.length +
          " restrooms · " +
          reviews.length +
          " reviews · " +
          reviews.reduce((n, r) => n + r.photo_keys.length, 0) +
          " photos",
        tools: [
          {
            kind: "venue",
            title: "Merge facilities",
            sources: places,
            targets: places,
          },
          {
            kind: "room",
            title: "Merge restrooms",
            sources: roomsList,
            targets: roomsList,
          },
          {
            kind: "move",
            title: "Move review",
            sources: visits,
            targets: roomsList,
          },
          { kind: "undo", title: "Undo change", sources: undo, targets: [] },
        ],
      });
    }
    return json({
      venues,
      bathrooms,
      reviews: reviews.map(
        ({ id, venue_id, bathroom_id, visited, rating, body }) => ({
          id,
          venue_id,
          bathroom_id,
          visited,
          rating,
          excerpt: body.slice(0, 60),
        }),
      ),
      log,
      labels,
    });
  } catch (e) {
    return failure(e);
  }
}
const change = z.object({
  version: z.number().int().nonnegative(),
  kind: z.enum(["venue", "room", "move", "undo"]),
  source: z.string().min(1).max(36),
  target: z.string().max(36),
});
export async function POST(req: Request) {
  try {
    sameOrigin(req);
    const who = await admin(req);
    const parsed = change.safeParse(
      await (await boundedBody(req, 2048)).json(),
    );
    if (!parsed.success) throw new ApiError(400, "Check your selection.");
    const { version, kind, source, target } = parsed.data;
    const { venues, bathrooms, reviews, log } = await publicDirectory();
    const a = bathrooms.find((b) => b.id === source),
      b = bathrooms.find((b) => b.id === target);
    const valid =
      kind === "undo"
        ? activeChanges(log).some((e) => String(e.seq) === source) &&
          target === ""
        : kind === "venue"
          ? [source, target].every((id) => venues.some((v) => v.id === id))
          : kind === "room"
            ? a && b && a.venue_id === b.venue_id
            : b &&
              reviews.some((r) => r.id === source && r.bathroom_id !== target);
    if (
      !valid ||
      source === target ||
      version !== (log.at(-1)?.seq ?? 0) ||
      !(await record(database(), version, kind, source, target, who.id))
    )
      throw new ApiError(
        409,
        "The directory changed or this selection is invalid. Refresh and check the entries.",
      );
    return json({ saved: true, ok: true });
  } catch (e) {
    return failure(e);
  }
}
