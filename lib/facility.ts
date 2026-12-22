import { z } from "zod";
export const requirements = [
  "Open now",
  "Public access",
  "Free",
  "No purchase",
  "Accessible",
  "Changing table",
  "Family",
  "All-gender",
  "No code",
] as const;
export const hours = z
  .object({
    days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
    opens: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    closes: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    zone: z
      .string()
      .max(64)
      .refine((zone) => {
        try {
          new Intl.DateTimeFormat("en", { timeZone: zone });
          return true;
        } catch {
          return false;
        }
      }),
  })
  .refine((h) => h.opens !== h.closes || h.opens === "00:00");
export const facility = z.object({
  description: z.string().trim().min(5).max(600),
  city: z.string().trim().min(2).max(80),
  confirmed: z
    .array(
      z.enum([
        "Free",
        "No purchase",
        "No code",
        "Accessible",
        "Changing table",
        "All-gender",
      ]),
    )
    .max(6),
  schedule: hours.nullable(),
  closed: z.boolean(),
});
export type Facility = z.infer<typeof facility> & {
  verified: string;
  cleaned?: string;
  owner?: boolean;
};
export function isOpen(h: Facility["schedule"], now: Date) {
  if (!h) return false;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: h.zone,
    weekday: "short",
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(now);
  const get = (key: string) => parts.find((x) => x.type === key)?.value;
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(
    get("weekday")!,
  );
  const t = get("hour") + ":" + get("minute");
  if (h.opens === h.closes) return h.days.includes(day);
  if (h.opens < h.closes)
    return h.days.includes(day) && t >= h.opens && t < h.closes;
  return (
    (h.days.includes(day) && t >= h.opens) ||
    (h.days.includes((day + 6) % 7) && t < h.closes)
  );
}
export function flags(
  v: { access: string; tags: string[]; bathrooms: { gender: string }[] },
  profile?: Facility,
  now = new Date(),
) {
  const set = new Set([...(v.tags ?? []), ...(profile?.confirmed ?? [])]);
  if (v.access === "Public access") set.add("Public access");
  if (v.access === "Customers only") {
    set.delete("No purchase");
    set.delete("Public access");
  }
  if (v.bathrooms.some((b) => b.gender === "Family")) set.add("Family");
  if (v.bathrooms.some((b) => b.gender === "Unisex")) set.add("All-gender");
  if (!profile?.closed && isOpen(profile?.schedule ?? null, now))
    set.add("Open now");
  return [...set];
}
export function nearest<
  T extends {
    latitude: number | null;
    longitude: number | null;
    score: number;
    features?: string[];
    facility?: Facility;
  },
>(
  locations: T[],
  fix: { latitude: number; longitude: number },
  needs: string[],
  rating: number,
  now = new Date(),
) {
  const rad = Math.PI / 180;
  return locations
    .flatMap((v) => {
      const lat = v.latitude,
        lon = v.longitude;
      if (
        lat == null ||
        lon == null ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lon) ||
        Math.abs(lat) > 90 ||
        Math.abs(lon) > 180 ||
        v.facility?.closed ||
        v.score < rating
      )
        return [];
      if (
        !needs.every((n) =>
          n === "Open now"
            ? isOpen(v.facility?.schedule ?? null, now)
            : v.features?.includes(n),
        )
      )
        return [];
      const h =
        Math.sin(((lat - fix.latitude) * rad) / 2) ** 2 +
        Math.cos(lat * rad) *
          Math.cos(fix.latitude * rad) *
          Math.sin(((lon - fix.longitude) * rad) / 2) ** 2;
      return [{ v, miles: 7917.52 * Math.asin(Math.min(1, Math.sqrt(h))) }];
    })
    .sort((a, b) => a.miles - b.miles || b.v.score - a.v.score);
}
export const levels = [
  [1, "First Flush"],
  [10, "Bathroom Explorer"],
  [25, "Porcelain Pro"],
  [50, "Throne Expert"],
  [100, "PEEVUE Legend"],
] as const;
export function badge(n: number) {
  return levels.filter(([min]) => n >= min).at(-1)?.[1] ?? "New contributor";
}
export function hoursLabel(f?: Facility) {
  const h = f?.schedule;
  if (!h) return "Hours unknown";
  return (
    h.days
      .map((i) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][i])
      .join(", ") +
    " · " +
    (h.opens === h.closes ? "24 hours" : h.opens + " – " + h.closes) +
    " · " +
    h.zone
  );
}

