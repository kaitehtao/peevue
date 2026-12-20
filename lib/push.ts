import { env } from "cloudflare:workers";
import { facilityDB } from "./facility-store";
import { Buffer } from "node:buffer";

function config() {
  const secret = (env as { PEEVUE_APNS?: string }).PEEVUE_APNS;
  if (!secret) return;
  return JSON.parse(secret) as { kid: string; key: string };
}
export function pushAvailable() {
  return !!config();
}
let cached: { until: number; value: string; kid: string } | undefined;
async function authorization() {
  const c = config()!;
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.kid === c.kid && cached.until > now) return cached.value;
  const encode = (v: object) =>
    Buffer.from(JSON.stringify(v)).toString("base64url");
  const payload =
    encode({ alg: "ES256", kid: c.kid }) +
    "." +
    encode({ iss: "SDECNSJY78", iat: now });
  const key = await crypto.subtle.importKey(
    "pkcs8",
    Uint8Array.from(Buffer.from(c.key, "base64")),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(payload),
  );
  const value = payload + "." + Buffer.from(signature).toString("base64url");
  cached = { value, kid: c.kid, until: now + 2400 };
  return value;
}
// Never include member content or location information on lock screens.
export async function notifyMembers(members: string[], venue?: string) {
  if (!pushAvailable()) return;
  const db = await facilityDB();
  const unique = [...new Set(members.filter(Boolean))];
  if (!unique.length && !venue) return;
  const { results } = await db
    .prepare(
      "SELECT id,member,subscription FROM place_alerts WHERE member IN (" +
        unique.map(() => "?").join(",") +
        ") OR (? IS NOT NULL AND EXISTS (SELECT 1 FROM json_each(place_alerts.prefs) WHERE value=?)) LIMIT 40",
    )
    .bind(...unique, venue ?? null, venue ?? null)
    .all<{ id: string; member: string; subscription: string }>();
  if (!results.length) return;
  const jwt = await authorization();
  await Promise.all(
    results.map(async (r) => {
      const response = await fetch(
        "https://api.push.apple.com/3/device/" + r.subscription,
        {
          method: "POST",
          headers: {
            authorization: "bearer " + jwt,
            "apns-topic": "com.peevue.ios",
            "apns-push-type": "alert",
            "apns-expiration": "0",
            "apns-collapse-id": "peevue-activity",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            aps: {
              alert: {
                title: "PEEVUE",
                body: "You have new activity. Open PEEVUE to check for updates.",
              },
              sound: "default",
            },
          }),
          signal: AbortSignal.timeout(3000),
        },
      );
      if (response.status === 410)
        await db
          .prepare("DELETE FROM place_alerts WHERE member=? AND id=?")
          .bind(r.member, r.id)
          .run();
      if (!response.ok)
        console.warn("Notification delivery status", response.status);
      await response.body?.cancel();
    }),
  );
}
