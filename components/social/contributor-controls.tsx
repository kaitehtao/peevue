"use client";
import {useState} from "react";
import {memberFetch} from "@/lib/supabase-browser";

export function ContributorControls({member}:{member:string}) {
  const [info,setInfo]=useState<{status:string;approved:number}>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function run(next?:string) {
    if(next && !window.confirm(next==="paused"
      ? "Pause this member’s signed-in posts, profile changes and outgoing messages across PEEVUE? Existing reviews stay visible."
      : "Change this account to "+next+"? This allows contributions. Reviews still require approval.")) return;
    setBusy(true);
    setError("");
    try {
      const path="/api/admin/contributors";
      if(next) {
        const r=await memberFetch(path,{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({member,expected:info?.status,next})});
        if(!r.ok) throw Error((await r.json() as {error:string}).error);
      }
      const r=await memberFetch(path+"?member="+encodeURIComponent(member));
      const data=await r.json() as {status:string;approved:number;error?:string};
      if(!r.ok) throw Error(data.error);
      setInfo(data);
    } catch(e) { setInfo(undefined); setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return <div>
    <button type="button" className="inline-link" disabled={busy} onClick={()=>void run()}>{info?"Refresh standing":"Check contributor"}</button>
    {error && <p role="alert">{error}</p>}
    {info && <>
      <p role="status">{info.approved} approved reviews · {info.status}</p>
      <p>Trusted is a recognition badge only. All submissions still need review.</p>
      <div className="chips">
        {info.status!=="standard" && <button type="button" className="secondary" disabled={busy} onClick={()=>void run("standard")}>Restore standard access</button>}
        {info.status==="standard" && <button type="button" className="secondary" disabled={busy} onClick={()=>void run("trusted")}>Recognize as trusted</button>}
        {info.status!=="paused" && <button type="button" className="secondary" disabled={busy} onClick={()=>void run("paused")}>Pause contributions</button>}
      </div>
    </>}
  </div>;
}
