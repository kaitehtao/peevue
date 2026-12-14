import test from "node:test";
import assert from "node:assert/strict";
import { strong, suggestions, group } from "../lib/location-groups.ts";
const a = {
  id: "a",
  name: "Blue Café",
  address: "400 Main St., Las Vegas NV 89123",
  latitude: 36,
  longitude: -115,
};
const b = {
  ...a,
  id: "b",
  name: "BLUE CAFÉ",
  address: "400 Main Street Las Vegas Nevada 89123",
  latitude: 36.0001,
};
const c = { ...a, id: "c", name: "Other store" };
const rooms = [a, b, c].map((v) => ({
  id: v.id + "1",
  venue_id: v.id,
  location: "Lobby",
  gender: "Family",
}));
const visits = rooms.map((b, i) => ({
  id: String(i),
  venue_id: b.venue_id,
  bathroom_id: b.id,
  photo_keys: [i, i + 4],
  body: "review " + i,
  rating: i + 2,
}));
const run = (...log) => group([a, b, c], rooms, visits, log);
const merge = { seq: 1, kind: "venue", source: "b", target: "a" };
test("normalization requires distinct businesses, units, house numbers and far pins to stay separate", () => {
  assert.ok(strong(a, b));
  assert.ok(!strong(a, c));
  for (const other of [
    { address: b.address + " Unit 2" },
    { address: b.address.replace("400", "401") },
    { latitude: 37 },
  ])
    assert.ok(!strong(a, { ...b, ...other }));
  assert.equal(suggestions(a, [c, b])[0].p.id, "b");
});
test("merging and undo keep every visit, photo and original room", () => {
  const result = run(merge);
  assert.deepEqual(
    result.venues.map((v) => v.id),
    ["a", "c"],
  );
  assert.equal(result.bathrooms[1].venue_id, "a");
  assert.deepEqual(
    result.reviews.map((v) => v.photo_keys),
    visits.map((v) => v.photo_keys),
  );
  assert.deepEqual(run(merge, { kind: "undo", source: "1" }).reviews, visits);
});
test("room merge after venue merge, undo and independent visit correction", () => {
  const room = { seq: 2, kind: "room", source: "b1", target: "a1" };
  assert.equal(run(merge, room).reviews[1].bathroom_id, "a1");
  assert.deepEqual(
    run(merge, room, { kind: "undo", source: "1" }).reviews,
    visits,
  );
  const move = { seq: 3, kind: "move", source: "1", target: "c1" };
  assert.equal(run(merge, room, move).reviews[1].venue_id, "c");
  assert.deepEqual(
    run(merge, room, move, { kind: "undo", source: "3" }).reviews,
    run(merge, room).reviews,
  );
});
