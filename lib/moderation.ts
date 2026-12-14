import { z } from "zod";

// Native clients send a decision, never a copy of unreviewed property metadata.
export const decision = z.object({
  id: z.string().uuid(),
  updatedAt: z.string().min(1).max(100),
  status: z.enum(["approved","rejected"]),
  note: z.string().trim().max(500),
  photos: z.array(z.string()).max(5),
  checked: z.literal(true),
  keepPasscode: z.boolean(),
  name: z.string().trim().min(2).max(120),
  address: z.string().trim().min(8).max(250),
  location: z.string().trim().min(2).max(120),
}).strict();

const property = z.object({
  name:z.string(),address:z.string(),location_source:z.string().optional(),
  yelp_url:z.string().nullish(),yelpUrl:z.string().nullish(),locationSource:z.string().optional()
}).passthrough().nullish();
const room = z.object({location:z.string(),gender:z.string()}).nullish();
export const moderationRow = z.object({
  id:z.string(), updated_at:z.string(),status:z.string(),photo_keys:z.array(z.string()),passcode:z.string().nullish(),
  proposed_venue:property,venues:property,proposed_yelp_url:z.string().nullish(),
  proposed_bathroom:room,bathrooms:room
});
type Row = z.infer<typeof moderationRow>;

export function details(row:Row) {
  const venue = row.proposed_venue ?? row.venues;
  const bathroom = row.proposed_bathroom ?? row.bathrooms;
  if (!venue || !bathroom) return null;
  return { venue:{...venue,locationSource:venue.locationSource ?? venue.location_source,
    yelpUrl:row.proposed_yelp_url ?? venue.yelpUrl ?? venue.yelp_url ?? ""}, bathroom };
}

export function prepareDecision(row:Row, input:z.infer<typeof decision>) {
  const original = details(row);
  if (!original || row.id!==input.id || row.status!=="pending" || row.updated_at!==input.updatedAt ||
      new Set(input.photos).size!==input.photos.length || input.photos.some(key=>!row.photo_keys.includes(key))) return null;
  const moved = original.venue.address!==input.address;
  return {
    id:row.id, updatedAt:row.updated_at, status:input.status, note:input.note,
    photos:input.status==="rejected" ? row.photo_keys : row.photo_keys.filter(key=>input.photos.includes(key)),
    passcode:input.keepPasscode || input.status==="rejected" ? row.passcode ?? "" : "",
    venue:{...original.venue,name:input.name,address:input.address,
      ...(moved ? {latitude:null,longitude:null,locationSource:"manual"} : {})},
    bathroom:{...original.bathroom,location:input.location},
  };
}

// Batch decisions are restricted to text on an existing, unchanged listing.
export function batchEligible(row: {
  status:string; photo_keys:string[]; passcode:string|null; proposed_venue:unknown;
  proposed_bathroom:unknown; proposed_yelp_url:string|null; bathrooms:unknown; venues:unknown
}) {
  return row.status==="pending" && !row.photo_keys.length && !row.passcode &&
    !row.proposed_venue && !row.proposed_bathroom && !row.proposed_yelp_url &&
    !!row.bathrooms && !!row.venues;
}
