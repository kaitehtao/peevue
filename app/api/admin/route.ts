import { describeReview } from "@/lib/room-details";
import {notifyMembers} from "@/lib/push";
import { suggestions } from "@/lib/location-groups";
import { publicDirectory } from "@/lib/public-directory";
import { withAddressPin } from "@/lib/automatic-location";
import { decision, details, moderationRow, prepareDecision } from "@/lib/moderation";
import { z } from "zod";
import { venueSchema, bathroomSchema } from "@/lib/community";
import {
  admin,
  ApiError,
  boundedBody,
  failure,
  json,
  photoUrls,
  sameOrigin,
  service,
} from "@/lib/supabase-server";
export async function GET(request: Request) {
  try {
    await admin(request);
    const status = new URL(request.url).searchParams.get("status") || "pending";
    if (!["pending", "approved", "rejected"].includes(status))
      throw new ApiError(400, "Choose a valid status.");
    const mobile = new URL(request.url).searchParams.get("view")==="mobile";
    const page = Number(new URL(request.url).searchParams.get("page") ?? "0");
    if (!Number.isSafeInteger(page) || page < 0 || page > 100000)
      throw new ApiError(400,"Choose a valid page.");
    const size = mobile ? 25 : 40;
    const { data, error, count } = await service()
      .from("community_reviews")
      .select(
        "id,user_id,venue_id,bathroom_id,proposed_bathroom,proposed_yelp_url,bathrooms(location,gender),display_name,rating,body,passcode,visited,created_at,updated_at,photo_keys,room_details,status,moderation_note,proposed_venue,venues(*)", {count:"exact"},
      )
      .eq("status", status)
      .order("created_at", { ascending: status === "pending" }).order("id")
      .range(page*size,(page+1)*size-1);
    if (error) throw error;
    const places=!mobile&&status==="pending"&&data.some(r=>!r.venue_id&&r.proposed_venue)
      ? (await publicDirectory()).venues : [];
    return json({
      total: count,
      reviews: await Promise.all(
        data.map(async (r) => {
          const photos = await photoUrls(r.photo_keys);
          // Include structured observations in every moderator client, including older apps.
          const extra = describeReview(r);
          if(extra.length) r.body += "\n\nRestroom observations\n" + extra.join("\n");
          if (!mobile) {
            const matches = !r.venue_id && r.proposed_venue && places.length
              ? suggestions(r.proposed_venue,places).filter(x=>x.same||x.d<150).slice(0,4).map(({p})=>p)
              : [];
            return {...r,photos,matches};
          }
          const info = details(moderationRow.parse(r));
          return {...r,photos,place:info?.venue.name,address:info?.venue.address,
            location:info?.bathroom.location,gender:info?.bathroom.gender,yelp:info?.venue.yelpUrl};
        }),
      ),
    });
  } catch (e) {
    return failure(e);
  }
}
const action = z.object({
  id: z.string().uuid(),
  updatedAt: z.string().max(100),
  status: z.enum(["approved", "rejected"]),
  note: z.string().trim().max(500),
  passcode: z.string().trim().max(40).optional(),
  photos: z.array(z.string().regex(/^[0-9a-f-]{36}\.jpg$/i)).max(5),
  venue: venueSchema,
  bathroom: bathroomSchema,
});
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const who = await admin(request);
    const raw = await (await boundedBody(request, 12000)).json();
    let payload = raw;
    if (new URL(request.url).searchParams.get("view")==="mobile") {
      const parsed = decision.safeParse(raw);
      if (!parsed.success) throw new ApiError(400,"Check the review details and confirm your decision.");
      const {data,error} = await service().from("community_reviews")
        .select("id,status,updated_at,photo_keys,passcode,proposed_venue,venues(*),proposed_bathroom,bathrooms(location,gender),proposed_yelp_url")
        .eq("id",parsed.data.id).eq("status","pending").maybeSingle();
      if (error) throw error;
      payload = data && prepareDecision(moderationRow.parse(data),parsed.data);
      if (!payload) throw new ApiError(409,"This submission changed. Refresh the queue.");
    }
    const parsed = action.safeParse(payload);
    if (!parsed.success)
      throw new ApiError(
        400,
        "Check the venue details and moderation decision.",
      );
    const p = parsed.data;
    if(p.status === "approved") p.venue = await withAddressPin(p.venue);
    const { error } = await service().rpc("moderate_review", {
      p_id: p.id,
      p_actor: who.id,
      p_expected: p.updatedAt,
      p_status: p.status,
      p_note: p.note,
      p_photos: p.photos,
      p_venue: p.venue,
      p_bathroom: p.bathroom,
      p_passcode: p.passcode ?? null,
    });
    if (error) {
      if (error.message.includes("changed"))
        throw new ApiError(409, "This review has changed. Refresh the queue.");
      throw error;
    }
    try {
      const {data}=await service().from("community_reviews").select("user_id,venue_id").eq("id",p.id).maybeSingle();
      if(data)await notifyMembers([data.user_id],p.status==="approved"?data.venue_id:undefined);
    } catch { console.warn("Activity notification unavailable") }
    return json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