// Only pass moderated reports from the current Pacific day.
export function finderStatus(
  facility: Facility | undefined,
  access: string,
  report?: import("./today").TodayReport,
  now = new Date(),
) {
  const outside = !!facility?.schedule && !isOpen(facility.schedule, now);
  const blocked = facility?.closed ? "Closed" : outside ? "Outside listed hours" :
    report && report.status !== "Available" ? report.status : "";
  const restrictions: string[] = [];
  if (report?.purchase === "Purchase required" || access === "Customers only")
    restrictions.push("Purchase required");
  if (report?.accessibility === "Barrier encountered") restrictions.push("Barrier reported");
  const restricted = restrictions.length > 0 || access !== "Public access";
  const kind: "closed" | "restricted" | "available" | "unknown" = blocked ? "closed" : restricted ? "restricted" : report ? "available" : "unknown";
  const label = blocked || [
    report ? "Reported available today" : "Availability unverified",
    ...restrictions,
    report?.cleanliness === "Needs cleaning" ? "Needs cleaning" : "",
  ].filter(Boolean).join(" · ");
  return { kind, label, avoid: [
    ...(restrictions.includes("Purchase required") ? ["No purchase","Public access"] : []),
    ...(restrictions.includes("Barrier reported") ? ["Accessible"] : []),
  ] };
}

export function needsMapSearch(candidates: { miles: number }[], times?: (number | null)[]) {
  return !candidates.some(({ miles }, i) =>
    miles >= 0 && miles <= 5 && times?.[i] !== null
  );
}

export function bestThree<T extends {miles:number; v:{score:number}}>(
  candidates: T[], seconds?: (number | null)[],
) {
  const routed = seconds && seconds.length === candidates.length &&
    seconds.every(t => t === null || (Number.isFinite(t) && t >= 0));
  return candidates.flatMap((item,i) => {
    const time = routed ? seconds[i] : undefined;
    return time === null ? [] : [{...item, seconds:time}];
  }).sort((a,b) => (a.seconds ?? a.miles) - (b.seconds ?? b.miles) ||
    b.v.score - a.v.score || a.miles - b.miles).slice(0,3);
}

export function roomMatch(base:string[], facts:Record<string,string>, schedule:Facility["schedule"], gender:string, now=new Date()){
  const set = new Set(base);
  set.delete("Open now");
  set.delete("Family");set.delete("All-gender");
  if(gender==="Family") set.add("Family");
  if(gender==="Unisex") set.add("All-gender");
  for(const [key,tag] of [["Family restroom","Family"],["All-gender","All-gender"],["Changing table","Changing table"],["Wheelchair access","Accessible"]]){
    if(facts[key]==="Yes")set.add(tag);
    if(facts[key]==="No")set.delete(tag);
  }
  if(facts["Mobility barriers"] && facts["Wheelchair access"]!=="Yes")set.delete("Accessible");
  if(facts.Entry==="Public")set.add("Public access");
  if(facts.Entry==="Customers only"||facts.Entry==="Guests only") set.delete("Free");
  if(facts["Purchase required"]==="No")set.add("No purchase");
  if(facts["Purchase required"]==="Yes"){
    set.delete("No purchase");set.delete("Free");set.delete("Public access");
  }
  if(facts.Entry && facts.Entry!=="Public"){set.delete("Public access");set.delete("No purchase")}
  if(facts.Fee==="Free" && facts["Purchase required"]!=="Yes" && !["Customers only","Guests only"].includes(facts.Entry))set.add("Free");
  if(facts.Fee==="Paid"){set.delete("Free");set.delete("No purchase")}
  if(facts.Lock && facts.Lock!=="None")set.delete("No code");
  if(facts.Lock==="None")set.add("No code");
  const closed=facts.Entry==="Temporarily closed" || (!!schedule&&!isOpen(schedule,now));
  if(closed)set.delete("Open now");
  else if(schedule)set.add("Open now");
  return {features:[...set],closed,hoursLabel:schedule?hoursLabel({schedule} as Facility):"Restroom hours unknown"};
}

// Keep positional alignment with the candidates sent to the routing service.
export function routeTimes(etas:unknown,count:number){
  if(!Array.isArray(etas)||etas.length!==count||count<1||count>6)return;
  const times:(number|null)[]=[];
  for(const eta of etas){
    if(eta===null){times.push(null);continue}
    const time=eta?.expectedTravelTime;
    if(!Number.isFinite(time)||time<0)return;
    times.push(time);
  }
  return times;
}
