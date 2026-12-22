import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { submissionSchema, editReviewSchema, categorySchema, categoryOptions, yelpUrlSchema, areaFor, inVegas, todayInVegas } from "../lib/community.ts";
import { sanitizeJpeg } from "../lib/photo.ts";
import { verifiedAdministratorEmail } from "../lib/admin-identity.ts";
const db = new PGlite();
const actor = "11111111-1111-4111-8111-111111111111";
const reviewer = "22222222-2222-4222-8222-222222222222";
const id = "33333333-3333-4333-8333-333333333333";
const photo = "55555555-5555-4555-8555-555555555555.jpg";
const venue = {
  name: "Test venue",
  address: "123 Test Street, Las Vegas, NV",
  area: "Las Vegas area",
  type: "Restaurant",
  access: "Ask staff",
  tags: [],
  latitude: null,
  longitude: null,
  locationSource: "manual",
};
const input = {
  id,
  venueId: null,
  venue,
  bathroom:{location:"Lobby",gender:"Unisex"},
  name: "Reviewer",
  rating: 4,
  body: "Clean sinks and stocked soap.",
  visited: "2026-01-01",
  consent: true,
  website: "",
};
await db.exec(
  `create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);grant usage on schema public to service_role,anon,authenticated;`,
);
await db.exec(
  await readFile(
    new URL(
      "../supabase/migrations/20260929034126_community_accounts.sql",
      import.meta.url,
    ),
    "utf8",
  ),
);
await db.exec(await readFile(new URL('../supabase/migrations/20260929040527_administrator_email_reservations.sql', import.meta.url), 'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/20260929060047_review_bathroom_passcodes.sql', import.meta.url), 'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/20261004000100_property_bathrooms.sql', import.meta.url), 'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/20261005000100_property_yelp_profiles.sql', import.meta.url), 'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/20261006000100_review_editing.sql', import.meta.url), 'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/20261006000200_five_review_photos.sql', import.meta.url), 'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/20261006000300_entire_entry_editing.sql', import.meta.url), 'utf8'));
await db.exec(await readFile(new URL('../supabase/migrations/20261017000100_outside_vegas_locations.sql', import.meta.url), 'utf8'));
await db.query("insert into auth.users(id) values($1),($2)", [actor, reviewer]);
await db.query("insert into administrators(user_id) values($1)", [actor]);
after(() => db.close());
async function asRole(role, sql, params = []) {
  await db.exec("set role " + role);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec("reset role");
  }
}
async function insert(reviewId = id) {
  await db.query(
    "insert into community_reviews(id,receipt_hash,user_id,proposed_venue,display_name,rating,body,visited,photo_keys) values($1,$2,$3,$4,$5,4,$6,$7,$8)",
    [
      reviewId,
      "a".repeat(64),
      reviewer,
      JSON.stringify(venue),
      "Reviewer",
      "Clean sinks and stocked soap.",
      "2026-01-01",
      [photo],
    ],
  );
}
async function current(reviewId = id) {
  return (
    await db.query("select * from community_reviews where id=$1", [reviewId])
  ).rows[0];
}
async function moderate(reviewId, who, status, expected, photos = [photo]) {
  return asRole(
    "service_role",
    "select moderate_review($1,$2,$3,$4,$5,$6,$7)",
    [reviewId, who, expected, status, "Checked", photos, JSON.stringify(venue)],
  );
}
test("submission validation rejects forged ratings, future dates, missing consent and invalid GPS", () => {
  assert.equal(submissionSchema.safeParse(input).success, true);
  for (const change of [
    { rating: 0 },
    { rating: 6 },
    { visited: "2999-01-01" },
    { visited: "2026-02-30" },
    { consent: false },
    { venue: null },
    { venue: { ...venue, latitude: 36.1, longitude: null } },
    { venue: { ...venue, latitude: 91, longitude: 0 } },
    { website: "spam" },
  ])
    assert.equal(
      submissionSchema.safeParse({ ...input, ...change }).success,
      false,
      JSON.stringify(change),
    );
  assert.equal(inVegas(36.12, -115.17), true);
  assert.equal(inVegas(NaN, -115.17), false);
  assert.equal(areaFor(36.12, -115.17), "The Strip");
});
test("server removes EXIF GPS and trailing JPEG payloads", () => {
  const bytes = new Uint8Array([
    255, 216, 255, 225, 0, 8, 69, 120, 105, 102, 0, 0, 255, 192, 0, 11, 8, 0, 1,
    0, 1, 1, 1, 17, 0, 255, 218, 0, 8, 1, 1, 0, 0, 63, 0, 23, 255, 0, 34, 255,
    217, 65, 66,
  ]);
  const sanitized = sanitizeJpeg(bytes);
  assert.equal(Buffer.from(sanitized).includes(Buffer.from("Exif")), false);
  assert.equal(sanitized.at(-1), 217);
  assert.equal(sanitized.length, bytes.length - 12);
  assert.throws(() => sanitizeJpeg(bytes.slice(0, -4)));
  assert.throws(() => sanitizeJpeg(new Uint8Array([1, 2, 3, 4])));
});
test("database permissions, approval, privacy and optimistic moderation", async () => {
  await insert();
  const migration=await readFile(new URL("../supabase/migrations/20261221200527_review_restroom_details.sql",import.meta.url),"utf8");
  await db.exec(migration);
  await db.exec(migration);
  assert.equal((await current()).room_details,null);
  await assert.rejects(db.query("update community_reviews set room_details='[]' where id=$1",[id]),/room_details_bounded_object/);
  await asRole("service_role","update community_reviews set room_details=$1 where id=$2",[JSON.stringify({facts:{Parking:"Paid"},groups:{}}),id]);
  let row = await current();
  assert.equal(row.status, "pending");
  assert.equal(
    (await db.query("select * from community_reviews where status='approved'"))
      .rows.length,
    0,
  );
  for (const role of ["anon", "authenticated"]) {
    await assert.rejects(
      asRole(role, "select * from community_reviews"),
      /permission denied/,
    );
    await assert.rejects(
      asRole(role, "update community_reviews set status='approved'"),
      /permission denied/,
    );
    await assert.rejects(
      asRole(role, "select * from administrators"),
      /permission denied/,
    );
    await assert.rejects(
      asRole(role, "select consume_quota($1,2,3600)", ["bad"]),
      /permission denied/,
    );
  }
  await assert.rejects(
    moderate(id, reviewer, "approved", row.updated_at),
    /Administrator required/,
  );
  await assert.rejects(
    moderate(id, actor, "approved", row.updated_at, ["other.jpg"]),
    /Invalid photos/,
  );
  const before = row.updated_at;
  await moderate(id, actor, "approved", before);
  row = await current();
  assert.equal(row.status, "approved");
  assert.equal(row.room_details.facts.Parking,"Paid");
  assert.ok(row.venue_id);
  assert.equal(
    (await db.query("select * from moderation_events")).rows.length,
    1,
  );
  await assert.rejects(moderate(id, actor, "rejected", before), /changed/);
  const second = "44444444-4444-4444-8444-444444444444";
  await insert(second);
  await moderate(second, actor, "approved", (await current(second)).updated_at);
  assert.equal((await db.query("select * from venues")).rows.length, 1);
  await moderate(id, actor, "rejected", row.updated_at, []);
  assert.equal((await current()).status, "rejected");
  assert.deepEqual((await current()).photo_keys, []);
  assert.equal(
    (await db.query("select public from storage.buckets")).rows[0].public,
    false,
  );
  assert.equal(
    (
      await db.query(
        "select count(*)::int as n from pg_class where relname in ('administrators','venues','community_reviews','moderation_events','request_quotas','geocode_cache') and relrowsecurity",
      )
    ).rows[0].n,
    6,
  );
});
test("persistent quotas reject excess requests and reset after expiry", async () => {
  for (let i = 0; i < 2; i++)
    assert.equal(
      (
        await asRole(
          "service_role",
          "select consume_quota('test',2,3600) as ok",
        )
      ).rows[0].ok,
      true,
    );
  assert.equal(
    (await asRole("service_role", "select consume_quota('test',2,3600) as ok"))
      .rows[0].ok,
    false,
  );
  await db.exec(
    "update request_quotas set expires_at=now()-interval '1 second' where key='test'",
  );
  assert.equal(
    (await asRole("service_role", "select consume_quota('test',2,3600) as ok"))
      .rows[0].ok,
    true,
  );
});

