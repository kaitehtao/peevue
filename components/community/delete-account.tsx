"use client";
import { useState, type FormEvent } from "react";
import { browserClient, memberFetch } from "@/lib/supabase-browser";

export function DeleteAccount({
  id,
  onDeleted,
}: {
  id: string;
  onDeleted: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || confirmation !== "DELETE") return;
    setBusy(true);
    setError("");
    try {
      const response = await memberFetch("/api/me/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account: id, confirmation }),
      });
      const result = (await response.json()) as {
        deleted?: boolean;
        error?: string;
      };
      if (!response.ok || result.deleted !== true) {
        setError(
          result.error || "Could not confirm deletion. Retry to finish.",
        );
        return;
      }
      await (await browserClient()).auth
        .signOut({ scope: "local" })
        .catch(() => {});
      onDeleted();
    } catch {
      setError(
        "Could not confirm deletion. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="account-box" id="delete-account">
      <h2>Delete account</h2>
      <p>
        Deleting your PEEVUE account removes it from this website and the iPhone
        app.
      </p>
      {open ? (
        <form className="review-form" onSubmit={submit}>
          <p>
            This permanently removes your profile, linked reviews and photos,
            conversations, follows and blocks. Guest submissions and shared
            place listings remain. This cannot be undone.
          </p>
          <label>
            Type DELETE to confirm
            <input
              autoComplete="off"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              disabled={busy}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="account-actions">
            <button
              className="secondary"
              type="button"
              disabled={busy}
              onClick={() => {
                setOpen(false);
                setConfirmation("");
                setError("");
              }}
            >
              Cancel
            </button>
            <button
              className="primary"
              style={{ background: "#982e24" }}
              disabled={busy || confirmation !== "DELETE"}
            >
              {busy ? "Deleting…" : "Delete my account permanently"}
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          className="secondary"
          onClick={() => setOpen(true)}
        >
          Delete account
        </button>
      )}
    </section>
  );
}
