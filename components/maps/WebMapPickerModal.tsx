"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LocateFixed, MapPin, Minus, Plus, Search, X } from "lucide-react";
import { placeAt, placeOf, usePlaceSearch, type Place, type PlaceInfo } from "@/lib/use-place-search";
import { cn } from "@/lib/utils";

export type WebPickedLocation = PlaceInfo;

/* eslint-disable @typescript-eslint/no-explicit-any -- the Google Maps script has no types here */
declare global { interface Window { google?: any; gm_authFailure?: () => void } }

function loadGoogle(): Promise<boolean> {
  return new Promise((done) => {
    if (window.google?.maps) return done(true);
    let s = document.getElementById("google-maps-script") as HTMLScriptElement | null;
    if (!s) {
      s = document.createElement("script");
      s.id = "google-maps-script";
      s.async = true;
      s.src = `https://maps.googleapis.com/maps/api/js?key=${process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY || ""}&libraries=places`;
      document.head.appendChild(s);
    }
    const started = Date.now();
    const t = setInterval(() => {
      if (window.google?.maps?.Map) { clearInterval(t); done(true); }
      else if (Date.now() - started > 12000) { clearInterval(t); done(false); }
    }, 120);
    s.addEventListener("error", () => { clearInterval(t); s.remove(); done(false); }, { once: true });
  });
}

