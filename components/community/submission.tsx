"use client";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { suggestions } from "@/lib/location-groups";
import {draftStore,type LocalDraft} from "@/lib/browser-draft";
import { compress } from "@/lib/compress-photo";
import { Camera, Toilet, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { quickReview, ratingLabels, todayInVegas, type Venue } from "@/lib/community";
import { browserClient, sessionHeaders } from "@/lib/supabase-browser";
import { YelpField } from "./yelp-field";
import {roomForm,photoGroups} from "@/lib/room-details";
import { BathroomFields } from "./bathroom-fields";
import type { BathroomInput } from "@/lib/community";
import { blankVenue, VenueFields } from "./venue-fields";
export function Submission({
  venues,
  initialVenue,
  initialBathroom,
  enabled,
  onClose,
  onSuccess,
}: {
  venues: Venue[];
  initialVenue?: string;
  initialBathroom?: string;
  enabled: boolean;
  onClose: () => void;
  onSuccess: (id: string, guest:boolean) => void;
}) {
  const [yelpUrl,setYelpUrl] = useState("");
  const [bathroomId, setBathroomId] = useState(initialBathroom || "new");
  const [bathroom, setBathroom] = useState<BathroomInput>({location:"",gender:"Not specified"});
  const [venueId, setVenueId] = useState(initialVenue || "new"),
    [venue, setVenue] = useState({ ...blankVenue }),
    [rating, setRating] = useState(""),
    [files, setFiles] = useState<File[]>([]),
    [busy, setBusy] = useState(false),
    [photoBusy, setPhotoBusy] = useState(false),
    [error, setError] = useState(""),
    [identity, setIdentity] = useState("Guest"),
    [identityReady, setIdentityReady] = useState(false);
  const [id,setId] = useState<string>(() => crypto.randomUUID()),
    [receipt,setReceipt] = useState<string>(() => crypto.randomUUID());
  const [facilityNote,describe]=useState("");
  const [auto,save]=useState(false),[key,owner]=useState(""),[saved,offer]=useState<LocalDraft>(),[captions,caption]=useState<string[]>([]),[comment,write]=useState(""),[visited,date]=useState(todayInVegas());
  const [facts,setFacts]=useState<Record<string,string>>({}),[categories,group]=useState<string[]>([]);
  const draft=useMemo(()=>({venue,venueId,bathroom,bathroomId,rating,files,captions,facts,categories,facilityNote,body:comment,visited,id,receipt,saved:Date.now()}),[venue,venueId,bathroom,bathroomId,rating,files,captions,facts,categories,facilityNote,comment,visited,id,receipt]);
  function clear(){save(false);offer(undefined);void draftStore(key,null).catch(()=>setError("Could not remove the saved draft. Clear site data."))}
  useEffect(()=>{if(auto&&key&&!busy){const timer=setTimeout(()=>void draftStore(key,draft).catch(()=>setError("Draft could not be saved on this device.")),400);return()=>clearTimeout(timer)}},[draft,auto,key,busy]);
  function resume(d:LocalDraft){setId(d.id);setReceipt(d.receipt);setVenue(d.venue);setVenueId(d.venueId);setBathroom(d.bathroom);setBathroomId(d.bathroomId);setRating(d.rating);setFiles(d.files);caption(d.captions);setFacts(d.facts||{});group(d.categories||[]);describe(d.facilityNote||"");write(d.body);date(d.visited);offer(undefined);save(true)}

  const matches=useMemo(()=>suggestions(venue,venues).slice(0,4),[venue,venues]);
  const previews = useMemo(
    () => files.map((f) => URL.createObjectURL(f)),
    [files],
  );
  useEffect(() => () => previews.forEach(URL.revokeObjectURL), [previews]);
  useEffect(() => {
    if (!enabled) return;
    browserClient()
      .then((c) => c.auth.getSession())
      .then(({ data, error }) => {
        if (error) throw error;
        setIdentity(data.session?.user.email || "Guest");
        const account=data.session?.user.id||"guest";owner(account);void draftStore(account).then(offer).catch(()=>{});
        setIdentityReady(true);
      })
      .catch(() =>
        setError(
          "Unable to check your account. Close and reopen the form to try again.",
        ),
      );
  }, [enabled]);
  async function addPhotos(selected:File[]) {
    if(selected.length+files.length>5){setError("Choose up to five photos in total.");return;}
    setPhotoBusy(true);setError("");
    try {const ready=await Promise.all(selected.map(compress));setFiles(old=>[...old,...ready]);}
    catch(e){setError((e as Error).message);}finally{setPhotoBusy(false);}
  }
  const [step,setStep]=useState(1);
  function changeStep(next:number) {
    setStep(next);
    requestAnimationFrame(()=>document.querySelector<HTMLElement>(".review-dialog")?.scrollTo(0,0));
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if(step<3){if(!photoBusy)changeStep(step+1);return;}
    if (!rating) {
      setError("Choose a cleanliness rating.");
      return;
    }
    setBusy(true);
    setError("");
    const fields = new FormData(e.currentTarget);
    const combined=[quickReview(Number(rating),comment),facilityNote.trim()?"Facility · "+facilityNote.trim():"",...files.map((_,i)=>captions[i]?.trim()?"Photo "+(i+1)+" · "+captions[i].trim():"")].filter(Boolean).join("\n");
    if(combined.length>1500){setBusy(false);setError("Shorten your review and captions to 1,500 characters.");return}
    const body = new FormData();
    body.set(
      "submission",
      JSON.stringify({
        id,
        venueId: venueId === "new" ? null : venueId,
        venue: venueId === "new" ? venue : null,
        yelpUrl,
        bathroomId: bathroomId === "new" ? null : bathroomId,
        bathroom: bathroomId === "new" ? bathroom : null,
        name: fields.get("name"),
        rating: Number(rating),
        body: combined,
        passcode: fields.get("passcode") || "",
        visited: fields.get("visited"),
        roomDetails:{facts,categories:files.map((_,i)=>categories[i]||"Auto"),emptyPhotos:fields.get("consent")==="on"},
        consent: fields.get("consent") === "on",
        website: fields.get("website") || "",
      }),
    );
    body.set("receipt", receipt);
    files.forEach((f) => body.append("photos", f));
    try {
      const response = await fetch("/api/reviews", {
        method: "POST",
        headers: await sessionHeaders(),
        body,
      });
      const result = (await response.json()) as { error?: string; id: string };
      if (!response.ok) throw new Error(result.error);
      if(auto)clear();
      onSuccess(result.id,identity==="Guest");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy && !photoBusy) onClose();
      }}
    >
      <DialogContent
        className="review-dialog"
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogTitle className="dialog-title">
          Share a better bathroom break.
        </DialogTitle>
        <DialogDescription>
          {enabled
            ? "Your review and photos appear after an administrator approves them."
            : "Community submissions are being connected. Please check back soon."}
        </DialogDescription>
        {enabled && (
          <form className="review-form" onSubmit={submit} noValidate={step===1} onInvalid={e=>{ const group=(e.target as HTMLElement).closest(".pvStep"); if(group?.hasAttribute("hidden"))changeStep(2); }}>
            <div className="pvSteps">
              {step>1&&<button className="secondary" type="button" onClick={()=>changeStep(step-1)}>Back</button>}
              <strong>Step {step} of 3 · {["Photos","Place","Cleanliness"][step-1]}</strong>
            </div>
            <div className="pvStep" hidden={step!==1}>
            <div>
              <span className="field-label">
                Bathroom photos <small>Optional · up to 5</small>
              </span>
              <label className="upload">
                <Camera size={22} />
                <span>
                  {photoBusy ? "Preparing photos…" : "Choose photos"}
                  <small>JPEG, PNG, WebP · 10 MB each before resizing</small>
                </span>
                <input
                  aria-label="Upload bathroom photos"
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  disabled={busy || photoBusy || files.length>=5}
                  onChange={e=>{const selected=Array.from(e.target.files||[]);e.target.value="";void addPhotos(selected);}}
                />
              </label>
              <label className="upload"><Camera size={22}/><span>Take a photo<small>Use your camera, then add another shot</small></span><input aria-label="Take a bathroom photo" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" disabled={busy||photoBusy||files.length>=5} onChange={e=>{const selected=Array.from(e.target.files||[]);e.target.value="";void addPhotos(selected);}}/></label>
              <p role="status">{files.length} of 5 photos selected. Choose several photos together, or add camera shots before submitting.</p>
              <p className="photo-rule">
                Empty spaces only. No people, reflections of people, or personal
                information. Use photos you took.
              </p>
              {files.map((_,i)=><label key={i}>Photo {i+1} group<select value={categories[i]||"Auto"} onChange={e=>group(files.map((_,j)=>j===i?e.target.value:categories[j]||"Auto"))}>{["Auto",...photoGroups].map(g=><option key={g}>{g}</option>)}</select>Caption<input maxLength={140} value={captions[i]||""} onChange={e=>caption(files.map((_,j)=>i===j?e.target.value:captions[j]||""))}/></label>)}
              <div className="upload-previews">
                {previews.map((p, i) => (
                  <div key={p}>
                    <img src={p} alt={"Selected bathroom photo " + (i + 1)} />
                    <button
                      type="button"
                      aria-label={"Remove photo " + (i + 1)}
                      onClick={() =>
                        {group(files.map((_,j)=>categories[j]||"Auto").filter((_,j)=>i!==j));setFiles((old) => old.filter((_, j) => i !== j));caption(files.map((_,j)=>captions[j]||"").filter((_,j)=>i!==j))}
                      }
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
            {saved?<div><button type="button" className="secondary" onClick={()=>resume(saved)}>Resume saved draft</button><button type="button" className="secondary" onClick={clear}>Delete saved draft</button></div>:<label><input type="checkbox" checked={auto} onChange={e=>e.target.checked?save(true):clear()}/> Auto-save draft and photos on this device for up to 7 days. Guest drafts are shared on this browser. Passcodes are excluded.</label>}
            <p className="identity-note">
              Submitting as <strong>{identity}</strong>.{" "}
              {identity === "Guest" && (
                <>
                  No account required. <a href="/account">Sign in first</a> to
                  edit and track your submissions.
                </>
              )}
            </p>
            </div>
            <div className="pvStep" hidden={step!==2}>
            <label>
              Property or facility
              <select
                value={venueId}
                onChange={(e) => {setVenueId(e.target.value);setBathroomId("new");setYelpUrl("");}}
              >
                <option value="new">Add a new property</option>
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} · {v.address}
                  </option>
                ))}
              </select>
            </label>
            {venueId === "new" ? (
              <><VenueFields value={venue} onChange={setVenue} categories={venues.map(v=>v.type)} />
              {matches.length>0&&<section className="moderation-card"><h3>Is this your location?</h3>
              <p>Pick an existing facility to add your visit to its reviews. Check the street and suite.</p>
              {matches.map(({p})=><button type="button" className="secondary" key={p.id} onClick={()=>{setVenueId(p.id);setBathroomId("new");setYelpUrl("")}}>{p.name} · {p.address}</button>)}
              </section>}</>
            ) : (
              <p>{venues.find((v) => v.id === venueId)?.address}</p>
            )}
            <YelpField value={yelpUrl} onChange={setYelpUrl}/>
            <label>Choose a bathroom<select value={bathroomId} onChange={e=>setBathroomId(e.target.value)}><option value="new">Add another bathroom at this property</option>{(venues.find(v=>v.id===venueId)?.bathrooms || []).map(b=><option key={b.id} value={b.id}>{b.location} · {b.gender}</option>)}</select></label>
            {bathroomId === "new" && <BathroomFields value={bathroom} onChange={setBathroom}/>}
            <p>Optional details for this restroom only. Leave unknowns blank. Never include door codes.</p>
            {roomForm.map(section=><details key={section.title} className="roomInfo">
              <summary>{section.title}</summary>
              {section.title==="Restroom hours"&&<p>Use local times. Choose midnight for both for 24 hours. Enter custom days as digits, e.g. 135 for Mon, Wed and Fri.</p>}
              {section.fields.map(({key,options,limit})=>{
                if(key.startsWith("Custom")&&facts.Days!=="Custom")return null;
                const props={value:facts[key]||"",onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLSelectElement>)=>{
                  const next={...facts,[key]:e.target.value};
                  if(!next[key])delete next[key];
                  if(key==="Days")delete next["Custom days (1 Mon to 7 Sun)"];
                  setFacts(next);
                }};
                return <label key={key}>{key}{options.length?<select {...props}><option value="">Unknown</option>{options.map(o=><option key={o}>{o}</option>)}</select>:<input {...props} maxLength={limit} type={key.includes("HH:mm")?"time":key.includes("YYYY")?"date":"text"}/>}</label>
              })}
            </details>)}
            </div>
            <div className="pvStep" hidden={step!==3}>
            <fieldset>
              <legend>How clean was it?</legend>
              <RadioGroup
                className="rating-options"
                value={rating}
                onValueChange={setRating}
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <label
                    key={n}
                    className={
                      "rating-option " + (rating === String(n) ? "checked" : "")
                    }
                  >
                    <RadioGroupItem
                      value={String(n)}
                      aria-label={`${n}: ${ratingLabels[n]}`}
                    />
                    <span>{n}</span>
                    <Toilet size={16} />
                  </label>
                ))}
              </RadioGroup>
              <p className="rating-help">
                {rating
                  ? ratingLabels[Number(rating)]
                  : "1 · Needs attention — 5 · Spotless"}
              </p>
            </fieldset>
            <div className="form-two">
              <label>
                Public display name
                <input
                  required={step===3}
                  name="name"
                  minLength={2}
                  maxLength={50}
                  defaultValue={identity === "Guest" ? "Guest" : ""} key={identity} placeholder="e.g. Alex"
                  autoComplete="nickname"
                />
              </label>
              <label>
                Date visited
                <input
                  required={step===3}
                  name="visited"
                  type="date"
                  min="2000-01-01"
                  max={todayInVegas()}
                  value={visited} onChange={e=>date(e.target.value)}
                />
              </label>
            </div>
            <label>
              Bathroom passcode <small>(optional)</small>
              <input name="passcode" type="text" maxLength={40} autoComplete="off" placeholder="e.g. 0123#" aria-describedby="passcode-help"/>
              <small id="passcode-help" className="photo-rule">Share a bathroom door code if one is needed. It will appear with your review after approval.</small>
            </label>
            <label>Facility description and entrance directions (optional)<textarea maxLength={400} value={facilityNote} onChange={e=>describe(e.target.value)} placeholder="Public library · Enter from the plaza and turn left at the information desk."/></label>
            <label>
              Your review <small>Optional · leave blank to share your rating only</small>
              <textarea
                name="body" value={comment} onChange={e=>write(e.target.value)}
                maxLength={1500}
                rows={4}
                placeholder="Clean floors? Stocked soap? Tell others what to expect."
              />
            </label>
            <label className="honeypot" aria-hidden="true">
              Website
              <input name="website" tabIndex={-1} autoComplete="off" />
            </label>
            <label className="consent">
              <input name="consent" type="checkbox" required={step===3} />I confirm this is
              my own experience, all photos show empty restrooms with no people or reflections of people, the bathroom address is correct, and my review,
              photos, display name, and venue location may be published after
              moderation.
            </label>
            </div>
            {error && (
              <p role="alert" className="form-error">
                {error}
              </p>
            )}
            <button
              className="primary submit"
              disabled={busy || photoBusy || !identityReady}
            >
              {step===1?"Continue to place":step===2?"Confirm location":busy?"Submitting…":"Submit for review"}
            </button>
            <p className="form-footnote">
              Photo metadata is removed. Your account email stays private. Guest
              submissions cannot be tracked after you leave.
            </p>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
