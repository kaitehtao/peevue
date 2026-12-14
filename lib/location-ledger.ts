import type { database } from "./storage";
type DB = ReturnType<typeof database>;
import {
  strong,
  addressKey,
  words,
  type Change,
  type Place,
} from "./location-groups";
export const table =
  "CREATE TABLE IF NOT EXISTS directory_changes (seq INTEGER PRIMARY KEY,kind TEXT NOT NULL,source TEXT NOT NULL,target TEXT NOT NULL,actor TEXT NOT NULL,created TEXT DEFAULT CURRENT_TIMESTAMP)";
export async function record(
  db: DB,
  version: number,
  kind: string,
  source: string,
  target: string,
  actor: string,
) {
  const result = await db
    .prepare(
      "INSERT INTO directory_changes(seq,kind,source,target,actor) SELECT ?,?,?,?,? WHERE (SELECT COALESCE(MAX(seq),0) FROM directory_changes)=?",
    )
    .bind(version + 1, kind, source, target, actor, version)
    .run();
  return result.meta.changes === 1;
}
// Fingerprints of manually reviewed public listing pairs. Changes to the business
// name or address before the first rollout invalidate that pairing.
const verified = [
  ["e0463deee16ee0eef2ede1e6", "1c492b0c30a42979b07523bc"],
  ["630ffbc473b747bb3b305d61", "888a6dbda2df3e4c82327dc4"],
  ["5b3d5b42ac73e96d542b450e", "a386f69a04f4154bac87a1b7"],
];
async function fingerprint(v: Place) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode([v.id, v.name, v.address].join("|")),
  );
  return Array.from(new Uint8Array(hash).slice(0, 12), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}
export async function ledger(db: DB, places: Place[]) {
  await db.prepare(table).run();
  const read = async () =>
    (
      await db
        .prepare("SELECT * FROM directory_changes ORDER BY seq")
        .all<Change>()
    ).results;
  const log = await read();
  const touched = new Set(
    log.filter((e) => e.kind === "venue").flatMap((e) => [e.source, e.target]),
  );
  const pairs: Place[][] = [];
  if (
    log.filter((e) => e.actor === "Directory import").length < verified.length
  ) {
    const map = new Map(
      await Promise.all(
        places.map(async (p) => [await fingerprint(p), p] as const),
      ),
    );
    for (const [from, to] of verified) {
      const a = map.get(from),
        b = map.get(to);
      if (a && b && !touched.has(a.id) && !touched.has(b.id)) {
        pairs.push([a, b]);
        touched.add(a.id);
        touched.add(b.id);
      }
    }
  }
  const imported = pairs.length;
  const candidates = new Map<string, Place>();
  for (const p of [...places].sort((a, b) => a.id.localeCompare(b.id))) {
    if (touched.has(p.id)) continue;
    const key = words(p.name) + "|" + addressKey(p.address),
      existing = candidates.get(key);
    if (existing && strong(existing, p)) pairs.push([p, existing]);
    else candidates.set(key, p);
  }
  let version = log.at(-1)?.seq ?? 0;
  for (const [i, [a, b]] of pairs.entries()) {
    if (
      !(await record(
        db,
        version,
        "venue",
        a.id,
        b.id,
        i < imported ? "Directory import" : "Automatic match",
      ))
    )
      break;
    version++;
  }
  return pairs.length ? read() : log;
}
