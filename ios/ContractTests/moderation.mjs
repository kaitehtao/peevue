// Use the actual Worker handlers against a disposable Postgres database.
// Replace Supabase transport, auth and geocoding. No hosted writes or reads.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";

export async function verifyModeration(contentType, payload) {
  const db = new PGlite();
  const objects = new Map();
  const actor = crypto.randomUUID();
  const member = crypto.randomUUID();
  const service = {
    storage: { from(bucket) {
      assert.equal(bucket, "review-photos");
      return {
        upload(key, data) { objects.set(key, data); return {}; },
        download(key) { return { data: objects.get(key) }; },
        remove(keys) { for (const key of keys) objects.delete(key); },
      };
    }},
    from(table) {
      assert.equal(table, "community_reviews");
      let id, photo, status;
      return {
        select() { return this; },
        eq(field, value) {
          if (field === "id") id = value;
          else if (field === "status") status = value;
          else assert.fail(field);
          return this;
        },
        contains(field, keys) {
          assert.equal(field, "photo_keys");
          photo = keys[0]; return this;
        },
        async maybeSingle() {
          const result = await db.query("select *,updated_at::text as updated_at from community_reviews where id=$1", [id]);
          return {data:result.rows[0]};
        },
        async limit() {
          return {data:(await db.query("select id from community_reviews where status=$1 and $2=any(photo_keys)", [status,photo])).rows};
        },
        async insert(r) {
          await db.query(`insert into community_reviews
            (id,receipt_hash,proposed_venue,proposed_bathroom,display_name,rating,body,visited,photo_keys,status,room_details,user_id)
            values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
            [r.id,r.receipt_hash,JSON.stringify(r.proposed_venue),JSON.stringify(r.proposed_bathroom),
             r.display_name,r.rating,r.body,r.visited,r.photo_keys,r.status,JSON.stringify(r.room_details),r.user_id]);
          return {};
        },
      };
    },
    async rpc(name,p) {
      assert.equal(name, "moderate_review");
      await db.query("select moderate_review($1,$2,$3,$4,$5,$6,$7,$8,$9)",
        [p.p_id,p.p_actor,p.p_expected,p.p_status,p.p_note,p.p_photos,JSON.stringify(p.p_venue),p.p_passcode,JSON.stringify(p.p_bathroom)]);
      return {};
    },
  };
  try {
    await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users(id uuid primary key); create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]); grant usage on schema public to service_role,anon,authenticated;");
    for (const file of readdirSync("supabase/migrations").sort()) {
      if (file.endsWith(".sql") && !file.includes("member_profiles")) await db.exec(readFileSync("supabase/migrations/"+file,"utf8"));
    }
    await db.query("insert into auth.users(id) values($1),($2)", [actor,member]);
    await db.query("insert into administrators(user_id) values($1)", [actor]);
    await db.exec("set role service_role");
    const { outputFiles } = await build({
      stdin: { contents: `export * as submissions from "./app/api/reviews/route.ts";
        export * as admin from "./app/api/admin/route.ts";
        export * as photos from "./app/api/photos/[key]/route.ts";
        export { setup } from "@/lib/supabase-server";`, resolveDir:process.cwd() },
      platform:"node",format:"esm",bundle:true,write:false,
      plugins:[{name:"offline",setup(b) {
        b.onResolve({filter:/^cloudflare:workers$/},({path})=>({path,namespace:"cloud"}));
        b.onLoad({filter:/.*/,namespace:"cloud"},()=>({contents:"export const env={};"}));
        b.onResolve({filter:/^@\/lib\/(supabase-server|automatic-location)$/},({path})=>({path,namespace:"offline"}));
        b.onLoad({filter:/.*/,namespace:"offline"},({path})=>({contents:path.endsWith("location")
          ? "export const withAddressPin = v => ({...v,latitude:36.12,longitude:-115.17})"
          : `let db,actor,reviewer;
             export function setup(d,a,m){db=d;actor=a;reviewer=m}
             export const notifyQueue=async()=>{throw Error("offline")}, service=()=>db, admin=()=>({id:actor}), user=req=>req.headers.get("x-test-member")==="yes"?{id:reviewer}:null, ipQuota=()=>{}, configured=()=>true;
             export const json=(data,status=200)=>Response.json(data,{status}),boundedBody=r=>r,photoUrls=()=>[];
             export function sameOrigin(r){if(r.headers.get('Origin')!==new URL(r.url).origin)throw Error("Wrong origin")}
             export class ApiError extends Error {}
             export function failure(e){throw e}`}));
      }}],
    });
    const api = await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].contents).toString("base64"));
    api.setup(service,actor,member);
    const post = (type,body)=>new Request("https://offline.invalid/api",{method:"POST",headers:{"Content-Type":type,Origin:"https://offline.invalid"},body});
    const submit=()=>api.submissions.POST(post(contentType,payload));
    const received=await submit();
    assert.equal(received.status,201);
    const {id,status}=await received.json();
    assert.equal(status,"pending");
    assert.equal((await (await submit()).json()).status,"received");
    assert.equal(objects.size,1);
    const key=[...objects.keys()][0];
    const getPhoto=()=>api.photos.GET(null,{params:Promise.resolve({key})});
    assert.equal((await getPhoto()).status,404);
    const row=async()=> (await db.query("select *,updated_at::text as stamp from community_reviews where id=$1",[id])).rows[0];
    const original=await row();
    assert.equal(original.room_details.facts.Parking,"Paid");
    assert.equal(original.room_details.groups[key],"Entrance");
    async function moderate(status) {
      const updatedAt=(await row()).stamp;
      const response=await api.admin.POST(post("application/json",JSON.stringify({id,status,updatedAt,note:"Local check",photos:[key],venue:original.proposed_venue,bathroom:original.proposed_bathroom})));
      assert.equal(response.status,200);
    }
    const mobile = (overrides={}) => api.admin.POST(new Request("https://offline.invalid/api/admin?view=mobile",{
      method:"POST",headers:{"Content-Type":"application/json",Origin:"https://offline.invalid"},
      body:JSON.stringify({id,status:"approved",updatedAt:original.stamp,note:"",photos:[key],checked:true,
        keepPasscode:false,name:original.proposed_venue.name,address:original.proposed_venue.address,
        location:original.proposed_bathroom.location,...overrides})
    }));
    await assert.rejects(mobile({checked:false}), /400/);
    await assert.rejects(mobile({photos:[crypto.randomUUID()+".jpg"]}), /409/);
    assert.equal((await mobile()).status,200);
    await assert.rejects(mobile(), /409/);
    assert.deepEqual((await row()).room_details,original.room_details);
    const published=await getPhoto();
    assert.equal(published.status,200);
    assert.deepEqual(new Uint8Array(await published.arrayBuffer()),objects.get(key));
    // Exercise a second multipart upload using the same address and a different room.
    assert.equal(original.user_id, null);
    const form = await post(contentType,payload).formData();
    const second = JSON.parse(form.get("submission"));
    second.id = crypto.randomUUID();
    second.bathroom.location = "Second floor";
    second.roomDetails.categories = ["Sinks"];
    second.roomDetails.facts["Opens (HH:mm)"] = "09:00";
    second.roomDetails.facts["Closes (HH:mm)"] = "17:00";
    form.set("submission",JSON.stringify(second));
    form.set("receipt",crypto.randomUUID());
    const origin = "https://offline.invalid";
    const memberPost = await api.submissions.POST(new Request(origin+"/api/reviews", {
      method:"POST",headers:{Origin:origin,"x-test-member":"yes"},body:form
    }));
    assert.equal(memberPost.status,201);
    const memberRow = async () => (await db.query(
      "select *,updated_at::text as stamp from community_reviews where id=$1",[second.id]
    )).rows[0];
    const pending = await memberRow();
    assert.equal(pending.user_id,member);
    assert.equal(pending.status,"pending");
    const [otherKey] = pending.photo_keys;
    assert.notEqual(key,otherKey);
    const otherPhoto = () => api.photos.GET(null,{params:Promise.resolve({key:otherKey})});
    assert.equal((await otherPhoto()).status,404);
    assert.equal((await getPhoto()).status,200);
    const decision = await api.admin.POST(post("application/json",JSON.stringify({
      id:second.id,status:"approved",updatedAt:pending.stamp,note:"Second room",
      photos:[otherKey],venue:pending.proposed_venue,bathroom:pending.proposed_bathroom
    })));
    assert.equal(decision.status,200);
    const approved = await memberRow();
    const guest = await row();
    assert.ok(guest.venue_id && guest.bathroom_id && approved.bathroom_id);
    assert.equal(approved.venue_id,guest.venue_id);
    assert.notEqual(approved.bathroom_id,guest.bathroom_id);
    assert.equal(approved.room_details.groups[otherKey],"Sinks");
    assert.equal(approved.room_details.facts["Opens (HH:mm)"],"09:00");
    assert.equal(guest.room_details.facts["Opens (HH:mm)"],"22:00");
    await moderate("rejected");
    assert.deepEqual(await memberRow(),approved);
    const retained = await otherPhoto();
    assert.equal(retained.status,200);
    assert.deepEqual(new Uint8Array(await retained.arrayBuffer()),objects.get(otherKey));
    console.log("Guest and member multipart photos stayed isolated across two rooms");
    assert.equal((await getPhoto()).status,404);
    console.log("Offline Swift upload, duplicate receipt, moderation, photo retrieval and removal passed");
  } finally { await db.close(); }
}
