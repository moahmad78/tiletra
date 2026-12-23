"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { LocateFixed, MapPin } from "lucide-react";
import { toast } from "sonner";
import { realPhone } from "@/lib/phone";
import { placeAt, placeOf, usePlaceSearch, type Place } from "@/lib/use-place-search";
import { useAuthStore, type CustomerAddress } from "@/lib/auth-store";

const MapPicker = dynamic(() => import("@/components/maps/WebMapPickerModal"), { ssr: false });

const LABELS = ["Home", "Work", "Site", "Other"];
/** One line: "12, Test Street, HSR Layout 560102" */
export const addressLine = (a: CustomerAddress) => `${[a.line1, a.line2, a.city].filter((x, i, l) => x && l.indexOf(x) === i).join(", ")} ${a.pincode}`.trim();

interface Found { houseNumber?: string; street?: string; area?: string; city?: string; state?: string; pincode?: string; landmark?: string; formattedAddress?: string }
interface Spot { latitude: number; longitude: number; accuracy?: number; source: string }

/** Add or change one address. Used at checkout and on the account page. */
export default function AddressForm({ address, onSaved, onCancel }: { address?: CustomerAddress; onSaved: (a: CustomerAddress) => void; onCancel?: () => void }) {
  const user = useAuthStore((s) => s.user);
  const addAddress = useAuthStore((s) => s.addAddress);
  const updateAddress = useAuthStore((s) => s.updateAddress);
  const updateUserPhone = useAuthStore((s) => s.updateUserPhone);

  // The house number is kept inside line 1, so it is taken out for editing and put back on save.
  const house0 = address?.houseNumber ?? "";
  const [f, setF] = useState({
    house: house0,
    street: address ? (house0 && address.line1.startsWith(house0) ? address.line1.slice(house0.length).replace(/^,\s*/, "") : address.line1) : "",
    area: address?.line2 ?? "",
    landmark: address?.landmark ?? "",
    pincode: address?.pincode ?? "",
    city: address?.city ?? "Bengaluru",
    state: address?.state ?? "Karnataka",
    name: address?.name ?? (user?.name && !user.name.startsWith("User ") ? user.name : ""),
    phone: realPhone(address?.phone) || realPhone(user?.phone),
    label: address?.label ?? "Home",
    note: address?.deliveryInstructions ?? "",
  });
  const [spot, setSpot] = useState<Spot | null>(null);
  const [error, setError] = useState("");
  const [locating, setLocating] = useState(false);
  const [map, setMap] = useState(false);
  const search = usePlaceSearch();

  const put = (x: Partial<typeof f>) => setF((o) => ({ ...o, ...x }));
  const fill = (a: Found) => put({
    ...(a.houseNumber && { house: a.houseNumber }),
    street: a.street || a.formattedAddress?.split(",")[0] || f.street,
    ...(a.area && { area: a.area }),
    ...(a.city && { city: a.city }),
    ...(a.state && { state: a.state }),
    ...(a.pincode && { pincode: a.pincode }),
    ...(a.landmark && { landmark: a.landmark }),
  });

  const choose = async (p: Place) => {
    search.settle(p.mainText);
    const l = await placeOf(p);
    if (!l) return void toast.error("Could not load this place. Please type the address.");
    fill(l);
    setSpot({ latitude: l.latitude, longitude: l.longitude, source: "SEARCH" });
  };

  const locate = () => {
    if (!navigator.geolocation) return void toast.error("This browser cannot share your location.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      const l = await placeAt(coords.latitude, coords.longitude);
      if (l) { fill(l); setSpot({ latitude: l.latitude, longitude: l.longitude, accuracy: coords.accuracy, source: "GPS" }); }
      else toast.error("Could not find your address. Please type it.");
      setLocating(false);
    }, () => { setLocating(false); toast.error("Location is off. Allow it in the browser, or type the address."); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const phone = f.phone.replace(/\D/g, "").slice(-10);
    const missing = !f.street.trim() ? "Enter building and street." : !/^[1-9]\d{5}$/.test(f.pincode) ? "Enter a 6-digit pincode." : !f.city.trim() || !f.state.trim() ? "Enter city and state." : !f.name.trim() ? "Enter a name." : !/^[6-9]\d{9}$/.test(phone) ? "Enter a 10-digit mobile number." : "";
    setError(missing);
    if (missing) return;
    const data = {
      name: f.name.trim(), phone, pincode: f.pincode,
      line1: [f.house.trim(), f.street.trim()].filter(Boolean).join(", "),
      line2: f.area.trim(), area: f.area.trim(), street: f.street.trim(), houseNumber: f.house.trim(), buildingName: undefined,
      city: f.city.trim(), state: f.state.trim(), landmark: f.landmark.trim(), label: f.label, deliveryInstructions: f.note.trim(),
      ...(spot ?? (address ? {} : { source: "MANUAL" })),
    };
    if (address) {
      updateAddress(address.id, data);
      onSaved({ ...address, ...data });
    } else {
      const made = addAddress({ ...data, isDefault: !user?.addresses.length });
      if (user && !realPhone(user.phone)) void updateUserPhone(phone);
      onSaved(made);
    }
  };

  const input = (label: string, key: "house" | "street" | "area" | "landmark" | "pincode" | "city" | "state" | "name" | "phone", more: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="f-f"><span>{label}</span><input value={f[key]} onChange={(e) => put({ [key]: e.target.value })} {...more} /></label>
  );

  return (
    <>
      <form className="f-card f-form" onSubmit={save} noValidate>
        <div className="f-ph"><h1 className="f-t">{address ? "Edit address" : "New address"}</h1>{onCancel && <button type="button" className="f-lnk" onClick={onCancel}>Cancel</button>}</div>
        <div className="f-buy">
          <button type="button" className="f-cta f-ghost" onClick={locate} disabled={locating}><LocateFixed className="f-i" />{locating ? "Finding you" : "Use my location"}</button>
          <button type="button" className="f-cta f-ghost" onClick={() => setMap(true)}><MapPin className="f-i" />Pick on map</button>
        </div>
        <div className="f-f f-full f-findp">
          <span id="find-area">Search area</span>
          <input aria-labelledby="find-area" value={search.text} placeholder="Area or building" autoComplete="off" onChange={(e) => search.type(e.target.value)} />
          {search.places.length > 0 && (
            <ul>{search.places.map((p) => <li key={p.placeId}><button type="button" onClick={() => choose(p)}><b>{p.mainText}</b><small>{p.secondaryText}</small></button></li>)}</ul>
          )}
        </div>
        {input("House or shop no.", "house", { autoComplete: "address-line1" })}
        {input("Building and street", "street", { autoComplete: "address-line2" })}
        {input("Area", "area")}
        {input("Landmark", "landmark")}
        {input("Pincode", "pincode", { inputMode: "numeric", maxLength: 6, autoComplete: "postal-code", onChange: (e) => put({ pincode: e.target.value.replace(/\D/g, "").slice(0, 6) }) })}
        {input("City", "city", { autoComplete: "address-level2" })}
        {input("State", "state", { autoComplete: "address-level1" })}
        {input("Name", "name", { autoComplete: "name" })}
        {input("Mobile", "phone", { type: "tel", inputMode: "numeric", placeholder: "Enter mobile number", autoComplete: "tel-national", onChange: (e) => put({ phone: e.target.value.replace(/\D/g, "").slice(-10) }) })}
        <label className="f-f"><span>Note for the driver</span><input value={f.note} onChange={(e) => put({ note: e.target.value })} maxLength={200} /></label>
        <div className="f-full">
          <span className="f-lb">Save as</span>
          <div className="f-chips" role="radiogroup" aria-label="Save as">
            {LABELS.map((l) => <button key={l} type="button" role="radio" className="f-chip" aria-checked={f.label === l} onClick={() => put({ label: l })}>{l}</button>)}
          </div>
        </div>
        {error && <p className="f-full f-err" role="alert">{error}</p>}
        <button className="f-cta f-full">Save address</button>
      </form>
      {map && (
        <MapPicker isOpen onClose={() => setMap(false)} onConfirmLocation={(l) => { fill(l); setSpot({ latitude: l.latitude, longitude: l.longitude, source: "MAP_PIN" }); setMap(false); }} />
      )}
    </>
  );
}
