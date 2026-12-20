"use client";
import {FacilityQueue} from "@/components/community/places";
import { LocationTools } from "@/components/community/location-tools";
import { batchEligible } from "@/lib/moderation";
import { PhotoCheck } from "@/components/social/photo-check";
import { ContributorControls } from "@/components/social/contributor-controls";
import { AdminReports } from "@/components/social/admin-reports";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ReviewEditor, entryDetails } from "@/components/community/review-editor";
import { Header, Footer } from "@/components/community/header";
import { VenueFields } from "@/components/community/venue-fields";
import { memberFetch } from "@/lib/supabase-browser";
import { YelpField } from "@/components/community/yelp-field";
import { BathroomFields } from "@/components/community/bathroom-fields";
import type { BathroomInput, VenueInput } from "@/lib/community";
type Entry = {
  matches?: (VenueInput & {id:string;location_source:VenueInput["locationSource"];yelp_url:string|null})[];
  user_id: string|null;
  id: string;
  bathrooms: BathroomInput | null;
  proposed_bathroom: BathroomInput | null;
  proposed_yelp_url: string | null;
  updated_at: string;
  display_name: string;
  rating: number;
  body: string;
  passcode: string;
  visited: string;
  created_at: string;
  status: string;
  moderation_note: string;
  photo_keys: string[];
  photos: string[];
  proposed_venue: VenueInput;
  venues:
    | (VenueInput & { location_source: VenueInput["locationSource"]; yelp_url:string })
    | null;
};
function QueueCard({ entry, onDone, selected, toggle }: { entry: Entry; onDone: () => void; selected:boolean; toggle:()=>void }) {
  const details = entryDetails(entry);
  const initial = details.venue;
  const [bathroom,setBathroom] = useState<BathroomInput>(details.bathroom);
  const [venue, setVenue] = useState<VenueInput>(initial),
    [photos, setPhotos] = useState<string[]>(entry.status==="pending" ? [] : entry.photo_keys),
    [note, setNote] = useState(entry.moderation_note),
    [passcode, setPasscode] = useState(entry.passcode || ""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function decide(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const status = (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
      "value",
    );
    if (!status) return;
    if (status==="approved" && photos.length<entry.photo_keys.length &&
        !window.confirm("Publish with "+photos.length+" of "+entry.photo_keys.length+" photos? Unchecked photos will be excluded.")) return;
    setBusy(true);
    setError("");
    try {
      const r = await memberFetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: entry.id,
          updatedAt: entry.updated_at,
          status,
          note,
          passcode,
          photos:status==="rejected"?entry.photo_keys:photos,
          venue,
          bathroom,
        }),
      });
      const d = (await r.json()) as { error?: string; reviews: Entry[]; total:number };
      if (!r.ok) throw new Error(d.error);
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="moderation-card">
      <div className="section-heading">
        <h2>{initial.name}</h2>
        <span className={"status " + entry.status}>{entry.status}</span>
      </div>
      <p>
        <strong>{entry.display_name}</strong> · {entry.rating}/5 cleanliness ·
        Visited {entry.visited}
      </p>
      <p className="review-text">{entry.body}</p>
      <p>{initial.address} · {details.bathroom.location} · {entry.photos.length} photos</p>
      {batchEligible(entry) && <label><input type="checkbox" checked={selected} onChange={toggle}/> I checked this text and location for batch approval</label>}
      {entry.user_id && <ContributorControls member={entry.user_id}/>}
      <ReviewEditor review={entry} admin onSaved={onDone}/>
      <details><summary>Approval and publication controls</summary><form className="review-form" onSubmit={decide}>
        {!!entry.matches?.length && <section>
          <h3>Possible existing businesses</h3>
          <p>Check the suite and name. Choose a match to use its saved details, or leave this as a separate property.</p>
          {entry.matches.map(p=><button type="button" className="secondary" key={p.id} onClick={()=>setVenue({...p,locationSource:p.location_source,yelpUrl:p.yelp_url||""})}>{p.name} · {p.address}</button>)}
          <p>Approving under {venue.name} · {venue.address}</p>
          <button className="secondary" type="button" onClick={()=>setVenue(initial)}>Restore submitted details</button>
        </section>}
        <YelpField value={venue.yelpUrl} onChange={yelpUrl=>setVenue({...venue,yelpUrl})}/>
        <BathroomFields value={bathroom} onChange={setBathroom}/>
        <label>Bathroom passcode <small>(optional)</small><input type="text" maxLength={40} autoComplete="off" value={passcode} onChange={e=>setPasscode(e.target.value)}/><small className="photo-rule">Published with this review. Clear the field to withhold the code.</small></label>
        <details>
          <summary>Verify or correct property details</summary>
          <VenueFields value={venue} onChange={setVenue} />
          <p className="photo-rule">
            Property changes apply to the whole facility. Bathroom changes apply only to this bathroom.
          </p>
        </details>
        {entry.photos.length > 0 && (
          <fieldset>
            <legend>Photos to keep with this review</legend>
            <p className="photo-rule">
              Open each photo and check for people or private information before
              approving. Check only the photos to publish. Local face detection is optional and can miss people.
            </p>
            <div className="moderation-photos">
              {entry.photos.map((src, i) => (
                <div key={entry.photo_keys[i]}>
                  <a href={src} target="_blank" rel="noreferrer">
                    <img
                      src={src}
                      alt={"Submitted bathroom photo " + (i + 1)}
                    />
                  </a>
                  <PhotoCheck src={src}/>
                  <label className="consent">
                    <input
                      type="checkbox"
                      checked={photos.includes(entry.photo_keys[i])}
                      onChange={(e) =>
                        setPhotos((old) =>
                          e.target.checked
                            ? [...old, entry.photo_keys[i]]
                            : old.filter((k) => k !== entry.photo_keys[i]),
                        )
                      }
                    />
                    Keep photo {i + 1}
                  </label>
                </div>
              ))}
            </div>
          </fieldset>
        )}
        <label>
          Note to contributor
          <textarea
            maxLength={500}
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional explanation or correction"
          />
        </label>
        <label className="consent">
          <input type="checkbox" required />I reviewed the text, photos, and
          bathroom address.
        </label>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <div className="account-actions">
          <button className="primary" value="approved" disabled={busy}>
            {busy ? "Saving…" : "Approve and publish"}
          </button>
          <button className="secondary" value="rejected" disabled={busy}>
            {entry.status === "approved"
              ? "Remove from public site"
              : "Reject submission"}
          </button>
        </div>
      </form></details>
    </article>
  );
}
export default function Admin() {
  const [status, setStatus] = useState("pending"),
    [entries, setEntries] = useState<Entry[]>([]),
    [busy, setBusy] = useState(true),
    [error, setError] = useState(""),
    [allowed, setAllowed] = useState(false),
    [message, setMessage] = useState("");
  const [total,setTotal] = useState(0), [page,setPage] = useState(0);
  const [selected,setSelected] = useState<string[]>([]);
  const requestId = useRef(0);
  async function approveSelected() {
    const rows = entries.filter(row=>selected.includes(row.id) && batchEligible(row));
    if (!rows.length || !window.confirm("Publish "+rows.length+" checked text reviews across PEEVUE?")) return;
    setBusy(true);
    let published = 0;
    try {
      for (const row of rows) {
        const {venue,bathroom} = entryDetails(row);
        const r = await memberFetch("/api/admin?view=mobile",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({id:row.id,updatedAt:row.updated_at,status:"approved",checked:true,
            note:"",keepPasscode:false,photos:[],name:venue.name,address:venue.address,location:bathroom.location})
        });
        if(!r.ok) throw new Error("Review changed or unavailable");
        published++;
      }
      setMessage("Published "+published+" checked reviews.");
    } catch {
      setMessage("Confirmed "+published+" of "+rows.length+". Stopped. Check the refreshed queue before continuing.");
    } finally { await load(); }
  }
  async function load() {
    const id = ++requestId.current;
    setSelected([]);
    setBusy(true);
    setError("");
    try {
      const r = await memberFetch("/api/admin?status=" + status + "&page=" + page);
      const d = (await r.json()) as { error?: string; reviews: Entry[]; total:number };
      if (!r.ok) throw new Error(d.error);
      if (requestId.current !== id) return;
      setTotal(d.total);
      if (!d.reviews.length && page>0) { setPage(page-1); return; }
      setEntries(d.reviews);
      setAllowed(true);
    } catch (e) {
      if (requestId.current !== id) return;
      setAllowed(false);
      setEntries([]);
      setError((e as Error).message);
    } finally {
      if (requestId.current === id) setBusy(false);
    }
  }
  useEffect(() => {
    void load();
  }, [status,page]);
  return (
    <>
      <Header />
      <main className="portal">
        <span className="eyebrow">PEEVUE ADMIN</span>
        <h1>Keep the community clean.</h1>
        <p>
          Review submissions, verify locations, and publish helpful experiences.
        </p>
        {error && (
          <div className="form-error" role="alert">
            {error}{" "}
            <a className="inline-link" href="/account">
              Sign in
            </a>{" "}
            <button className="inline-link" onClick={() => void load()}>
              Retry
            </button>
          </div>
        )}
        {message && (
          <p className="success" role="status">
            {message}
          </p>
        )}
        {allowed && (
          <div className="chips">
            {["pending", "approved", "rejected"].map((s) => (
              <button
                disabled={busy}
                key={s}
                className={"chip " + (status === s ? "selected" : "")}
                onClick={() => {
                  setPage(0);
                  setStatus(s);
                  setMessage("");
                }}
              >
                {s[0].toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
        )}
        {allowed && !busy && <>
          <section className="account-box">
            <h2>{total} {status} · {status==="pending"?"Oldest first":"Newest first"}</h2>
            <p>On this page · {entries.length} reviews · {entries.reduce((n,r)=>n+r.photo_keys.length,0)} photos · {entries.filter(r=>!r.venues).length} new place proposals</p>
            <div className="chips">
              <button className="secondary" onClick={()=>void load()}>Refresh</button>
              {page>0 && <button className="secondary" onClick={()=>setPage(page-1)}>Previous page</button>}
              {(page+1)*40<total && <button className="secondary" onClick={()=>setPage(page+1)}>Next page</button>}
            </div>
            {status==="pending" && <p>Batch approval is for checked text reviews at existing bathrooms. Review photos, door codes and place changes individually.</p>}
          </section>
          <FacilityQueue/><LocationTools/>
          <details><summary>Community reports</summary><AdminReports/></details>
        </>}
        {busy ? (
          <p role="status">Loading moderation queue…</p>
        ) : (
          allowed &&
          (entries.length ? (
            entries.map((entry) => (
              <QueueCard
                key={entry.id + entry.updated_at}
                entry={entry}
                selected={selected.includes(entry.id)}
                toggle={()=>setSelected(old=>old.includes(entry.id)?old.filter(x=>x!==entry.id):[...old,entry.id])}
                onDone={() => {
                  setMessage(
                    "Changes saved. Approved reviews are reflected on the public site.",
                  );
                  void load();
                }}
              />
            ))
          ) : (
            <div className="empty">
              <h3>No {status} submissions.</h3>
              <p>New community contributions will appear here.</p>
            </div>
          ))
        )}
        {allowed && !busy && selected.length>0 && <button className="primary" onClick={()=>void approveSelected()}>Approve {selected.length} checked text reviews</button>}
      </main>
      <Footer />
    </>
  );
}
