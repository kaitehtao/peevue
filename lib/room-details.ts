import { z } from "zod";
import type { Facility } from "./facility";
export const photoGroups = [
  "Entrance",
  "Sinks",
  "Stalls",
  "Accessibility",
  "Changing station",
  "Other",
] as const;
const ratingKeys = [
  "Privacy",
  "Accessibility",
  "Amenities",
  "Ease of access",
  "Overall",
];
const yesNo = ["Yes", "No"];
const field = (key: string, options: string[] = [], limit = 120) => ({
  key,
  options,
  limit,
});
const days = ["Every day", "Weekdays", "Weekends", "Custom"];
const zones = [
  "America/Los_Angeles",
  "America/Denver",
  "America/Phoenix",
  "America/Chicago",
  "America/New_York",
  "America/Anchorage",
  "America/Adak",
  "Pacific/Honolulu",
  "America/Puerto_Rico",
  "Pacific/Guam",
  "Pacific/Pago_Pago",
];
export const roomForm = [
  {
    title: "Rate your experience",
    fields: ratingKeys.map((k) => field(k, ["1", "2", "3", "4", "5"])),
  },
  {
    title: "Entry and cost",
    fields: [
      field("Entrance and floor"),
      field("Parking", ["Free", "Paid", "Validated", "None"]),
      field("Entry", [
        "Public",
        "Customers only",
        "Guests only",
        "Ask staff",
        "Temporarily closed",
      ]),
      field("Lock", ["None", "Key", "Code", "Staff unlock"]),
      field("Fee", ["Free", "Paid"]),
      field("Purchase required", yesNo),
      field("Price or purchase details", [], 60),
    ],
  },
  {
    title: "Restroom hours",
    fields: [
      field("Days", days),
      field("Custom days (1 Mon to 7 Sun)", [], 7),
      field("Opens (HH:mm)", [], 5),
      field("Closes (HH:mm)", [], 5),
      field("Time zone", zones),
    ],
  },
  {
    title: "Layout and amenities",
    fields: [
      field("Wheelchair access", yesNo),
      field("Mobility barriers"),
      field("Changing table", yesNo),
      field("Family restroom", yesNo),
      field("All-gender", yesNo),
      field("Stalls", [], 3),
      field("Urinals", [], 3),
      field("Privacy and safety notes", [], 200),
      field("Last cleaned (YYYY-MM-DD)", [], 10),
    ],
  },
];
const fields = roomForm.flatMap((g) => g.fields);
const hoursKeys = roomForm[2].fields.map((f) => f.key);
const [dayKey, custom, opens, closes, zone] = hoursKeys;
const cleanKey = "Last cleaned (YYYY-MM-DD)";
const clock = /^([01]\d|2[0-3]):[0-5]\d$/;
export type Observation = Record<string, string>;
export type RoomDetails = {
  facts: Observation;
  groups: Record<string, string>;
};
export function roomInput(visited: string, count: number) {
  return z
    .object({
      facts: z.record(z.string(), z.string().trim().max(200)).default({}),
      categories: z
        .array(z.enum(["Auto", ...photoGroups]))
        .max(5)
        .default([]),
      emptyPhotos: z.boolean().optional(),
    })
    .strict()
    .superRefine(({ facts, categories, emptyPhotos }, ctx) => {
      const issue = (message: string) =>
        ctx.addIssue({ code: "custom", message });
      if (count && !emptyPhotos)
        issue("Confirm that all photos show empty restrooms.");
      if (categories.length && categories.length !== count)
        issue("Review the photo categories.");
      for (const [key, value] of Object.entries(facts)) {
        const f = fields.find((f) => f.key === key);
        if (
          !f ||
          !value ||
          value.length > f.limit ||
          (f.options.length && !f.options.includes(value)) ||
          /[\u0000-\u001f]/.test(value)
        )
          issue("Check the restroom details.");
        if ((key === "Stalls" || key === "Urinals") && !/^\d{1,3}$/.test(value))
          issue("Use a whole number from 0 to 999.");
      }
      if (facts["Purchase required"] === "Yes" && facts.Entry === "Public")
        issue("Choose customers only if a purchase is required.");
      if (hoursKeys.some((k) => facts[k])) {
        if (
          !facts[dayKey] ||
          !facts[zone] ||
          !clock.test(facts[opens]) ||
          !clock.test(facts[closes]) ||
          (facts[opens] === facts[closes] && facts[opens] !== "00:00") ||
          (facts[dayKey] === "Custom"
            ? !/^[1-7]{1,7}$/.test(facts[custom])
            : !!facts[custom])
        )
          issue(
            "Choose days and time zone. Use 24-hour HH:mm times or 00:00 for both for all day. For custom days enter digits 1–7.",
          );
      }
      const date = facts[cleanKey];
      if (
        date &&
        (!z.string().date().safeParse(date).success ||
          date > visited ||
          date < "2000-01-01")
      )
        issue("Cleaning date must be a real date on or before your visit.");
    });
}
export function photoGroup(caption: string) {
  for (const [pattern, group] of [
    [/chang(e|ing) (table|station)|diaper/i, "Changing station"],
    [/accessib|wheelchair|grab bar|ramp/i, "Accessibility"],
    [/sink|basin|faucet|soap/i, "Sinks"],
    [/stall|toilet|urinal/i, "Stalls"],
    [/entrance|hallway|door|signage/i, "Entrance"],
  ] as const)
    if (pattern.test(caption)) return group;
  return "Other";
}
export function groupPhotos(
  keys: string[],
  categories: string[],
  body: string,
) {
  return Object.fromEntries(
    keys.map((key, i) => {
      const caption =
        body
          .split("\n")
          .find((l) => l.startsWith("Photo " + (i + 1) + " · ")) ?? "";
      return [
        key,
        categories[i] && categories[i] !== "Auto"
          ? categories[i]
          : photoGroup(caption),
      ];
    }),
  );
}
type Row = {
  rating: number;
  visited: string;
  photo_keys: string[];
  room_details?: RoomDetails | null;
};
export function describeReview(row: Row) {
  const d = row.room_details;
  if (!d) return [];
  return [
    ...Object.entries(d.facts).map(
      ([k, v]) => k + " · " + v + (ratingKeys.includes(k) ? "/5" : ""),
    ),
    ...row.photo_keys.map(
      (k, i) => "Photo " + (i + 1) + " · " + (d.groups[k] ?? "Other"),
    ),
  ];
}
export function scheduleOf(facts: Observation): Facility["schedule"] {
  if (!facts[dayKey]) return null;
  const selected =
    facts[dayKey] === "Every day"
      ? "1234567"
      : facts[dayKey] === "Weekdays"
        ? "12345"
        : facts[dayKey] === "Weekends"
          ? "67"
          : facts[custom];
  return {
    days: [...new Set([...selected].map((n) => Number(n) % 7))],
    opens: facts[opens],
    closes: facts[closes],
    zone: facts[zone],
  };
}
// Input is only approved reviews for one resolved room, including linked reviews.
export function roomSummary(rows: Row[]) {
  const ordered = [...rows].sort((a, b) => b.visited.localeCompare(a.visited));
  const facts: Observation = {};
  for (const r of ordered) {
    const f = r.room_details?.facts;
    if (!f) continue;
    for (const [key, value] of Object.entries(f)) {
      if (
        hoursKeys.includes(key) ||
        ratingKeys.includes(key) ||
        (key === cleanKey && value > r.visited)
      )
        continue;
      if (!facts[key] || (key === cleanKey && value > facts[key]))
        facts[key] = value;
    }
    if (!facts[dayKey] && f[dayKey])
      for (const k of hoursKeys) if (f[k]) facts[k] = f[k];
  }
  const ratings = ["Cleanliness", ...ratingKeys].flatMap((k) => {
    const values = rows
      .map((r) =>
        k === "Cleanliness" ? r.rating : Number(r.room_details?.facts[k]),
      )
      .filter((v) => v >= 1 && v <= 5);
    return values.length
      ? [
          k +
            " · " +
            (values.reduce((s, n) => s + n, 0) / values.length).toFixed(1) +
            "/5 (" +
            values.length +
            ")",
        ]
      : [];
  });
  const lines = fields
    .filter((f) => facts[f.key] && !hoursKeys.includes(f.key))
    .map(({ key }) => key + " · " + facts[key]);
  const gallery = photoGroups.flatMap((label) => {
    const photos = rows.flatMap((r) =>
      r.photo_keys
        .filter((k) => (r.room_details?.groups[k] ?? "Other") === label)
        .map((k) => "/api/photos/" + k),
    );
    return photos.length ? [{ label, photos }] : [];
  });
  return {
    facts,
    ratings,
    lines,
    gallery,
    lastVisit: ordered[0]?.visited,
    schedule: scheduleOf(facts),
  };
}
