import test from "node:test";
import assert from "node:assert/strict";
import { roadPlan, roadStops } from "../lib/road-stops.ts";
import { towns, project } from "../lib/trip.ts";
const end = towns.at(-1).at;
test("both itineraries keep only their own Caltrans entrances and mark construction", () => {
  for (const mode of ["north", "south"]) {
    const { rows, gaps } = roadPlan(
      mode,
      mode === "north" ? 0 : end,
      mode === "north" ? end : 0,
      false,
      true,
    );
    assert.equal(rows.length, 18);
    assert.equal(rows.filter((r) => r.stop.direction === mode).length, 2);
    assert.ok(
      rows.every(
        ({ stop, distance }, i) =>
          (!stop.direction || stop.direction === mode) &&
          (!i || distance >= rows[i - 1].distance),
      ),
    );
    assert.equal(rows.find((r) => r.stop.caution).stop.name, "Valley Wells");
    assert.deepEqual(
      gaps.map((g) => g.miles).sort((a, b) => a - b),
      [29, 30, 61],
    );
  }
  const pins = roadStops.filter((s) => s.pin);
  assert.equal(new Set(pins.map((s) => s.pin)).size, 4);
  for (const s of pins) {
    const [latitude, longitude] = s.pin.split(",").map(Number);
    assert.ok(Math.abs(project({ latitude, longitude }).at - s.at) < 0.02);
  }
});
test("manual Baker starts retain local stops, GPS drops passed exits", () => {
  const start = towns.find((t) => t.label === "Baker").at;
  assert.ok(
    roadPlan("south", start, 0, false, true).rows[0].stop.name.includes(
      "Baker",
    ),
  );
  assert.ok(
    roadPlan("south", start, 0, false, false).rows.every(
      (r) => r.stop.at <= start,
    ),
  );
  assert.equal(roadPlan("north", end, end, false, false).rows.length, 0);
});
test("overnight planning only lists advertised service with phone numbers and conservative gaps", () => {
  const { rows, gaps } = roadPlan("north", 0, end, true, true);
  assert.equal(rows.length, 7);
  assert.ok(
    rows.every(({ stop }) => stop.service.startsWith("24h") && stop.phone),
  );
  assert.ok(gaps.some((g) => g.to === "Las Vegas" && g.miles > 80));
  assert.ok(roadStops.every((s) => s.source.startsWith("https://")));
});
