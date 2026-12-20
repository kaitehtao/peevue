import { pacificStart, todayReports } from "./today";
import { database } from "./storage";
import type { Facility } from "./facility";
export type RequestRow = {
  id: string;
  venue: string;
  author: string;
  kind: string;
  review: string;
  payload: string;
  state: string;
  created: string;
  decided: string;
};
export async function facilityDB() {
  const db = database();
  await db.batch([
    db.prepare(
      "CREATE TABLE IF NOT EXISTS place_updates(id TEXT PRIMARY KEY,venue TEXT NOT NULL,author TEXT NOT NULL,kind TEXT NOT NULL,review TEXT NOT NULL,payload TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'pending',created TEXT DEFAULT CURRENT_TIMESTAMP,decided TEXT,moderator TEXT)",
    ),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS place_members(id TEXT PRIMARY KEY,compete INTEGER NOT NULL DEFAULT 0)",
    ),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS place_alerts(id TEXT PRIMARY KEY,member TEXT NOT NULL,subscription TEXT NOT NULL,prefs TEXT NOT NULL)",
    ),
  ]);
  return db;
}
export async function facilityData(roots: Map<string, string>) {
  const db = await facilityDB();
  const { results } = await db
    .prepare(
      "SELECT * FROM place_updates WHERE state='approved' AND (kind!='today' OR created>=?) ORDER BY decided DESC,rowid DESC",
    )
    .bind(pacificStart())
    .all<RequestRow>();
  const pins = new Map<string, { latitude: number; longitude: number }>();
  const profiles = new Map<string, Facility>(),
    owners = new Map<string, string>(),
    cleaned = new Map<string, string>(),
    replies = new Map<string, string>();
  for (const row of results) {
    const key = roots.get(row.venue) ?? row.venue;
    if (row.kind === "pin" && !pins.has(key))
      pins.set(key, JSON.parse(row.payload));
    if (row.kind === "claim" && !owners.has(key)) owners.set(key, row.author);
    if (row.kind === "profile" && !profiles.has(key))
      profiles.set(key, {
        ...JSON.parse(row.payload),
        verified: row.decided + "Z",
      });
  }
  for (const row of results) {
    const key = roots.get(row.venue) ?? row.venue;
    if (owners.get(key) !== row.author) continue;
    if (row.kind === "clean" && !cleaned.has(key))
      cleaned.set(key, row.created + "Z");
    if (row.kind === "reply" && !replies.has(row.review))
      replies.set(row.review, JSON.parse(row.payload));
  }
  for (const [key, p] of profiles) {
    p.owner = owners.has(key);
    p.cleaned = cleaned.get(key);
  }
  return {
    today: todayReports(results, roots),
    pins,
    profiles,
    owners,
    cleaned,
    replies,
  };
}
export async function eraseFacilityAccount(id: string) {
  const db = await facilityDB();
  await db.batch(
    [
      "DELETE FROM place_updates WHERE author=?",
      "DELETE FROM place_members WHERE id=?",
      "DELETE FROM place_alerts WHERE member=?",
    ].map((sql) => db.prepare(sql).bind(id)),
  );
}
