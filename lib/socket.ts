"use client";

import { useEffect, useRef } from "react";
import { io, Socket } from "socket.io-client";

let socketInstance: Socket | null = null;

const SOCKET_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL ||
  (typeof window !== "undefined" ? window.location.origin : undefined);

export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io(SOCKET_URL, {
      path: "/socket.io",
      autoConnect: true,
      // Never give up: a dashboard left open all day must keep receiving order alerts after
      // Wi-Fi drops or a server restart. Back off up to 20s between tries.
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 2000,
      reconnectionDelayMax: 20000,
      transports: ["websocket", "polling"],
      timeout: 10000,
    });

    socketInstance.on("connect", () => {
      console.log("[SOCKET CONNECTED] Connected with ID:", socketInstance?.id);
    });

    socketInstance.on("connect_error", (err) => {
      if (process.env.NODE_ENV === "development") {
        console.warn("[SOCKET CONNECT NOTICE]:", err.message);
      }
    });

    socketInstance.on("disconnect", (reason) => {
      console.log("[SOCKET DISCONNECTED]:", reason);
    });
  }

  return socketInstance;
}

// Direct singleton socket export (SSR-safe)
export const socket = typeof window !== "undefined" ? getSocket() : (null as unknown as Socket);

/**
 * Custom React Hook for Real-time Socket.IO Subscriptions
 * @param room Optional room to join: "admin" or customer userId
 * @param eventHandlers Map of event name to callback handler
 */
export function useSocket(
  room?: string | null,
  eventHandlers: Record<string, (data: any) => void> = {}
) {
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const socket = getSocket();
    socketRef.current = socket;

    // Join room if specified, and re-join after every reconnect (the server forgets rooms
    // when the connection drops, so a one-time join silently stops all alerts).
    let join: (() => void) | null = null;
    if (room) {
      join = () => {
        socket.emit("join-room", room);
        if (room === "admin") {
          socket.emit("join-admin");
        } else {
          socket.emit("join-user", room);
        }
      };

      if (socket.connected) join();
      socket.on("connect", join);
    }

    // Attach listeners
    Object.entries(eventHandlers).forEach(([event, handler]) => {
      socket.on(event, handler);
    });

    return () => {
      if (join) socket.off("connect", join);
      // Cleanup listeners
      Object.entries(eventHandlers).forEach(([event, handler]) => {
        socket.off(event, handler);
      });
      if (room) {
        socket.emit("leave-room", room);
        if (room !== "admin") {
          socket.emit("leave-user", room);
        }
      }
    };
  }, [room]);

  return socketRef.current;
}
