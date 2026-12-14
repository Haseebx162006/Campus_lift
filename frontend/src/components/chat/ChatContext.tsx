"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/components/auth/AuthContext";
import { getStoredAccessToken, refreshAccessToken } from "@/lib/auth";

export interface ConversationSummary {
  conversation_id: number;
  other_user_id: number;
  other_user_name: string;
  ride_id: number | null;
  last_message_at: string | null;
  unread_count: number;
}

export interface ChatMessage {
  message_id: number;
  conversation_id: number;
  sender_id: number;
  body: string;
  sent_at: string;
  delivered_at: string | null;
  read_at: string | null;
  client_msg_id?: string | null;
  pending?: boolean;
}

export interface SendChatMessageInput {
  conversationId?: number | null;
  recipientId?: number | null;
  rideId?: number | null;
  body: string;
}

interface ChatContextValue {
  connected: boolean;
  connecting: boolean;
  conversations: ConversationSummary[];
  totalUnread: number;
  messagesByConv: Record<number, ChatMessage[]>;
  hasMoreByConv: Record<number, boolean>;
  loadingHistoryConvId: number | null;
  typingByConv: Record<number, boolean>;
  resolvedConvByRecipient: Record<number, number>;
  lastError: string | null;
  clearError: () => void;
  refreshConversations: () => void;
  requestHistory: (conversationId: number, beforeId?: number) => void;
  sendMessage: (input: SendChatMessageInput) => string | null;
  markRead: (conversationId: number, upToMessageId: number) => void;
  sendTyping: (conversationId: number) => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

let cachedWsBaseUrl: string | null = null;

async function resolveWsBaseUrl(): Promise<string> {
  if (cachedWsBaseUrl) return cachedWsBaseUrl;

  const envUrl = process.env.NEXT_PUBLIC_WS_URL || process.env.NEXT_PUBLIC_BACKEND_URL;
  if (envUrl) {
    const trimmed = envUrl.trim().replace(/\/+$/, "");
    cachedWsBaseUrl = trimmed.startsWith("https://")
      ? `wss://${trimmed.slice("https://".length)}`
      : trimmed.startsWith("http://")
        ? `ws://${trimmed.slice("http://".length)}`
        : trimmed;
    return cachedWsBaseUrl;
  }

  try {
    const res = await fetch("/api/ws-config", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { wsBaseUrl?: string };
      if (data.wsBaseUrl) {
        cachedWsBaseUrl = data.wsBaseUrl;
        return cachedWsBaseUrl;
      }
    }
  } catch {
    // Fallback below
  }

  if (typeof window !== "undefined") {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${window.location.host}`;
  }
  return "ws://127.0.0.1:8000";
}

function mergeMessages(existing: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map<number, ChatMessage>();
  for (const msg of existing) {
    if (!msg.pending) {
      byId.set(msg.message_id, msg);
    }
  }
  for (const msg of incoming) {
    byId.set(msg.message_id, msg);
  }
  const confirmed = Array.from(byId.values()).sort(
    (a, b) => a.message_id - b.message_id
  );
  const pending = existing.filter((m) => m.pending);
  return [...confirmed, ...pending];
}

export function ChatProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [messagesByConv, setMessagesByConv] = useState<Record<number, ChatMessage[]>>({});
  const [hasMoreByConv, setHasMoreByConv] = useState<Record<number, boolean>>({});
  const [loadingHistoryConvId, setLoadingHistoryConvId] = useState<number | null>(null);
  const [typingByConv, setTypingByConv] = useState<Record<number, boolean>>({});
  const [resolvedConvByRecipient, setResolvedConvByRecipient] = useState<Record<number, number>>({});
  const [lastError, setLastError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const typingTimersRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
  const pendingOutboundRef = useRef<
    Record<string, { body: string; recipientId?: number | null; conversationId?: number | null }>
  >({});
  const historyLimitRef = useRef<Record<number, number>>({});
  const lastTypingSentRef = useRef<Record<number, number>>({});
  const userIdRef = useRef<number | null>(user?.user_id ?? null);

  useEffect(() => {
    userIdRef.current = user?.user_id ?? null;
  }, [user]);

  const sendRaw = useCallback((payload: object): boolean => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    ws.send(JSON.stringify(payload));
    return true;
  }, []);

  const refreshConversations = useCallback(() => {
    sendRaw({ type: "conversations.list" });
  }, [sendRaw]);

  const requestHistory = useCallback(
    (conversationId: number, beforeId?: number) => {
      const limit = 30;
      historyLimitRef.current[conversationId] = limit;
      setLoadingHistoryConvId(conversationId);
      const sent = sendRaw({
        type: "message.history",
        conversation_id: conversationId,
        ...(beforeId ? { before_id: beforeId } : {}),
        limit,
      });
      if (!sent) {
        setLoadingHistoryConvId(null);
      }
    },
    [sendRaw]
  );

  const sendMessage = useCallback(
    (input: SendChatMessageInput): string | null => {
      const cleaned = input.body.trim();
      if (!cleaned) return null;
      const uid = userIdRef.current;
      if (!uid) return null;

      const clientMsgId = `cmsg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      pendingOutboundRef.current[clientMsgId] = {
        body: cleaned,
        recipientId: input.recipientId ?? null,
        conversationId: input.conversationId ?? null,
      };

      const payload: Record<string, unknown> = {
        type: "message.send",
        body: cleaned,
        client_msg_id: clientMsgId,
      };
      if (input.conversationId) {
        payload.conversation_id = input.conversationId;
      } else if (input.recipientId) {
        payload.recipient_id = input.recipientId;
        if (input.rideId) {
          payload.ride_id = input.rideId;
        }
      } else {
        delete pendingOutboundRef.current[clientMsgId];
        return null;
      }

      if (input.conversationId) {
        const optimistic: ChatMessage = {
          message_id: -Date.now(),
          conversation_id: input.conversationId,
          sender_id: uid,
          body: cleaned,
          sent_at: new Date().toISOString(),
          delivered_at: null,
          read_at: null,
          client_msg_id: clientMsgId,
          pending: true,
        };
        const convId = input.conversationId;
        setMessagesByConv((prev) => ({
          ...prev,
          [convId]: [...(prev[convId] || []), optimistic],
        }));
      }

      const sent = sendRaw(payload);
      if (!sent) {
        if (input.conversationId) {
          const convId = input.conversationId;
          setMessagesByConv((prev) => ({
            ...prev,
            [convId]: (prev[convId] || []).filter((m) => m.client_msg_id !== clientMsgId),
          }));
        }
        delete pendingOutboundRef.current[clientMsgId];
        setLastError("Chat connection is reconnecting. Please try again in a moment.");
        return null;
      }

      return clientMsgId;
    },
    [sendRaw]
  );

