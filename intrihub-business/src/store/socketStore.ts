import { io, Socket } from "socket.io-client";
import { AppState, AppStateStatus } from "react-native";
import { API_BASE_URL } from "../api/client";

// Events forwarded through the listener map (one handler per socket, so callbacks fire once).
const KNOWN_EVENTS = [
  "new-order",
  "order-alert",
  "order-status-updated",
  "notification",
  "update-stats",
  "low-stock",
];

class SocketService {
  private socket: Socket | null = null;
  private currentUserId: string | null = null;
  private listeners: Map<string, Set<(data: any) => void>> = new Map();
  private appStateSub: any = null;

  constructor() {
    this.initAppStateListener();
  }

  private initAppStateListener() {
    if (this.appStateSub) return;
    this.appStateSub = AppState.addEventListener("change", (nextState: AppStateStatus) => {
      if (nextState === "active" && this.currentUserId) {
        if (!this.socket?.connected) {
          console.log("⚡ [BIZ SOCKET] AppState became active -> reconnecting socket...");
          this.connect(this.currentUserId);
        }
      }
    });
  }

  connect(userId?: string) {
    this.currentUserId = userId || null;

    if (this.socket?.connected) {
      if (userId) {
        this.joinRooms(userId);
      }
      return;
    }

    // Socket exists but dropped: reconnect the same instance instead of opening a second one
    // (two sockets = every order alert delivered twice).
    if (this.socket) {
      this.socket.connect();
      return;
    }

    try {
      this.socket = io(API_BASE_URL, {
        path: "/socket.io",
        transports: ["websocket", "polling"],
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1500,
        reconnectionDelayMax: 20000,
        timeout: 10000,
      });

      this.socket.on("connect", () => {
        console.log("⚡ [BIZ SOCKET CONNECTED] ID:", this.socket?.id);
        if (this.currentUserId) {
          this.joinRooms(this.currentUserId);
        }
      });

      // Forward known events to registered listeners
      // Listeners for other events registered before the socket existed
      this.listeners.forEach((callbacks, evt) => {
        if (KNOWN_EVENTS.includes(evt)) return;
        callbacks.forEach((cb) => this.socket?.on(evt, cb));
      });

      KNOWN_EVENTS.forEach((evt) => {
        this.socket?.on(evt, (data: any) => {
          this.listeners.get(evt)?.forEach((cb) => {
            try {
              cb(data);
            } catch (err) {
              console.warn(`[SOCKET] Error in listener for ${evt}:`, err);
            }
          });

          // If new order or general notification arrives, push strictly ONCE to notification store
          if (evt === "new-order" || (evt === "notification" && !data?.orderId)) {
            try {
              const isOrderEvent = evt === "new-order" || Boolean(data?.orderId);
              const { addNotification } = require("./notificationStore").useNotificationStore.getState();
              addNotification({
                id: data?.orderId ? `order-${data.orderId}` : (data?.id ? `notif-${data.id}` : undefined),
                title: data?.title || (isOrderEvent ? "New Order Received! 🛍️" : "Store Notification"),
                body: data?.body || data?.message || (data?.orderId ? `Order #${data.orderId} received` : "You have a new update in your store."),
                orderId: data?.orderId || data?.id,
                amount: data?.amount || data?.totalAmount ? `₹${data.amount || data.totalAmount}` : undefined,
                type: data?.requiresManualApproval ? "approval_required" : "auto_accepted",
                accentColor: data?.requiresManualApproval ? "#EF4444" : "#3B82F6",
              });
            } catch (e) {
              console.warn("[SOCKET] Notice adding notification:", e);
            }
          }
        });
      });
    } catch (err) {
      console.warn("[BIZ SOCKET] Connection notice:", err);
    }
  }

  joinRooms(userId: string) {
    if (!this.socket || !userId) return;
    this.socket.emit("join-room", `user:${userId}`);
    this.socket.emit("join-room", `vendor:${userId}`);
    this.socket.emit("join", `user:${userId}`);
    this.socket.emit("join", `vendor:${userId}`);
  }

  subscribe(event: string, callback: (data: any) => void): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);

    // Known events are already forwarded from the map; attach only the others directly.
    const isKnown = KNOWN_EVENTS.includes(event);
    if (this.socket && !isKnown) {
      this.socket.on(event, callback);
    }

    return () => {
      this.listeners.get(event)?.delete(callback);
      if (!isKnown) this.socket?.off(event, callback);
    };
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }
}

export const socketService = new SocketService();
