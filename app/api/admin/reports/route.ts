import { admin, failure, json, service } from "@/lib/supabase-server";
import { database } from "@/lib/storage";
import { listReports, reportTable } from "@/lib/content-reports";

export async function GET(request: Request) {
  try {
    await admin(request);
    const { data, error } = await service().from("member_reports")
      .select("id,reason,created_at,member_messages(body,sender,recipient)")
      .order("created_at", { ascending: false }).limit(100);
    if (error) throw error;
    try {
      const db = database();
      await db.prepare(reportTable).run();
      const { results } = await db.prepare(listReports).all();
      return json({ reports: data, content: results });
    } catch {
      return json({ reports: data, content: null });
    }
  } catch (error) {
    return failure(error);
  }
}