  const markRead = useCallback(
    (conversationId: number, upToMessageId: number) => {
      if (upToMessageId <= 0) return;
      sendRaw({
        type: "message.read",
        conversation_id: conversationId,
        up_to_message_id: upToMessageId,
      });
    },
    [sendRaw]
  );

  const sendTyping = useCallback(
    (conversationId: number) => {
      const now = Date.now();
      const last = lastTypingSentRef.current[conversationId] ?? 0;
      if (now - last < 2000) return;
      lastTypingSentRef.current[conversationId] = now;
      sendRaw({
        type: "typing",
        conversation_id: conversationId,
      });
    },
    [sendRaw]
  );

  const clearError = useCallback(() => setLastError(null), []);

  useEffect(() => {
    if (authLoading || !user) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      return;
    }

    const activeUserId = user.user_id;
    let cancelled = false;
    const typingTimers = typingTimersRef.current;

    async function connectSocket() {
      if (cancelled) return;
      let token = getStoredAccessToken();
      if (!token) {
        try {
          const refreshed = await refreshAccessToken();
          token = refreshed.access_token;
        } catch {
          if (!cancelled) setConnecting(false);
          return;
        }
      }

      const wsBaseUrl = await resolveWsBaseUrl();
      if (cancelled) return;
      setConnecting(true);

      const wsUrl = `${wsBaseUrl}/api/v1/ws?token=${encodeURIComponent(token)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) {
          ws.close();
          return;
        }
        reconnectAttemptsRef.current = 0;
        setConnecting(false);
      };

      ws.onmessage = (event) => {
        if (cancelled) return;
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(event.data));
        } catch {
          return;
        }

        const type = data.type;
        if (type === "connected") {
          setConnected(true);
          setConnecting(false);
          ws.send(JSON.stringify({ type: "conversations.list" }));
          return;
        }

        if (type === "conversations.list") {
          const list = Array.isArray(data.conversations)
            ? (data.conversations as ConversationSummary[])
            : [];
          setConversations(list);
          return;
        }

        if (type === "message.history") {
          const convId = Number(data.conversation_id);
          const msgs = Array.isArray(data.messages) ? (data.messages as ChatMessage[]) : [];
          const expectedLimit = historyLimitRef.current[convId] ?? 30;
          setLoadingHistoryConvId((cur) => (cur === convId ? null : cur));
          setHasMoreByConv((prev) => ({
            ...prev,
            [convId]: msgs.length >= expectedLimit,
          }));
          setMessagesByConv((prev) => ({
            ...prev,
            [convId]: mergeMessages(prev[convId] || [], msgs),
          }));
          return;
        }

        if (type === "message.ack") {
          const convId = Number(data.conversation_id);
          const msgId = Number(data.message_id);
          const sentAt = String(data.sent_at || new Date().toISOString());
          const clientMsgId =
            typeof data.client_msg_id === "string" ? data.client_msg_id : null;
          const pendingMeta = clientMsgId ? pendingOutboundRef.current[clientMsgId] : undefined;
          if (clientMsgId) {
            delete pendingOutboundRef.current[clientMsgId];
          }

          const uid = activeUserId;
          if (pendingMeta?.recipientId) {
            const recId = pendingMeta.recipientId;
            setResolvedConvByRecipient((prev) => ({ ...prev, [recId]: convId }));
          }

          if (pendingMeta) {
            const confirmedMsg: ChatMessage = {
              message_id: msgId,
              conversation_id: convId,
              sender_id: uid,
              body: pendingMeta.body,
              sent_at: sentAt,
              delivered_at: null,
              read_at: null,
            };
            setMessagesByConv((prev) => {
              const withoutPending = (prev[convId] || []).filter(
                (m) => m.client_msg_id !== clientMsgId
              );
              return {
                ...prev,
                [convId]: mergeMessages(withoutPending, [confirmedMsg]),
              };
            });
          }

          setConversations((prev) => {
            const exists = prev.some((c) => c.conversation_id === convId);
            if (!exists) {
              ws.send(JSON.stringify({ type: "conversations.list" }));
              return prev;
            }
            const updated = prev.map((c) =>
              c.conversation_id === convId ? { ...c, last_message_at: sentAt } : c
            );
            return updated.sort((a, b) =>
              (b.last_message_at || "").localeCompare(a.last_message_at || "")
            );
          });
          return;
        }

        if (type === "message.new") {
          const msg = data.message as ChatMessage | undefined;
          if (!msg) return;
          const convId = msg.conversation_id;

          setTypingByConv((prev) => ({ ...prev, [convId]: false }));
          setMessagesByConv((prev) => ({
            ...prev,
            [convId]: mergeMessages(prev[convId] || [], [msg]),
          }));
          setConversations((prev) => {
            const exists = prev.some((c) => c.conversation_id === convId);
            if (!exists) {
              ws.send(JSON.stringify({ type: "conversations.list" }));
              return prev;
            }
            const updated = prev.map((c) =>
              c.conversation_id === convId
                ? {
                    ...c,
                    last_message_at: msg.sent_at,
                    unread_count:
                      msg.sender_id !== activeUserId
                        ? c.unread_count + 1
                        : c.unread_count,
                  }
                : c
            );
            return updated.sort((a, b) =>
              (b.last_message_at || "").localeCompare(a.last_message_at || "")
            );
          });
          return;
        }

        if (type === "message.read.ack") {
          const convId = Number(data.conversation_id);
          setConversations((prev) =>
            prev.map((c) =>
              c.conversation_id === convId ? { ...c, unread_count: 0 } : c
            )
          );
          return;
        }

        if (type === "message.read") {
          const convId = Number(data.conversation_id);
          const upToId = Number(data.up_to_message_id);
          const readAt = String(data.read_at || new Date().toISOString());

          setMessagesByConv((prev) => {
            const list = prev[convId];
            if (!list) return prev;
            return {
              ...prev,
              [convId]: list.map((m) =>
                m.sender_id === activeUserId && m.message_id <= upToId && !m.read_at
                  ? { ...m, read_at: readAt }
                  : m
              ),
            };
          });
          return;
        }

        if (type === "typing") {
          const convId = Number(data.conversation_id);
          setTypingByConv((prev) => ({ ...prev, [convId]: true }));
          if (typingTimersRef.current[convId]) {
            clearTimeout(typingTimersRef.current[convId]);
          }
          typingTimersRef.current[convId] = setTimeout(() => {
            setTypingByConv((prev) => ({ ...prev, [convId]: false }));
          }, 3000);
          return;
        }

        if (type === "error") {
          const detail = typeof data.detail === "string" ? data.detail : "Chat error.";
          setLastError(detail);
        }
      };

      ws.onclose = async (ev) => {
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        setConnected(false);
        setConnecting(false);
        if (cancelled) return;

        // Refresh access token if closed due to policy/auth expiration (1008)
        if (ev.code === 1008) {
          try {
            await refreshAccessToken();
          } catch {
            return;
          }
        }

        const attempt = reconnectAttemptsRef.current;
        reconnectAttemptsRef.current = Math.min(attempt + 1, 5);
        const delayMs = Math.min(1000 * 2 ** attempt, 15000);
        reconnectTimerRef.current = setTimeout(() => {
          connectSocket();
        }, delayMs);
      };

      ws.onerror = () => {
        // Closed handler handles reconnect
      };
    }

    connectSocket();

    return () => {
      cancelled = true;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      Object.values(typingTimers).forEach(clearTimeout);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [authLoading, user]);

  const activeConnected = Boolean(user) && connected;
  const activeConnecting = Boolean(user) && connecting;
  const activeConversations = useMemo(
    () => (user ? conversations : []),
    [user, conversations]
  );

  const totalUnread = useMemo(
    () => activeConversations.reduce((sum, c) => sum + (c.unread_count || 0), 0),
    [activeConversations]
  );

  const value = useMemo<ChatContextValue>(
    () => ({
      connected: activeConnected,
      connecting: activeConnecting,
      conversations: activeConversations,
      totalUnread,
      messagesByConv: user ? messagesByConv : {},
      hasMoreByConv: user ? hasMoreByConv : {},
      loadingHistoryConvId: user ? loadingHistoryConvId : null,
      typingByConv: user ? typingByConv : {},
      resolvedConvByRecipient: user ? resolvedConvByRecipient : {},
      lastError,
      clearError,
      refreshConversations,
      requestHistory,
      sendMessage,
      markRead,
      sendTyping,
    }),
    [
      activeConnected,
      activeConnecting,
      activeConversations,
      totalUnread,
      user,
      messagesByConv,
      hasMoreByConv,
      loadingHistoryConvId,
      typingByConv,
      resolvedConvByRecipient,
      lastError,
      clearError,
      refreshConversations,
      requestHistory,
      sendMessage,
      markRead,
      sendTyping,
    ]
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) {
    throw new Error("useChat must be used inside ChatProvider");
  }
  return ctx;
}