test("visit dates use Las Vegas time around midnight UTC", () => {
  assert.equal(todayInVegas(new Date("2026-09-29T03:00:00Z")), "2026-09-28");
  assert.equal(todayInVegas(new Date("2026-09-29T10:00:00Z")), "2026-09-29");
});

test("administrator reservations require verified identity and cannot be claimed by browser roles", async () => {
  assert.equal(verifiedAdministratorEmail({email:"ADMIN@example.test",email_confirmed_at:"2026-01-01",is_anonymous:false}),"admin@example.test");
  assert.equal(verifiedAdministratorEmail({email:"admin@example.test",email_confirmed_at:undefined}),null);
  assert.equal(verifiedAdministratorEmail({email:"admin@example.test",email_confirmed_at:"2026-01-01",is_anonymous:true}),null);
  assert.equal(verifiedAdministratorEmail({email:undefined,email_confirmed_at:"2026-01-01"}),null);
  await db.query("insert into administrator_reservations(email) values($1)",["admin@example.test"]);
  for (const role of ["anon","authenticated"]) {
    await assert.rejects(asRole(role,"select * from administrator_reservations"),/permission denied/);
    await assert.rejects(asRole(role,"select claim_administrator_reservation($1,$2)",[reviewer,"admin@example.test"]),/permission denied/);
  }
  assert.equal((await asRole("service_role","select claim_administrator_reservation($1,$2) as claimed",[reviewer,"other@example.test"])).rows[0].claimed,false);
  assert.equal((await asRole("service_role","select claim_administrator_reservation($1,$2) as claimed",[reviewer,"ADMIN@example.test"])).rows[0].claimed,true);
  assert.equal((await db.query("select * from administrator_reservations")).rows.length,0);
  await db.query("delete from administrators where user_id=$1",[reviewer]);
  assert.equal((await asRole("service_role","select claim_administrator_reservation($1,$2) as claimed",[reviewer,"admin@example.test"])).rows[0].claimed,false);
});

