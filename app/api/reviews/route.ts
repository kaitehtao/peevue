import {env} from "cloudflare:workers";
import { roomForm, roomSummary, roomInput, describeReview, groupPhotos } from "@/lib/room-details";
import {facilityData} from "@/lib/facility-store";
import {flags,hoursLabel,finderStatus,roomMatch} from "@/lib/facility";
import {publicDirectory} from "@/lib/public-directory";
import { contributorStatus } from "@/lib/contributor";
import { withAddressPin } from "@/lib/automatic-location";
import { submissionSchema } from "@/lib/community";
import { sanitizeJpeg } from "@/lib/photo";
import {
  ApiError,
  boundedBody,
  configured,
  failure,
  ipQuota,
  notifyQueue,
  json,
  sameOrigin,
  service,
  user,
} from "@/lib/supabase-server";
function browserMapToken(request:Request){
  const host = new URL(request.url).hostname;
  if(host!=="peevue.com" && host!=="www.peevue.com")return;
  try {
    const value=JSON.parse((env as {PEEVUE_MAPKIT_WEB?:string}).PEEVUE_MAPKIT_WEB || "{}")[host];
    return typeof value==="string" && /^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(value)?value:undefined;
  } catch {return}
}
export async function GET(request:Request) {
  try {
    if (!configured())
      return json({ reviews: [], venues: [], contributionsEnabled: false });
    const db = service();
    const {reviews,venues,bathrooms,roots}=await publicDirectory();
    const {profiles:details,pins,owners,replies,cleaned,today}=await facilityData(roots);
    const authors=[...new Set(reviews.map(r=>r.user_id).filter(Boolean))];
    const profiles=authors.length?await db.from("member_profiles").select("user_id").eq("is_public",true).in("user_id",authors):{data:[],error:null};
    if(profiles.error)throw profiles.error;
    const webMapToken=browserMapToken(request);
    const publicAuthors=new Set(profiles.data!.map(p=>p.user_id));
    return json({
      contributionsEnabled: true, roomForm,
      // Only the domain-restricted public MapKit JS token belongs in this binding.
      webRouteTimes: !!webMapToken, webMapToken,
      today: Object.fromEntries(today),
      reviews: reviews.map((r) => ({
        id: r.id,
        venueId: r.venue_id, response:replies.get(r.id),
        bathroomId: r.bathroom_id,
        name: r.display_name,
        profileId: publicAuthors.has(r.user_id)?r.user_id:null,
        rating: r.rating,
        body: r.body, observations:describeReview(r),
        photoGroups:r.photo_keys.map(k=>r.room_details?.groups[k]??"Other"),
        passcode: r.passcode,
        visited: r.visited,
        createdAt: r.created_at,
        photos: r.photo_keys.map((k: string) => "/api/photos/" + k),
      })),
      venues: venues!.map((v) => {
        const rs = reviews.filter((r) => r.venue_id === v.id);
        const rooms = bathrooms.filter(b=>b.venue_id===v.id);
        const features=flags({...v,bathrooms:rooms},details.get(v.id)).filter(f=>f!=="No code"||!rs.some(r=>r.passcode));
        return {
          ...v,...pins.get(v.id),
          finder:finderStatus(details.get(v.id), v.access, today.get(v.id)),
          facility:details.get(v.id),hoursLabel:hoursLabel(details.get(v.id)),ownerVerified:owners.has(v.id),cleaned:cleaned.get(v.id),
          lastVisit:rs.map(r=>r.visited).sort().at(-1),
          features,
          yelpUrl: v.yelp_url,
          bathrooms: rooms.map(b=>{
            const br = rs.filter(r=>r.bathroom_id===b.id);
            const summary=roomSummary(br);
            const matches=roomMatch(rooms.length>1?features.filter(tag=>!["Accessible","Changing table","No code","Free"].includes(tag)):features,summary.facts,summary.schedule,b.gender);
            if(br.some(r=>r.passcode))matches.features=matches.features.filter(f=>f!=="No code");
            return {summary, ...matches, id:b.id,venueId:v.id,location:b.location,gender:b.gender,count:br.length,score:br.reduce((n,r)=>n+r.rating,0)/br.length,photos:br.flatMap(r=>r.photo_keys.map((k:string)=>"/api/photos/"+k))};
          }),
          locationSource: pins.has(v.id)?"manual":v.location_source,
          score: rs.reduce((n, r) => n + r.rating, 0) / rs.length,
          count: rs.length,
          photos: rs.flatMap((r) =>
            r.photo_keys.map((k: string) => "/api/photos/" + k),
          ),
        };
      }),
    });
  } catch (e) {
    return failure(e);
  }
}
export async function POST(request: Request) {
  const uploaded: string[] = [];
  try {
    sameOrigin(request);
    const db = service();
    await ipQuota(request, "submit", 8, 3600);
    const who = await user(request);
    if (contributorStatus(who)==="paused") throw new ApiError(403,"Contributions are paused for this account. Contact PEEVUE support.");

    const form = await (await boundedBody(request)).formData();
    let raw: unknown;
    try {
      raw = JSON.parse(String(form.get("submission")));
    } catch {
      throw new ApiError(400, "Please check your submission.");
    }
    const parsed = submissionSchema.safeParse(raw);
    if (!parsed.success)
      throw new ApiError(400, parsed.error.issues[0].message);
    const input = parsed.data;
    const receipt = String(form.get("receipt") || "");
    if (!/^[0-9a-f-]{36}$/i.test(receipt))
      throw new ApiError(400, "Please reopen the review form.");
    const receiptHash = Array.from(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(receipt),
        ),
      ),
    )
      .map((x) => x.toString(16).padStart(2, "0"))
      .join("");
    const { data: existing, error: existingError } = await db
      .from("community_reviews")
      .select("receipt_hash")
      .eq("id", input.id)
      .maybeSingle();
    if (existingError) throw existingError;
    if (existing) {
      if (existing.receipt_hash !== receiptHash)
        throw new ApiError(409, "Please reopen the review form.");
      return json({ id: input.id, status: "received" });
    }
    if (input.venueId) {
      const { data, error } = await db
        .from("venues")
        .select("id")
        .eq("id", input.venueId)
        .maybeSingle();
      if (error) throw error;
      if (!data)
        throw new ApiError(
          400,
          "Please choose an existing bathroom or add a new one.",
        );
    }
    if (input.bathroomId) {
      const {data,error} = await db.from("bathrooms").select("id,venue_id").eq("id",input.bathroomId).maybeSingle();
      if(error) throw error;
      if(!data) throw new ApiError(400,"Choose a bathroom within the selected property.");
      if(data.venue_id!==input.venueId){
        const {roots}=await publicDirectory();
        if(roots.get(data.venue_id)!==input.venueId)throw new ApiError(400,"Choose a bathroom within the selected property.");
        // Preserve the composite bathroom/property foreign key for linked rooms.
        input.venueId=data.venue_id;
      }
    }
    if(input.venue && !input.venueId) input.venue = await withAddressPin(input.venue);
    const files = form.getAll("photos");
    if (files.length > 5) throw new ApiError(400, "Choose up to five photos.");
    const rawDetails = (raw as Record<string,unknown>).roomDetails;
    const observations = roomInput(input.visited, files.length).safeParse(rawDetails === undefined ? {emptyPhotos:true} : rawDetails);
    if(!observations.success)throw new ApiError(400,observations.error.issues[0].message);
    const clean = await Promise.all(
      files.map(async (f) => {
        if (!(f instanceof File) || f.type !== "image/jpeg")
          throw new ApiError(400, "Choose JPEG photos.");
        try {
          return sanitizeJpeg(new Uint8Array(await f.arrayBuffer()));
        } catch (e) {
          throw new ApiError(400, (e as Error).message);
        }
      }),
    );
    for (const bytes of clean) {
      const key = crypto.randomUUID() + ".jpg";
      const { error } = await db.storage
        .from("review-photos")
        .upload(key, bytes, { contentType: "image/jpeg", upsert: false });
      if (error) throw error;
      uploaded.push(key);
    }
    const { error } = await db
      .from("community_reviews")
      .insert({
        id: input.id,
        receipt_hash: receiptHash,
        user_id: who?.id || null,
        venue_id: input.venueId,
        bathroom_id: input.bathroomId,
        proposed_bathroom: input.bathroom,
        proposed_yelp_url: input.yelpUrl || null,
        proposed_venue: input.venueId ? null : input.venue,
        display_name: input.name,
        rating: input.rating,
        body: input.body,
        passcode: input.passcode,
        visited: input.visited,
        photo_keys: uploaded,
        room_details: rawDetails == null ? null : {
          facts: observations.data.facts,
          groups: groupPhotos(uploaded,observations.data.categories,input.body)
        },
        status: "pending",
      });
    if (error) throw error;
    // A mail failure must never undo a committed submission or remove its images.
    await notifyQueue().catch(() => undefined);
    return json({ id: input.id, status: "pending" }, 201);
  } catch (e) {
    if (uploaded.length)
      await service().storage.from("review-photos").remove(uploaded);
    return failure(e);
  }
}
