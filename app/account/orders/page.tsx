"use client";

import Link from "next/link";
import { ChevronRight, Package } from "lucide-react";
import AccountPage from "@/components/fresh/account/AccountPage";
import { EmptyNote, Road, TurningPhotos } from "@/components/fresh/parts";
import { useMyOrders, type MyOrder } from "@/components/fresh/account/use-my-orders";
import { timeText } from "@/components/fresh/checkout/TimePicker";
import { isLive, shortDate, stageOf } from "@/lib/order-stage";
import { rs } from "@/lib/money";
import { cn } from "@/lib/utils";

function OrderRow({ order }: { order: MyOrder }) {
  const stage = stageOf(order.orderStatus);
  const live = isLive(order.orderStatus);
  const photos = [...new Set(order.items.map((i) => i.image).filter(Boolean))].slice(0, 5);
  const [first, ...rest] = order.items;
  return (
    <Link className="f-card f-ord" href={`/account/orders/${encodeURIComponent(order.id.toLowerCase())}`}>
      {photos.length ? <TurningPhotos images={photos} /> : <span className="f-rot f-rot-i"><Package className="f-i f-c-box" /></span>}
      <div className="f-g">
        <span className={cn("f-st", live && "f-live")}>{stage.text}</span>
        <b>{first?.productName}{rest.length > 0 && ` + ${rest.length} more`}</b>
        <small>{order.id}, {shortDate(order.createdAt)}</small>
        {live && order.isScheduled && <small>Arrives {timeText(order.deliverySlot)}</small>}
        {live && <Road at={stage.at} />}
      </div>
      <b className="f-num">{rs(order.total)}</b>
      <ChevronRight className="f-i" />
    </Link>
  );
}

export default function OrdersPage() {
  const { orders } = useMyOrders();
  return (
    <AccountPage on="orders" title="Orders">
      {!orders ? <div className="f-wait" role="status">Loading your orders</div>
        : orders.length ? orders.map((o) => <OrderRow key={o.id} order={o} />)
        : <EmptyNote icon={<Package className="f-i" />} title="No orders yet" text="Your orders will show here." href="/shop" action="Shop now" />}
    </AccountPage>
  );
}
