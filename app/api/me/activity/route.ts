import { contributorStatus } from "@/lib/contributor";
import { administratorAccess, failure, json, service, user } from "@/lib/supabase-server";

// Counts only: account screens don't need private photo URLs or the full queue.
export async function GET(request:Request) {
  try {
    const who = (await user(request,true))!;
    const isAdmin = await administratorAccess(who);
    const db = service();
    const {data,error} = await db.from("community_reviews")
      .select("status,updated_at").eq("user_id",who.id)
      .in("status",["approved","rejected"]).order("updated_at",{ascending:false}).limit(1);
    if (error) throw error;
    let pending = 0;
    if (isAdmin) {
      const result = await db.from("community_reviews").select("id",{count:"exact",head:true}).eq("status","pending");
      if (result.error) throw result.error;
      pending = result.count ?? 0;
    }
    return json({standing:contributorStatus(who),isAdmin,pending,latest:data[0] ?? null});
  } catch(error) { return failure(error); }
}
