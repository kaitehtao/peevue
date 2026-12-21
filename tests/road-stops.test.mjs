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

import {offlinePlan, roadId} from "../lib/road-stops.ts";
import {tripDirection} from "../lib/trip.ts";
test("a same-day closure widens gaps and offline lists distinguish both sides",()=>{
  const plan = roadPlan("north",0,end,false,false);
  const kane = plan.rows.find(r=>r.stop.name==="Clyde V. Kane").stop;
  const blocked = roadPlan("north",0,end,false,false,new Set([roadId(kane)]));
  assert.ok(!blocked.gaps.some(g=>g.from===kane.name || g.to===kane.name));
  for(const mode of ["north","south"]){
    const current=roadPlan(mode,mode==="north"?0:end,mode==="north"?end:0,false,false);
    const file=offlinePlan(mode,current,false,new Date(0));
    assert.match(file,/1970-01-01/);
    assert.match(file,/61 mi/);
    assert.match(file,/Overnight|Confirm restroom/);
    assert.ok(file.includes(current.rows.find(r=>r.stop.caution).stop.caution));
  }
});
test("direction suggestions ignore GPS drift and remote fixes",()=>{
  const a={...towns[2],accuracy:100},b={...towns[5],accuracy:500};
  assert.equal(tripDirection(a,b),"north");
  assert.equal(tripDirection(b,a),"south");
  assert.equal(tripDirection(a,a),undefined);
  assert.equal(tripDirection(a,{...b,latitude:40}),undefined);
});

import {tripPreview} from "../lib/road-stops.ts";
test("detour comparison omits GPS, closed stops and wrong-way ramps",()=>{
  const north=roadStops.find(s=>s.direction==="north"&&!s.caution);
  assert.equal(tripPreview("south",north),null);
  assert.equal(tripPreview("north",north,new Set([roadId(north)])),null);
  assert.equal(tripPreview("north",roadStops.find(s=>s.caution)),null);
  const via=new URL(tripPreview("north",north)).searchParams;
  assert.equal(via.get("waypoints"),north.pin);
  assert.equal(via.get("destination"),new URL(tripPreview("north")).searchParams.get("destination"));
  assert.equal(via.has("origin"),false);
});
