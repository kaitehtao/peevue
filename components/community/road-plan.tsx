"use client";
import { useState } from "react";
import { TodayCheck } from "./today-check";
import { roadId, roadPlan } from "@/lib/road-stops";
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
  const { rows, gaps } = roadPlan(
    mode,
    project(origin).at,
    mode === "north" ? towns[towns.length - 1].at : 0,
    night,
    manual,
  );
  return (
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
        for closures.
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
              {s.address}
            </small>
            <small>
              {s.kind === "Directory"
                ? "Third-party restroom tip"
                : s.kind === "Travel center"
                  ? "Chain lists restrooms · confirm this location"
                  : s.kind + " lists restrooms"}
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
            <TodayCheck id={roadId(s)} name={s.name} />
          </div>
          {!s.caution && (
            <a
              target="_blank"
              rel="noopener noreferrer"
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
  );
}