test("bathroom passcodes stay optional and preserve leading zeros and keypad symbols", () => {
  assert.equal(submissionSchema.parse(input).passcode, "");
  assert.equal(submissionSchema.parse({...input,passcode:" 0123#* "}).passcode,"0123#*");
  assert.equal(submissionSchema.safeParse({...input,passcode:"x".repeat(41)}).success,false);
});
test("moderation can edit and clear passcodes without bypassing approval", async () => {
  const reviewId="99999999-9999-4999-8999-999999999999";
  await insert(reviewId);
  await db.query("update community_reviews set passcode=$1 where id=$2",["0012#",reviewId]);
  assert.equal((await current(reviewId)).status,"pending");
  assert.equal((await db.query("select id from community_reviews where status='approved' and id=$1",[reviewId])).rows.length,0);
  await asRole("service_role","select moderate_review($1,$2,$3,$4,$5,$6,$7,$8)",[reviewId,actor,(await current(reviewId)).updated_at,"approved","Checked",[],JSON.stringify(venue),"0042*"]);
  assert.equal((await current(reviewId)).passcode,"0042*");
  await asRole("service_role","select moderate_review($1,$2,$3,$4,$5,$6,$7,$8)",[reviewId,actor,(await current(reviewId)).updated_at,"approved","Withheld code",[],JSON.stringify(venue),""]);
  assert.equal((await current(reviewId)).passcode,"");
});

