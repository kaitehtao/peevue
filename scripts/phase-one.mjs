// node --experimental-strip-types scripts/phase-one.mjs <Overpass JSON from phase-one.overpass>
import fs from "node:fs";
import { miles, project, valley } from "../lib/trip.ts";
const data = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
if (data.remark) throw Error(data.remark);
const places = [];
function category(t, name) {
  if (t.amenity === "casino" || /\bcasino\b/i.test(name))
    return /resort/i.test(name) ? "Casino resort" : "Casino";
  if (t.amenity === "fuel")
    return /travel center|truck stop|flying j|love's|^pilot$|pilot travel|^ta$|^one9$/i.test(
      name,
    )
      ? "Truck stop"
      : "Gas station";
  if (t.amenity === "hospital") return "Hospital";
  if (t.building === "office") return "Office building";
  return (
    {
      library: "Library",
      community_centre: "Community center",
      townhall: "Government office",
      bus_station: "Train or bus station",
      theatre: "Theater",
    }[t.amenity] ||
    {
      mall: "Shopping center",
      supermarket: "Grocery store",
      department_store: "Retail store",
      convenience: "Convenience store",
    }[t.shop] ||
    { hotel: "Hotel & lounge", museum: "Museum" }[t.tourism] ||
    {
      park: "Park or trailhead",
      stadium: "Stadium or arena",
      sports_centre: "Recreation center",
    }[t.leisure]
  );
}
for (const e of data.elements) {
  const t = e.tags,
    name = (t.name || t.brand || "").trim(),
    type = category(t, name);
  if (
    !name ||
    !type ||
    typeof type !== "string" ||
    name.length > 120 ||
    t.toilets === "no" ||
    t.disused === "yes" ||
    t.construction ||
    t.abandoned === "yes" ||
    t.military ||
    /closed|emergency room|emergency department|air force base/i.test(name)
  )
    continue;
  const access = t["toilets:access"] || t.access;
  if (
    [t.access, access].some(
      (v) =>
        v &&
        !["yes", "public", "customers", "permissive", "destination"].includes(
          v,
        ),
    )
  )
    continue;
  const { lat, lon } = e.center ?? e;
  const p = { latitude: +lat.toFixed(5), longitude: +lon.toFixed(5) };
  if (!valley(p) && project(p).offset > 2) continue;
  const address =
    t["addr:street"] && t["addr:housenumber"]
      ? [
          t["addr:housenumber"] + " " + t["addr:street"],
          t["addr:city"],
          t["addr:state"],
        ]
          .filter(Boolean)
          .join(", ")
      : "";
  const direction = /northbound|\bNB\b/i.test(name)
    ? "north"
    : /southbound|\bSB\b/i.test(name)
      ? "south"
      : undefined;
  places.push({
    ...p,
    source: e.type + "/" + e.id,
    type,
    name,
    address,
    hours: t.opening_hours?.slice(0, 100),
    restriction:
      access === "customers" || t.access === "customers"
        ? "Customers only"
        : undefined,
    direction,
  });
}
const results = [];
for (const p of places.sort(
  (a, b) =>
    b.address.length - a.address.length || a.source.localeCompare(b.source),
)) {
  if (
    !results.some(
      (q) =>
        miles(p, q) < 0.13 &&
        (p.name.toLowerCase() === q.name.toLowerCase() ||
          (p.address && p.address === q.address && q.type === p.type)),
    )
  )
    results.push(p);
}
results.sort((a, b) => a.latitude - b.latitude);
console.log(
  results.length,
  results.filter(valley).length,
  results.filter((p) => project(p).offset <= 2).length,
  Object.fromEntries(
    [...new Set(results.map((p) => p.type))].map((k) => [
      k,
      results.filter((p) => p.type === k).length,
    ]),
  ),
);
fs.writeFileSync(
  "public/phase-one.json",
  JSON.stringify(
    {
      attribution: "© OpenStreetMap contributors",
      license: "https://opendatacommons.org/licenses/odbl/1-0/",
      date: data.osm3s.timestamp_osm_base,
      places: results,
    },
    null,
    1,
  ) + "\n",
);
