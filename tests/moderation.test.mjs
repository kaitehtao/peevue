import test from "node:test";
import assert from "node:assert/strict";
import { decision, prepareDecision, batchEligible } from "../lib/moderation.ts";
import { quickReview } from "../lib/community.ts";
const row = {
  id:"55555555-5555-4555-8555-555555555555", updated_at:"2026-01-01T10:00:00Z",status:"pending",
  venues:{name:"Example",address:"123 Main Street",latitude:40,longitude:-110,location_source:"gps",type:"Hotel"},
  bathrooms:{location:"Lobby",gender:"Family"},proposed_venue:null,proposed_bathroom:null,proposed_yelp_url:null,
  photo_keys:["one","two"],passcode:"1234"
};
const input = {id:row.id,updatedAt:row.updated_at,status:"approved",note:"",photos:["two"],
  checked:true,keepPasscode:false,name:"Example",address:"123 Main Street",location:"Lobby"};
test("guest summaries keep short comments and satisfy the review minimum",()=>{
  assert.equal(quickReview(4," "), "Cleanliness: 4/5");
  assert.equal(quickReview(3," Fair "), "Cleanliness: 3/5 · Fair");
  assert.equal(quickReview(5,"Very tidy and clean"),"Very tidy and clean");
});
test("moderation requires a checked decision and rejects unrecognized changes",()=>{
  for(const change of [{checked:false},{status:"pending"},{user_id:"fake"},{note:"x".repeat(501)}])
    assert.equal(decision.safeParse({...input,...change}).success,false);
  for(const change of [{photos:["other"]},{photos:["one","one"]},{updatedAt:"stale"},{id:"other"}])
    assert.equal(prepareDecision(row,{...input,...change}),null);
  assert.equal(prepareDecision({...row,status:"approved"},input),null);
});
test("approval includes only explicitly selected photos and codes, rejection preserves evidence",()=>{
  const approval=prepareDecision(row,decision.parse(input));
  assert.deepEqual(approval.photos,["two"]);
  assert.equal(approval.passcode,"");
  assert.equal(approval.venue.locationSource,"gps");
  assert.equal(prepareDecision(row,{...input,keepPasscode:true}).passcode,"1234");
  const rejection=prepareDecision(row,{...input,status:"rejected"});
  assert.deepEqual(rejection.photos,row.photo_keys);
  assert.equal(rejection.passcode,row.passcode);
});
test("a corrected address drops both old coordinates before geocoding",()=>{
  const {venue}=prepareDecision(row,{...input,address:"456 Other Street"});
  assert.equal(venue.latitude,null);
  assert.equal(venue.longitude,null);
  assert.equal(venue.type,"Hotel");
});
test("batch selection excludes photos, door codes, venue edits and new locations",()=>{
  const simple={...row,photo_keys:[],passcode:""};
  assert.ok(batchEligible(simple));
  for (const change of [{status:"approved"},{photo_keys:["one"]},{passcode:"1234"},{proposed_venue:{}},{proposed_yelp_url:"url"},{proposed_bathroom:{}},{venues:null},{bathrooms:null}])
    assert.equal(batchEligible({...simple,...change}),false);
});

import { contributorStatus, contributorChange } from "../lib/contributor.ts";
test("standing only uses server-controlled metadata and grants no admin role",()=>{
  assert.equal(contributorStatus({user_metadata:{peevue_standing:"trusted"}}),"standard");
  assert.equal(contributorStatus(null),"standard");
  assert.equal(contributorStatus({app_metadata:{peevue_standing:"paused"}}),"paused");
  assert.equal(contributorStatus({app_metadata:{peevue_standing:"trusted"}}),"trusted");
  assert.equal(contributorChange.safeParse({member:row.id,expected:"standard",next:"admin"}).success,false);
});

import { sendQueueAlert } from "../lib/review-alert.ts";
test("mail is opt-in, bounded, deduplicated and does not contain submission data",async()=>{
  const calls=[];
  const transport=async(url,opts)=>{calls.push({url,opts});return {ok:true}};
  assert.equal(await sendQueueAlert({},transport),"disabled");
  assert.equal(calls.length,0);
  const settings={PEEVUE_ALERT_FROM:"sender@example.test",PEEVUE_ALERT_TO:"queue@example.test",PEEVUE_ALERT_RESEND_KEY:"mock"};
  assert.equal(await sendQueueAlert(settings,transport,1),"accepted");
  await sendQueueAlert(settings,transport,3000);
  assert.equal(calls[0].opts.headers["Idempotency-Key"],calls[1].opts.headers["Idempotency-Key"]);
  assert.deepEqual(Object.keys(JSON.parse(calls[0].opts.body)[0]),["from","to","subject","text"]);
  assert.equal(await sendQueueAlert(settings,async()=>{throw Error("offline")}),"failed");
});

test("queue notices go to four separate envelopes without exposing the group",async()=>{
  const emails=["a","b","c","d"].map(n=>n+"@example.test");
  const config={PEEVUE_ALERT_FROM:"sender@example.test",PEEVUE_ALERT_RESEND_KEY:"mock",PEEVUE_ALERT_TO:emails.concat("A@example.test").join(", ")};
  let sent;
  const delivery=async(url,opts)=>{sent={url,items:JSON.parse(opts.body)};return {ok:true}};
  assert.equal(await sendQueueAlert(config,delivery),"accepted");
  assert.equal(sent.url,"https://api.resend.com/emails/batch");
  assert.deepEqual(sent.items.map(mail=>mail.to),emails.map(x=>[x]));
  for(const mail of sent.items) assert.equal(emails.filter(x=>JSON.stringify(mail).includes(x)).length,1);
  sent=null;
  for(const invalid of ["oops", "a@example.test\nb@example.test", emails.concat("f@example.test").join(",")]){
    assert.equal(await sendQueueAlert({...config,PEEVUE_ALERT_TO:invalid},delivery),"failed");
    assert.equal(sent,null);
  }
});