/** Pick a point: move the map under the pin, search, or use the phone's location. */
export default function WebMapPickerModal({ isOpen, onClose, onConfirmLocation, initialLat = 12.9716, initialLng = 77.5946, locateFirst = true, onNoLocation, confirmText = "Use this address" }: {
  isOpen: boolean; onClose: () => void; onConfirmLocation: (l: WebPickedLocation) => void; initialLat?: number; initialLng?: number;
  /** Ask the phone for its place when the map opens. */
  locateFirst?: boolean;
  /** Called when the phone will not say where it is ("off" = not allowed). Without it the map just stays where it is. */
  onNoLocation?: (why: "off" | "failed") => void;
  confirmText?: string;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const [mapState, setMapState] = useState<"loading" | "ready" | "failed">("loading");
  const [locating, setLocating] = useState(false);
  const [at, setAt] = useState({ lat: initialLat, lng: initialLng });
  const [info, setInfo] = useState<PlaceInfo | null>(null);
  const [checking, setChecking] = useState(false);
  const ask = useRef(0);
  const search = usePlaceSearch(at);
  const noLocation = useRef(onNoLocation);
  useEffect(() => { noLocation.current = onNoLocation; });

  const read = useCallback(async (lat: number, lng: number) => {
    const mine = ++ask.current;
    setChecking(true);
    const found = await placeAt(lat, lng);
    if (mine !== ask.current) return;
    setInfo(found);
    setChecking(false);
  }, []);

  const go = useCallback((lat: number, lng: number) => {
    setAt({ lat, lng });
    if (map.current) { map.current.panTo({ lat, lng }); map.current.setZoom(17); }
    void read(lat, lng);
  }, [read]);

  const locate = useCallback(() => {
    const fail = (why: "off" | "failed") => { setLocating(false); noLocation.current?.(why); };
    if (!navigator.geolocation) return fail("failed");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { setLocating(false); go(coords.latitude, coords.longitude); },
      (e) => fail(e.code === e.PERMISSION_DENIED ? "off" : "failed"),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  }, [go]);

  useEffect(() => {
    if (!isOpen) return;
    const d = box.current;
    if (d && !d.open) d.showModal();
    let gone = false;
    let wait: ReturnType<typeof setTimeout>;
    const badKey = window.gm_authFailure;
    window.gm_authFailure = () => { badKey?.(); if (!gone) setMapState("failed"); };
    void loadGoogle().then((ok) => {
      if (gone || !area.current) return;
      if (!ok) return setMapState("failed");
      const m = new window.google.maps.Map(area.current, { center: { lat: initialLat, lng: initialLng }, zoom: 16, disableDefaultUI: true, gestureHandling: "greedy", keyboardShortcuts: true });
      map.current = m;
      setMapState("ready");
      let first = true;
      m.addListener("idle", () => {
        const c = m.getCenter();
        if (!c) return;
        // The opening view is not a choice yet when the phone is still being asked.
        if (first && locateFirst) { first = false; return; }
        first = false;
        clearTimeout(wait);
        wait = setTimeout(() => { if (!gone) { setAt({ lat: c.lat(), lng: c.lng() }); void read(c.lat(), c.lng()); } }, 300);
      });
    });
    if (locateFirst) locate(); else void read(initialLat, initialLng);
    return () => { gone = true; clearTimeout(wait); window.gm_authFailure = badKey; map.current = null; };
    // Opening is one event; later changes of the start point must not move the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  const choose = async (p: Place) => {
    search.settle(p.mainText);
    setChecking(true);
    const mine = ++ask.current;
    const found = await placeOf(p);
    if (mine !== ask.current) return;
    setChecking(false);
    if (!found) return;
    setInfo(found);
    setAt({ lat: found.latitude, lng: found.longitude });
    if (map.current) { map.current.panTo({ lat: found.latitude, lng: found.longitude }); map.current.setZoom(17); }
  };
  const zoom = (by: number) => map.current?.setZoom((map.current.getZoom() || 16) + by);
  const name = info?.area || info?.street || info?.city;

  return (
    <dialog ref={box} className="fx f-dialog f-mapdlg" aria-label="Pick on map" onClose={onClose} onClick={(e) => { if (e.target === box.current) onClose(); }}>
      <div className={cn("f-loca", checking && "f-lift", locating && "f-wait")}>
        <div className="f-lm f-pick">
          <div ref={area} className="f-gmap" />
          {mapState === "failed" && <p className="f-mapoff">The map did not load. Search for your area instead.</p>}
          {mapState === "ready" && <span className="f-drop2" aria-hidden="true"><i><MapPin className="f-i" /></i></span>}
          <div className="f-lz">
            {mapState === "ready" && <><button type="button" onClick={() => zoom(1)} aria-label="Zoom in"><Plus className="f-i" /></button><button type="button" onClick={() => zoom(-1)} aria-label="Zoom out"><Minus className="f-i" /></button></>}
            <button type="button" onClick={locate} aria-label="My location"><LocateFixed className="f-i" /></button>
          </div>
        </div>
        {locating && <div className="f-finding"><span className="f-ring"><LocateFixed className="f-i" /></span></div>}
        <div className="f-lp">
          <div className="f-lsearch">
            <label className="f-search"><Search className="f-i" /><input value={search.text} onChange={(e) => search.type(e.target.value)} placeholder="Area or pincode" aria-label="Area or pincode" autoComplete="off" /></label>
            {search.places.length > 0 && <div className="f-hits">{search.places.map((p) => <button key={p.placeId} type="button" onClick={() => choose(p)}><MapPin className="f-i" /><span><b>{p.mainText}</b><small>{p.secondaryText}</small></span></button>)}</div>}
            {search.nothing && <p className="f-mut">No area found. Try the pincode.</p>}
          </div>
          <span className="f-big"><MapPin className="f-i" /></span>
          <div className="f-g" aria-live="polite">
            <b>{locating ? "Finding you" : checking ? "Checking" : name || "Move the map to your place"}</b>
            <small>{locating ? "This takes a few seconds." : checking ? "" : info ? (info.formattedAddress || `${info.city} ${info.pincode}`) : ""}</small>
          </div>
          {!locating && mapState === "ready" && <p className="f-mut f-hint">Not right? Move the map.</p>}
          <button type="button" className="f-cta f-w100" disabled={!info || checking || locating} onClick={() => { if (info) { onConfirmLocation(info); onClose(); } }}>{confirmText}</button>
        </div>
      </div>
      <button type="button" className="f-cl" aria-label="Close" onClick={onClose}><X className="f-i" /></button>
    </dialog>
  );
}
