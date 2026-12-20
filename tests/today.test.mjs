import test from "node:test";
import assert from "node:assert/strict";
import {
  observation,
  currentDay,
  pacificStart,
  todayReports,
} from "../lib/today.ts";
import { roadStops, roadById, roadId } from "../lib/road-stops.ts";

const payload = {
  status: "Available",
  cleanliness: "Clean",
  accessibility: "Accessible",
  purchase: "No purchase needed",
};
const now = new Date("2026-12-20T06:30:00Z");
const row = {
  kind: "today",
  venue: "a",
  author: "private",
  state: "approved",
  created: "2026-12-19 21:00:00",
  payload: JSON.stringify(payload),
};
test("Pacific day boundaries follow both clock changes", () => {
  for (const [utc, start] of [
    ["2026-03-08T18:00Z", "2026-03-08 08:00:00"],
    ["2026-03-09T07:00Z", "2026-03-09 07:00:00"],
    ["2026-11-01T10:00Z", "2026-11-01 07:00:00"],
    ["2026-11-02T08:00Z", "2026-11-02 08:00:00"],
    ["2026-12-20T07:59Z", "2026-12-19 08:00:00"],
  ]) {
    assert.equal(pacificStart(new Date(utc)), start);
  }
  assert.equal(currentDay("2026-12-19T08:00:00Z", now), true);
  assert.equal(currentDay("2026-12-19T07:59:59Z", now), false);
});
test("only latest approved observation at merged location is public and author stays private", () => {
  const latest = {
    ...row,
    venue: "b",
    created: "2026-12-20 01:00:00",
    payload: JSON.stringify({
      ...payload,
      status: "Closed",
      cleanliness: "Not checked",
    }),
  };
  const roots = new Map([["b", "a"]]);
  const data = todayReports([latest, row], roots, now);
  assert.equal(data.size, 1);
  assert.deepEqual(data.get("a"), {
    ...JSON.parse(latest.payload),
    at: "2026-12-20T01:00:00Z",
  });
  for (const state of ["pending", "rejected", "revoked"]) {
    assert.equal(
      todayReports([{ ...latest, state }, row], roots, now).get("a").status,
      "Available",
    );
  }
  assert.equal(
    todayReports([latest, row], roots, new Date("2026-12-20T08:00Z")).size,
    0,
  );
  assert.equal(
    todayReports(
      [
        { ...row, payload: "{" },
        { ...row, created: "2026-12-20 07:00:00" },
      ],
      roots,
      now,
    ).size,
    0,
  );
});
test("status fields reject invented values, extra text and caller timestamps", () => {
  assert.ok(observation.safeParse(payload).success);
  for (const patch of [
    { status: "verified" },
    { status: "Closed" },
    { at: "today" },
    { purchase: "unknown" },
    { notes: "text" },
  ])
    assert.equal(
      observation.safeParse({ ...payload, ...patch }).success,
      false,
    );
});
test("road stops use separate keys across carriageways", () => {
  assert.equal(roadById.size, roadStops.length);
  const ids = roadStops.filter((s) => s.name === "Clyde V. Kane").map(roadId);
  assert.equal(ids.length, 2);
  assert.ok(
    !todayReports([{ ...row, venue: ids[0] }], new Map(), now).has(ids[1]),
  );
});
