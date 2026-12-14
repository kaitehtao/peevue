// An empty configuration disables mail. No review or submitter data leaves PEEVUE.
export type AlertSettings = {
  PEEVUE_ALERT_FROM?:string;
  PEEVUE_ALERT_TO?:string;
  PEEVUE_ALERT_RESEND_KEY?:string;
};

export async function sendQueueAlert(settings:AlertSettings, transport=fetch, now=Date.now()) {
  const {PEEVUE_ALERT_FROM:from,PEEVUE_ALERT_TO:to,PEEVUE_ALERT_RESEND_KEY:key}=settings;
  if (!key || !from || !to) return "disabled";
  try {
    const result=await transport("https://api.resend.com/emails",{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(2500),
      headers:{
        Authorization:"Bearer "+key,
        "Content-Type":"application/json",
        "Idempotency-Key":"peevue-pending-"+Math.floor(now/900000)
      },
      body:JSON.stringify({from,to:[to],subject:"PEEVUE · New reviews awaiting moderation",
        text:"A new submission reached your queue. Sign in to review it at https://peevue.com/admin"})
    });
    return result.ok ? "accepted" : "failed";
  } catch { return "failed"; }
}
