"use client";

/** The frame: logo, the parts of the desk, and who is signed in. */
import { useCallback, useEffect, useState } from "react";
import { ChartColumn, LogOut, Package, Phone, Send, Store } from "lucide-react";
import HelpDesk from "./HelpDesk";
import Outreach from "./Outreach";
import Calls from "./Calls";
import Inquiry from "./Inquiry";
import { api } from "./kit";
import Report from "./Report";

const PARTS = [
  { id: "orders", label: "Orders", icon: Package },
  { id: "inquiry", label: "Inquiry", icon: Store },
  { id: "message", label: "Message", icon: Send },
  { id: "calls", label: "Calls", icon: Phone },
  { id: "report", label: "Report", icon: ChartColumn },
] as const;
type Part = (typeof PARTS)[number]["id"];
const fromUrl = (): Part => PARTS.find((p) => `#${p.id}` === window.location.hash)?.id || "orders";

export default function Desk({ staffName, onLogout }: { staffName: string; onLogout: () => void }) {
  const [part, setPart] = useState<Part>(fromUrl);
  useEffect(() => {
    const onHash = () => setPart(fromUrl());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const [waiting, setWaiting] = useState(0);
  const count = useCallback(async () => {
    const r = await api("/api/help/inquiries?view=count");
    if (r.success) setWaiting(r.count);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set after the fetch
    count();
    const id = setInterval(() => document.visibilityState === "visible" && count(), 60000);
    return () => clearInterval(id);
  }, [count]);

  return (
    <div className="min-h-dvh bg-[#f3f7fc] text-[#0b2447] max-sm:pb-[76px]">
      <header className="sticky top-0 z-20 h-[72px] bg-white border-b border-[#e3e9f2] px-5 sm:px-6 flex items-center gap-3 lg:gap-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo/intri-web-logo.png" alt="IntriHub" className="h-8 w-auto" />
        <nav aria-label="Help desk" className="flex sm:gap-1 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:h-[76px] max-sm:bg-white max-sm:border-t border-[#e3e9f2]">
          {PARTS.map((p) => (
            <a key={p.id} href={`#${p.id}`} aria-current={part === p.id ? "page" : undefined} className={`relative max-sm:flex-1 max-sm:flex-col max-sm:gap-1 max-sm:text-[13px] sm:h-11 sm:px-3 lg:px-4 sm:rounded-full flex items-center justify-center gap-2 text-[16px] font-bold transition-colors ${part === p.id ? "text-[#0b2447] sm:bg-[#eaf0f8]" : "text-[#5b6b82] hover:text-[#0b2447]"}`}>
              <p.icon className={`w-5 h-5 sm:max-lg:hidden ${part === p.id ? "text-[#f26522]" : ""}`} /> {p.label}
              {p.id === "inquiry" && waiting ? <span className="max-sm:absolute max-sm:top-2 max-sm:ml-9 min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#f26522] text-white text-[13px] grid place-items-center">{waiting}</span> : null}
            </a>
          ))}
        </nav>
        <button type="button" onClick={onLogout} aria-label={`Log out ${staffName}`} className="ml-auto flex items-center gap-2 h-11 text-[15px] font-bold text-[#5b6b82] hover:text-[#0b2447] cursor-pointer">
          <span className="max-w-[130px] truncate max-lg:hidden">{staffName}</span>
          <LogOut className="w-[18px] h-[18px]" />
        </button>
      </header>
      {part === "orders" ? <HelpDesk staffName={staffName} /> : part === "inquiry" ? <Inquiry staffName={staffName} onChanged={count} /> : part === "message" ? <Outreach staffName={staffName} /> : part === "calls" ? <Calls staffName={staffName} /> : <Report />}
    </div>
  );
}
