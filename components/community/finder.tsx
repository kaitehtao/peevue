"use client";
import { useState, useEffect } from "react";
import { AppleTimes } from "./apple-times";
import { ReviewMap } from "./review-map";
import { TodayBadge, useToday } from "./today-check";
import { Navigation, SlidersHorizontal } from "lucide-react";
import {
  isOpen,
  nearest,
  requirements,
  finderStatus,
  bestThree,
  needsMapSearch,
} from "@/lib/facility";
import type { Venue } from "@/lib/community";
export function Finder({
  venues,
  token,
  refresh,
  open,
}: {
  venues: Venue[];
  token?: string;
  refresh: () => Promise<void>;
  open: (v: Venue, id?: string) => void;
}) {
  const [comparison, compare] = useState("");
  const [times, result] = useState<{
    key: string;
    values: (number | null)[];
  }>();
  const [needs, pick] = useState<string[]>([]),
    [rating, rate] = useState(0),
    [point, set] = useState<GeolocationCoordinates>(),
    [message, say] = useState(""),
    [busy, wait] = useState(false),
    [mode, travel] = useState<"walking" | "driving">("walking"),
    [now, tick] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => tick(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const today = useToday();
  const [showMap, toggleMap] = useState(false);
  const [loaded, ready] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("peevue.finder") || "{}");
      if (Array.isArray(saved.needs))
        pick(requirements.filter((n) => saved.needs.includes(n)));
      if ([0, 2, 3, 4, 5].includes(saved.rating)) rate(saved.rating);
      if (saved.mode === "driving") travel("driving");
    } catch {
      /* Storage is optional. */
    }
    const params = new URLSearchParams(location.hash.slice(1));
    const requested = params.get("compare");
    if (requested === "walking" || requested === "driving") {
      travel(requested);
      const selected = params.get("needs")?.split(",") || [];
      pick(requirements.filter((n) => selected.includes(n)));
      const minimum = Number(params.get("minimum"));
      if ([0, 2, 3, 4, 5].includes(minimum)) rate(minimum);
      say(
        "Tap I Need to Go! to locate nearby places, then choose Compare travel times.",
      );
      document.getElementById("go-finder")?.scrollIntoView();
    }
    ready(true);
  }, []);
  useEffect(() => {
    if (loaded) {
      try {
        localStorage.setItem(
          "peevue.finder",
          JSON.stringify({ needs, rating, mode }),
        );
      } catch {
        /* Private browsing may disable storage. */
      }
    }
  }, [loaded, needs, rating, mode]);
  function find() {
    compare("");
    result(undefined);
    set(undefined);
    say("");
    if (!navigator.geolocation)
      return say(
        "Location is unavailable. Search for a facility or address.",
      );
    wait(true);
    void refresh().catch(() =>
      say("Couldn’t refresh availability. Check listed access before leaving."),
    );
    navigator.geolocation.getCurrentPosition(
      (p) => {
        wait(false);
        if (!Number.isFinite(p.coords.accuracy) || p.coords.accuracy > 1000)
          return say(
            "Your location is too approximate. Try precise location or search by address.",
          );
        set(p.coords);
        tick(new Date());
      },
      () => {
        wait(false);
        say("Allow location or use the facility search.");
      },
      { timeout: 12000, enableHighAccuracy: true, maximumAge: 20000 },
    );
  }
  const candidates = point
    ? nearest(venues, point, [], 0, now)
        .flatMap(({ v, miles }) => {
          const status = finderStatus(v.facility, v.access, today[v.id], now);
          if (
            status.kind === "closed" ||
            status.avoid.some((n) => needs.includes(n))
          )
            return [];
          const room = v.bathrooms.find((b) => {
            const schedule = b.summary?.schedule;
            const open = schedule ? isOpen(schedule, now) : false;
            if (
              b.summary?.facts.Entry === "Temporarily closed" ||
              (schedule && !open) ||
              (!schedule && b.closed)
            )
              return false;
            return (
              b.score >= rating &&
              needs.every((n) =>
                n === "Open now"
                  ? open
                  : (b.features ?? v.features)?.includes(n),
              )
            );
          });
          return room ? [{ v, miles, room }] : [];
        })
        .slice(0, 6)
    : [];
  const routeKey =
    point && candidates.length
      ? JSON.stringify([
          mode,
          point.latitude,
          point.longitude,
          ...candidates.map(({ v }) => [v.id, v.latitude, v.longitude]),
        ])
      : "";
  const active = !!token && !!routeKey && comparison === routeKey;
  const routed = active && times?.key === routeKey ? times.values : undefined;
  const choices = bestThree(candidates, routed);
  useEffect(() => {
    compare("");
    result(undefined);
  }, [routeKey, token]);
  return (
    <section id="go-finder" className="goBox" aria-label="Nearest restroom">
      <div className="goBar">
        <button disabled={busy} onClick={find}>
          <Navigation size={21} />
          {busy ? "Locating…" : "I Need to Go!"}
        </button>
        {point && <button className="filter" onClick={()=>{set(undefined);compare("");result(undefined);say("")}}>Close nearby results</button>}
      </div>
      <details>
        <summary>
          <SlidersHorizontal size={17} /> Requirements ·{" "}
          {needs.length || rating
            ? [...needs, rating ? rating + "+ stars" : ""]
                .filter(Boolean)
                .join(" · ")
            : "Any restroom"}
        </summary>
        <div className="chips">
          {requirements.map((n) => (
            <button
              className={"chip " + (needs.includes(n) ? "selected" : "")}
              aria-pressed={needs.includes(n)}
              key={n}
              onClick={() =>
                pick(
                  needs.includes(n)
                    ? needs.filter((t) => t !== n)
                    : [...needs, n],
                )
              }
            >
              {n}
            </button>
          ))}
        </div>
        <label>
          Minimum cleanliness{" "}
          <select value={rating} onChange={(e) => rate(+e.target.value)}>
            {[0, 2, 3, 4, 5].map((n) => (
              <option value={n} key={n}>
                {n ? n + " / 5" : "Any"}
              </option>
            ))}
          </select>
        </label>
        <button
          className="secondary"
          onClick={() => {
            pick([]);
            rate(0);
          }}
        >
          Reset requirements
        </button>
        <p>
          Your location stays here unless you opt into route times. Filters are saved on this device. Unknown details cannot satisfy a
          requirement. Each match must meet your requirements in one restroom.
          Hours and amenities are reported by visitors.
        </p>
      </details>
      <div role="status">
        {message}
        {point && choices.length > 0 && (
          <span>
            {choices.length} matching{" "}
            {choices.length === 1 ? "place" : "places"}{" "}
            {routed ? "by route time" : "by straight-line distance"}
          </span>
        )}
        {point &&
          !choices.length &&
          "No matching restrooms. Adjust your requirements or search by address."}
      </div>
      {point && !busy && needsMapSearch(candidates, routed) && (
        <aside className="roomInfo" aria-label="Unverified alternatives">
          <strong>No reviewed match within 5 miles</strong>
          <p>Google Maps uses its own location settings. Suggestions are unverified. Check access, hours and your requirements before going.</p>
          <a className="secondary" href="https://www.google.com/maps/search/?api=1&query=public+restrooms+near+me"
            target="_blank" rel="noreferrer">Search for restrooms in Google Maps ↗</a>
        </aside>
      )}
      {point && token && candidates.length > 0 && (
        <div className="roomInfo">
          <p>
            Compare {mode} times for up to six nearby places. This sends your
            location and their coordinates to Apple Maps for this comparison.
          </p>
          <button
            onClick={() => {
              toggleMap(false);
              result(undefined);
              compare(active ? "" : routeKey);
            }}
          >
            {active ? "Close Apple Maps" : "Compare travel times"}
          </button>
          {active && (
            <AppleTimes
              key={routeKey}
              token={token}
              mode={mode}
              origin={point}
              places={candidates.map((c) => c.v)}
              done={(values) => result({ key: routeKey, values })}
            />
          )}
        </div>
      )}
      {point && choices.length > 0 && (
        <>
          <div className="goBar">
            <strong>
              {routed
                ? "Fastest estimated times among nearby matches"
                : "Nearest by straight line"}
            </strong>
            {(["walking", "driving"] as const).map((t) => (
              <button
                key={t}
                className={"chip " + (mode === t ? "selected" : "")}
                aria-pressed={mode === t}
                onClick={() => travel(t)}
              >
                {t}
              </button>
            ))}
            {!active && (
              <button
                aria-expanded={showMap}
                onClick={() => toggleMap(!showMap)}
              >
                {showMap ? "Hide map" : "Map matches"}
              </button>
            )}
            <button onClick={() => set(undefined)}>Close</button>
          </div>
          {!active && showMap && (
            <ReviewMap
              venues={choices.map(({ v }) => v)}
              onSelect={(v) =>
                open(v, choices.find((c) => c.v.id === v.id)?.room.id)
              }
              finder
            />
          )}
          {choices.map(({ v, miles, room, seconds }) => (
            <article key={v.id}>
              <button onClick={() => open(v, room.id)}>
                <strong>{v.name} ↗</strong>
                <TodayBadge id={v.id} />
                {!today[v.id] && (
                  <small>
                    {finderStatus(v.facility, v.access, undefined, now).label}
                  </small>
                )}
                <small>{v.address}</small>
                <small>
                  ★ {room.score.toFixed(1)} · {v.access} · {v.type}
                </small>
                <small>
                  {room.location} · {room.hoursLabel}
                </small>
              </button>
              <div className="goLinks">
                <b>
                  {seconds !== undefined &&
                    Math.max(1, Math.ceil(seconds / 60)) + " min · "}
                  {miles.toFixed(2)} mi straight line
                </b>
                <a
                  aria-label={
                    mode + " directions to " + v.name + " in Google Maps"
                  }
                  href={
                    "https://www.google.com/maps/dir/?api=1&destination=" +
                    v.latitude +
                    "," +
                    v.longitude +
                    "&travelmode=" +
                    mode
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  Google Maps ↗
                </a>
                <a
                  aria-label={
                    mode + " directions to " + v.name + " in Apple Maps"
                  }
                  href={
                    "https://maps.apple.com/?daddr=" +
                    v.latitude +
                    "," +
                    v.longitude +
                    "&dirflg=" +
                    (mode === "walking" ? "w" : "d")
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  Apple Maps ↗
                </a>
              </div>
            </article>
          ))}
          <small>
            Check travel time and route in Maps. GPS accuracy ±
            {Math.round(point.accuracy)} m.
          </small>
        </>
      )}
    </section>
  );
}
