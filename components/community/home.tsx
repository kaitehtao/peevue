"use client";
import { TripGuide } from "./trip-guide";
import {TodayProvider,TodayCheck,TodayBadge} from "./today-check";
import type {TodayReport} from "@/lib/today";
import { Finder } from "./finder";
import { FacilityTools,Community } from "./places";
import { RoomSummary } from "./room-summary";
import { PhotoGallery } from "@/components/community/photo-gallery";
import { useEffect, useState } from "react";
import {
  Search, Bookmark, Compass, Route, Plus, UserRound, SlidersHorizontal, Navigation, Star,
  ArrowUpRight,
  Toilet,
  PenLine,
  Accessibility,
  Check,
  X,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Footer } from "@/components/community/header";
import { ReviewMap } from "@/components/community/review-map";
import { Submission } from "@/components/community/submission";
import {
  categoryOptions,
  type Venue,
  type Review,
} from "@/lib/community";
function directions(v:Venue){
  return "https://www.google.com/maps/dir/?api=1&destination="+encodeURIComponent(v.latitude+","+v.longitude);
}
export default function Home() {
  const [saved,setSaved]=useState<string[]>([]);
  const [onlySaved,setOnlySaved]=useState(false);
  const [filters,setFilters]=useState(false);
  const [trips,setTrips]=useState(false);
  useEffect(()=>{
    setTrips(new URLSearchParams(location.search).has("trip")||location.hash==="#trip-guide");
    try {
      const ids:unknown=JSON.parse(localStorage.getItem("peevue.saved")||"[]");
      if(Array.isArray(ids))setSaved(ids.filter(id=>typeof id==="string"));
    } catch { /* Private browsing may disable device storage. */ }
  },[]);
  function bookmark(id:string){
    const next=saved.includes(id)?saved.filter(item=>item!==id):[...saved,id];
    setSaved(next);
    try {localStorage.setItem("peevue.saved",JSON.stringify(next))} catch { /* session only */ }
  }
  const [today,reports]=useState<Record<string,TodayReport>>({});
  const [order,setOrder]=useState("Newest");
  const [guestReceipt,setGuestReceipt] = useState(false);
  const [venues, setVenues] = useState<Venue[]>([]),
    [webMapToken,setWebMapToken]=useState<string>(),
    [reviews, setReviews] = useState<Review[]>([]),
    [enabled, setEnabled] = useState(false),
    [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState(""),
    [success, setSuccess] = useState("");
  const [query, setQuery] = useState(""),
    [area, setArea] = useState("All neighborhoods"),
    [type, setType] = useState("All places"),
    [sort, setSort] = useState("cleanest"),
    [accessible, setAccessible] = useState(false),
    [publicOnly, setPublicOnly] = useState(false),
    [detail, setDetail] = useState<Venue | null>(null),
    [selectedBathroom, setSelectedBathroom] = useState("all"),
    [submission, setSubmission] = useState<{ venueId?: string; bathroomId?: string } | null>(null);
  async function load(background = false) {
    if (!background) setLoading(true);
    try {
      const r = await fetch("/api/reviews");
      const d = (await r.json()) as {
        error?: string;
        venues: Venue[];
        today?:Record<string,TodayReport>;
        reviews: Review[];
        contributionsEnabled: boolean;
        webMapToken?:string;
      };
      if (!r.ok) throw new Error(d.error);
      const url=new URL(window.location.href);
      const requested=url.searchParams.get("review");
      if(!background && requested && d.venues.some(v=>v.id===requested)){
        setSubmission({venueId:requested});
        url.searchParams.delete("review");
        window.history.replaceState(window.history.state,"",url);
      }
      setVenues(d.venues);
      reports(d.today??{});
      const target=new URL(window.location.href).searchParams.get("place");
      if(!background && target)setDetail(d.venues.find(v=>v.id===target)??null);
      setWebMapToken(d.webMapToken);
      setReviews(d.reviews);
      setEnabled(d.contributionsEnabled);
      setLoadError("");
    } catch (e) {
      if (background) throw e;
      setLoadError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  const latestReview = new Map<string, number>();
  for (const review of reviews) {
    if (!review.venueId) continue;
    const timestamp = Date.parse(review.createdAt) || 0;
    latestReview.set(review.venueId, Math.max(latestReview.get(review.venueId) || 0, timestamp));
  }
  const filtered = venues
    .filter(
      (v) =>
        (v.name + " " + v.area + " " + v.address + " " + v.type+" "+(v.facility?.description||"")+" "+(v.facility?.city||""))
          .toLowerCase()
          .includes(query.toLowerCase()) &&
        (!onlySaved || saved.includes(v.id)) && (area === "All neighborhoods" || v.area === area) &&
        (type === "All places" || v.type.toLowerCase() === type.toLowerCase()) &&
        (!accessible || v.tags.includes("Accessible")) &&
        (!publicOnly || v.access === "Public access"),
    )
    .sort((a, b) =>
      sort === "recent"
        ? (latestReview.get(b.id) || 0) - (latestReview.get(a.id) || 0) || a.name.localeCompare(b.name)
        : sort === "name" ? a.name.localeCompare(b.name) : b.score - a.score,
    );
  function start(venueId?: string, bathroomId?: string) {
    setDetail(null);
    setSubmission({ venueId, bathroomId });
    setSuccess("");
  }
  return (
    <TodayProvider reports={today}>
      <header className="pvTop">
        <a className="brand" href="/"><img className="brand-mark" src="/peevue-seat-p.png" alt=""/>peevue.</a>
        <nav>
          <button aria-pressed={!onlySaved&&!trips} onClick={()=>{setOnlySaved(false);setTrips(false);setQuery("");}}><Compass/>Explore</button>
          <button aria-pressed={onlySaved} onClick={()=>{setOnlySaved(!onlySaved);setTrips(false)}}><Bookmark/>Saved</button>
          <button aria-expanded={trips} onClick={()=>{setTrips(!trips);setOnlySaved(false)}}><Route/>Trip guides</button>
        </nav>
        <button className="primary" onClick={()=>start()}><Plus/>Add review</button>
        <a href="/account" aria-label="Profile"><UserRound/></a>
      </header>
      <main className="pvExplore">
        <section className="pvResults">
        <form
          className="searchbar"
          onSubmit={(e) => {
            e.preventDefault();
            document
              .getElementById("explore")
              ?.scrollIntoView({ behavior: "smooth" });
          }}
        >
          <Search size={22} />
          <input
            aria-label="Search bathrooms"
            placeholder="Search places or neighborhoods"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              className="clear"
              aria-label="Clear search"
              onClick={() => setQuery("")}
            >
              <X size={16} />
            </button>
          )}
          <button type="button" aria-label="Filters" aria-expanded={filters} onClick={()=>setFilters(!filters)}><SlidersHorizontal/></button>
        </form>
        <Finder token={webMapToken} refresh={()=>load(true)} venues={venues} open={(v,id)=>{setSelectedBathroom(id||"all");setDetail(v)}}/>
        {trips && <div className="pvTrips">
        <TripGuide venues={venues} status={loading?"Loading reviews…":loadError} open={v=>{setSelectedBathroom("all");setDetail(v)}} review={()=>start()}/>
        </div>}
        {success && (
          <div role="status" className="success">
            <Check size={19} />
            {success}
            {guestReceipt ? <span>Guest reviews stay separate. <a className="inline-link" href="/account?mode=signup">Create an account for future reviews</a></span> : <a className="inline-link" href="/account">Track approval in my account</a>}
            <button aria-label="Dismiss message" onClick={() => setSuccess("")}>
              <X size={17} />
            </button>
          </div>
        )}
        <section id="explore">
          <div>
            <div className="section-heading">
              <div>
                <h1>{onlySaved?"Saved places":"Explore restrooms"}</h1>
              </div>
              <select
                className="sort-select"
                aria-label="Sort bathrooms"
                value={sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <option value="cleanest">Cleanest first</option>
                <option value="recent">Most recent reviews</option>
                <option value="name">Name A–Z</option>
              </select>
            </div>
            {filters && <div className="pvFilters"><div className="chips">
              {["All places", ...categoryOptions(venues.map(v=>v.type))].map((t) => (
                <button
                  key={t}
                  className={"chip " + (type === t ? "selected" : "")}
                  aria-pressed={type === t}
                  onClick={() => setType(t)}
                >
                  {t}
                </button>
              ))}
            </div>
            <div className="filter-row" aria-label="Map coverage">
              <button className="filter" onClick={() => {setQuery("");setArea("All neighborhoods");setType("All places");setAccessible(false);setPublicOnly(false);}}>Show all locations</button>
              <button className={"filter " + (area === "Outside Las Vegas" ? "on" : "")} aria-pressed={area === "Outside Las Vegas"} onClick={() => {setQuery("");setArea("Outside Las Vegas");setType("All places");setAccessible(false);setPublicOnly(false);}}>Outside Las Vegas</button>
            </div>
            <div className="filter-row">
              <button
                className={"filter " + (accessible ? "on" : "")}
                aria-pressed={accessible}
                onClick={() => setAccessible(!accessible)}
              >
                <Accessibility size={15} />
                Accessible
              </button>
              <button
                className={"filter " + (publicOnly ? "on" : "")}
                aria-pressed={publicOnly}
                onClick={() => setPublicOnly(!publicOnly)}
              >
                Public access
              </button>
              <span aria-live="polite">{filtered.length} places</span>
            </div>
            </div>}
            {loadError && (
              <div className="load-error" role="alert">
                {loadError}
                <button onClick={() => void load()}>Retry</button>
              </div>
            )}
            {loading ? (
              <p role="status">Loading community reviews…</p>
            ) : (
              !loadError && (
                <>
                  <div className="pvCards">
                    {filtered.map((v,index)=><article key={v.id}>
                      <button className="pvOpen" onClick={()=>{setDetail(v);setSelectedBathroom("all")}}>
                        {index===0 && v.photos[0] && <img src={v.photos[0]} alt={"Bathroom at "+v.name}/>}
                        <span className="pvName">{v.name}<b><Star size={16}/>{v.score.toFixed(1)}</b></span>
                        <span>{v.area} · {v.access}</span>
                        <span>{v.address}</span>
                        <TodayBadge id={v.id}/>
                      </button>
                      <div className="pvActions">
                        {v.latitude!==null && v.longitude!==null && <a href={directions(v)} target="_blank" rel="noopener noreferrer"><Navigation size={17}/>Get directions</a>}
                        <button aria-label={"Save "+v.name} aria-pressed={saved.includes(v.id)} onClick={()=>bookmark(v.id)}><Bookmark size={19} fill={saved.includes(v.id)?"currentColor":"none"}/></button>
                      </div>
                    </article>)}
                  </div>
                  {!filtered.length && (
                    <div className="empty">
                      <Toilet size={38} />
                      <h3>
                        {onlySaved?"No saved matches":venues.length
                          ? "No bathrooms match yet."
                          : "Be the first to put a bathroom on the map."}
                      </h3>
                      <p>
                        {onlySaved?"Return to Explore and tap a bookmark to save a place on this browser.":venues.length
                          ? "Try fewer filters or add a bathroom you visited."
                          : enabled
                            ? "Our Las Vegas community starts with your real experiences. Add a review and photos; we’ll check them before publishing."
                            : "We’re preparing the community launch. Real reviews and photos will appear here once submissions open."}
                      </p>
                      <button className="primary" onClick={() => start()}>
                        Add a bathroom review <ArrowUpRight size={16} />
                      </button>
                    </div>
                  )}
                </>
              )
            )}
          </div>
        </section>
        </section>
        <div className="pvMap">
                  <ReviewMap venues={filtered} onSelect={v=>{setDetail(v);setSelectedBathroom("all");}}/>
        </div>
      </main>
      <Community/>
      <Footer />
      <Dialog
        open={!!detail}
        onOpenChange={(o) => {
          if (!o) setDetail(null);
        }}
      >
        <DialogContent className="detail-dialog">
          {detail && (
            <>
              <DialogTitle className="dialog-title">{detail.name}</DialogTitle>
              <DialogDescription>
                {detail.type} · {detail.area}
              </DialogDescription>
              <PhotoGallery key={detail.id+selectedBathroom} photos={selectedBathroom==="all"?detail.photos:detail.bathrooms.find(b=>b.id===selectedBathroom)?.photos || []} label={"Bathroom at "+detail.name}/>
              <p>{detail.address}</p>
              <a className="inline-link" href={"/bathrooms/"+detail.id}>Open permanent bathroom review page</a>
              {detail.yelpUrl && <a className="text-button" href={detail.yelpUrl} target="_blank" rel="noopener noreferrer">View this property on Yelp <ArrowUpRight size={16}/></a>}
              {detail.latitude !== null && detail.longitude !== null && <a className="primary" href={directions(detail)} target="_blank" rel="noopener noreferrer">Get directions</a>}
              {detail.latitude !== null && (
                <a
                  className="text-button"
                  href={`https://www.openstreetmap.org/?mlat=${detail.latitude}&mlon=${detail.longitude}#map=18/${detail.latitude}/${detail.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <img
                    src="/peevue-toilet-pin.png"
                    alt=""
                    width={22}
                    height={26}
                  />
                  View bathroom location <ArrowUpRight size={16} />
                </a>
              )}
              <div className="detail-rating">
                <Toilet />
                <strong>{detail.score.toFixed(1)}</strong>
                <span>
                  out of 5 across this property’s bathrooms
                  <br />
                  <small>
                    {detail.count} community{" "}
                    {detail.count === 1 ? "review" : "reviews"}
                  </small>
                </span>
              </div>
              <div className="tags">
                {[...detail.tags, detail.access].map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </div>
              <TodayCheck key={"check"+detail.id} id={detail.id} name={detail.name}/>
              <FacilityTools key={detail.id} v={detail} reviews={reviews.filter(r=>r.venueId===detail.id)}/>
              <p className="access-note">
                Community-reported details can change. Confirm access with
                staff.
              </p>
              <button className="primary" onClick={() => start(detail.id)}>
                <PenLine size={17} />
                Add a bathroom or review
              </button>
              <h3 className="subheading">Bathrooms at this property</h3>
              <div className="chips"><button className={"chip " + (selectedBathroom==="all"?"selected":"")} onClick={()=>setSelectedBathroom("all")}>All bathrooms</button>{detail.bathrooms.map(b=><button className={"chip " + (selectedBathroom===b.id?"selected":"")} key={b.id} onClick={()=>setSelectedBathroom(b.id)}>{b.location} · {b.gender} · {b.score.toFixed(1)}/5 ({b.count})</button>)}</div>
              {detail.bathrooms.map(b=>(b.id===selectedBathroom || detail.bathrooms.length===1) && b.summary && <RoomSummary key={b.id} data={b.summary} hours={b.hoursLabel}/>)}
              {selectedBathroom!=="all" && <button className="primary" onClick={()=>start(detail.id,selectedBathroom)}>Review this bathroom</button>}
              <h3 className="subheading">{selectedBathroom==="all"?"All bathroom reviews":"Reviews for this bathroom"}</h3>
              <label>Sort reviews <select value={order} onChange={e=>setOrder(e.target.value)}>{["Newest","Highest","Lowest"].map(x=><option key={x}>{x}</option>)}</select></label>
              {reviews
                .filter((r) => r.venueId === detail.id && (selectedBathroom==="all" || r.bathroomId===selectedBathroom))
                .sort((a,b)=>order==="Newest"?b.visited.localeCompare(a.visited):order==="Highest"?b.rating-a.rating:a.rating-b.rating)
                .map((r) => (
                  <article className="review" key={r.id}>
                    <div>
                      <strong>{r.profileId?<a className="inline-link" href={"/members/"+r.profileId}>{r.name}</a>:r.name}</strong>
                      <span>
                        <Toilet size={13} />
                        {r.rating}/5
                      </span>
                    </div>
                    <p><strong>{detail.bathrooms.find(b=>b.id===r.bathroomId)?.location || "Location not specified"} · {detail.bathrooms.find(b=>b.id===r.bathroomId)?.gender || "Not specified"}</strong></p><small>Visited {r.visited}</small>
                    <p>{r.body}</p>{r.response&&<blockquote className="facilityTools"><strong>Facility manager</strong><p>{r.response}</p></blockquote>}
                    {r.passcode && <p>Bathroom passcode: <code className="bathroom-passcode">{r.passcode}</code><small className="passcode-note">Reported for this visit. Codes may change; ask staff if needed.</small></p>}
                    {r.observations?.map(line=><p key={line}>{line}</p>)}
                    <PhotoGallery photos={r.photos} label={"Bathroom photos by "+r.name}/>
                  </article>
                ))}
            </>
          )}
        </DialogContent>
      </Dialog>
      {submission && (
        <Submission
          venues={venues}
          initialVenue={submission.venueId}
          initialBathroom={submission.bathroomId}
          enabled={enabled}
          onClose={() => setSubmission(null)}
          onSuccess={(id,guest) => {
            setGuestReceipt(guest);
            setSubmission(null);
            setSuccess(
              "Thank you! Your review is awaiting approval. Reference: " +
                id.slice(0, 8),
            );
            void load();
          }}
        />
      )}
    </TodayProvider>
  );
}
