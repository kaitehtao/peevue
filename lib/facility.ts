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
