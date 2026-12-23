"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { LocateFixed, MapPin, Search } from "lucide-react";
import { toast } from "sonner";
import { Sheet } from "@/components/fresh/parts";
import { addressLine } from "@/components/fresh/AddressForm";
import { useAuthStore, type CustomerAddress } from "@/lib/auth-store";
import { useDeliveryAddressStore } from "@/lib/delivery-address-store";
import { placeOf, usePlaceSearch, type Place, type PlaceInfo } from "@/lib/use-place-search";

const MapPicker = dynamic(() => import("@/components/maps/WebMapPickerModal"), { ssr: false });

/** The "Deliver to" box in the header: a saved address, an area, or a point on the map. It sets the area only; nothing is added to the address book. */
export default function DeliverTo() {
  const open = useDeliveryAddressStore((s) => s.isAddressModalOpen);
  const show = useDeliveryAddressStore((s) => s.openAddressModal);
  const close = useDeliveryAddressStore((s) => s.closeAddressModal);
  const chosen = useDeliveryAddressStore((s) => s.selectedAddress);
  const choose = useDeliveryAddressStore((s) => s.setSelectedAddress);
  const user = useAuthStore((s) => s.user);
  const [map, setMap] = useState<"find" | "pick" | null>(null);
  const [problem, setProblem] = useState<"off" | "failed" | null>(null);
  const [busy, setBusy] = useState(false);
  const search = usePlaceSearch();
  const saved = user?.addresses ?? [];

  const done = (a: CustomerAddress, name: string) => {
    choose(a);
    search.settle("");
    setProblem(null);
    toast.success(`Deliver to ${name}`);
  };
  const setArea = (l: PlaceInfo) => {
    const name = l.area || l.street || l.city;
    done({
      id: "area", name: user?.name || "", phone: user?.phone || "", label: "Area", line1: l.street || name, line2: l.area || "",
      city: l.city, state: l.state, pincode: l.pincode, latitude: l.latitude, longitude: l.longitude, isDefault: false,
    }, name);
  };
  const pick = async (p: Place) => {
    setBusy(true);
    const found = await placeOf(p);
    setBusy(false);
    if (!found) return void toast.error("Could not load this area. Please try the pincode.");
    setArea({ ...found, area: found.area || p.mainText });
  };
  const openMap = (how: "find" | "pick") => { setProblem(null); close(); setMap(how); };

  return (
    <>
      <Sheet open={open} onClose={() => { setProblem(null); search.settle(""); close(); }} label="Deliver to">
        {problem ? (
          <div className="f-lost">
            <span className="f-big">{problem === "off" ? <LocateFixed className="f-i" /> : <MapPin className="f-i" />}</span>
            <h1 className="f-t">{problem === "off" ? "Your location is off" : "We could not find you"}</h1>
            <p className="f-mut">{problem === "off" ? "Allow location for IntriHub in your browser, or type your area." : "The signal is weak here."}</p>
            <button type="button" className="f-cta f-w100" onClick={() => openMap("find")}>Try again</button>
            <button type="button" className="f-cta f-ghost f-w100" onClick={() => openMap("pick")}>Pick on map</button>
            <button type="button" className="f-cta f-ghost f-w100" onClick={() => setProblem(null)}>Type my area</button>
          </div>
        ) : (
          <>
            <h1 className="f-t">Deliver to</h1>
            <label className="f-search"><Search className="f-i" /><input value={search.text} onChange={(e) => search.type(e.target.value)} placeholder="Area or pincode" aria-label="Area or pincode" autoComplete="off" /></label>
            <div className="f-hits" role="status">
              {search.places.map((p) => <button key={p.placeId} type="button" disabled={busy} onClick={() => pick(p)}><MapPin className="f-i" /><span><b>{p.mainText}</b><small>{p.secondaryText}</small></span></button>)}
              {search.nothing && <p className="f-mut">No area found. Try the pincode.</p>}
            </div>
            <div className="f-buy">
              <button type="button" className="f-cta f-ghost" onClick={() => openMap("find")}><LocateFixed className="f-i" />My location</button>
              <button type="button" className="f-cta f-ghost" onClick={() => openMap("pick")}><MapPin className="f-i" />Pick on map</button>
            </div>
            {saved.length > 0 && (
              <div className="f-opts f-mine" role="radiogroup" aria-label="Saved addresses">
                {saved.map((a) => (
                  <button key={a.id} type="button" role="radio" className="f-opt" aria-checked={chosen?.id === a.id} onClick={() => done(a, a.label)}>
                    <i /><span className="f-g"><b>{a.label}</b><small>{addressLine(a)}</small></span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </Sheet>
      {map && (
        <MapPicker
          isOpen locateFirst={map === "find"} confirmText="Deliver here"
          initialLat={chosen?.latitude || 12.9116} initialLng={chosen?.longitude || 77.6446}
          onClose={() => setMap(null)} onConfirmLocation={setArea}
          onNoLocation={map === "find" ? (why) => { setMap(null); setProblem(why); show(); } : undefined}
        />
      )}
    </>
  );
}
