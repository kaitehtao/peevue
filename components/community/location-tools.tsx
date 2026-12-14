"use client";
import { useState } from "react";
import { memberFetch } from "@/lib/supabase-browser";
import {
  activeChanges,
  suggestions,
  type Place,
  type Room,
  type Change,
  type Visit,
} from "@/lib/location-groups";
type Directory = {
  venues: Place[];
  bathrooms: Room[];
  reviews: (Visit & { visited: string; rating: number; excerpt: string })[];
  log: Change[];
  labels: Record<string, string>;
};
const endpoint = "/api/admin/locations";
export function LocationTools() {
  const [data, setData] = useState<Directory>(),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [kind, setKind] = useState<Change["kind"]>("venue");
  async function load(change?: {
    kind: string;
    source: string;
    target: string;
  }) {
    setBusy(true);
    setMessage("");
    try {
      if (change) {
        const r = await memberFetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...change,
            version: data?.log.at(-1)?.seq ?? 0,
          }),
        });
        if (!r.ok)
          throw Error(
            "Change could not be confirmed. Refresh before trying again.",
          );
        setData(undefined);
        setMessage("Saved. The updated directory is available on refresh.");
      }
      const r = await memberFetch(endpoint);
      if (!r.ok) throw Error("Cannot load the directory. Try refreshing.");
      setData(await r.json());
      setFrom("");
      setTo("");
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const {
    venues = [],
    reviews = [],
    bathrooms = [],
    log = [],
    labels = {},
  } = data ?? {};
  const label = (id: string) => labels[id] ?? id;
  const count = (id: string) => reviews.filter((r) => r.venue_id === id).length;
  const room = (id: string) =>
    label(bathrooms.find((b) => b.id === id)?.venue_id ?? "") +
    " / " +
    label(id);
  const pairs = venues.flatMap((v, i) =>
    suggestions(v, venues.slice(i + 1))
      .filter((x) => x.same || x.d < 120 || (x.similar && x.d < 300))
      .map((x) => [v, x.p]),
  );
  const active = activeChanges(log);
  const sources =
    kind === "venue" ? venues : kind === "room" ? bathrooms : reviews;
  const targets =
    kind === "venue"
      ? venues
      : bathrooms.filter((b) =>
          kind === "room"
            ? b.venue_id === bathrooms.find((a) => a.id === from)?.venue_id
            : b.id !== reviews.find((r) => r.id === from)?.bathroom_id,
        );
  function describe(id: string) {
    const r = reviews.find((r) => r.id === id);
    if (r)
      return (
        room(r.bathroom_id) +
        " · " +
        label(id) +
        " · " +
        r.rating +
        "/5 " +
        r.excerpt
      );
    return venues.some((v) => v.id === id)
      ? label(id) + " (" + count(id) + ")"
      : room(id);
  }
  return (
    <details className="moderation-card">
      <summary>Manage locations and duplicates</summary>
      <button className="secondary" disabled={busy} onClick={() => void load()}>
        Scan approved listings
      </button>
      <p role="status">{busy ? "Checking directory…" : message}</p>
      {data && (
        <fieldset
          disabled={busy}
          style={{ minWidth: 0, border: 0, padding: 0 }}
        >
          <h3>
            {venues.length} places · {reviews.length} reviews
          </h3>
          <p>
            Check the business, street and suite. Nearby businesses can share a
            building.
          </p>
          {pairs.map(([a, b]) => (
            <p key={a.id + b.id}>
              {label(a.id)}
              <br />
              {label(b.id)}
              <br />
              <button
                className="secondary"
                onClick={() => {
                  setKind("venue");
                  setFrom(a.id);
                  setTo(b.id);
                }}
              >
                Compare for merge
              </button>
            </p>
          ))}
          <label>
            Action
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as Change["kind"]);
                setFrom("");
                setTo("");
              }}
            >
              <option value="venue">Merge locations</option>
              <option value="room">Merge bathrooms at one location</option>
              <option value="move">Move one review</option>
            </select>
          </label>
          <label>
            From
            <select
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setTo("");
              }}
            >
              <option value="">Choose source</option>
              {sources.map((x) => (
                <option key={x.id} value={x.id}>
                  {describe(x.id)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {kind === "move" ? "Destination bathroom" : "Keep this listing"}
            <select value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="">Choose destination</option>
              {targets
                .filter((x) => x.id !== from)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {describe(x.id)}
                  </option>
                ))}
            </select>
          </label>
          {from && to && (
            <>
              <p>
                {describe(from)} → {describe(to)}
              </p>
              {kind !== "move" && (
                <button
                  className="secondary"
                  onClick={() => {
                    setFrom(to);
                    setTo(from);
                  }}
                >
                  Reverse direction
                </button>
              )}
              <button
                className="primary"
                onClick={() => {
                  if (
                    confirm(
                      "Apply this change across PEEVUE? All reviews and photos will be kept.\n" +
                        describe(from) +
                        " → " +
                        describe(to),
                    )
                  )
                    void load({ kind, source: from, target: to });
                }}
              >
                Confirm {kind === "move" ? "move" : "merge"}
              </button>
            </>
          )}
          <h3>Change history</h3>
          {[...log].reverse().map((e) => (
            <p key={e.seq}>
              #{e.seq} · {e.created} UTC · {e.actor}
              <br />
              {e.kind === "undo"
                ? "Undid #" + e.source
                : e.kind +
                  " · " +
                  label(e.source) +
                  " → " +
                  label(e.target)}{" "}
              {active.includes(e) && (
                <button
                  className="secondary"
                  onClick={() => {
                    if (
                      confirm(
                        "Undo #" +
                          e.seq +
                          "? Later changes will be reapplied where possible.",
                      )
                    )
                      void load({
                        kind: "undo",
                        source: String(e.seq),
                        target: "",
                      });
                  }}
                >
                  Undo
                </button>
              )}
            </p>
          ))}
        </fieldset>
      )}
    </details>
  );
}
