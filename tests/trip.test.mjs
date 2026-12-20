import assert from "node:assert/strict";
import test from "node:test";
import { ordered, towns, valley, project } from "../lib/trip.ts";
import data from "../public/phase-one.json" with { type: "json" };
const town = (label) => towns.find((t) => t.label === label);
test("I-15 reverses stop order and drops stops behind a GPS fix", () => {
  const stops = ["Victorville", "Barstow", "Baker", "Primm", "Jean"].map(town);
  const labels = (mode, origin) =>
    ordered(stops, mode, town(origin)).map((x) => x.town);
  assert.deepEqual(labels("north", "Barstow"), [
    "Barstow",
    "Baker",
    "Primm",
    "Jean",
  ]);
  assert.deepEqual(labels("south", "Primm"), [
    "Primm",
    "Baker",
    "Barstow",
    "Victorville",
  ]);
  assert.equal(
    ordered([{ ...town("Baker"), direction: "north" }], "south", town("Jean"))
      .length,
    0,
  );
  assert.equal(
    ordered(
      [{ latitude: 34.8, longitude: -116.52 }],
      "north",
      town("Los Angeles"),
    ).length,
    0,
  );
});
test("manual starts include nearby facilities which GPS would pass", () => {
  const start = town("Baker"),
    prior = { ...start, latitude: start.latitude - 0.005 };
  assert.equal(ordered([prior], "north", start).length, 0);
  assert.equal(ordered([prior], "north", start, true)[0].distance, 0);
});
test("the downloadable map data has no ratings or assumed public access", () => {
  assert.equal(
    new Set(data.places.map((p) => p.source)).size,
    data.places.length,
  );
  for (const p of data.places) {
    assert.match(p.source, /^(node|way|relation)\/[0-9]+$/);
    assert.ok(valley(p) || project(p).offset <= 2);
    for (const field of ["score", "access", "photos", "reviews", "count"])
      assert.ok(!(field in p));
  }
  const vegas = ordered(data.places, "vegas", town("Las Vegas Strip"));
  assert.ok(vegas.length >= 500);
  for (const type of ["Office building", "Casino", "Gas station", "Hospital"])
    assert.ok(vegas.some((r) => r.p.type === type));
  for (const [mode, origin] of [
    ["north", "Los Angeles"],
    ["south", "Downtown Las Vegas"],
  ]) {
    const rows = ordered(data.places, mode, town(origin));
    for (const key of [
      "Victorville",
      "Barstow",
      "Yermo",
      "Baker",
      "Primm",
      "Jean",
    ])
      assert.ok(
        rows.some((x) => x.town === key),
        key,
      );
  }
});
