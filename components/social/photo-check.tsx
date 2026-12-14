"use client";
import {useState} from "react";

type Detector = new () => {detect:(image:ImageBitmap)=>Promise<unknown[]>};

// An optional local assist only. Never upload pending images to a classifier.
export function PhotoCheck({src}:{src:string}) {
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  async function check() {
    const FaceDetector=(window as Window & {FaceDetector?:Detector}).FaceDetector;
    if(!FaceDetector) {
      setMessage("Local detection is unavailable here. Inspect the entire photo manually.");
      return;
    }
    setBusy(true);
    try {
      const response=await fetch(src,{credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer"});
      if(!response.ok) throw Error();
      const bitmap=await createImageBitmap(await response.blob());
      try {
        const faces=await new FaceDetector().detect(bitmap);
        setMessage(faces.length ? "Possible face detected. Exclude photos showing people." :
          "No face detected. Check manually for people, reflections and identifying details.");
      } finally { bitmap.close(); }
    } catch { setMessage("Could not check this photo. Inspect it manually before deciding."); }
    finally { setBusy(false); }
  }
  return <div><button type="button" className="inline-link" disabled={busy} onClick={check}>
    {busy?"Checking…":"Check for faces on this device"}</button>
    <p role="status">{message}</p></div>;
}
