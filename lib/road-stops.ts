// Planning landmarks, not a database of reviews. Mile estimates reference
// progress on the guide line from LA. Route by street address or Caltrans pin.
export type RoadStop = {
  name: string;
  at: number;
  exit?:number;
  accessNote?:string;
  address: string;
  source: string;
  kind:
    | "County"
    | "City"
    | "Operator"
    | "Caltrans"
    | "Directory"
    | "Travel center";
  phone?: string;
  service?: "24h station" | "24h travel center" | "6 am–midnight venue";
  direction?: "north" | "south";
  caution?: string;
  pin?: string;
};
const caltrans =
  "https://geodata.dot.ca.gov/arcgis/rest/services/chhighway/Rest_Areas/FeatureServer/0";
function restAreas(direction: "north" | "south"): RoadStop[] {
  const north = direction === "north";
  return [
    {
      name: "Clyde V. Kane",
      at: north ? 142.81 : 142.9,
      kind: "Caltrans",
      direction,
      address: "I-15 · 30 miles east of Barstow",
      pin: north ? "35.031498,-116.470163" : "35.034632,-116.470655",
      source: caltrans,
    },
    {
      name: "Valley Wells",
      at: north ? 195.63 : 195.56,
      kind: "Caltrans",
      direction,
      address: "I-15 · 26 miles west of Nevada state line",
      pin: north ? "35.433558,-115.699327" : "35.435863,-115.701505",
      source: caltrans,
      caution: "Construction project. Do not rely on this stop.",
    },
  ];
}
export const roadStops: RoadStop[] = [
  {
    name: "Baldwin Mini Park",
    at: 10,
    address: "3750 Baldwin Ave, El Monte, CA",
    kind: "City",
    source: "https://elmonteca.gov/165/Parks-Facilities",
  },
  {
    name: "Covina Park",
    at: 20,
    address: "301 N 4th Ave, Covina, CA",
    kind: "City",
    source: "https://covinaca.gov/parks/covina-park/",
  },
  {
    name: "John Galvin Park",
    at: 34,
    address: "1072 N Grove Ave, Ontario, CA",
    kind: "City",
    source:
      "https://www.ontarioca.gov/government/communitylife/recreation-community-services/parks/john-galvin-park",
  },
  {
    name: "Sierra Crest Park",
    at: 50,
    address: "4860 Condor Ave, Fontana, CA",
    kind: "City",
    source: "https://www.fontanaca.gov/3139/Sierra-Crest-Park",
  },
  {
    name: "Pilot #381 · Exit 141",
    at: 69.5,
    address: "8701 US-395, Hesperia, CA",
    kind: "Travel center",
    phone: "760-956-2844",
    service: "24h travel center",
    source: "https://pilotcompany.com/locations/us/ca/hesperia/8701-us-395",
  },
  {
    name: "Shell · Bear Valley",
    at: 75,
    address: "12130 Bear Valley Road, Victorville, CA",
    kind: "Operator",
    service: "24h station",
    phone: "760-244-9973",
    source:
      "https://find.shell.com/us/fuel/10005851-12130-bear-valley-road/en_US",
  },
  {
    name: "Doris Davies Park",
    at: 78,
    address: "16451 Pebble Beach Dr, Victorville, CA",
    kind: "Directory",
    source:
      "https://www.tennispickleballcalifornia.com/courts/california/victorville/doris-davies-park-in-victorville/",
  },
  {
    name: "Pilot #282 · Exit 178",
    at: 105,
    address: "2591 Commerce Pkwy, Barstow, CA",
    kind: "Travel center",
    phone: "760-253-2861",
    service: "24h travel center",
    source:
      "https://pilotcompany.com/locations/us/ca/barstow/2591-commerce-pkwy",
  },
  {
    name: "Shell · Lenwood",
    exit:178,
    at: 105,
    address: "2870 Lenwood Road, Barstow, CA",
    kind: "Operator",
    service: "24h station",
    phone: "760-253-4930",
    source: "https://find.shell.com/us/fuel/10007795-2870-lenwood-rd/en_US",
  },
  {
    name: "EddieWorld",
    exit:194,
    at: 120,
    address: "36017 Calico Road, Yermo, CA",
    kind: "Operator",
    phone: "760-441-7993",
    service: "6 am–midnight venue",
    source: "https://eddieworld.com/",
  },
  ...restAreas("north"),
  ...restAreas("south"),
  {
    name: "Shell · Baker",
    at: 171.4,
    address: "72352 Baker Blvd, Baker, CA",
    kind: "Operator",
    service: "24h station",
    phone: "760-733-4753",
    source: "https://find.shell.com/us/fuel/10010553-72352-baker-blvd/en_US",
  },
  {
    name: "Shell · Cima Road",
    exit:272,
    accessNote:"Shell lists 24-hour fuel only. Call to confirm restroom access, hours and purchase rules.",
    at: 198,
    address: "65845 Cima Rd, Nipton, CA",
    kind: "Directory",
    phone: "760-856-2258",
    source: "https://find.shell.com/us/fuel/10052314-65845-cima-rd/en_US",
  },
  {
    name: "Flying J #513 · Exit 1",
    at: 219.9,
    address: "115 West Primm Blvd, Jean, NV",
    kind: "Travel center",
    phone: "702-679-6666",
    service: "24h travel center",
    source: "https://pilotcompany.com/locations/us/nv/jean/115-west-primm-blvd",
  },
  {
    name: "Terrible’s Road House",
    at: 232.2,
    address: "1 Goodsprings Rd, Jean, NV",
    kind: "Operator",
    source: "https://terriblesroadhouse.com/",
  },
  {
    name: "ONE9 #1395 · Exit 12",
    at: 232.2,
    address: "22535 S Las Vegas Blvd, Jean, NV",
    kind: "Travel center",
    phone: "702-874-1515",
    service: "24h travel center",
    source:
      "https://pilotcompany.com/locations/us/nv/jean/22535-s-las-vegas-blvd",
  },
  {
    name: "Silverado Ranch Park",
    at: 251,
    address: "9855 Gilespie Street, Las Vegas, NV",
    kind: "County",
    source:
      "https://parkslocator.clarkcountynv.gov/Search/ParkDetail?parkId=16",
  },
];
export function roadPlan(
  mode: "north" | "south",
  start: number,
  end: number,
  night: boolean,
  manual: boolean,
  unavailable = new Set<string>(),
) {
  const sign = mode === "north" ? 1 : -1;
  const rows = roadStops
    .filter(
      (s) =>
        (!s.direction || s.direction === mode) &&
        (!night || s.service?.startsWith("24h")),
    )
    .map((stop) => ({ stop, distance: (stop.at - start) * sign }))
    .filter((r) => r.distance >= (manual && !r.stop.direction ? -1.5 : 0))
    .sort((a, b) => a.distance - b.distance);
  const gaps: { from: string; to: string; miles: number }[] = [];
  let last = 0,
    from = "Start";
  function check(to: string, d: number) {
    const miles = Math.round(d - last);
    if (miles > 25) gaps.push({ from, to, miles });
    from = to;
    last = d;
  }
  for (const { stop, distance } of rows) {
    if (
      unavailable.has(roadId(stop)) ||
      stop.caution ||
      stop.kind === "Directory" ||
      stop.kind === "Travel center"
    )
      continue;
    check(stop.name, Math.max(0, distance));
  }
  check(mode === "north" ? "Las Vegas" : "Los Angeles", Math.abs(end - start));
  return { rows, gaps };
}

