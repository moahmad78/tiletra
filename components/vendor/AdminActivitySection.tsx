"use client";

import { useState, useEffect } from "react";
import { getVendorAdminActivity } from "@/lib/vendor-workspace-auth";

/** Changes the IntriHub team made in this shop. Nothing is shown when there are none. */
export default function AdminActivitySection({ vendorId }: { vendorId: string }) {
  const [logs, setLogs] = useState<any[]>([]);

  useEffect(() => {
    if (!vendorId) return;
    let mounted = true;
    getVendorAdminActivity(vendorId, 10)
      .then((data) => {
        if (mounted) setLogs(data);
      })
      .catch((err) => console.error("Error loading vendor admin activity:", err));
    return () => {
      mounted = false;
    };
  }, [vendorId]);

  if (logs.length === 0) return null;

  const what = (action: string) => {
    if (action.includes("CREATE")) return "Item added";
    if (action.includes("ITEM_UPDATED") || action.includes("EDIT")) return "Item changed";
    if (action.includes("ORDER")) return "Order changed";
    if (action.includes("DELIVERY") || action.includes("SLOTS")) return "Delivery times changed";
    const words = action.replace(/_/g, " ").toLowerCase();
    return words.charAt(0).toUpperCase() + words.slice(1);
  };

  const when = (date: string) =>
    new Date(date).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

  return (
    <section className="v-card mt-4 p-5">
      <h2>Changed by IntriHub</h2>
      <ul className="mt-3 divide-y divide-[#e3e9f2] text-sm">
        {logs.map((log) => (
          <li key={log.id} className="flex items-center justify-between gap-3 py-2.5">
            <span className="min-w-0 truncate text-[#0b2447]">
              {what(log.action)}
              {log.after?.name ? <span className="text-[#5b6b82]"> · {log.after.name}</span> : null}
            </span>
            <time className="shrink-0 text-[#5b6b82]">{when(log.createdAt)}</time>
          </li>
        ))}
      </ul>
    </section>
  );
}
