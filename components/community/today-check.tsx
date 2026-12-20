"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  accessibility,
  cleanliness,
  purchase,
  states,
  currentDay,
  type TodayReport,
} from "@/lib/today";
import { sessionHeaders } from "@/lib/supabase-browser";
const Today = createContext<Record<string, TodayReport>>({});
export function TodayProvider({
  reports,
  children,
}: {
  reports: Record<string, TodayReport>;
  children: ReactNode;
}) {
  const [now, tick] = useState(() => new Date());
  useEffect(() => {
    const update = () => tick(new Date());
    update();
    const timer = setInterval(update, 15000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [reports]);
  return (
    <Today.Provider
      value={Object.fromEntries(
        Object.entries(reports).filter(([, r]) => currentDay(r.at, now)),
      )}
    >
      {children}
    </Today.Provider>
  );
}
export function useToday() { return useContext(Today); }
export function TodayBadge({ id }: { id: string }) {
  const report = useContext(Today)[id];
  if (!report) return null;
  const time = new Date(report.at).toLocaleTimeString("en-US", {
    timeZone: "America/Los_Angeles",
    hour: "numeric",
    minute: "2-digit",
  });
  return (
    <small className="todayBadge" data-open={report.status === "Available"}>
      <strong>
        {report.status === "Available"
          ? "Restroom verified today"
          : report.status}
      </strong>{" "}
      · Member report at {time} PT
      {[report.cleanliness, report.accessibility, report.purchase]
        .filter((value) => value !== "Not checked")
        .map((value) => (
          <span key={value}> · {value}</span>
        ))}
    </small>
  );
}
export function TodayCheck({ id, name }: { id: string; name: string }) {
  const [expanded, expand] = useState(false),
    [status, choose] = useState(""),
    [busy, wait] = useState(false),
    [message, say] = useState(""),
    [login, signIn] = useState(false),
    [sent, finish] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    wait(true);
    say("");
    signIn(false);
    try {
      const headers = await sessionHeaders();
      if (!headers.Authorization) {
        signIn(true);
        return;
      }
      const response = await fetch("/api/facilities", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "today",
          venue: id,
          payload: {
            status,
            cleanliness: fields.get("cleanliness") ?? "Not checked",
            accessibility: fields.get("accessibility"),
            purchase: fields.get("purchase"),
          },
        }),
      });
      const result = (await response.json()) as {
        error?: string;
        pending?: boolean;
      };
      if (!response.ok || !result.pending)
        throw Error(result.error || "Could not save your report.");
      finish(true);
      expand(false);
      say(
        "Sent for independent review. Approved reports expire at midnight Pacific.",
      );
    } catch (error) {
      say(
        error instanceof Error
          ? error.message
          : "Could not send. Please retry.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <div className="todayCheck">
      <TodayBadge id={id} />
      {!sent && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          {expanded ? "Cancel" : "Verify restroom today"}
        </button>
      )}
      {expanded && (
        <form onSubmit={submit}>
          <strong>{name}</strong>
          <small>
            Report only what you personally observed today. Sign-in required.
            After approval, your report and submission time appear without your
            name until midnight Pacific.
          </small>
          <label>
            Restroom status
            <select
              required
              value={status}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">Choose status</option>
              {states.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          {status === "Available" && (
            <label>
              Cleanliness
              <select name="cleanliness">
                {cleanliness.map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            Accessibility
            <select name="accessibility">
              {accessibility.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Purchase policy
            <select name="purchase">
              {purchase.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <button type="submit" disabled={busy}>
            {busy ? "Sending…" : "Send for review"}
          </button>
          {login && (
            <a href="/account" target="_blank" rel="noopener noreferrer">
              Sign in, then return here to send ↗
            </a>
          )}
        </form>
      )}
      <small role="status">{message}</small>
    </div>
  );
}
