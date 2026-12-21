import test from "node:test";
import assert from "node:assert/strict";
import {
  roomInput,
  roomSummary,
  groupPhotos,
  scheduleOf,
} from "../lib/room-details.ts";
import { roomMatch } from "../lib/facility.ts";
import { group } from "../lib/location-groups.ts";
import { roadPlan, offlinePlan } from "../lib/road-stops.ts";

const hours = {
  Days: "Weekdays",
  "Opens (HH:mm)": "22:00",
  "Closes (HH:mm)": "02:00",
  "Time zone": "America/Los_Angeles",
};
const row = (id, facts, visited = "2026-12-18") => ({
  id,
  venue_id: "v",
  bathroom_id: id,
  rating: 4,
  visited,
  photo_keys: [id],
  room_details: { facts, groups: { [id]: "Sinks" } },
});
test("optional observations, empty-photo consent and dates are validated", () => {
  const schema = roomInput("2026-12-18", 1);
  const input = { facts: hours, categories: ["Auto"], emptyPhotos: true };
  assert.ok(schema.safeParse(input).success);
  for (const extra of [
    { emptyPhotos: false },
    { categories: ["Code"] },
    { categories: ["Other", "Stalls"] },
    ...[
      { Days: "Every day" },
      { "Last cleaned (YYYY-MM-DD)": "2026-02-30" },
      { "Last cleaned (YYYY-MM-DD)": "2026-12-19" },
      { ...hours, Days: "Custom" },
      { Privacy: "6" },
      { Stalls: "-1" },
      { Passcode: "123" },
    ].map((facts) => ({ facts })),
  ]) {
    assert.equal(schema.safeParse({ ...input, ...extra }).success, false);
  }
});
test("overnight hours apply to the local start day and do not leak between rooms", () => {
  const now = new Date("2026-12-19T09:00:00Z");
  const match = (f) =>
    roomMatch(["Open now", "Accessible"], f, scheduleOf(f), "Family", now);
  assert.equal(match(hours).closed, false);
  assert.equal(
    match({ ...hours, "Time zone": "America/New_York" }).closed,
    true,
  );
  assert.equal(match({ Entry: "Temporarily closed" }).closed, true);
  assert.ok(!match({}).features.includes("Open now"));
  assert.ok(
    !match({ "Wheelchair access": "No" }).features.includes("Accessible"),
  );
  assert.ok(
    !match({ "Purchase required": "Yes", Fee: "Free" }).features.includes(
      "Free",
    ),
  );
});
test("photo grouping follows image keys and honors manual corrections", () => {
  const groups = groupPhotos(
    ["aa", "bb"],
    ["Auto", "Entrance"],
    "Photo 1 · soap and sink\nPhoto 2 · stalls",
  );
  assert.deepEqual(groups, { aa: "Sinks", bb: "Entrance" });
  const review = {
    ...row("a", {}),
    photo_keys: ["bb"],
    room_details: { facts: {}, groups },
  };
  assert.deepEqual(roomSummary([review]).gallery, [
    { label: "Entrance", photos: ["/api/photos/bb"] },
  ]);
});
test("merge, undo, old visits and partial ratings preserve room-specific details", () => {
  const rooms = ["a", "b"].map((id) => ({
    id,
    venue_id: "v",
    location: id,
    gender: "Family",
  }));
  const visits = [
    row("a", {
      ...hours,
      Privacy: "4",
      "Last cleaned (YYYY-MM-DD)": "2026-12-10",
    }),
    row("b", { Privacy: "2", Parking: "Paid" }, "2026-12-19"),
    {
      ...row("a", {}, "2026-01-01"),
      id: "old",
      room_details: null,
      photo_keys: ["old"],
    },
  ];
  const run = (log) =>
    roomSummary(
      group([{ id: "v" }], rooms, visits, log).reviews.filter(
        (r) => r.bathroom_id === "a",
      ),
    );
  const action = { seq: 1, kind: "room", source: "b", target: "a" };
  assert.deepEqual(
    run([action, { seq: 2, kind: "undo", source: "1" }]),
    run([]),
  );
  assert.equal(run([]).facts.Parking, undefined);
  const merged = run([action]);
  assert.equal(merged.lastVisit, "2026-12-19");
  assert.equal(merged.facts["Last cleaned (YYYY-MM-DD)"], "2026-12-10");
  assert.ok(merged.ratings.includes("Privacy · 3.0/5 (2)"));
  assert.equal(merged.gallery.flatMap((g) => g.photos).length, 3);
});
test("both offline itineraries include exits without promoting unverified access", () => {
  for (const mode of ["north", "south"]) {
    const plan = roadPlan(
      mode,
      mode === "north" ? 0 : 265,
      mode === "north" ? 265 : 0,
      false,
      false,
    );
    const text = offlinePlan(mode, plan, false, new Date(0));
    for (const exit of [178, 194, 272])
      assert.ok(text.includes("I-15 Exit " + exit));
    assert.ok(plan.gaps.some((g) => g.miles === 61));
  }
});

import { routeTimes, bestThree } from "../lib/facility.ts";
test("route times are aligned, bounded and never mixed with straight-line rankings", () => {
  const candidates = [1, 2, 3, 4, 5].map((miles) => ({
    miles,
    v: { score: 5 },
  }));
  const valid = routeTimes(
    [null, 400, 20, 120, 30].map((t) =>
      t === null ? null : { expectedTravelTime: t },
    ),
    5,
  );
  assert.deepEqual(
    bestThree(candidates, valid).map((r) => r.miles),
    [3, 5, 4],
  );
  for (const invalid of [
    null,
    [],
    [{}],
    [{ expectedTravelTime: -2 }],
    Array(7).fill(null),
  ]) {
    assert.equal(routeTimes(invalid, invalid?.length), undefined);
  }
  assert.equal(routeTimes([{ expectedTravelTime: 12 }], 2), undefined);
});