test("bathrooms separate locations and types within one property and enforce ownership", async () => {
 const ids=["a1111111-1111-4111-8111-111111111111","a2222222-2222-4222-8222-222222222222","a3333333-3333-4333-8333-333333333333","a4444444-4444-4444-8444-444444444444"];
 const rooms=[{location:"Lobby",gender:"Men’s"},{location:"Lobby",gender:"Women’s"},{location:"Second floor",gender:"Unisex"},{location:" lobby ",gender:"Men’s"}];
 for(let i=0;i<ids.length;i++) {
  await insert(ids[i]);
  await asRole("service_role","select moderate_review($1,$2,$3,'approved','Checked',$4,$5,null,$6)",[ids[i],actor,(await current(ids[i])).updated_at,[],JSON.stringify(venue),JSON.stringify(rooms[i])]);
 }
 const rows=await Promise.all(ids.map(current));
 assert.equal(new Set(rows.map(r=>r.venue_id)).size,1);
 assert.equal(new Set(rows.map(r=>r.bathroom_id)).size,3);
 assert.equal(rows[0].bathroom_id,rows[3].bathroom_id);
 for(const role of ["anon","authenticated"]) await assert.rejects(asRole(role,"select * from bathrooms"),/permission denied/);
 const other=(await db.query("insert into venues(name,address,area,type,access,location_source) values('Other','999 Other Road','Las Vegas area','Other','Ask staff','manual') returning id")).rows[0];
 await assert.rejects(db.query("update community_reviews set venue_id=$1 where id=$2",[other.id,ids[0]]),/foreign key/);
 assert.equal(submissionSchema.safeParse({...input,bathroom:null}).success,false);
 assert.equal(submissionSchema.safeParse({...input,bathroom:{location:'',gender:'Unisex'}}).success,false);
 assert.equal(submissionSchema.safeParse({...input,bathroomId:ids[0]}).success,false);
});

test("Yelp links are canonical business profiles, never arbitrary URLs", () => {
 assert.equal(yelpUrlSchema.parse(" https://m.yelp.com/biz/test-las-vegas/?utm_source=share "),"https://www.yelp.com/biz/test-las-vegas");
 for(const url of ["javascript:alert(1)","https://yelp.com.evil.test/biz/test","https://evil.test/biz/test","https://www.yelp.com/search","https://user:password@yelp.com/biz/test","http://yelp.com/biz/test","https://yelp.com:8443/biz/test"]) assert.equal(yelpUrlSchema.safeParse(url).success,false,url);
 assert.equal(yelpUrlSchema.parse(undefined),"");
});
test("Yelp profiles publish only through approval and can be corrected or cleared", async () => {
 const rid="b1111111-1111-4111-8111-111111111111";
 await insert(rid);
 await db.query("update community_reviews set proposed_yelp_url=$1 where id=$2",["https://www.yelp.com/biz/test",rid]);
 assert.equal((await current(rid)).status,"pending");
 for(const url of ["https://www.yelp.com/biz/test",""]) {
  await asRole("service_role","select moderate_review($1,$2,$3,'approved','Checked',$4,$5)",[rid,actor,(await current(rid)).updated_at,[],JSON.stringify({...venue,yelpUrl:url})]);
  assert.equal((await db.query("select yelp_url from venues where id=$1",[(await current(rid)).venue_id])).rows[0].yelp_url,url);
 }
 await assert.rejects(db.query("update venues set yelp_url='https://evil.test'"),/check constraint/);
});

test("custom categories are bounded, reusable, and normalize existing names",()=>{
 assert.equal(categorySchema.parse("  Shopping   mall "),"Shopping mall");
 assert.equal(categorySchema.parse(" school "),"School");
 for(const v of ["", "a", "x".repeat(61), "All places"]) assert.equal(categorySchema.safeParse(v).success,false);
 const options=categoryOptions(["Library","library","School"]);
 assert.equal(options.filter(v=>v.toLowerCase()==="library").length,1);
 assert.equal(options.filter(v=>v==="School").length,1);
 assert.equal(submissionSchema.safeParse({...input,venue:{...venue,type:"Library"}}).success,true);
});

