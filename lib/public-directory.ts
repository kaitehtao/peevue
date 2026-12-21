import { database } from "@/lib/storage";
import { service } from "@/lib/supabase-server";
import { group, type Place, type Room, type Visit } from "./location-groups";
import { ledger } from "./location-ledger";

type ReviewRow = Visit & {
  user_id: string | null;
  display_name: string;
  rating: number;
  body: string;
  passcode: string;
  visited: string;
  created_at: string;
  updated_at: string;
  photo_keys: string[];
  room_details: import("./room-details").RoomDetails | null;
};
type VenueRow = Place & {
  tags:string[];
  area: string;
  location_source: string;
  type: string;
  access: string;
  yelp_url: string | null;
};
export async function publicDirectory() {
  const db = service();
  async function read<T>(table: string, columns: string) {
    const rows: T[] = [];
    for (let offset = 0; ; offset += 200) {
      let query = db.from(table).select(columns);
      if (table === "community_reviews") query = query.eq("status", "approved");
      const { data, error } = await query
        .order("id")
        .range(offset, offset + 199);
      if (error) throw error;
      rows.push(...(data as unknown as T[]));
      if (data.length < 200) return rows;
    }
  }
  const reviews = await read<ReviewRow>(
    "community_reviews",
    "id,user_id,venue_id,bathroom_id,display_name,rating,body,passcode,visited,created_at,updated_at,photo_keys,room_details",
  );
  reviews.sort((a, b) => b.created_at.localeCompare(a.created_at));
  const [all, rooms] = await Promise.all([
    read<VenueRow>("venues", "*"),
    read<Room>("bathrooms", "id,venue_id,location,gender"),
  ]);
  const used = new Set(reviews.map((r) => r.venue_id));
  const log = await ledger(
    database(),
    all.filter((p) => used.has(p.id)),
  );
  return { ...group(all, rooms, reviews, log), log, all, rooms };
}
