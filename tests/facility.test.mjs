import test from "node:test";
import assert from "node:assert/strict";
import { badge, flags, hours, isOpen, nearest } from "../lib/facility.ts";
import { categorySchema } from "../lib/community.ts";

const friday = {
  days: [5],
  opens: "21:00",
  closes: "02:00",
  zone: "America/Los_Angeles",
};
const saturday = new Date("2026-12-19T09:59:00Z");
test("overnight hours follow the facility time zone and close exclusively", () => {
  assert.equal(isOpen(friday, saturday), true);
  assert.equal(isOpen(friday, new Date("2026-12-19T10:00:00Z")), false);
  assert.equal(
    isOpen({ ...friday, opens: "00:00", closes: "00:00" }, saturday),
    false,
  );
  assert.equal(
    isOpen({ ...friday, days: [6], opens: "00:00", closes: "00:00" }, saturday),
    true,
  );
  assert.equal(isOpen(null, saturday), false);
  assert.equal(
    hours.safeParse({ ...friday, zone: "invalid/time" }).success,
    false,
  );
  assert.equal(hours.safeParse({ ...friday, opens: "24:01" }).success, false);
});
test("only known matches pass every filter, then sort by distance", () => {
  const fix = { latitude: 36, longitude: -115 };
  const place = {
    ...fix,
    latitude: 36.01,
    features: ["Free", "Family"],
    score: 4,
    facility: { schedule: friday },
  };
  const farther = { ...place, latitude: 36.02, score: 5 };
  const matches = nearest(
    [
      farther,
      { ...place, latitude: null },
      { ...place, longitude: 200 },
      { ...place, facility: { closed: true, schedule: friday } },
      { ...place, facility: undefined },
      { ...place, features: ["Family"] },
      { ...place, score: 3.99 },
      place,
    ],
    fix,
    ["Free", "Family", "Open now"],
    4,
    saturday,
  );
  assert.deepEqual(
    matches.map((m) => m.v),
    [place, farther],
  );
  assert.ok(Math.abs(matches[0].miles - 0.691) < 0.01);
});
test("customer restrictions override contradictory amenity tags", () => {
  const result = flags({
    access: "Customers only",
    tags: ["No purchase", "Public access"],
    bathrooms: [{ gender: "Family" }],
  });
  assert.deepEqual(result, ["Family"]);
});
test("categories include public and custom facilities", () => {
  assert.equal(categorySchema.parse("liBRARY"), "Library");
  assert.equal(categorySchema.parse("  Ferry   terminal  "), "Ferry terminal");
});
test("approved review milestones", () => {
  assert.deepEqual([0, 1, 9, 10, 25, 50, 100].map(badge), [
    "New contributor",
    "First Flush",
    "First Flush",
    "Bathroom Explorer",
    "Porcelain Pro",
    "Throne Expert",
    "PEEVUE Legend",
  ]);
});
