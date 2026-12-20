"use client";
import { useState, useEffect } from "react";
import { ReviewMap } from "./review-map";
import { TodayBadge, useToday } from "./today-check";
import { Navigation, SlidersHorizontal } from "lucide-react";
import { nearest, requirements, finderStatus, bestThree } from "@/lib/facility";
import type { Venue } from "@/lib/community";
export function Finder({
  venues,
  refresh,
  open,
}: {
  venues: Venue[];
  refresh: () => Promise<void>;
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
  const today = useToday();
  const [showMap, toggleMap] = useState(false);
  const [loaded, ready] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("peevue.finder") || "{}");
      if (Array.isArray(saved.needs)) pick(requirements.filter(n => saved.needs.includes(n)));
      if ([0,2,3,4,5].includes(saved.rating)) rate(saved.rating);
      if (saved.mode === "driving") travel("driving");
    } catch { /* Storage is optional. */ }
    ready(true);
  }, []);
  useEffect(() => {
    if (loaded) {
      try { localStorage.setItem("peevue.finder", JSON.stringify({needs,rating,mode})); }
      catch { /* Private browsing may disable storage. */ }
    }
  }, [loaded,needs,rating,mode]);
  function find() {
    set(undefined);
    say("");
    if (!navigator.geolocation)
      return say(
        "Location is unavailable. Search for a facility or address below.",
      );
    wait(true);
    void refresh().catch(() => say("Couldn’t refresh availability. Check listed access before leaving."));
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
    ? bestThree(nearest(venues, point, needs, rating, now).filter(({v}) => {
        const status = finderStatus(v.facility, v.access, today[v.id], now);
        return status.kind !== "closed" && !status.avoid.some(n => needs.includes(n));
      }))
    : [];
  return (
    <section className="goBox" aria-label="Nearest restroom">
      <div className="goBar">
        <button disabled={busy} onClick={find}>
          <Navigation size={21} />
          {busy ? "Locating…" : "I Need to Go!"}
        </button>
        <span>Up to 3 matches · GPS stays on this device</span>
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
          Filters are saved on this device. Unknown details cannot satisfy a requirement. Amenities are reported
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
            <strong>Nearest by straight line</strong>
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
            <button aria-expanded={showMap} onClick={()=>toggleMap(!showMap)}>{showMap ? "Hide map" : "Map matches"}</button>
            <button onClick={() => set(undefined)}>Close</button>
          </div>
          {showMap && <ReviewMap venues={choices.map(({v})=>v)} onSelect={open} finder/>}
          {choices.map(({ v, miles }) => (
            <article key={v.id}>
              <button onClick={() => open(v)}>
                <strong>{v.name} ↗</strong>
                <TodayBadge id={v.id}/>
                {!today[v.id] && <small>{finderStatus(v.facility,v.access,undefined,now).label}</small>}
                <small>{v.address}</small>
                <small>
                  ★ {v.score.toFixed(1)} · {v.access} · {v.type}
                </small>
                <small>{v.bathrooms[0]?.location}</small>
              </button>
              <div className="goLinks">
                <b>{miles.toFixed(2)} mi</b>
                <a aria-label={mode+" directions to "+v.name+" in Google Maps"} href={"https://www.google.com/maps/dir/?api=1&destination="+v.latitude+","+v.longitude+"&travelmode="+mode} target="_blank" rel="noreferrer">Google Maps ↗</a>
                <a aria-label={mode+" directions to "+v.name+" in Apple Maps"} href={"https://maps.apple.com/?daddr="+v.latitude+","+v.longitude+"&dirflg="+(mode==="walking"?"w":"d")} target="_blank" rel="noreferrer">Apple Maps ↗</a>
              </div>
            </article>
          ))}
          <small>
            Check travel time and route in Maps. GPS accuracy ±{Math.round(point.accuracy)} m.
          </small>
        </>
      )}
    </section>
  );
}
