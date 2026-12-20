import { pacificStart } from "@/lib/today";
import { badge } from "@/lib/facility";
import { facilityDB } from "@/lib/facility-store";
import { contributorStatus } from "@/lib/contributor";
import {
  administratorAccess,
  failure,
  json,
  service,
  user,
} from "@/lib/supabase-server";

// Counts only: account screens don't need private photo URLs or the full queue.
export async function GET(request: Request) {
  try {
    const who = (await user(request, true))!;
    const isAdmin = await administratorAccess(who);
    const db = service();
    const { data, error } = await db
      .from("community_reviews")
      .select("status,updated_at")
      .eq("user_id", who.id)
      .in("status", ["approved", "rejected"])
      .order("updated_at", { ascending: false })
      .limit(1);
    if (error) throw error;
    let pending = 0;
    if (isAdmin) {
      const result = await db
        .from("community_reviews")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending");
      if (result.error) throw result.error;
      pending = result.count ?? 0;
    }
    const notices: string[] = [];
    const [mine, messages] = await Promise.all([
      db
        .from("community_reviews")
        .select("id")
        .eq("user_id", who.id)
        .eq("status", "approved"),
      db
        .from("member_messages")
        .select("id", { head: true, count: "exact" })
        .eq("recipient", who.id)
        .is("read_at", null),
    ]);
    if (mine.data) {
      notices.push(
        badge(mine.data.length) +
          " · " +
          mine.data.length +
          " approved reviews",
      );
      const facility = await facilityDB();
      const updates = await facility
        .prepare(
          "SELECT kind,state FROM place_updates WHERE author=? AND state!='pending' ORDER BY decided DESC LIMIT 1",
        )
        .bind(who.id)
        .first<{ kind: string; state: string }>();
      if (updates)
        notices.push(
          "Latest facility update · " + updates.kind + " " + updates.state,
        );
      const ids = new Set(mine.data.map((r) => r.id));
      const replies = await facility
        .prepare(
          "SELECT DISTINCT review FROM place_updates WHERE kind='reply' AND state='approved'",
        )
        .all<{ review: string }>();
      const count = replies.results.filter((r) => ids.has(r.review)).length;
      if (count) notices.push("Reviews with manager replies · " + count);
      if (isAdmin)
        notices.push(
          "Pending facility updates · " +
            (await facility
              .prepare(
                "SELECT COUNT(*) FROM place_updates WHERE state='pending' AND (kind!='today' OR created>=?)",
              )
              .bind(pacificStart())
              .first("COUNT(*)")),
        );
    }
    if (messages.count) notices.push("Unread messages · " + messages.count);
    return json({
      notices,
      standing: contributorStatus(who),
      isAdmin,
      pending,
      latest: data[0] ?? null,
    });
  } catch (error) {
    return failure(error);
  }
}