test("only original authors or admins edit reviews, with moderation, photo ownership, audit and stale-write checks",async()=>{
 const rid="c1111111-1111-4111-8111-111111111111",stranger="c2222222-2222-4222-8222-222222222222";
 await db.query("insert into auth.users(id) values($1)",[stranger]);
 await insert(rid);
 await moderate(rid,actor,"approved",(await current(rid)).updated_at);
 const content={name:"Updated reviewer",rating:3,body:"Updated review after another visit.",visited:"2026-01-02",passcode:"0099#"};
 const edit=async(who,expected,keep=[photo],added=[])=>asRole("service_role","select edit_review($1,$2,$3,$4,$5,$6) as status",[rid,who,expected,JSON.stringify(content),keep,added]);
 let before=await current(rid);
 await assert.rejects(edit(stranger,before.updated_at),/Not allowed/);
 await assert.rejects(edit(null,before.updated_at),/Not allowed/);
 await assert.rejects(edit(reviewer,before.updated_at,["77777777-7777-4777-8777-777777777777.jpg"]),/Invalid photos/);
 for(const role of ["anon","authenticated"]) {
  await assert.rejects(asRole(role,"select edit_review($1,$2,$3,$4,$5,$6)",[rid,reviewer,before.updated_at,JSON.stringify(content),[],[]]),/permission denied/);
  await assert.rejects(asRole(role,"select * from review_revisions"),/permission denied/);
 }
 assert.equal((await edit(reviewer,before.updated_at,[])).rows[0].status,"pending");
 let updated=await current(rid);
 assert.equal(updated.body,content.body);assert.equal(updated.rating,3);assert.equal(updated.passcode,"0099#");assert.deepEqual(updated.photo_keys,[]);
 assert.equal((await db.query("select id from community_reviews where id=$1 and status='approved'",[rid])).rows.length,0);
 const history=(await db.query("select previous_content from review_revisions where review_id=$1",[rid])).rows;
 assert.equal(history.length,1);assert.equal(history[0].previous_content.body,before.body);assert.deepEqual(history[0].previous_content.photo_keys,[photo]);
 await assert.rejects(edit(reviewer,before.updated_at,[]),/changed/);
 await moderate(rid,actor,"approved",updated.updated_at,[]);
 assert.equal((await edit(actor,(await current(rid)).updated_at,[],[photo])).rows[0].status,"approved");
 await db.query("update community_reviews set user_id=null where id=$1",[rid]);
 await assert.rejects(edit(reviewer,(await current(rid)).updated_at),/Not allowed/);
 assert.equal((await edit(actor,(await current(rid)).updated_at)).rows[0].status,"approved");
});
test("review edits validate dates, text, ratings and photo references",()=>{
 const edit={id,updatedAt:new Date().toISOString(),name:"Reviewer",rating:4,body:"Clean and well stocked.",visited:"2026-01-01",passcode:"",keepPhotos:[]};
 assert.equal(editReviewSchema.safeParse(edit).success,true);
 for(const change of [{rating:6},{body:"short"},{visited:"2999-01-01"},{updatedAt:"bad"},{keepPhotos:["another-review-photo"]}]) assert.equal(editReviewSchema.safeParse({...edit,...change}).success,false);
});

