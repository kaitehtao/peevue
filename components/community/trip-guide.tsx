"use client";
import { TodayBadge, useToday } from "./today-check";
import { finderStatus } from "@/lib/facility";
import { RoadPlan } from "./road-plan";
import { useEffect, useMemo, useState } from "react";
import { CarFront } from "lucide-react";
import {
  tripDirection,
  miles,
  ordered,
  project,
  towns,
  valley,
  type Lead,
  type Mode,
  type Point,
} from "@/lib/trip";
import type { Venue } from "@/lib/community";

const modes = {
  north: "I-15 N · LA → Las Vegas",
  south: "I-15 S · Las Vegas → LA",
  vegas: "Las Vegas Valley",
};
const center = { latitude: 36.115, longitude: -115.173 };
type Props = {
  venues: Venue[];
  open: (v: Venue) => void;
  review: () => void;
  status: string;
};
export function TripGuide(props: Props) {
  const [mode, setMode] = useState<Mode>();
  useEffect(() => {
    const value = new URLSearchParams(location.search).get("trip");
    if (value === "north" || value === "south" || value === "vegas") {
      setMode(value);
      document.getElementById("trip-guide")?.scrollIntoView();
    }
  }, []);
  return (
    <section
      className="goBox tripGuide"
      id="trip-guide"
      aria-label="Road trip planner"
    >
      <h2>
        <CarFront aria-hidden /> I-15 & Las Vegas restroom guide
      </h2>
      <div className="chips">
        {(Object.keys(modes) as Mode[]).map((m) => (
          <button
            key={m}
            className={"chip " + (m === mode ? "selected" : "")}
            aria-pressed={m === mode}
            onClick={() => setMode(m === mode ? undefined : m)}
          >
            {modes[m]}
          </button>
        ))}
      </div>
      {mode && <Stops key={mode} {...props} mode={mode} />}
    </section>
  );
}
function Stops({ mode, venues, open, review, status }: Props & { mode: Mode }) {
  const today = useToday();
  const route = mode !== "vegas";
  const options = mode === "south" ? [...towns].reverse() : towns;
  const [start, choose] = useState(options[0].label),
    [gps, locate] = useState<GeolocationCoordinates>(),
    [message, say] = useState(""),
    [busy, wait] = useState(false);
  const [category, pick] = useState(""),
    [query, search] = useState(""),
    [limit, more] = useState(3),
    [extra, expand] = useState(3);
  const [data, load] = useState<{ places: Lead[]; date: string }>(),
    [failed, fail] = useState(false),
    [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/phase-one.json", { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json() as Promise<{ places: Lead[]; date: string }>;
      })
      .then(load)
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [attempt]);
  const origin =
    gps ?? (route ? options.find((p) => p.label === start)! : center);
  function reset() {
    more(3);
    expand(3);
  }
  function position() {
    if (!navigator.geolocation)
      return say("Location unavailable. Choose a starting area instead.");
    wait(true);
    say("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        wait(false);
        if (!Number.isFinite(coords.accuracy) || coords.accuracy > 1000)
          return say("GPS is too approximate. Try a more precise location.");
        if (route ? project(coords).offset > 3 : !valley(coords))
          return say(
            "Outside this guide’s area. The starting point is unchanged.",
          );
        if (route && gps) {
          const detected = tripDirection(gps, coords);
          if (detected && detected !== mode)
            say("You appear to be heading "+detected+". Check the direction buttons above before choosing a stop.");
        }
        locate(coords);
        reset();
      },
      () => {
        wait(false);
        say("Location unavailable. The starting point is unchanged.");
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  }
  const reviews = useMemo(
    () =>
      ordered(
        venues.flatMap((v) =>
          v.latitude == null ||
          v.longitude == null ||
          !v.count ||
          finderStatus(v.facility,v.access,today[v.id]).kind === "closed"
            ? []
            : [{ ...v, latitude: v.latitude, longitude: v.longitude }],
        ),
        mode,
        origin,
        !gps,
      ),
    [venues, mode, origin, gps, today],
  );
  const leads = useMemo(
    () =>
      ordered(
        (data?.places ?? []).filter(
          (p) =>
            !venues.some(
              (v) =>
                v.latitude != null &&
                v.longitude != null &&
                miles(p, { latitude: v.latitude, longitude: v.longitude }) <
                  0.12 &&
                (v.name.toLowerCase() === p.name.toLowerCase() ||
                  (p.address &&
                    p.address.toLowerCase() === v.address.toLowerCase())),
            ),
        ),
        mode,
        origin,
        !gps,
      ),
    [data, mode, origin, venues, gps],
  );
  const types = [
    ...new Set([...reviews, ...leads].map((r) => r.p.type)),
  ].sort();
  function match({ p, town }: { p: Venue | Lead; town: string }) {
    return (
      (!category || category === p.type) &&
      [p.name, p.address, town, p.type]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    );
  }
  const reviewed = reviews.filter(match),
    suggestions = leads.filter(match);
  function label(town: string, d: number) {
    if (route && d === 0 && !gps) return town + " · starting area";
    return (
      (route ? town + " · " : "") +
      "~" +
      d.toFixed(1) +
      (route ? " mi along route" : " mi away")
    );
  }
  function directions(p: Point) {
    return (
      <a
        target="_blank"
        rel="noopener noreferrer"
        href={
          "https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=" +
          p.latitude +
          "," +
          p.longitude
        }
      >
        Directions ↗
      </a>
    );
  }
  return (
    <>
      <p>
        {route
          ? "Includes the I-10 approach in LA. Stops within roughly two miles of the corridor are ordered from your starting point. Mileage excludes detours. Exit access in your direction is unverified."
          : "Straight-line distances from " +
            (gps ? "your position." : "the central Strip.")}{" "}
        {route && !gps && "Starting areas include nearby stops on either side."}{" "}
        Check access and hours before leaving. Use while parked.
      </p>
      <div className="tripControls">
        {route && (
          <label>
            Starting near
            <select
              disabled={busy}
              value={gps ? "gps" : start}
              onChange={(e) => {
                locate(undefined);
                choose(e.target.value);
                say("");
                reset();
              }}
            >
              {gps && <option value="gps">Current location</option>}
              {options.map((p) => (
                <option key={p.label}>{p.label}</option>
              ))}
            </select>
          </label>
        )}
        <button className="secondary" disabled={busy} onClick={position}>
          {busy ? "Locating…" : gps ? "Refresh location" : "Use my location"}
        </button>
        {!route && gps && (
          <button
            onClick={() => {
              locate(undefined);
              reset();
            }}
          >
            Use central Strip
          </button>
        )}
        <label>
          Facility
          <select
            value={category}
            onChange={(e) => {
              pick(e.target.value);
              reset();
            }}
          >
            <option value="">All facilities</option>
            {category && !types.includes(category) && (
              <option>{category}</option>
            )}
            {types.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label>
          Search stops
          <input
            type="search"
            placeholder="Name, area or street"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              reset();
            }}
          />
        </label>
      </div>
      <p role="status">{message}</p>
      {mode !== "vegas" && (
        <RoadPlan mode={mode} origin={origin} manual={!gps} />
      )}
      <h3>Reviewed restrooms · {reviewed.length}</h3>
      {status ? (
        <p>{status}</p>
      ) : (
        !reviewed.length && (
          <p>
            No reviewed matches with a location pin. Try another area or
            facility.
          </p>
        )
      )}
      {reviewed.slice(0, limit).map(({ p, town, distance }) => (
        <article key={p.id}>
          <button onClick={() => open(p)}>
            <strong>
              {p.name} · {p.score.toFixed(1)}/5
            </strong>
            <small>
              {label(town, distance)} · {p.access} · {p.count}{" "}
              {p.count === 1 ? "review" : "reviews"}
            </small>
            <small>{p.address}</small>
            <TodayBadge id={p.id} />
            {p.lastVisit && <small>Last visit · {p.lastVisit}</small>}
          </button>
          {directions(p)}
        </article>
      ))}
      {limit < reviewed.length && (
        <button className="secondary" onClick={() => more(limit + 6)}>
          More reviewed stops
        </button>
      )}
      <details>
        <summary>
          Unverified map suggestions {data && "· " + suggestions.length}
        </summary>
        <p>
          Restroom availability and public access are unknown. Ask staff first.
          Hospitals and offices may restrict entry.
        </p>
        <small>
          ©{" "}
          <a href="https://www.openstreetmap.org/copyright">
            OpenStreetMap contributors
          </a>{" "}
          · <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</a> ·{" "}
          <a href="/phase-one.json" download>
            Download data
          </a>{" "}
          {data?.date.slice(0, 10)}
        </small>
        {failed ? (
          <button
            onClick={() => {
              fail(false);
              retry(attempt + 1);
            }}
          >
            Couldn’t load map suggestions. Retry
          </button>
        ) : !data ? (
          <p>Loading suggestions…</p>
        ) : (
          !suggestions.length && <p>No suggestions match these filters.</p>
        )}
        {suggestions.slice(0, extra).map(({ p, town, distance }) => (
          <article key={p.source}>
            <div>
              <strong>{p.name}</strong>
              <small>
                {label(town, distance)} · {p.type}
              </small>
              <small>
                {p.address} {p.restriction}
              </small>
              {p.hours && <small>Listed venue hours · {p.hours}</small>}
              <a
                href={"https://www.openstreetmap.org/" + p.source}
                target="_blank"
                rel="noopener noreferrer"
              >
                Map record ↗
              </a>
            </div>
            {directions(p)}
          </article>
        ))}
        {extra < suggestions.length && (
          <button className="secondary" onClick={() => expand(extra + 6)}>
            More suggestions
          </button>
        )}
        <p>Visited a restroom? Share the details you confirmed in person.</p>
        <button className="secondary" onClick={review}>
          Write a review
        </button>
      </details>
    </>
  );
}
