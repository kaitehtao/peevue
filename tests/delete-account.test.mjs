import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { build } from "esbuild";
import { deleteOwnAccount, freshLogin } from "../lib/delete-account.ts";

const id = crypto.randomUUID(),
  other = crypto.randomUUID(),
  review = crypto.randomUUID();
const jwt = (sub, age = 0, method = "password") =>
  "header." +
  Buffer.from(
    JSON.stringify({
      sub,
      amr: [{ method, timestamp: Math.floor(Date.now() / 1000) - age }],
    }),
  ).toString("base64url") +
  ".signature";

test("deletion needs a recent interactive login for the same identity", () => {
  assert.ok(freshLogin(jwt(id), id));
  assert.ok(freshLogin(jwt(id, 300, "oauth"), id));
  for (const token of [
    jwt(other),
    jwt(id, 901),
    jwt(id, 1, "refresh_token"),
    "malformed",
  ])
    assert.equal(freshLogin(token, id), false);
});

test("deletion endpoint rejects wrong origins, missing auth, stale sessions and wrong confirmations", async () => {
  const { outputFiles } = await build({
    entryPoints: ["app/api/me/delete/route.ts"],
    platform: "node",
    format: "esm",
    bundle: true,
    write: false,
    plugins: [
      {
        name: "local",
        setup(b) {
          b.onResolve({ filter: /^cloudflare:workers$/ }, () => ({
            path: "env",
            namespace: "stub",
          }));
          b.onResolve({ filter: /^@supabase\/supabase-js$/ }, () => ({
            path: "auth",
            namespace: "stub",
          }));
          b.onLoad({ filter: /.*/, namespace: "stub" }, ({ path }) => ({
            contents:
              path === "env"
                ? 'export const env={SUPABASE_URL:"stub",SUPABASE_SECRET_KEY:"stub",SUPABASE_PUBLISHABLE_KEY:"stub"}'
                : 'export const createClient=()=>({auth:{getUser:()=>({data:{user:{id:"' +
                  id +
                  '"}}})}})',
          }));
        },
      },
    ],
  });
  const { POST } = await import(
    "data:text/javascript;base64," +
      Buffer.from(outputFiles[0].contents).toString("base64")
  );
  const call = async ({
    origin = "https://local.invalid",
    token = jwt(id),
    account = id,
    confirmation = "DELETE",
  }) =>
    (
      await POST(
        new Request("https://local.invalid/api/me/delete", {
          method: "POST",
          headers: {
            origin,
            ...(token ? { authorization: "Bearer " + token } : {}),
          },
          body: JSON.stringify({ account, confirmation }),
        }),
      )
    ).status;
  assert.equal(await call({ origin: "https://elsewhere.invalid" }), 403);
  assert.equal(await call({ token: null }), 401);
  assert.equal(await call({ token: jwt(id, 999) }), 401);
  assert.equal(await call({ account: other }), 400);
  assert.equal(await call({ confirmation: "" }), 400);
});

// Run the production deletion sequence against a disposable database with the
// real foreign keys. Only the Supabase transport, Auth and storage are local.
test("failed cleanup retries safely and preserves another account and guest reviews", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(
    "create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);grant usage on schema public to service_role,anon,authenticated;",
  );
  for (const file of readdirSync("supabase/migrations").sort())
    if (file.endsWith(".sql"))
      await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
  const keys = Array.from({ length: 4 }, () => crypto.randomUUID() + ".jpg"),
    objects = new Set(keys);
  await db.query("insert into auth.users values ($1),($2)", [id, other]);
  await db.query(
    "insert into member_profiles(user_id,display_name,avatar_key) values($1,'Self',$3),($2,'Peer',null)",
    [id, other, keys[0]],
  );
  await db.query(
    "insert into member_messages(sender,recipient,body) values($1,$2,'Hello there')",
    [id, other],
  );
  await db.query(
    "insert into member_reports(reporter,message_id,reason) select $1,id,'a report' from member_messages",
    [other],
  );
  await db.query(
    "insert into member_follows(follower,followed) values($1,$2)",
    [id, other],
  );
  for (const owner of [id, other, null])
    await db.query(
      "insert into community_reviews(id,receipt_hash,user_id,proposed_venue,display_name,rating,body,visited,photo_keys) values($1,'abc',$2,'{}','Tester',4,'sample review',current_date,$3)",
      [
        owner === id ? review : crypto.randomUUID(),
        owner,
        owner === id ? [keys[1]] : owner ? [keys[3]] : [],
      ],
    );
  await db.query(
    "insert into review_revisions(review_id,previous_content) values($1,$2)",
    [review, JSON.stringify({ photo_keys: [keys[2]] })],
  );
  await db.query(
    "insert into moderation_events(review_id,decision,note) values($1,'approved','')",
    [review],
  );
  let fail = true;
  const service = {
    auth: {
      admin: {
        updateUserById(x, patch) {
          assert.equal(x, id);
          assert.equal(patch.app_metadata.peevue_deleting, true);
          return {};
        },
        async deleteUser(x) {
          assert.equal(x, id);
          await db.query("delete from auth.users where id=$1", [x]);
          return {};
        },
      },
    },
    storage: {
      from: (bucket) => ({
        remove(list) {
          if (fail && bucket === "profile-photos")
            return { error: new Error("offline") };
          for (const key of list) objects.delete(key);
          return {};
        },
      }),
    },
    from(table) {
      const filters = [],
        args = [];
      let op = "select * from ",
        limit = "",
        single = false;
      const arg = (v) => {
        args.push(v);
        return "$" + args.length;
      };
      return {
        select() {
          return this;
        },
        delete() {
          op = "delete from ";
          return this;
        },
        eq(k, v) {
          filters.push(k + "=" + arg(v));
          return this;
        },
        in(k, vs) {
          filters.push(k + " in (" + vs.map(arg).join(",") + ")");
          return this;
        },
        or(s) {
          if (table === "community_reviews") {
            assert.ok(s.includes(review));
            filters.push("id=" + arg(review));
          } else if (table === "member_messages") {
            assert.equal(s, "sender.eq." + id + ",recipient.eq." + id);
            filters.push(
              "(sender=" + arg(id) + " or recipient=" + arg(id) + ")",
            );
          } else {
            assert.equal(table, "request_quotas");
            filters.push("false");
          }
          return this;
        },
        limit(n) {
          limit = " limit " + n;
          return this;
        },
        maybeSingle() {
          single = true;
          return this;
        },
        then(ok, err) {
          return db
            .query(op + table + " where " + filters.join(" and ") + limit, args)
            .then((r) => ok({ data: single ? r.rows[0] : r.rows }), err);
        },
      };
    },
  };
  await assert.rejects(deleteOwnAccount(service, id), /offline/);
  assert.equal((await db.query("select * from auth.users")).rows.length, 2);
  fail = false;
  await deleteOwnAccount(service, id);
  assert.deepEqual([...objects], [keys[3]]);
  for (const table of [
    "auth.users",
    "member_profiles",
    "community_reviews",
    "member_messages",
    "member_reports",
    "member_follows",
    "review_revisions",
    "moderation_events",
  ])
    assert.equal(
      (await db.query("select * from " + table)).rows.length,
      table === "community_reviews"
        ? 2
        : ["auth.users", "member_profiles"].includes(table)
          ? 1
          : 0,
      table,
    );
  assert.deepEqual((await db.query("select id from auth.users")).rows, [
    { id: other },
  ]);
});
