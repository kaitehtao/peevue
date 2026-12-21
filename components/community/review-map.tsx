"use client";
import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import "leaflet/dist/leaflet.css";
import { finderStatus } from "@/lib/facility";
import { useToday } from "./today-check";
import { validCoordinates, type Venue } from "@/lib/community";

export function ReviewMap({venues,onSelect,finder=false}:{venues:Venue[];finder?:boolean;onSelect:(venue:Venue)=>void}) {
 const today = useToday();
 const [preview, show] = useState<string>();
 const selected = venues.find(v => v.id === preview);
 const container=useRef<HTMLDivElement>(null);
 const map=useRef<Leaflet.Map|null>(null);
 const library=useRef<typeof Leaflet|null>(null);
 const markers=useRef<Leaflet.LayerGroup|null>(null);
 const boundsKey=useRef("");
 const [ready,setReady]=useState(false),[error,setError]=useState("");
 const located=venues.filter(v=>v.latitude!==null && v.longitude!==null && validCoordinates(v.latitude,v.longitude));
 useEffect(()=>{
  let disposed=false;let observer:ResizeObserver|undefined;
  void import("leaflet").then(module=>{
   const L=module.default ?? module;
   if(disposed || !container.current)return;
   library.current=L;
   const instance=L.map(container.current,{scrollWheelZoom:false}).setView([36.14,-115.2],11);
   map.current=instance;
   L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(instance).on("tileerror",()=>{if(!disposed)setError("Map background is unavailable. You can still select pins or use the listings below.");});
   markers.current=L.layerGroup().addTo(instance);
   observer=new ResizeObserver(()=>instance.invalidateSize());observer.observe(container.current);
   setReady(true);
  }).catch(error=>{console.error("Map initialization failed",error);if(!disposed)setError("The map could not load. Please refresh, or use the listings below.");});
  return ()=>{disposed=true;observer?.disconnect();map.current?.remove();map.current=null;markers.current=null;boundsKey.current="";};
 },[]);
 useEffect(()=>{
  const L=library.current,instance=map.current,layer=markers.current;
  if(!ready||!L||!instance||!layer)return;
  layer.clearLayers();
  const marks = {available:"✓", restricted:"!", closed:"×", unknown:"?"};
  for(const venue of located){
   const {kind,label} = finderStatus(venue.facility, venue.access, today[venue.id]);
   const title = venue.name+" · "+label+" · "+venue.access;
   const tooltip=document.createElement("span");tooltip.textContent=title;
   const icon=L.divIcon({className:"pvPin "+kind,html:marks[kind],iconSize:[44,44],iconAnchor:[22,22]});
   const pin=L.marker([venue.latitude!,venue.longitude!],{icon,title,keyboard:true}).bindTooltip(tooltip).on("click",()=>show(venue.id)).addTo(layer);
   const element=pin.getElement();
   element?.setAttribute("aria-label",title+" · Preview");
   element?.addEventListener("keydown",event=>{
     if(event.key===" "){event.preventDefault();event.stopPropagation();show(venue.id);}
     if(event.key==="Escape"){show(undefined);}
   });
  }
  const key=located.map(v=>`${v.id}:${v.latitude}:${v.longitude}`).sort().join("|");
  if(key!==boundsKey.current){
   if(located.length)instance.fitBounds(L.latLngBounds(located.map(v=>[v.latitude!,v.longitude!] as [number,number])),{padding:[40,40],maxZoom:15});
   else instance.setView([36.14,-115.2],11);
   boundsKey.current=key;
  }
 },[venues,ready,today]);
 function fitPins() {
  const L=library.current,instance=map.current;
  if(!L||!instance||!located.length)return;
  instance.invalidateSize();
  instance.fitBounds(L.latLngBounds(located.map(v=>[v.latitude!,v.longitude!] as [number,number])),{padding:[40,40],maxZoom:15});
 }
 return <section className="review-map-section" aria-label="Map of reviewed bathrooms">
  <div className="section-heading"><h3>Bathrooms on the map</h3><span>{located.length} {located.length===1?"location":"locations"}</span></div>
  <p>Tap a pin to preview a location. ✓ Reported available today · ! Check access · × Closed or unavailable · ? Unverified. Address pins show approximate property or plaza locations, not individual bathroom entrances.</p>
  <button type="button" className="filter" disabled={!ready || !located.length} onClick={fitPins}>Fit map to all matching pins</button>
  {!finder && <p className="photo-rule">The map follows the area, category, and search filters above. Choose “Show all locations” to include every reviewed property, or “Outside Las Vegas” to see stops beyond the valley.</p>}
  <div ref={container} className="review-map" aria-label="Interactive bathroom review map"/>
  <div role="status" aria-atomic="true">{selected && <div className="pvPreview">
    {selected.photos[0] && <img src={selected.photos[0]} alt="" width={82} height={82}/>}
    <button type="button" onClick={()=>onSelect(selected)}>
      <strong>{selected.name} ↗</strong><br/>
      {finderStatus(selected.facility,selected.access,today[selected.id]).label} · {selected.access}<br/>
      ★ {selected.score.toFixed(1)} · View photos and reviews
    </button>
    <button type="button" aria-label="Close preview" onClick={()=>show(undefined)}>✕</button>
  </div>}</div>
  {error && <p role="status">{error}</p>}
  {venues.length>located.length && <p className="photo-rule">{venues.length-located.length} {venues.length-located.length===1?"property needs an address pin":"properties need address pins"}. All matching properties are listed below.</p>}
  {!venues.length && <p>No reviewed bathrooms match these filters.</p>}
 </section>;
}