export function roadId(s: RoadStop) {
  return (
    "i15-" +
    s.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") +
    (s.direction ? "-" + s.direction : "")
  );
}
export const roadById = new Map(roadStops.map((s) => [roadId(s), s]));

// Let the user compare the same trip with and without a stop in Maps.
// The maps app chooses the origin. PEEVUE never puts a GPS fix in the URL.
export function tripPreview(mode:"north"|"south", stop?:RoadStop, unavailable=new Set<string>()){
  if(stop && (stop.caution || unavailable.has(roadId(stop)) || (stop.direction && stop.direction!==mode)))return null;
  const params=new URLSearchParams({api:"1",travelmode:"driving",destination:mode==="north"?"Las Vegas, NV":"Los Angeles, CA"});
  if(stop) params.set("waypoints",stop.pin || stop.address);
  return "https://www.google.com/maps/dir/?"+params;
}

export function offlinePlan(
  mode: "north" | "south",
  plan: ReturnType<typeof roadPlan>,
  night: boolean,
  saved: Date,
) {
  return [
    "PEEVUE • I-15 " + (mode === "north" ? "North to Las Vegas" : "South to Los Angeles"),
    "Saved " + saved.toISOString() + " (UTC). Static copy. Refresh before each trip.",
    "Approximate miles from the selected start. Check access while parked.",
    "No live closures or navigation. Confirm restroom hours and purchase rules.",
    night ? "24-hour businesses only. Overnight restroom access unconfirmed." : "All listed stops.",
    "", "Estimated gaps over 25 miles",
    ...plan.gaps.map(g => g.from+" → "+g.to+" • ~"+g.miles+" mi"),
    "", "Stops",
    ...plan.rows.map(({stop:s,distance}) => [
      "~"+Math.max(0,Math.round(distance))+" mi • "+s.name,
      s.exit ? "I-15 Exit "+s.exit : "", s.address, s.accessNote, s.phone, s.service, s.caution,
      s.kind === "Directory" || s.kind === "Travel center" ? "Restroom access unconfirmed" : "",
      s.source,
    ].filter(Boolean).join("\n")),
  ].join("\n\n");
}
