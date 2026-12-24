import { apiClient } from "./client";
import { MapPoint, mapPoint } from "../utils/orderMapHtml";
import { Order, Address } from "../types";

export interface CreateOrderParams {
  amount: number;
  currency?: string;
  paymentMethod: "online" | "cod";
  items: Array<{
    productId: string;
    productName: string;
    variantId: string;
    variantDetails: string;
    boxQuantity: number;
    pricePerBox: number;
    totalPrice: number;
    image?: string;
  }>;
  shippingAddress: Address;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  couponCode?: string;
  subtotal?: number;
  deliveryFee?: number;
  discount?: number;
  isScheduled?: boolean;
  scheduledFor?: string;
  deliverySlot?: string;
  slotId?: string;
}

export interface VerifyPaymentParams {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
  items: any[];
  shippingAddress: Address;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  couponCode?: string;
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  isScheduled?: boolean;
  scheduledFor?: string;
  deliverySlot?: string;
  slotId?: string;
}

export async function createCheckoutOrder(params: CreateOrderParams) {
  const res = await apiClient.post("/api/mobile/checkout/create-order", params);
  return res.data;
}

export async function verifyCheckoutPayment(params: VerifyPaymentParams) {
  // The money is already paid here, so a dropped connection must not lose the order. Before asking again, look
  // whether the first try did make it: the server would otherwise create the order twice.
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await apiClient.post("/api/mobile/checkout/verify-payment", params);
      return res.data;
    } catch (err: any) {
      if (err?.response || attempt === 4) throw err;
      const made = await findPaidOrder(params.razorpay_payment_id);
      if (made) return { success: true, order: made };
    }
  }
}

/** The order made for this payment, or null once the server says there is none. Keeps trying while offline. */
async function findPaidOrder(paymentId: string): Promise<Order | null> {
  for (let attempt = 1; ; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 4000));
    try {
      const { orders } = await getOrders(1, 5);
      return orders?.find((o) => (o as { razorpayPaymentId?: string | null }).razorpayPaymentId === paymentId) || null;
    } catch (err: any) {
      if (err?.response || attempt === 10) throw err;
    }
  }
}

export async function getOrders(page = 1, limit = 15): Promise<{
  success: boolean;
  orders: Order[];
  pagination: { total: number; page: number; limit: number; totalPages: number };
  error?: string;
}> {
  const res = await apiClient.get("/api/mobile/orders", { params: { page, limit } });
  return res.data;
}

export async function getOrderDetails(orderId: string): Promise<{
  success: boolean;
  order: Order;
  error?: string;
}> {
  const res = await apiClient.get(`/api/mobile/orders/${encodeURIComponent(orderId)}`);
  return res.data;
}

/** Where the shop is and, while a driver shares it, where the truck is. */
export async function getDeliveryLocation(orderId: string): Promise<{ shop: MapPoint | null; driver: MapPoint | null }> {
  const { data } = await apiClient.get(`/api/delivery/orders/${encodeURIComponent(orderId)}/location`);
  return {
    shop: mapPoint(data?.pickupPoint?.lat, data?.pickupPoint?.lng),
    driver: mapPoint(data?.driver?.lat, data?.driver?.lng),
  };
}