test("five-photo batches save together, and a sixth photo is rejected",async()=>{
 const rid="d1111111-1111-4111-8111-111111111111";
 const photos=Array.from({length:6},(_,i)=>`e${i}111111-1111-4111-8111-111111111111.jpg`);
 await insert(rid);
 await db.query("update community_reviews set photo_keys=$1 where id=$2",[photos.slice(0,5),rid]);
 await assert.rejects(db.query("update community_reviews set photo_keys=$1 where id=$2",[photos,rid]),/check constraint/);
 const content={name:"Reviewer",rating:4,body:"A review with five bathroom photographs.",visited:"2026-01-01",passcode:""};
 await asRole("service_role","select edit_review($1,$2,$3,$4,$5,$6)",[rid,reviewer,(await current(rid)).updated_at,JSON.stringify(content),[],photos.slice(0,5)]);
 assert.equal((await current(rid)).photo_keys.length,5);
 await assert.rejects(asRole("service_role","select edit_review($1,$2,$3,$4,$5,$6)",[rid,reviewer,(await current(rid)).updated_at,JSON.stringify(content),photos.slice(0,5),photos.slice(5)]),/Invalid photos/);
 await moderate(rid,actor,"approved",(await current(rid)).updated_at,photos.slice(0,5));
 assert.equal((await current(rid)).status,"approved");
});

test("Chinatown corridor is selectable and suggested without relabeling the Strip",()=>{
 const area="Chinatown / Spring Mountain Corridor";
 assert.equal(submissionSchema.safeParse({...input,venue:{...venue,area}}).success,true);
 assert.equal(areaFor(36.127,-115.207),area);
 assert.equal(areaFor(36.127,-115.24),area);
 assert.equal(areaFor(36.127,-115.17),"The Strip");
 assert.notEqual(areaFor(36.15,-115.207),area);
});

test("entire entry edits publish atomically for admins and hold author property changes for approval",async()=>{
 const rid="f1111111-1111-4111-8111-111111111111";
 await insert(rid);
 await moderate(rid,actor,"approved",(await current(rid)).updated_at);
 const content={name:"Reviewer",rating:4,body:"Clean and well stocked bathroom.",visited:"2026-01-01",passcode:"",venue:{...venue,name:"Corrected property",address:"456 Updated Street, Las Vegas, NV",yelpUrl:"https://www.yelp.com/biz/correct-property"},bathroom:{location:"West mezzanine",gender:"Unisex"}};
 const edit=async(who,value=content)=>asRole("service_role","select edit_review($1,$2,$3,$4,$5,$6)",[rid,who,(await current(rid)).updated_at,JSON.stringify(value),[],[]]);
 await edit(actor);
 let review=await current(rid);
 const property=async()=>(await db.query("select * from venues where id=$1",[review.venue_id])).rows[0];
 assert.equal(review.status,"approved");assert.equal((await property()).name,"Corrected property");assert.equal((await property()).yelp_url,content.venue.yelpUrl);
 assert.equal((await db.query("select location from bathrooms where id=$1",[review.bathroom_id])).rows[0].location,"West mezzanine");
 await assert.rejects(edit(actor,{...content,venue:{...content.venue,name:"Must roll back",yelpUrl:"https://evil.test"}}),/check constraint/);
 assert.equal((await property()).name,"Corrected property");
 const proposal={...content,venue:{...content.venue,name:"Author correction"},bathroom:{location:"Lobby west",gender:"Women’s"}};
 await edit(reviewer,proposal);
 review=await current(rid);
 assert.equal(review.status,"pending");assert.equal(review.proposed_venue.name,"Author correction");assert.equal((await property()).name,"Corrected property");
 await asRole("service_role","select moderate_review($1,$2,$3,$4,$5,$6,$7,$8,$9)",[rid,actor,review.updated_at,"approved","",[],JSON.stringify(review.proposed_venue),"",JSON.stringify(review.proposed_bathroom)]);
 assert.equal((await property()).name,"Author correction");
});

