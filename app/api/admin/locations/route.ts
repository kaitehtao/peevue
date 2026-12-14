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
    return json({ saved: true });
  } catch (e) {
    return failure(e);
  }
}
