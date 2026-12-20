"use client";
import { useState, useEffect, type FormEvent } from "react";
import type { Review, Venue } from "@/lib/community";
import {roadById} from "@/lib/road-stops";
import { levels } from "@/lib/facility";
import type { RequestRow } from "@/lib/facility-store";
import { memberFetch } from "@/lib/supabase-browser";
const path = "/api/facilities";
type Summary = {
  board: {
    city: string;
    name: string;
    id: string;
    badge: string;
    count: number;
  }[];
  mine: number;
  badge: string;
  joined: boolean;
  signedIn: boolean;
  owned: string[];
};
async function api<T = Summary>(body?: unknown, queue = false): Promise<T> {
  const r = await memberFetch(
    path + (queue ? "?queue" : ""),
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const data = (await r.json()) as T & { error?: string };
  if (!r.ok) throw Error(data.error || "Please sign in.");
  return data;
}
const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export function FacilityTools({ v, reviews }: { v: Venue; reviews: Review[] }) {
  const [me, set] = useState<Summary>(),
    [msg, say] = useState(""),
    [busy, wait] = useState(false),
    [hours, toggle] = useState(!!v.facility?.schedule);
  useEffect(() => {
    api()
      .then(set)
      .catch(() => say("Sign in to contribute details."));
  }, []);
  const f = v.facility,
    h = f?.schedule,
    url = "https://peevue.com/bathrooms/" + v.id,
    owner = me?.owned.includes(v.id);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      d = new FormData(form),
      kind = form.dataset.kind;
    const payload =
      kind === "pin"
        ? {
            latitude: Number(d.get("latitude")),
            longitude: Number(d.get("longitude")),
          }
        : kind === "profile"
          ? {
              description: d.get("description"),
              city: d.get("city"),
              closed: d.has("closed"),
              confirmed: d.getAll("features"),
              schedule: hours
                ? {
                    days: d.getAll("day").map(Number),
                    opens: d.get("opens"),
                    closes: d.get("closes"),
                    zone: d.get("zone"),
                  }
                : null,
            }
          : d.get("text");
    wait(true);
    try {
      await api({ kind, payload, venue: v.id, review: d.get("review") });
      say("Sent for independent review.");
      form.closest("details")?.removeAttribute("open");
    } catch (err) {
      say((err as Error).message);
    } finally {
      wait(false);
    }
  }
  const send = (
    <button className="primary" disabled={busy}>
      Submit for review
    </button>
  );
  return (
    <div className="facilityTools">
      <strong>
        {f?.closed
          ? "Reported closed"
          : v.features?.includes("Open now")
            ? "Open by schedule"
            : h
              ? "Outside reported hours"
              : "Hours unknown"}
      </strong>
      {h && (
        <p>
          {h.days.map((i) => days[i]).join(", ")} ·{" "}
          {h.opens === h.closes ? "24 hours" : h.opens + " – " + h.closes} ·{" "}
          {h.zone}
        </p>
      )}
      {f && (
        <>
          <p>{f.description}</p>
          <p>{f.confirmed.join(" · ")}</p>
          <small>Details reviewed {f.verified.slice(0, 10)}</small>
        </>
      )}
      <small>
        Last visit {v.lastVisit || "unknown"}{" "}
        {v.ownerVerified ? "· Verified manager" : ""}
      </small>
      {v.cleaned && (
        <small>
          Manager reported cleaning{" "}
          {new Date(v.cleaned.replace(" ", "T")).toLocaleString()}
        </small>
      )}
      <button
        className="secondary"
        onClick={async () => {
          try {
            if (navigator.share) await navigator.share({ title: v.name, url });
            else {
              await navigator.clipboard.writeText(url);
              say("Link copied");
            }
          } catch {
            say(url);
          }
        }}
      >
        Share this facility
      </button>
      {!me?.signedIn ? (
        <p>
          <a href="/account" className="inline-link">
            Sign in to suggest details or claim this facility
          </a>
        </p>
      ) : (
        <>
          <details>
            <summary>Correct the entrance pin</summary>
            <form data-kind="pin" onSubmit={submit}>
              <p>
                Use the public facility entrance. Never submit a private home or
                your current position away from the entrance.
              </p>
              <label>
                Latitude
                <input
                  type="number"
                  min={-90}
                  max={90}
                  step="any"
                  name="latitude"
                  required
                  defaultValue={v.latitude ?? ""}
                />
              </label>
              <label>
                Longitude
                <input
                  type="number"
                  min={-180}
                  max={180}
                  step="any"
                  name="longitude"
                  required
                  defaultValue={v.longitude ?? ""}
                />
              </label>
              {send}
            </form>
          </details>
          <details>
            <summary>Suggest facility details</summary>
            <form data-kind="profile" onSubmit={submit}>
              <label>
                City or town
                <input
                  name="city"
                  required
                  defaultValue={f?.city}
                  maxLength={80}
                />
              </label>
              <label>
                Describe the facility and how to reach the restroom
                <textarea
                  required
                  name="description"
                  minLength={5}
                  maxLength={600}
                  defaultValue={f?.description}
                  placeholder="Public library. Enter on Oak Street, then turn left after the desk."
                />
              </label>
              <small>Check only confirmed features.</small>
              {[
                "Free",
                "No purchase",
                "No code",
                "Accessible",
                "Changing table",
                "All-gender",
              ].map((x) => (
                <label key={x}>
                  <input
                    name="features"
                    type="checkbox"
                    value={x}
                    defaultChecked={f?.confirmed.some((y) => x === y)}
                  />
                  {x}
                </label>
              ))}
              <label>
                <input
                  type="checkbox"
                  name="closed"
                  defaultChecked={f?.closed}
                />
                Temporarily closed
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={hours}
                  onChange={() => toggle(!hours)}
                />
                I know the restroom hours
              </label>
              {hours && (
                <>
                  <div className="chips">
                    {days.map((day, i) => (
                      <label key={day}>
                        <input
                          name="day"
                          type="checkbox"
                          value={i}
                          defaultChecked={h ? h.days.includes(i) : true}
                        />
                        {day}
                      </label>
                    ))}
                  </div>
                  <label>
                    Opens
                    <input
                      required
                      name="opens"
                      type="time"
                      defaultValue={h?.opens}
                    />
                  </label>
                  <label>
                    Closes
                    <input
                      required
                      name="closes"
                      type="time"
                      defaultValue={h?.closes}
                    />
                  </label>
                  <small>
                    Use midnight for both times for 24-hour access. Select
                    opening days for overnight schedules.
                  </small>
                  <label>
                    Facility time zone
                    <input
                      required
                      name="zone"
                      defaultValue={
                        h?.zone ||
                        Intl.DateTimeFormat().resolvedOptions().timeZone
                      }
                    />
                  </label>
                </>
              )}
              {send}
            </form>
          </details>
          {!v.ownerVerified && (
            <details>
              <summary>Claim this facility</summary>
              <form data-kind="claim" onSubmit={submit}>
                <label>
                  Your role and a public way to verify your authority
                  <textarea
                    name="text"
                    minLength={10}
                    maxLength={400}
                    required
                  />
                </label>
                <small>
                  Do not include IDs, passwords or private documents. A
                  moderator must verify the claim independently.
                </small>
                {send}
              </form>
            </details>
          )}
          {owner && (
            <details>
              <summary>Manager tools</summary>
              <form data-kind="clean" onSubmit={submit}>
                Report a cleaning completed now. {send}
              </form>
              <form data-kind="reply" onSubmit={submit}>
                <label>
                  Respond to a review
                  <select name="review">
                    {reviews.map((r) => (
                      <option value={r.id} key={r.id}>
                        {r.visited} · {r.body.slice(0, 48)}
                      </option>
                    ))}
                  </select>
                </label>
                <textarea
                  name="text"
                  required
                  minLength={2}
                  maxLength={500}
                  aria-label="Public reply"
                />
                {send}
              </form>
            </details>
          )}
        </>
      )}
      <p role="status">{msg}</p>
    </div>
  );
}
export function Community({ account = false }: { account?: boolean }) {
  const [data, set] = useState<Summary>(),
    [city, choose] = useState(""),
    [message, say] = useState("");
  async function load() {
    try {
      set(await api());
    } catch {
      say("Community data is unavailable.");
    }
  }
  useEffect(() => {
    if (account || location.hash === "#rewards") void load();
  }, [account]);
  return (
    <details
      className="facilityTools"
      id="rewards"
      open={!!data}
      onToggle={(e) => {
        if (e.currentTarget.open && !data) void load();
      }}
    >
      <summary>Community · Badges and city leaders</summary>
      {data?.signedIn && (
        <>
          <strong>
            {data.badge} · {data.mine} approved reviews
          </strong>
          <small>
            Participation shows your public profile, badge and city counts. A
            public profile is required to appear.
          </small>
          <button
            className="secondary"
            onClick={async () => {
              try {
                await api({ kind: "compete", enabled: !data.joined });
                await load();
              } catch (e) {
                say((e as Error).message);
              }
            }}
          >
            {data.joined ? "Leave rankings" : "Join rankings"}
          </button>
        </>
      )}
      <p>{levels.map(([n, t]) => n + " · " + t).join(" / ")}</p>
      <small>
        Badges count approved reviews. Rankings count different facilities
        reviewed in each city or area.
      </small>
      <select
        aria-label="City or area"
        value={city}
        onChange={(e) => choose(e.target.value)}
      >
        <option value="">All areas</option>
        {[...new Set(data?.board.map((b) => b.city))].map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
      {data?.board
        .filter((b) => !city || city === b.city)
        .slice(0, 25)
        .map((b) => (
          <p key={b.city + b.id}>
            <a className="inline-link" href={"/members/" + b.id}>
              {b.name}
            </a>{" "}
            · {b.city} · {b.count} · {b.badge}
          </p>
        ))}
      {data && !data.board.length && <p>No public participants yet.</p>}
      <p role="status">{message}</p>
    </details>
  );
}
export function FacilityQueue() {
  const [data, set] = useState<{
      stats: Record<string, number>;
      rows: (RequestRow & { place: string })[];
    }>(),
    [msg, say] = useState("");
  async function load() {
    try {
      set(await api<NonNullable<typeof data>>(undefined, true));
    } catch (e) {
      say((e as Error).message);
    }
  }
  async function decide(row: RequestRow, state: string) {
    if (
      !confirm(
        state === "approved"
          ? row.kind === "claim"
            ? "Have you independently verified this manager through the facility’s official contact? This grants manager access."
            : "Verify the information and publish this change?"
          : "Confirm " + state + " status?",
      )
    )
      return;
    try {
      await api({ kind: "decision", id: row.id, state, verified: true });
      say("Decision saved");
      await load();
    } catch (e) {
      say((e as Error).message);
    }
  }
  return (
    <details
      className="facilityTools"
      onToggle={(e) => {
        if (e.currentTarget.open) void load();
      }}
    >
      <summary>Facility updates, claims and statistics</summary>
      <button className="secondary" onClick={load}>
        Refresh
      </button>
      <p role="status">{msg}</p>
      {data && (
        <p>
          {Object.entries(data.stats)
            .map(
              ([k, n]) =>
                n +
                " " +
                (k === "week" ? "reviews submitted in the last 7 days" : k),
            )
            .join(" · ")}
        </p>
      )}
      {data?.rows.map((r) => (
        <details key={r.id}>
          <summary>
            {r.state} · {r.kind} · {r.place} · {r.created} UTC
          </summary>
          <p>{r.payload}</p>
          {r.kind === "pin" && (
            <a
              target="_blank"
              rel="noreferrer"
              className="inline-link"
              href={
                "https://www.google.com/maps/search/?api=1&query=" +
                JSON.parse(r.payload).latitude +
                "," +
                JSON.parse(r.payload).longitude
              }
            >
              Verify proposed pin in Maps ↗
            </a>
          )}
          <small>Member {r.author}</small>
          <a
            className="inline-link"
            href={roadById.get(r.venue)?.source ?? "/bathrooms/" + r.venue}
            target="_blank"
            rel="noreferrer"
          >
            Inspect facility
          </a>
          {(r.state === "pending" ? ["approved", "rejected"] : ["revoked"]).map(
            (s) => (
              <button
                key={s}
                className="secondary"
                onClick={() => void decide(r, s)}
              >
                {s === "approved"
                  ? "Verify and approve"
                  : s === "rejected"
                    ? "Reject"
                    : "Revoke"}
              </button>
            ),
          )}
        </details>
      ))}
    </details>
  );
}
