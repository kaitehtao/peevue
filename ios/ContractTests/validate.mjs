import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { submissionSchema } from "../../lib/community.ts";
import { roomInput } from "../../lib/room-details.ts";
import { sanitizeJpeg } from "../../lib/photo.ts";

// Parse requests entirely in memory. Never send a fixture to the live Worker.
const lines = readFileSync(0, "utf8").trim().split("\n");
assert.equal(lines.length, 6);
for (let i = 0; i < lines.length; i += 2) {
  const request = new Request("https://peevue.com/api/reviews", {
    method: "POST",
    headers: { "Content-Type": lines[i] },
    body: Buffer.from(lines[i + 1], "base64"),
  });
  const values = await request.formData();
  const payload = JSON.parse(values.get("submission"));
  const parsed = submissionSchema.parse(payload);
  const details = roomInput(parsed.visited,values.getAll("photos").length).parse(payload.roomDetails);
  assert.equal(details.facts.Parking, "Paid");
  assert.deepEqual(details.categories, ["Entrance"]);
  assert.equal(details.emptyPhotos, true);
  if (i === 2) assert.equal(parsed.body, "Cleanliness: 4/5");
  if (i === 4) assert.equal(parsed.body, "Cleanliness: 4/5 · No soap");
  assert.match(values.get("receipt"), /^[0-9a-f-]{36}$/i);
  const photo = values.get("photos");
  assert.equal(photo.type, "image/jpeg");
  sanitizeJpeg(new Uint8Array(await photo.arrayBuffer()));
  console.log("Local schema and photo check passed", i / 2 + 1);
}

const { verifyModeration } = await import("./moderation.mjs");
await verifyModeration(lines[0], Buffer.from(lines[1], "base64"));
