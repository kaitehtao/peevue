import { z } from "zod";
import { admin, ApiError, boundedBody, failure, json, sameOrigin, service } from "@/lib/supabase-server";
import { contributorChange, contributorStatus } from "@/lib/contributor";

async function inspect(id: string) {
  const db = service();
  const {data,error} = await db.auth.admin.getUserById(id);
  if (error || !data.user) throw new ApiError(404,"Member unavailable.");
  const role = await db.from("administrators").select("user_id").eq("user_id",id).maybeSingle();
  if (role.error) throw role.error;
  if (role.data || data.user.app_metadata.peevue_deleting)
    throw new ApiError(403,"This account cannot be changed here.");
  return contributorStatus(data.user);
}

export async function GET(request: Request) {
  try {
    await admin(request);
    const id = z.string().uuid().safeParse(new URL(request.url).searchParams.get("member"));
    if (!id.success) throw new ApiError(400,"Choose a member.");
    const status = await inspect(id.data);
    const {count,error} = await service().from("community_reviews")
      .select("id",{count:"exact",head:true}).eq("user_id",id.data).eq("status","approved");
    if (error) throw error;
    return json({status,approved:count});
  } catch (error) { return failure(error); }
}

export async function POST(request:Request) {
  try {
    sameOrigin(request);
    const actor = await admin(request);
    const result = contributorChange.safeParse(await (await boundedBody(request,1024)).json().catch(()=>null));
    if (!result.success) throw new ApiError(400,"Check the member and action.");
    const {member,expected,next} = result.data;
    if (member===actor.id) throw new ApiError(403,"You cannot change your own standing.");
    if (await inspect(member)!==expected) throw new ApiError(409,"Standing changed. Reload this member.");
    const {error} = await service().auth.admin.updateUserById(member,{
      app_metadata:{peevue_standing:next,peevue_standing_at:new Date().toISOString()}
    });
    if (error) throw error;
    return json({ok:true,status:next});
  } catch(error) { return failure(error); }
}
