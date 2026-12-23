"use client";

/** Picks who to message or call: customers, vendors (by category) or an Excel list. */
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FileSpreadsheet, Trash2 } from "lucide-react";
import { ago, api, Choice, ErrorLine, fieldClass, Label, PrimaryButton, Sheet } from "./kit";
import { readContacts, type SheetContact } from "@/lib/read-sheet";

export type Pick = { type: "customers" | "vendors" | "list"; customers: string; vendors: "active" | "leads"; categories: string[]; listId: string };
export const firstPick: Pick = { type: "customers", customers: "all", vendors: "active", categories: [], listId: "" };

export const toAudience = (p: Pick) =>
  p.type === "customers" ? { type: p.type, segment: p.customers } : p.type === "vendors" ? { type: p.type, segment: p.vendors, categories: p.categories } : { type: p.type, listId: p.listId };

const chip = (on: boolean) =>
  `h-10 px-4 rounded-full text-[15px] font-semibold border transition cursor-pointer ${on ? "bg-[#fff1e8] border-[#f26522] text-[#9a3a0c]" : "bg-white border-[#cfd8e5] hover:border-[#08264f]"}`;

export function AudiencePicker({ value, onChange, options, staffName, reload }: { value: Pick; onChange: (p: Pick) => void; options: any; staffName: string; reload: () => Promise<void> }) {
  const [upload, setUpload] = useState(false);
  const set = (p: Partial<Pick>) => onChange({ ...value, ...p });
  const categories: { name: string; count: number }[] = options?.categories?.[value.vendors] || [];

  return (
    <div className="space-y-4">
      <Choice label="Who" value={value.type} onChange={(type) => set({ type })} options={[{ id: "customers", label: "Customers" }, { id: "vendors", label: "Vendors" }, { id: "list", label: "Excel list" }]} />

      {value.type === "customers" ? (
        <div role="group" aria-label="Which customers" className="flex flex-wrap gap-2">
          {[["all", "All"], ["new", "New (30 days)"], ["old", "Old"], ["never_ordered", "Never ordered"]].map(([id, label]) => (
            <button key={id} type="button" aria-pressed={value.customers === id} onClick={() => set({ customers: id })} className={chip(value.customers === id)}>{label}</button>
          ))}
        </div>
      ) : null}

      {value.type === "vendors" ? (
        <>
          <div role="group" aria-label="Which vendors" className="flex flex-wrap gap-2">
            {([["active", "Active"], ["leads", "New leads"]] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={value.vendors === id} onClick={() => set({ vendors: id, categories: [] })} className={chip(value.vendors === id)}>{label}</button>
            ))}
          </div>
          {categories.length ? (
            <div role="group" aria-label="Categories" className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={!value.categories.length} onClick={() => set({ categories: [] })} className={chip(!value.categories.length)}>All categories</button>
              {categories.map((c) => {
                const on = value.categories.includes(c.name);
                return (
                  <button key={c.name} type="button" aria-pressed={on} onClick={() => set({ categories: on ? value.categories.filter((x) => x !== c.name) : [...value.categories, c.name] })} className={chip(on)}>
                    {c.name} <span className="opacity-60">{c.count}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </>
      ) : null}

      {value.type === "list" ? (
        <div className="space-y-2">
          {(options?.lists || []).map((l: any) => (
            <div key={l.id} className={`rounded-2xl border flex items-center bg-white ${value.listId === l.id ? "border-[#f26522] bg-[#fff8f4]" : "border-[#cfd8e5]"}`}>
              <button type="button" aria-pressed={value.listId === l.id} onClick={() => set({ listId: l.id })} className="flex-1 min-w-0 text-left px-5 py-3 cursor-pointer">
                <span className="block font-bold text-[16px] truncate">{l.name}</span>
                <span className="text-[14px] text-[#5b6b82]">{l.count} people · {ago(l.createdAt)}</span>
              </button>
              <button
                type="button"
                aria-label={`Delete ${l.name}`}
                className="w-12 h-12 grid place-items-center text-[#5b6b82] hover:text-[#b42318] cursor-pointer"
                onClick={async () => {
                  if (!confirm(`Delete the list "${l.name}"?`)) return;
                  await api(`/api/help/outreach/lists/${l.id}`, "DELETE");
                  if (value.listId === l.id) set({ listId: "" });
                  reload();
                }}
              >
                <Trash2 className="w-[18px] h-[18px]" />
              </button>
            </div>
          ))}
          <button type="button" onClick={() => setUpload(true)} className="w-full h-14 rounded-2xl border-2 border-dashed border-[#b9c6d8] text-[16px] font-bold flex items-center justify-center gap-3 hover:border-[#08264f] cursor-pointer">
            <FileSpreadsheet className="w-5 h-5 text-[#f26522]" /> Upload Excel
          </button>
        </div>
      ) : null}

      {/* In the page body: this picker sits inside another form, and forms cannot be nested. */}
      {upload ? createPortal(
        <UploadSheet
          staffName={staffName}
          onClose={() => setUpload(false)}
          onSaved={async (id) => {
            await reload();
            set({ type: "list", listId: id });
            setUpload(false);
          }}
        />,
        document.body
      ) : null}
    </div>
  );
}

function UploadSheet({ staffName, onClose, onSaved }: { staffName: string; onClose: () => void; onSaved: (id: string) => void }) {
  const [found, setFound] = useState<{ contacts: SheetContact[]; wrong: number; repeated: number } | null>(null);
  const [name, setName] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const read = async (file?: File) => {
    if (!file) return;
    setError("");
    setFound(null);
    try {
      setFound(await readContacts(file));
      setName(file.name.replace(/\.\w+$/, "").slice(0, 80));
    } catch (e: any) {
      setError(e.message);
    }
  };

  const save = async () => {
    setLoading(true);
    setError("");
    const r = await api("/api/help/outreach/lists", "POST", { name, consent: agreed, contacts: found!.contacts, staffName });
    setLoading(false);
    if (r.success) onSaved(r.id);
    else setError(r.error || "Not saved.");
  };

  return (
    <Sheet title="Upload Excel" sub="Name, mobile, email. Any order." onClose={onClose}>
      <form className="space-y-6" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); if (found && agreed && !loading) save(); }}>
        <input ref={input} type="file" accept=".xlsx,.csv" className="sr-only" aria-label="Excel or CSV file" onChange={(e) => { read(e.target.files?.[0]); e.target.value = ""; }} />
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); read(e.dataTransfer.files[0]); }}
          className="w-full rounded-[24px] border-2 border-dashed border-[#b9c6d8] py-10 flex flex-col items-center gap-3 text-[17px] font-bold hover:border-[#08264f] cursor-pointer"
        >
          <FileSpreadsheet className="w-9 h-9 text-[#f26522]" />
          {found ? "Choose another file" : "Choose or drop a file"}
        </button>
        {found ? (
          <>
            <div>
              <p className="text-[30px] font-extrabold tracking-[-0.03em]">{found.contacts.length.toLocaleString("en-IN")} people</p>
              <p className="text-[15px] text-[#5b6b82]">
                {[found.wrong ? `${found.wrong} without a valid number` : "", found.repeated ? `${found.repeated} repeated` : ""].filter(Boolean).join(" · ") || "All good"}
              </p>
              <ul className="mt-3 divide-y divide-[#eef2f8] text-[15px]">
                {found.contacts.slice(0, 3).map((c) => (
                  <li key={c.phone || c.email} className="py-2 flex justify-between gap-3"><span className="truncate font-semibold">{c.name || "—"}</span><span className="text-[#5b6b82] truncate">{c.phone || c.email}</span></li>
                ))}
              </ul>
            </div>
            <label className="block"><Label>List name</Label><input required value={name} maxLength={80} onChange={(e) => setName(e.target.value)} className={`${fieldClass} h-14`} /></label>
            <label className="flex gap-3 text-[16px] font-semibold cursor-pointer">
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1 w-5 h-5 shrink-0 accent-[#08264f]" />
              These people agreed to get messages from IntriHub
            </label>
          </>
        ) : null}
        <ErrorLine>{error}</ErrorLine>
        {found ? <PrimaryButton loading={loading} disabled={!agreed || !name.trim()}>Save list</PrimaryButton> : null}
      </form>
    </Sheet>
  );
}