test('route stops outside Las Vegas validate and persist without Vegas neighborhood labels',async()=>{
 const stop={...venue,address:'123 Main Street, Barstow, CA 92311',area:'Outside Las Vegas',type:'Bathroom on the route to Las Vegas',latitude:34.8958,longitude:-117.0173,locationSource:'address'};
 assert.equal(submissionSchema.safeParse({...input,venue:stop}).success,true);
 assert.equal(areaFor(stop.latitude,stop.longitude),'Outside Las Vegas');
 assert.equal(areaFor(35.1894,-114.053),'Outside Las Vegas');
 const result=await db.query("insert into venues(name,address,area,type,access,location_source,latitude,longitude) values($1,$2,$3,$4,$5,$6,$7,$8) returning latitude,longitude",[stop.name,stop.address,stop.area,stop.type,stop.access,stop.locationSource,stop.latitude,stop.longitude]);
 assert.equal(result.rows[0].latitude,stop.latitude);
 await assert.rejects(db.query("update venues set latitude=91 where address=$1",[stop.address]));
});

test("moderating a guest room preserves the member room at the same address", async () => {
  const { roomSummary } = await import("../lib/room-details.ts");
  const guest = crypto.randomUUID(), member = crypto.randomUUID();
  const [removed, kept, upstairs] = Array.from({ length: 3 }, () => crypto.randomUUID() + ".jpg");
  const property = { ...venue, name: "Test plaza", address: "728 Example Ave, Las Vegas, NV" };
  const visible = async () => (await db.query(
    "select * from community_reviews where id in ($1,$2) and status='approved' order by user_id nulls first",
    [guest, member],
  )).rows;
  const decide = async (rid, status, keys, location) => asRole(
    "service_role", "select moderate_review($1,$2,$3,$4,'Checked',$5,$6,null,$7)",
    [rid, actor, (await current(rid)).updated_at, status, keys, JSON.stringify(property),
      JSON.stringify({ location, gender: "Unisex" })],
  );
  for (const rid of [guest, member]) {
    const lobby = rid === guest;
    const facts = {
      Days: "Every day", "Time zone": "America/Los_Angeles",
      "Opens (HH:mm)": lobby ? "06:00" : "10:00", "Closes (HH:mm)": "19:00",
      Entry: lobby ? "Public" : "Customers only",
    };
    const groups = lobby ? { [removed]: "Entrance", [kept]: "Sinks" } : { [upstairs]: "Stalls" };
    await insert(rid);
    await db.query(
      "update community_reviews set user_id=$1, proposed_venue=$2, photo_keys=$3, room_details=$4 where id=$5",
      [lobby ? null : reviewer, JSON.stringify(property), Object.keys(groups), JSON.stringify({ facts, groups }), rid],
    );
  }
  assert.equal((await visible()).length, 0);
  await decide(guest, "approved", [removed, kept], "Lobby");
  assert.deepEqual((await visible()).map(r => r.id), [guest]);
  await decide(member, "approved", [upstairs], "Second floor");
  const [a, b] = await visible();
  assert.ok(a.venue_id && a.bathroom_id && b.bathroom_id);
  assert.equal(a.venue_id, b.venue_id);
  assert.notEqual(a.bathroom_id, b.bathroom_id);
  assert.equal(roomSummary([a]).facts["Opens (HH:mm)"], "06:00");
  assert.equal(roomSummary([b]).facts["Opens (HH:mm)"], "10:00");
  await decide(guest, "approved", [kept], "Ground floor");
  const [edited, other] = await visible();
  assert.equal(edited.bathroom_id, a.bathroom_id);
  for (const [room, location] of [[edited, "Ground floor"], [other, "Second floor"]]) {
    const result = await db.query("select location from bathrooms where id=$1", [room.bathroom_id]);
    assert.equal(result.rows[0].location, location);
  }
  assert.equal(roomSummary([edited]).facts.Entry, "Public");
  assert.deepEqual(roomSummary([edited]).gallery, [{ label: "Sinks", photos: ["/api/photos/" + kept] }]);
  assert.deepEqual(other, b);
  await decide(guest, "rejected", [], "Ground floor");
  assert.deepEqual(await visible(), [b]);
  assert.equal(roomSummary([b]).facts.Entry, "Customers only");
  assert.deepEqual(b.photo_keys, [upstairs]);
});
