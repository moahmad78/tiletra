import { create } from "zustand";
import { AppNotification } from "../types";
import {
  getNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteNotification,
} from "../api/notifications";

interface NotificationState {
  notifications: AppNotification[];
  unreadCount: number;
  isLoading: boolean;
  fetchUnreadCount: () => Promise<void>;
  fetchNotifications: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  removeNotification: (id: string) => Promise<void>;
  incrementUnreadCount: () => void;
  addNewNotification: (notif: AppNotification) => void;
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  notifications: [],
  unreadCount: 0,
  isLoading: false,

  fetchUnreadCount: async () => {
    try {
      const count = await getUnreadNotificationCount();
      set({ unreadCount: count });
    } catch (err) {
      console.warn("Failed to fetch unread count:", err);
    }
  },

  fetchNotifications: async () => {
    set({ isLoading: true });
    try {
      const res = await getNotifications(1, 40);
      set({
        notifications: res.notifications || [],
        unreadCount: res.unreadCount ?? 0,
        isLoading: false,
      });
    } catch (err) {
      console.warn("Failed to fetch notifications:", err);
      set({ isLoading: false });
    }
  },

  markAsRead: async (id: string) => {
    // Optimistic update
    const current = get().notifications;
    const target = current.find((n) => n.id === id);
    if (target && !target.isRead) {
      set({
        notifications: current.map((n) =>
          n.id === id ? { ...n, isRead: true } : n
        ),
        unreadCount: Math.max(0, get().unreadCount - 1),
      });
      await markNotificationAsRead(id);
    }
  },

  markAllAsRead: async () => {
    // Optimistic update
    const current = get().notifications;
    set({
      notifications: current.map((n) => ({ ...n, isRead: true })),
      unreadCount: 0,
    });
    await markAllNotificationsAsRead();
  },

  removeNotification: async (id: string) => {
    const previous = get().notifications;
    const prevUnread = get().unreadCount;
    const target = previous.find((n) => n.id === id);
    if (!target) return;

    set({
      notifications: previous.filter((n) => n.id !== id),
      unreadCount: target.isRead ? prevUnread : Math.max(0, prevUnread - 1),
    });

    const ok = await deleteNotification(id);
    if (!ok) {
      set({ notifications: previous, unreadCount: prevUnread });
    }
  },

  incrementUnreadCount: () => {
    set((state) => ({ unreadCount: state.unreadCount + 1 }));
  },

  addNewNotification: (notif: AppNotification) => {
    set((state) => ({
      notifications: [notif, ...state.notifications],
      unreadCount: notif.isRead ? state.unreadCount : state.unreadCount + 1,
    }));
  },
}));
