export type Place = {
  id: string;
  name: string;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
};
export type Room = {
  id: string;
  venue_id: string;
  location: string;
  gender: string;
};
export type Visit = { id: string; venue_id: string; bathroom_id: string };
export type Change = {
  seq: number;
  kind: "venue" | "room" | "move" | "undo";
  source: string;
  target: string;
  actor: string;
  created: string;
};
const abbreviations: Record<string, string> = {
  street: "st",
  road: "rd",
  avenue: "ave",
  boulevard: "blvd",
  lane: "ln",
  drive: "dr",
  highway: "hwy",
  suite: "ste",
  north: "n",
  south: "s",
  east: "e",
  west: "w",
  nevada: "nv",
  california: "ca",
};
export function words(s: string) {
  return s
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
export function addressKey(s: string) {
  return words(s.replace(/#/g, " unit "))
    .replace(/ united states( of america)?$/, "")
    .split(" ")
    .map((w) => (Object.hasOwn(abbreviations, w) ? abbreviations[w] : w))
    .join(" ");
}
export function meters(a: Omit<Place, "id">, b: Place) {
  if (
    a.latitude == null ||
    a.longitude == null ||
    b.latitude == null ||
    b.longitude == null
  )
    return Infinity;
  return (
    111320 *
    Math.hypot(
      a.latitude - b.latitude,
      (a.longitude - b.longitude) * Math.cos((a.latitude * Math.PI) / 180),
    )
  );
}
export function strong(a: Place, b: Place) {
  const key = addressKey(a.address),
    d = meters(a, b);
  return (
    words(a.name) !== "" &&
    words(a.name) === words(b.name) &&
    key === addressKey(b.address) &&
    /^\d+\s/.test(key) &&
    key.split(" ").length >= 5 &&
    /\b\d{5}\b/.test(key) &&
    (d === Infinity || d < 65)
  );
}
export function suggestions(a: Omit<Place, "id">, places: Place[]) {
  const name = words(a.name),
    addr = addressKey(a.address);
  return places
    .map((p) => ({
      p,
      d: meters(a, p),
      same: addr.length >= 8 && addressKey(p.address) === addr,
      similar:
        name.length >= 3 &&
        (words(p.name).includes(name) || name.includes(words(p.name))),
    }))
    .filter((x) => x.same || x.d < 110 || x.similar)
    .sort(
      (a, b) =>
        Number(b.same) - Number(a.same) ||
        Number(b.similar) - Number(a.similar) ||
        a.d - b.d,
    );
}
export function activeChanges(log: Change[]) {
  const undone = new Set(
    log.filter((e) => e.kind === "undo").map((e) => e.source),
  );
  return log.filter((e) => e.kind !== "undo" && !undone.has(String(e.seq)));
}
// Replay links over approved rows. Never rewrite review content, media or original foreign keys.
export function group<V extends Place, B extends Room, R extends Visit>(
  places: V[],
  rooms: B[],
  visits: R[],
  log: Change[],
) {
  const roots = new Map(places.map((p) => [p.id, p.id])),
    roomRoots = new Map(rooms.map((b) => [b.id, b.id]));
  const moves = new Map<string, string>();
  function join(map: Map<string, string>, from: string, to: string) {
    const a = map.get(from),
      b = map.get(to);
    if (!a || !b || a === b) return;
    for (const [id, parent] of map) if (parent === a) map.set(id, b);
  }
  const changes = activeChanges(log);
  for (const e of changes)
    if (e.kind === "venue") join(roots, e.source, e.target);
  const byRoom = new Map(rooms.map((b) => [b.id, b]));
  for (const e of changes) {
    const a = byRoom.get(e.source),
      b = byRoom.get(e.target);
    if (
      e.kind === "room" &&
      a &&
      b &&
      roots.get(a.venue_id) === roots.get(b.venue_id)
    )
      join(roomRoots, e.source, e.target);
    if (e.kind === "move" && b) moves.set(e.source, b.id);
  }
  const bathrooms = rooms
    .filter((b) => roomRoots.get(b.id) === b.id)
    .map((b) => ({ ...b, venue_id: roots.get(b.venue_id) ?? b.venue_id }));
  const reviews = visits.map((r) => {
    const bathroom_id =
      roomRoots.get(moves.get(r.id) ?? r.bathroom_id) ?? r.bathroom_id;
    const owner = byRoom.get(bathroom_id)?.venue_id ?? r.venue_id;
    return { ...r, bathroom_id, venue_id: roots.get(owner) ?? owner };
  });
  const used = new Set(reviews.map((r) => r.venue_id)),
    occupied = new Set(reviews.map((r) => r.bathroom_id));
  return {
    roots,
    venues: places.filter((p) => used.has(p.id)),
    reviews,
    bathrooms: bathrooms.filter((b) => occupied.has(b.id)),
  };
}
