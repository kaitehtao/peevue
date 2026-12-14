import { test } from "node:test";
import { strict as assert } from "node:assert";
import { build } from "esbuild";

// Exercise the real route with a disposable in-memory Auth adapter.
test("standing changes need an admin, protect peers and self, and reject stale decisions", async () => {
  const {outputFiles}=await build({
    stdin:{contents:`
      export * from "./app/api/admin/contributors/route.ts";
      export {setup} from "@/lib/supabase-server";`,resolveDir:process.cwd()},
    bundle:true,platform:"node",format:"esm",write:false,
    plugins:[{name:"local-auth",setup(b){
      b.onResolve({filter:new RegExp("^@/lib/supabase-server$")},({path})=>({path,namespace:"auth"}));
      b.onLoad({filter:/.*/,namespace:"auth"},()=>({contents:`
        let db, actor;
        export const setup=(d,id)=>{db=d;actor=id};
        export class ApiError extends Error {constructor(status,msg){super(msg);this.status=status}}
        export function admin(){if(!actor)throw new ApiError(403,"denied");return {id:actor}}
        export function sameOrigin(r){if(r.headers.get("origin")!==new URL(r.url).origin)throw new ApiError(403,"denied")}
        export const boundedBody=r=>r,service=()=>db,json=d=>Response.json(d);
        export const failure=e=>Response.json({error:e.message},{status:e.status||500});
      `}));
    }}]
  });
  const api=await import("data:text/javascript;base64,"+Buffer.from(outputFiles[0].contents).toString("base64"));
  const actor=crypto.randomUUID(),member=crypto.randomUUID();
  const metadata={};
  let protectedMember=false, writes=0;
  const db={
    auth:{admin:{
      getUserById:async()=>({data:{user:{app_metadata:metadata}}}),
      updateUserById:async(id,change)=>{
        assert.equal(id,member);writes++;
        Object.assign(metadata,change.app_metadata);return {};
      }
    }},
    from(table){
      assert.equal(table,"administrators");
      return {select(){return this},eq(){return this},maybeSingle(){return {data:protectedMember?{}:null}}};
    }
  };
  const send=async(change={},origin="https://offline.invalid")=>(await api.POST(
    new Request("https://offline.invalid/api/admin/contributors",{method:"POST",headers:{origin},
      body:JSON.stringify({member,expected:"standard",next:"paused",...change})}))).status;
  api.setup(db,null);
  assert.equal(await send(),403);
  api.setup(db,actor);
  assert.equal(await send({},"https://other.invalid"),403);
  assert.equal(await send({member:actor}),403);
  protectedMember=true;
  assert.equal(await send(),403);
  protectedMember=false;
  assert.equal(await send({next:"admin"}),400);
  assert.equal(writes,0);
  assert.equal(await send(),200);
  assert.equal(await send(),409);
  assert.equal(await send({expected:"paused",next:"standard"}),200);
  assert.equal(writes,2);
  assert.equal(metadata.peevue_standing,"standard");
});
