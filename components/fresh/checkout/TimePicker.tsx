"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Sheet } from "@/components/fresh/parts";
import { getAvailableDeliverySchedule, type DeliveryDayOption, type DeliverySlotDefinition } from "@/lib/delivery-slots";

export interface DeliveryTime {
  isScheduled: boolean;
  scheduledFor: string | null;
  slotId: string | null;
  deliverySlot: string | null;
}
export const SOONEST: DeliveryTime = { isScheduled: false, scheduledFor: null, slotId: null, deliverySlot: null };

/** "Wed, 24 Dec • 4 PM - 6 PM" → "Wed, 24 Dec, 4 pm to 6 pm" */
export const timeText = (slot?: string | null) => !slot ? "Soonest" : slot
  .replace(/\s*•\s*/, ", ")
  .replace(/:00/g, "").replace(/\b0(\d)/g, "$1")
  .replace(/ (AM|PM)\s*[-–]\s*(\d+(?::\d+)?) \1/, " to $2 $1").replace(/\s*[-–]\s*/, " to ")
  .replace(/\b(AM|PM)\b/g, (x) => x.toLowerCase());

const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const monthName = (y: number, m: number) => new Date(Date.UTC(y, m, 1)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

function Calendar({ days, value, onSet }: { days: DeliveryDayOption[]; value: DeliveryTime; onSet: (t: DeliveryTime) => void }) {
  const open = useMemo(() => days.filter((d) => d.hasAvailableSlots), [days]);
  const chosen = open.find((d) => d.slots.some((s) => s.available && s.scheduledForUtcIso === value.scheduledFor));
  const [dayKey, setDayKey] = useState(chosen?.dateString ?? open[0]?.dateString);
  const [slotId, setSlotId] = useState(chosen ? value.slotId : null);
  const [month, setMonth] = useState((chosen ?? open[0])?.dateString.slice(0, 7) ?? "");

  const day = open.find((d) => d.dateString === dayKey);
  if (!day) return <p className="f-mut">No delivery time is open right now. Please choose Soonest.</p>;

  const [y, m] = month.split("-").map(Number);
  const months = [...new Set(open.map((d) => d.dateString.slice(0, 7)))];
  const at = months.indexOf(month);
  const blanks = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const slot = day.slots.find((s) => s.slot.id === slotId && s.available);

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (slot) onSet({ isScheduled: true, scheduledFor: slot.scheduledForUtcIso, slotId: slot.slot.id, deliverySlot: slot.formattedFullSlot }); }}>
      <h1 className="f-t">When?</h1>
      <div className="f-mon">
        <button type="button" disabled={at <= 0} onClick={() => setMonth(months[at - 1])} aria-label="Month before"><ArrowLeft className="f-i" /></button>
        <b aria-live="polite">{monthName(y, m - 1)}</b>
        <button type="button" disabled={at >= months.length - 1} onClick={() => setMonth(months[at + 1])} aria-label="Next month"><ArrowRight className="f-i" /></button>
      </div>
      <div className="f-cal">
        {WEEK.map((w) => <small key={w}>{w}</small>)}
        {Array.from({ length: blanks }, (_, i) => <i key={i} />)}
        {Array.from({ length }, (_, i) => {
          const key = `${month}-${String(i + 1).padStart(2, "0")}`;
          const d = open.find((x) => x.dateString === key);
          return (
            <button key={key} type="button" disabled={!d} aria-label={d?.fullDateLabel ?? String(i + 1)} aria-pressed={key === dayKey} onClick={() => setDayKey(key)}>{i + 1}</button>
          );
        })}
      </div>
      <h2>{day.fullDateLabel}</h2>
      <div className="f-slots">
        {day.slots.map((s) => (
          <button key={s.slot.id} type="button" disabled={!s.available} aria-pressed={s.slot.id === slotId} onClick={() => setSlotId(s.slot.id)}>{timeText(s.slot.label)}</button>
        ))}
      </div>
      <button className="f-cta f-w100" disabled={!slot}>{slot ? `Set ${timeText(slot.formattedFullSlot)}` : "Choose a time"}</button>
    </form>
  );
}

export default function TimePicker({ value, onChange }: { value: DeliveryTime; onChange: (t: DeliveryTime) => void }) {
  const [open, setOpen] = useState(false);
  const [slots, setSlots] = useState<DeliverySlotDefinition[] | undefined>();
  const [days, setDays] = useState<DeliveryDayOption[]>([]);

  useEffect(() => {
    let on = true;
    fetch("/api/delivery-slots").then((r) => r.json()).then((j) => { if (on && Array.isArray(j?.slots) && j.slots.length) setSlots(j.slots); }).catch(() => {});
    return () => { on = false; };
  }, []);

  return (
    <>
      <div className="f-chips" role="radiogroup" aria-label="When">
        <button type="button" className="f-chip" role="radio" aria-checked={!value.isScheduled} onClick={() => onChange(SOONEST)}>Soonest</button>
        <button type="button" className="f-chip" role="radio" aria-checked={value.isScheduled} onClick={() => { setDays(getAvailableDeliverySchedule(undefined, slots)); setOpen(true); }}>
          {value.isScheduled ? "Change time" : "Pick a time"}
        </button>
      </div>
      <p className="f-mut f-wset" role="status">{value.isScheduled ? `Arrives ${timeText(value.deliverySlot)}` : ""}</p>
      <Sheet open={open} onClose={() => setOpen(false)} label="Delivery date and time" className="f-when">
        <Calendar days={days} value={value} onSet={(t) => { onChange(t); setOpen(false); }} />
      </Sheet>
    </>
  );
}
