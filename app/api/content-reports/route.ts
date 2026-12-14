import { addReport, reportInput, reportTable } from "@/lib/content-reports";
import { database } from "@/lib/storage";
import { ApiError, boundedBody, failure, ipQuota, json, sameOrigin, service } from "@/lib/supabase-server";

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const body = await boundedBody(request, 1024);
    const input = reportInput.safeParse(await body.json().catch(() => null));
    if (!input.success) throw new ApiError(400, "Choose a public item and a valid report reason.");
    const { kind, target, reason } = input.data;
    await ipQuota(request, "content-report", 20, 3600);
    const db = service();
    const { data, error } = kind === "review"
      ? await db.from("community_reviews").select("id").eq("id", target).eq("status", "approved").maybeSingle()
      : await db.from("member_profiles").select("user_id").eq("user_id", target).eq("is_public", true).maybeSingle();
    if (error) throw error;
    if (!data) throw new ApiError(404, "This content is no longer public.");
    const queue = database();
    await queue.batch([queue.prepare(reportTable), queue.prepare(addReport).bind(kind, target, reason)]);
    return json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
