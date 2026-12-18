import { create } from "zustand";

export interface OrderAlertData {
  orderId: string;
  splitId?: string;
  customerName?: string;
  customerPhone?: string;
  totalAmount?: number;
  itemsCount?: number;
  itemName?: string;
  image?: string;
  images?: string[];
  createdAt?: string;
  isAutoAccepted: boolean;
  requiresManualApproval: boolean;
  warning?: string;
}

interface OrderAlertState {
  alert: OrderAlertData | null;
  isOpen: boolean;
  isRinging: boolean;
  /** Orders that arrived while another alert was on screen, oldest first. */
  queue: OrderAlertData[];
  triggerAlert: (data: OrderAlertData) => void;
  /** Close the current alert and show the next waiting order, if any. */
  closeAlert: () => void;
  stopRinging: () => void;
  /** Drop an order from the screen and the queue (it was handled elsewhere). */
  removeOrder: (orderId: string) => void;
}

const sameOrder = (a: OrderAlertData | null | undefined, id: string) => Boolean(a && String(a.orderId) === String(id));

export const useOrderAlertStore = create<OrderAlertState>((set, get) => ({
  alert: null,
  isOpen: false,
  isRinging: false,
  queue: [],

  // Busy hours bring several orders at once: a new order never replaces the one on screen,
  // it waits in line, so none is lost. Repeat alerts for the same order (reminder pushes) only
  // refresh its details.
  triggerAlert: (data) => {
    const { alert, isOpen, queue } = get();
    if (isOpen && alert && !sameOrder(alert, data.orderId)) {
      const i = queue.findIndex((q) => sameOrder(q, data.orderId));
      const next = i >= 0 ? queue.map((q, k) => (k === i ? { ...q, ...data } : q)) : [...queue, data];
      set({ queue: next });
      return;
    }
    set({
      alert: isOpen && alert ? { ...alert, ...data } : data,
      isOpen: true,
      isRinging: data.requiresManualApproval || get().isRinging,
      queue: queue.filter((q) => !sameOrder(q, data.orderId)),
    });
  },

  closeAlert: () => {
    const [next, ...rest] = get().queue;
    if (next) {
      set({ alert: next, isOpen: true, isRinging: next.requiresManualApproval, queue: rest });
      return;
    }
    set({ isOpen: false, isRinging: false, alert: null });
  },

  stopRinging: () =>
    set({
      isRinging: false,
    }),

  removeOrder: (orderId) => {
    const { alert } = get();
    set({ queue: get().queue.filter((q) => !sameOrder(q, orderId)) });
    if (sameOrder(alert, orderId)) get().closeAlert();
  },
}));
