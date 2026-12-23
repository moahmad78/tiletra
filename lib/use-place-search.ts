"use client";

import { useCallback, useEffect, useState } from "react";

export interface Place { placeId: string; mainText: string; secondaryText: string; latitude?: number; longitude?: number }
export interface PlaceInfo {
  street: string; area: string; city: string; state: string; pincode: string;
  houseNumber: string; landmark: string; formattedAddress: string; latitude: number; longitude: number;
}

const tidy = (a: Partial<PlaceInfo>, latitude: number, longitude: number): PlaceInfo => ({
  street: a.street || "", area: a.area || "", city: a.city || "Bengaluru", state: a.state || "Karnataka", pincode: a.pincode || "",
  houseNumber: a.houseNumber || "", landmark: a.landmark || "", formattedAddress: a.formattedAddress || "", latitude, longitude,
});

/** The address at a point, or null when it cannot be found. */
export async function placeAt(lat: number, lng: number): Promise<PlaceInfo | null> {
  try {
    const j = await (await fetch(`/api/geo/reverse-geocode?lat=${lat}&lng=${lng}`)).json();
    return j.success && j.address ? tidy(j.address, lat, lng) : null;
  } catch { return null; }
}

/** The address of a search answer, or null. */
export async function placeOf(p: Place): Promise<PlaceInfo | null> {
  if (p.latitude && p.longitude) return placeAt(p.latitude, p.longitude);
  try {
    const j = await (await fetch(`/api/geo/place-details?placeId=${encodeURIComponent(p.placeId)}`)).json();
    return j.success && j.location ? tidy(j.location, Number(j.location.latitude), Number(j.location.longitude)) : null;
  } catch { return null; }
}

/** Search box for an area, building or pincode. `near` puts places close to that point first. */
export function usePlaceSearch(near?: { lat: number; lng: number }) {
  const [text, setText] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [typed, setTyped] = useState(false);
  const [asked, setAsked] = useState(false);
  const at = near ? `&lat=${near.lat.toFixed(2)}&lng=${near.lng.toFixed(2)}` : "";

  useEffect(() => {
    if (!typed || text.trim().length < 3) return;
    const stop = new AbortController();
    const t = setTimeout(async () => {
      try {
        const j = await (await fetch(`/api/geo/autocomplete?input=${encodeURIComponent(text.trim())}${at}`, { signal: stop.signal })).json();
        setPlaces(j.success && Array.isArray(j.predictions) ? j.predictions.slice(0, 5) : []);
        setAsked(true);
      } catch { /* a newer search took over, or there is no network */ }
    }, 300);
    return () => { clearTimeout(t); stop.abort(); };
  }, [text, typed, at]);

  const type = useCallback((v: string) => { setTyped(true); setAsked(false); setText(v); if (v.trim().length < 3) setPlaces([]); }, []);
  /** Shows the chosen place without searching again. */
  const settle = useCallback((v: string) => { setTyped(false); setAsked(false); setText(v); setPlaces([]); }, []);
  return { text, type, settle, places, nothing: asked && places.length === 0 };
}
