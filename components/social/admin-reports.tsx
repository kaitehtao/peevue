"use client";
import { ContributorControls } from "./contributor-controls";
import { useState } from "react";
import { memberFetch } from "@/lib/supabase-browser";

type ContentReport = { kind: "member" | "review"; target: string; reason: string; created_at: string };
type MessageReport = { id: string; reason: string; member_messages: { body: string; sender: string } };

export function AdminReports() {
  const [reports, setReports] = useState<MessageReport[]>([]);
  const [content, setContent] = useState<ContentReport[]>([]);
  const [status, setStatus] = useState("");
  async function load() {
    try {
      const response = await memberFetch("/api/admin/reports");
      const data = await response.json() as { error?: string; reports: MessageReport[]; content: ContentReport[] | null };
      if (!response.ok) throw Error(data.error);
      setReports(data.reports);
      setContent(data.content ?? []);
      setStatus(!data.content ? "Public reports are temporarily unavailable." :
        data.content.length || data.reports.length ? "" : "No reports.");
    } catch (error) {
      setStatus((error as Error).message);
    }
  }
  return <section className="account-box">
    <h2>Community reports</h2>
    <button className="secondary" onClick={load}>Load reports</button>
    <p role="status">{status}</p>
    {content.map(r => <article key={r.kind + r.target + r.reason}>
      {r.kind==="member" && <ContributorControls member={r.target}/>}
      <p>{r.created_at} UTC · {r.reason}</p>
      {r.kind === "member" ? <a className="inline-link" href={"/members/" + r.target}>View reported member</a>
        : <p>Reported review and author · <code>{r.target}</code></p>}
    </article>)}
    {reports.map(r => <article key={r.id}>
      <ContributorControls member={r.member_messages.sender}/>
      <p>Reported message · {r.reason}</p><blockquote>{r.member_messages.body}</blockquote>
      <a className="inline-link" href={"/members/" + r.member_messages.sender}>View sender</a>
    </article>)}
  </section>;
}
