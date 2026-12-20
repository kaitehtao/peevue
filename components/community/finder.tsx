"use client";
import { useState, useEffect } from "react";
import { TodayBadge } from "./today-check";
import { Navigation, SlidersHorizontal } from "lucide-react";
import { nearest, requirements } from "@/lib/facility";
import type { Venue } from "@/lib/community";
export function Finder({
  venues,
  open,
}: {
  venues: Venue[];
  open: (v: Venue) => void;
}) {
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
  function find() {
    set(undefined);
    say("");
    if (!navigator.geolocation)
      return say(
        "Location is unavailable. Search for a facility or address below.",
      );
    wait(true);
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
        say("Allow location or use the facility search below.");
      },
      { timeout: 12000, enableHighAccuracy: true, maximumAge: 20000 },
    );
  }
  const choices = point
    ? nearest(venues, point, needs, rating, now).slice(0, 4)
    : [];
  return (
    <section className="goBox" aria-label="Nearest restroom">
      <div className="goBar">
        <button disabled={busy} onClick={find}>
          <Navigation size={21} />
          {busy ? "Locating…" : "I Need to Go!"}
        </button>
        <span>Nearest matching restroom · location stays on this device</span>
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
          Unknown details cannot satisfy a requirement. Amenities are reported
          at facility level. Confirm the individual restroom before visiting.
        </p>
      </details>
      <div role="status">
        {message}
        {point &&
          !choices.length &&
          "No matching restrooms. Adjust your requirements or search below."}
      </div>
      {point && choices.length > 0 && (
        <>
          <div className="goBar">
            <strong>Closest matches</strong>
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
            <button onClick={() => set(undefined)}>Close</button>
          </div>
          {choices.map(({ v, miles }) => (
            <article key={v.id}>
              <button onClick={() => open(v)}>
                <strong>{v.name} ↗</strong>
                <TodayBadge id={v.id}/>
                <small>{v.address}</small>
                <small>
                  ★ {v.score.toFixed(1)} · {v.access} · {v.type}
                </small>
                <small>{v.bathrooms[0]?.location}</small>
              </button>
              <a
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
                <b>{miles.toFixed(2)} mi</b>
                <small>
                  ~
                  {Math.max(
                    1,
                    Math.ceil((miles * 60) / (mode === "walking" ? 3 : 22)),
                  )}{" "}
                  min · Directions ↗
                </small>
              </a>
            </article>
          ))}
          <small>
            Estimates use straight-line distance at{" "}
            {mode === "walking" ? 3 : 22} mph. Check the route and actual time
            in Maps. GPS accuracy ±{Math.round(point.accuracy)} m.
          </small>
        </>
      )}
    </section>
  );
}
