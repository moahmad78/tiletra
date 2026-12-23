"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuthHydrated, useAuthStore } from "@/lib/auth-store";
import { getCustomerOrders } from "@/lib/actions/orders";
import { useSocket } from "@/lib/socket";
import { realPhone } from "@/lib/phone";

export type MyOrder = Awaited<ReturnType<typeof getCustomerOrders>>[number];
interface StatusEvent { orderId?: string; orderStatus?: string; trackingNumber?: string; courierName?: string }

/** The signed-in customer's orders, kept up to date by the live socket. The server decides whose orders they are. */
export function useMyOrders() {
  const user = useAuthStore((s) => s.user);
  const ready = useAuthHydrated();
  const [orders, setOrders] = useState<MyOrder[] | null>(null);
  const id = user?.id, email = user?.email, phone = realPhone(user?.phone);

  useSocket(id ? `user:${id}` : null, {
    "order-status-updated": (d: StatusEvent) =>
      setOrders((all) => all && all.map((o) => o.id !== d.orderId ? o : { ...o, orderStatus: d.orderStatus || o.orderStatus, trackingNumber: d.trackingNumber || o.trackingNumber, courierName: d.courierName || o.courierName })),
  });

  const reload = useCallback(async () => {
    if (!id) return setOrders([]);
    try {
      setOrders(await getCustomerOrders({ userId: id.startsWith("usr-") ? undefined : id, phone: phone || undefined, email }));
    } catch (e) {
      console.error("Could not load orders:", e);
      setOrders((all) => all ?? []);
    }
  }, [id, phone, email]);

  useEffect(() => { if (ready) void reload(); }, [ready, reload]);
  return { orders, reload };
}
