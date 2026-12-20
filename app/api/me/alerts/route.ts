import { z } from "zod";
import {
  ApiError,
  boundedBody,
  failure,
  json,
  quota,
  sameOrigin,
  user,
} from "@/lib/supabase-server";
import { facilityDB } from "@/lib/facility-store";
import { pushAvailable } from "@/lib/push";
const settings = z.object({
  token: z.string().regex(/^[0-9a-f]{64,256}$/),
  enabled: z.boolean(),
  favorites: z.array(z.string().uuid()).max(100).default([]),
});
export async function POST(req: Request) {
  try {
    sameOrigin(req);
    const who = (await user(req, true))!;
    const parsed = settings.safeParse(
      await (await boundedBody(req, 6000)).json(),
    );
    if (!parsed.success)
      throw new ApiError(400, "Check your notification settings.");
    const { token, enabled, favorites } = parsed.data;
    const db = await facilityDB();
    if (!enabled) {
      await db
        .prepare("DELETE FROM place_alerts WHERE member=? AND id=?")
        .bind(who.id, token)
        .run();
    } else {
      if (!pushAvailable())
        throw new ApiError(503, "Notifications are not available yet.");
      await quota("notifications:" + who.id, 30, 3600);
      await db
        .prepare(
          "INSERT OR REPLACE INTO place_alerts(id,member,subscription,prefs) VALUES(?,?,?,?)",
        )
        .bind(token, who.id, token, JSON.stringify(favorites))
        .run();
    }
    return json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
