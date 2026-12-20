import { z } from "zod";

export const states = [
  "Available",
  "Closed",
  "Out of order",
  "Access denied",
] as const;
export const cleanliness = [
  "Not checked",
  "Clean",
  "Acceptable",
  "Needs cleaning",
] as const;
export const accessibility = [
  "Not checked",
  "Accessible",
  "Barrier encountered",
] as const;
export const purchase = [
  "Not checked",
  "No purchase needed",
  "Purchase required",
] as const;
export const observation = z
  .object({
    status: z.enum(states),
    cleanliness: z.enum(cleanliness),
    accessibility: z.enum(accessibility),
    purchase: z.enum(purchase),
  })
  .strict()
  .refine((v) => v.status === "Available" || v.cleanliness === "Not checked");
export type TodayReport = z.infer<typeof observation> & { at: string };
const day = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function currentDay(at: string, now = new Date()) {
  const time = Date.parse(at);
  return (
    Number.isFinite(time) &&
    time <= now.getTime() &&
    day.format(time) === day.format(now)
  );
}
type Update = {
  venue: string;
  kind: string;
  created: string;
  payload: string;
  state: string;
};
export function todayReports(
  rows: Update[],
  roots: Map<string, string>,
  now = new Date(),
) {
  const reports = new Map<string, TodayReport>();
  for (const row of rows) {
    if (row.kind !== "today" || row.state !== "approved") continue;
    const key = roots.get(row.venue) ?? row.venue;
    const at = row.created.replace(" ", "T") + "Z";
    if (!currentDay(at, now) || (reports.get(key)?.at ?? "") >= at) continue;
    try {
      const result = observation.safeParse(JSON.parse(row.payload));
      if (result.success) reports.set(key, { ...result.data, at });
    } catch {
      continue;
    }
  }
  return reports;
}

// Midnight in California is 07:00 or 08:00 UTC, including on DST change days.
export function pacificStart(now = new Date()) {
  const pieces = day.formatToParts(now);
  const part = (k: string) => pieces.find((p) => p.type === k)!.value;
  const date = part("year") + "-" + part("month") + "-" + part("day");
  return (
    date + (currentDay(date + "T07:00:00Z", now) ? " 07:00:00" : " 08:00:00")
  );
}
