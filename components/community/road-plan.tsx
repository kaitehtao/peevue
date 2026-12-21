"use client";
import { useState } from "react";
import { TodayCheck, useToday } from "./today-check";
import { tripPreview, offlinePlan, roadId, roadPlan } from "@/lib/road-stops";
import { project, towns, type Point } from "@/lib/trip";
export function RoadPlan({
  mode,
  origin,
  manual,
}: {
  mode: "north" | "south";
  origin: Point;
  manual: boolean;
}) {
  const [night, toggle] = useState(false);
  const reports = useToday();
  const closed = new Set(Object.keys(reports).filter(id=>reports[id].status !== "Available"));
  const { rows, gaps } = roadPlan(
    mode,
    project(origin).at,
    mode === "north" ? towns[towns.length - 1].at : 0,
    night,
    manual,
    closed,
  );
  function download() {
    const included = rows.filter(({stop})=>!closed.has(roadId(stop)));
    const text = offlinePlan(mode,{rows:included,gaps},night,new Date());
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));
    link.download = "PEEVUE-I15-"+mode+".txt";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
  }
  return (
    <>
    {gaps[0] && <p role="status"><strong>Plan ahead · ~{gaps[0].miles} mi gap</strong> · {gaps[0].from} → {gaps[0].to}</p>}
    <details className="roadPlan">
      <summary>
        Plan breaks · {rows.length} stops · {gaps.length} gaps over 25 mi
      </summary>
      <p>
        This separate list follows your direction and starting area. Distances
        are approximate highway miles. Check signs, entry rules and{" "}
        <a
          href="https://quickmap.dot.ca.gov/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Caltrans QuickMap → Rest Areas
        </a>{" "}
        for closures. <a href="https://dot.ca.gov/-/media/dot-media/programs/safety-programs/documents/exit/f0017849-15-a11y.pdf">California exit numbers</a>
      </p>
      <label>
        <input
          type="checkbox"
          checked={night}
          onChange={(e) => toggle(e.target.checked)}
        />{" "}
        Only stations and travel centers advertising 24-hour service
      </label>
      <p>
        <strong>Overnight restroom access is unconfirmed.</strong> Call ahead.
        Fuel pumps may stay open after the store closes.
      </p>
      <button className="secondary" onClick={download}>Save offline stop list ↓</button>
      <details>
        <summary>Compare detour times in Google Maps</summary>
        <p>While parked, open the <a target="_blank" rel="noreferrer" href={tripPreview(mode)!}>direct trip</a>.
        Then choose a stop below. Check that Maps includes the stop and uses the same starting point and destination.
        Compare the driving times. Allow extra time for parking and walking.</p>
      </details>
      <p>Save a dated text file before losing service. No live updates or offline maps.</p>
      <h3>Where to plan ahead</h3>
      <p>
        Gaps between published restroom listings on this list, including the
        start and destination. We exclude construction sites, third-party tips
        and chain-wide amenities from coverage.
      </p>
      <ul>
        {gaps.map((g) => (
          <li key={g.from}>
            {g.from} → {g.to} · ~{g.miles} mi
          </li>
        ))}
      </ul>
      {!gaps.length && (
        <p>No estimated gaps above 25 miles in this selection.</p>
      )}
      {!rows.length && <p>No matching stops ahead in this list.</p>}
      {rows.map(({ stop: s, distance: d }) => (
        <article key={s.name}>
          <div>
            <strong>
              {s.name}{" "}
              {s.direction && "· I-15 " + (s.direction === "north" ? "N" : "S")}
            </strong>
            <small>
              {d < 0.5 ? "Starting area" : "~" + Math.round(d) + " mi"} ·{" "}
              {s.exit && "I-15 Exit "+s.exit+" · "}{s.address}
            </small>
            <small>
              {s.accessNote ?? (s.kind === "Directory"
                ? "Third-party restroom tip"
                : s.kind === "Travel center"
                  ? "Chain lists restrooms · confirm this location"
                  : s.kind + " lists restrooms")}
              {s.service && " · " + s.service}
            </small>
            {s.caution && (
              <small>
                <a href="https://consmap.dot.ca.gov/consproject1.php?DISTEA=081J3304">
                  {s.caution}
                </a>
              </small>
            )}
            <a href={s.source} target="_blank" rel="noopener noreferrer">
              Source ↗
            </a>
            {s.phone && (
              <>
                {" "}
                ·{" "}
                <a href={"tel:+1" + s.phone.replaceAll("-", "")}>
                  Call {s.phone}
                </a>
              </>
            )}
            {tripPreview(mode,s,closed) && <a href={tripPreview(mode,s,closed)!} target="_blank" rel="noreferrer"
              aria-label={"Compare trip via "+s.name+" in Google Maps"}>Trip via this stop ↗</a>}
            <TodayCheck id={roadId(s)} name={s.name} />
          </div>
          {!s.caution && !closed.has(roadId(s)) && (
            <a
              target="_blank"
              rel="noopener noreferrer"
              aria-label={"Driving directions to "+s.name}
              href={
                "https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=" +
                encodeURIComponent(s.pin || s.address)
              }
            >
              Directions ↗
            </a>
          )}
        </article>
      ))}
    </details>
    </>
  );
}
