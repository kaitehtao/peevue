"use client";
import { useEffect, useState } from "react";
import { memberFetch } from "@/lib/supabase-browser";

type Activity = {
  isAdmin:boolean; pending:number; standing:string;
  latest:{status:string;updated_at:string}|null;
};

export function ReviewActivity() {
  const [activity,setActivity] = useState<Activity>();
  useEffect(()=>{
    let active=true, loading=false;
    async function refresh(){
      if(document.hidden || loading) return;
      loading=true;
      try {
        const response=await memberFetch("/api/me/activity");
        const data=response.ok ? await response.json() as Activity : undefined;
        if(active) setActivity(data);
      } catch { if(active) setActivity(undefined); }
      finally { loading=false; }
    }
    void refresh();
    const timer=window.setInterval(refresh,60000);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{active=false;window.clearInterval(timer);document.removeEventListener("visibilitychange",refresh);};
  },[]);
  if(!activity) return null;
  return <div role="status" aria-live="polite">
    {activity.standing==="trusted" && <strong>Trusted contributor</strong>}
    {activity.standing==="paused" && <p>Contributions are paused for this account. Contact PEEVUE support.</p>}
    {activity.isAdmin && <p><a className="inline-link" href="/admin">{activity.pending} pending reviews · Open queue</a></p>}
    {activity.latest && <p>Latest review decision · {activity.latest.status} · {new Date(activity.latest.updated_at).toLocaleDateString()} · <a href="/account" className="inline-link">Refresh history</a></p>}
  </div>;
}
