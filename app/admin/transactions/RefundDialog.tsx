"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { processAdminRefund } from "@/lib/actions/transactions";

const field = "w-full px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold text-[#052a51] focus:outline-none focus:border-[#F26522]";
const METHODS = { upi: "UPI", bank_transfer: "Bank transfer", cash: "Cash" };

/** Full refund from the ledger: shows the real amount left before any money moves. */
export default function RefundDialog({ orderId, onClose, onDone }: { orderId: string; onClose: () => void; onDone: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [info, setInfo] = useState<{ refundablePaise: number; onlineAvailable: boolean } | null>(null);
  const [error, setError] = useState("");
  const [reason, setReason] = useState("Customer requested refund");
  const [method, setMethod] = useState<keyof typeof METHODS>("upi");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    fetch(`/api/help/refunds?orderId=${encodeURIComponent(orderId)}`)
      .then((r) => r.json())
      .then((d) => (d.success ? setInfo(d) : setError(d.error || "Could not load the payment.")))
      .catch(() => setError("Could not load the payment."));
  }, [orderId]);

  const online = info?.onlineAvailable;
  const amount = info ? `₹${(info.refundablePaise / 100).toLocaleString("en-IN")}` : "";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await processAdminRefund({ orderId, reason, manual: online ? undefined : { method, reference } });
      if (res.success) {
        toast.success(res.message);
        onDone();
        onClose();
        return;
      }
      setError(res.error || "Refund failed.");
      onDone();
    } catch {
      setError("No clear answer. Press Refund again: it first checks whether the money already went.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      aria-label={`Refund order ${orderId}`}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl p-6 bg-white backdrop:bg-black/40"
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <h2 className="text-xl font-black text-[#052a51]">Refund {amount}</h2>
          <p className="text-xs text-gray-500 mt-1">#{orderId}</p>
        </div>
        {info ? (
          <>
            <p className="text-sm text-gray-700">
              {info.refundablePaise === 0
                ? "The refund is already made. This cancels the order and stops the vendor payout."
                : online
                ? "Razorpay sends it to the customer. The order is cancelled and the vendor payout stops. This cannot be undone."
                : "No online payment here. Pay the customer first, then save it. The order is cancelled and the vendor payout stops."}
            </p>
            {!online && info.refundablePaise > 0 && (
              <div className="grid grid-cols-2 gap-3">
                <select aria-label="Paid by" value={method} onChange={(e) => setMethod(e.target.value as keyof typeof METHODS)} className={field}>
                  {Object.entries(METHODS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
                <input aria-label="Reference number" placeholder="UTR / receipt no." required minLength={4} maxLength={120} value={reference} onChange={(e) => setReference(e.target.value)} className={field} />
              </div>
            )}
            <input aria-label="Reason" placeholder="Reason" required maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} className={field} />
          </>
        ) : !error ? (
          <Loader2 className="animate-spin text-[#F26522]" size={22} />
        ) : null}
        {error && <p role="alert" className="text-sm font-bold text-red-700">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} disabled={busy} className="px-4 py-2.5 text-sm font-bold text-gray-600 rounded-xl hover:bg-gray-100 disabled:opacity-50 cursor-pointer">Close</button>
          <button type="submit" disabled={!info || busy} className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-red-700 hover:bg-red-800 rounded-xl disabled:opacity-50 cursor-pointer">
            {busy && <Loader2 className="animate-spin" size={16} />}
            {info?.refundablePaise === 0 ? "Cancel order" : online === false ? "Save refund" : "Refund"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
