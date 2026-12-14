"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  UserCircle2,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthContext";
import { useChat } from "@/components/chat/ChatContext";
import { getPublicUser } from "@/lib/api";
import { cn } from "@/lib/utils";

function formatShortTime(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function ChatPage() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const {
    connected,
    connecting,
    conversations,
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
  } = useChat();

  const paramConvId = Number(searchParams.get("conversationId") || 0) || null;
  const paramRecipientId = Number(searchParams.get("recipientId") || 0) || null;
  const paramRideId = Number(searchParams.get("rideId") || 0) || null;
  const paramName = searchParams.get("name") || "";

  const [manualConvId, setManualConvId] = useState<number | null>(paramConvId);
  const [mobileShowThread, setMobileShowThread] = useState<boolean>(
    Boolean(paramConvId || paramRecipientId)
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [draftBody, setDraftBody] = useState("");
  const [draftTargetName, setDraftTargetName] = useState(paramName);

  const requestedHistoryRef = useRef<Set<number>>(new Set());
  const lastMarkedReadRef = useRef<Record<number, number>>({});
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Resolve active conversation ID from manual selection or URL parameters
  const existingConvForParamRecipient = useMemo(() => {
    if (!paramRecipientId) return null;
    const found = conversations.find((c) => c.other_user_id === paramRecipientId);
    if (found) return found.conversation_id;
    return resolvedConvByRecipient[paramRecipientId] ?? null;
  }, [conversations, paramRecipientId, resolvedConvByRecipient]);

  const activeConvId = useMemo(() => {
    if (manualConvId) return manualConvId;
    if (paramConvId) return paramConvId;
    if (existingConvForParamRecipient) return existingConvForParamRecipient;
    if (!paramRecipientId && conversations.length > 0) {
      return conversations[0].conversation_id;
    }
    return null;
  }, [
    manualConvId,
    paramConvId,
    existingConvForParamRecipient,
    paramRecipientId,
    conversations,
  ]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.conversation_id === activeConvId) ?? null,
    [conversations, activeConvId]
  );

  const isDraftMode =
    !activeConvId &&
    Boolean(paramRecipientId) &&
    Boolean(user && paramRecipientId !== user.user_id);

  // Fetch target user's public name if opened via ?recipientId= without ?name=
  useEffect(() => {
    if (!isDraftMode || !paramRecipientId || paramName) return;
    let active = true;
    getPublicUser(paramRecipientId)
      .then((profile) => {
        if (active) setDraftTargetName(profile.full_name);
      })
      .catch(() => {
        if (active) setDraftTargetName(`User #${paramRecipientId}`);
      });
    return () => {
      active = false;
    };
  }, [isDraftMode, paramRecipientId, paramName]);

  // Load conversation history on connect or when switching active conversation
  useEffect(() => {
    if (!connected || !activeConvId) return;
    if (requestedHistoryRef.current.has(activeConvId)) return;
    requestedHistoryRef.current.add(activeConvId);
    requestHistory(activeConvId);
  }, [connected, activeConvId, requestHistory]);

  const activeMessages = useMemo(
    () => (activeConvId ? messagesByConv[activeConvId] || [] : []),
    [messagesByConv, activeConvId]
  );

  // Mark incoming messages read when viewing the active conversation
  useEffect(() => {
    if (!connected || !activeConvId || !user) return;
    const incomingMsgs = activeMessages.filter(
      (m) => !m.pending && m.message_id > 0 && m.sender_id !== user.user_id
    );
    if (incomingMsgs.length === 0) return;

    const latestIncoming = incomingMsgs[incomingMsgs.length - 1];
    const hasUnread =
      incomingMsgs.some((m) => !m.read_at) ||
      (activeConversation?.unread_count ?? 0) > 0;

    if (!hasUnread) return;
    if ((lastMarkedReadRef.current[activeConvId] ?? 0) >= latestIncoming.message_id) {
      return;
    }

    lastMarkedReadRef.current[activeConvId] = latestIncoming.message_id;
    markRead(activeConvId, latestIncoming.message_id);
  }, [connected, activeConvId, activeMessages, activeConversation, user, markRead]);

  // Auto-scroll to newest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeMessages.length, activeConvId]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) =>
      c.other_user_name.toLowerCase().includes(q)
    );
  }, [conversations, searchQuery]);

  if (!user) return null;

  function handleSelectConversation(convId: number) {
    setManualConvId(convId);
    setMobileShowThread(true);
    clearError();
  }

  function handleSend(e?: React.FormEvent) {
    e?.preventDefault();
    const cleaned = draftBody.trim();
    if (!cleaned) return;
    clearError();

    if (activeConvId) {
      const sentId = sendMessage({
        conversationId: activeConvId,
        body: cleaned,
      });
      if (sentId) setDraftBody("");
    } else if (isDraftMode && paramRecipientId) {
      const sentId = sendMessage({
        recipientId: paramRecipientId,
        rideId: paramRideId,
        body: cleaned,
      });
      if (sentId) setDraftBody("");
    }
  }

  function handleDraftChange(value: string) {
    setDraftBody(value);
    if (activeConvId && value.trim()) {
      sendTyping(activeConvId);
    }
  }

  const activeOtherName =
    activeConversation?.other_user_name ||
    draftTargetName ||
    (paramRecipientId ? `User #${paramRecipientId}` : "Conversation");
  const activeOtherId = activeConversation?.other_user_id ?? paramRecipientId;
  const activeRideId = activeConversation?.ride_id ?? paramRideId;
  const isOtherTyping = activeConvId ? Boolean(typingByConv[activeConvId]) : false;
  const oldestMsgId = activeMessages.find((m) => !m.pending && m.message_id > 0)?.message_id;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#d6e8f5] pb-5 md:flex-row md:items-end">
        <div>
          <p className="font-display text-xs font-bold uppercase tracking-[0.16em] text-[#3c5072]">
            Real-Time WebSocket Messaging
          </p>
          <h1 className="font-display mt-2 text-3xl font-bold tracking-tight text-[#172a46] sm:text-4xl">
            Commuter <span className="hl-mark">chat</span>
          </h1>
          <p className="mt-1.5 text-sm text-[#3c5072]">
            Coordinate pickup gates, landmarks, and arrival times directly with verified CUI ride-mates.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold",
              connected
                ? "border-[#1d7a46]/30 bg-[#e1f3e8] text-[#1d7a46]"
                : "border-[#9a5b06]/30 bg-[#fdf1d6] text-[#9a5b06]"
            )}
          >
            {connected ? (
              <>
                <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Live Connected</span>
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{connecting ? "Connecting..." : "Reconnecting..."}</span>
              </>
            )}
          </span>

          <button
            type="button"
            onClick={refreshConversations}
            disabled={!connected}
            aria-label="Refresh conversations"
            className="btn-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#b3cbe2] bg-white px-3 text-xs font-semibold text-[#172a46] hover:border-[#172a46] disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {lastError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#c2343f]/30 bg-[#fce7e9] px-4 py-3 text-sm font-semibold text-[#c2343f]"
        >
          <span>{lastError}</span>
          <button
            type="button"
            onClick={clearError}
            className="text-xs font-bold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid min-h-[560px] overflow-hidden rounded-2xl border-2 border-[#172a46] bg-white shadow-[5px_5px_0_#172a46] lg:grid-cols-[330px_minmax(0,1fr)]">
        {/* Left Sidebar: Conversations */}
        <aside
          className={cn(
            "flex flex-col border-b border-[#d6e8f5] bg-[#f2f7fc]/60 lg:border-b-0 lg:border-r",
            mobileShowThread && (activeConvId || isDraftMode) ? "hidden lg:flex" : "flex"
          )}
        >
          <div className="border-b border-[#d6e8f5] bg-white p-3.5">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5a6a84]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by commuter name..."
                className="h-10 w-full rounded-xl border border-[#b3cbe2] bg-[#f2f7fc]/50 pl-9 pr-3 text-sm font-medium text-[#172a46] placeholder:text-[#5a6a84]/80 focus:border-[#172a46] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
            {isDraftMode && (
              <button
                type="button"
                onClick={() => {
                  setManualConvId(null);
                  setMobileShowThread(true);
                }}
                className="flex w-full items-center justify-between gap-3 rounded-xl border-2 border-[#172a46] bg-[#fdf6c3] p-3 text-left"
              >
                <div className="min-w-0">
                  <p className="truncate font-display text-sm font-bold text-[#172a46]">
                    {activeOtherName}
                  </p>
                  <p className="text-xs font-semibold text-[#3c5072]">
                    New conversation{paramRideId ? ` · Ride #${paramRideId}` : ""}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-[#172a46] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                  Draft
                </span>
              </button>
            )}

            {filteredConversations.length === 0 && !isDraftMode ? (
              <div className="px-4 py-12 text-center">
                <MessageSquare
                  className="mx-auto h-9 w-9 text-[#5a6a84]"
                  aria-hidden="true"
                />
                <p className="font-display mt-3 text-base font-bold text-[#172a46]">
                  No conversations yet
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#5a6a84]">
                  Open any ride or booking request and click <strong>Message</strong> to start chatting.
                </p>
                <Link
                  href="/search"
                  className="btn-press btn-hl-yellow mt-4 inline-flex h-9 items-center rounded-xl bg-[#f7e64a] px-4 text-xs font-bold text-[#172a46]"
                >
                  Find a Ride
                </Link>
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isSelected = conv.conversation_id === activeConvId;
                const isTyping = Boolean(typingByConv[conv.conversation_id]);
                return (
                  <button
                    key={conv.conversation_id}
                    type="button"
                    onClick={() => handleSelectConversation(conv.conversation_id)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors",
                      isSelected
                        ? "border-2 border-[#172a46] bg-[#f7e64a]/35 shadow-[2px_2px_0_#172a46]"
                        : "border-transparent bg-white hover:border-[#b3cbe2]"
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#b3cbe2] bg-[#f2f7fc] font-display text-sm font-bold text-[#172a46]">
                        {conv.other_user_name.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-display text-sm font-bold text-[#172a46]">
                          {conv.other_user_name}
                        </p>
                        <p className="truncate text-xs text-[#5a6a84]">
                          {isTyping ? (
                            <span className="font-bold text-[#1d7a46]">typing...</span>
                          ) : conv.ride_id ? (
                            `Ride #${conv.ride_id}`
                          ) : (
                            "Direct message"
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-[11px] font-semibold text-[#5a6a84]">
                        {formatShortTime(conv.last_message_at)}
                      </span>
                      {conv.unread_count > 0 && (
                        <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#f7e64a] px-1.5 py-0.5 text-[11px] font-bold text-[#172a46]">
                          {conv.unread_count}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Pane: Active Message Thread */}
        <section
          className={cn(
            "flex h-[560px] flex-col bg-white",
            !mobileShowThread && (activeConvId || isDraftMode) ? "hidden lg:flex" : "flex"
          )}
        >
          {!activeConvId && !isDraftMode ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="grid h-14 w-14 place-items-center rounded-2xl border-2 border-[#172a46] bg-[#f7e64a] text-[#172a46]">
                <MessageSquare className="h-7 w-7" aria-hidden="true" />
              </div>
              <h2 className="font-display mt-4 text-xl font-bold text-[#172a46]">
                Select a conversation
              </h2>
              <p className="mt-1 max-w-sm text-sm text-[#3c5072]">
                Choose a commuter from the left list or message a driver directly from any ride page.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="flex items-center justify-between gap-3 border-b border-[#d6e8f5] bg-white px-4 py-3.5 sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setMobileShowThread(false)}
                    aria-label="Back to conversations"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#b3cbe2] text-[#172a46] lg:hidden"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[#b3cbe2] bg-[#f2f7fc] text-[#172a46]">
                    <UserCircle2 className="h-5 w-5" aria-hidden="true" />
                  </span>

                  <div className="min-w-0">
                    {activeOtherId ? (
                      <Link
                        href={`/users/${activeOtherId}`}
                        className="block truncate font-display text-base font-bold text-[#172a46] hover:underline"
                      >
                        {activeOtherName}
                      </Link>
                    ) : (
                      <p className="truncate font-display text-base font-bold text-[#172a46]">
                        {activeOtherName}
                      </p>
                    )}
                    <p className="text-xs font-semibold text-[#5a6a84]">
                      {isOtherTyping ? (
                        <span className="text-[#1d7a46]">typing...</span>
                      ) : activeRideId ? (
                        <Link
                          href={`/rides/${activeRideId}`}
                          className="text-[#2563a8] hover:underline"
                        >
                          Linked to Ride #{activeRideId} →
                        </Link>
                      ) : (
                        "Verified @cuilahore commuter"
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {/* Messages Feed */}
              <div className="paper-grid flex-1 space-y-3 overflow-y-auto px-4 py-5 sm:px-6">
                {activeConvId && hasMoreByConv[activeConvId] && oldestMsgId && (
                  <div className="flex justify-center pb-2">
                    <button
                      type="button"
                      disabled={loadingHistoryConvId === activeConvId}
                      onClick={() => requestHistory(activeConvId, oldestMsgId)}
                      className="rounded-full border border-[#b3cbe2] bg-white px-3.5 py-1 text-xs font-semibold text-[#3c5072] hover:border-[#172a46] hover:text-[#172a46] disabled:opacity-50"
                    >
                      {loadingHistoryConvId === activeConvId
                        ? "Loading older messages..."
                        : "Load older messages"}
                    </button>
                  </div>
                )}

                {activeMessages.length === 0 ? (
                  <div className="mx-auto max-w-sm rounded-2xl border border-[#d6e8f5] bg-white/95 p-5 text-center text-xs text-[#5a6a84]">
                    {loadingHistoryConvId === activeConvId
                      ? "Loading message history..."
                      : "Say salam and confirm your exact pickup landmark or departure timing."}
                  </div>
                ) : (
                  activeMessages.map((msg) => {
                    const isMine = msg.sender_id === user.user_id;
                    return (
                      <div
                        key={msg.client_msg_id || msg.message_id}
                        className={cn(
                          "flex",
                          isMine ? "justify-end" : "justify-start"
                        )}
                      >
                        <div
                          className={cn(
                            "max-w-[80%] rounded-2xl px-4 py-2.5 text-sm shadow-xs sm:max-w-[70%]",
                            isMine
                              ? "rounded-br-sm bg-[#172a46] text-white"
                              : "rounded-bl-sm border border-[#b3cbe2] bg-white text-[#172a46]"
                          )}
                        >
                          <p className="whitespace-pre-wrap break-words leading-relaxed">
                            {msg.body}
                          </p>
                          <div
                            className={cn(
                              "mt-1 flex items-center justify-end gap-1 text-[10px] font-semibold",
                              isMine ? "text-white/70" : "text-[#5a6a84]"
                            )}
                          >
                            <span>{formatShortTime(msg.sent_at)}</span>
                            {isMine &&
                              (msg.pending ? (
                                <span>· Sending</span>
                              ) : msg.read_at ? (
                                <CheckCheck
                                  className="h-3.5 w-3.5 text-[#f7e64a]"
                                  aria-label="Read"
                                />
                              ) : msg.delivered_at ? (
                                <CheckCheck
                                  className="h-3.5 w-3.5 text-white/75"
                                  aria-label="Delivered"
                                />
                              ) : (
                                <Check
                                  className="h-3.5 w-3.5 text-white/75"
                                  aria-label="Sent"
                                />
                              ))}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Message Composer */}
              <form
                onSubmit={handleSend}
                className="flex items-end gap-2.5 border-t border-[#d6e8f5] bg-white p-3.5 sm:px-5"
              >
                <textarea
                  rows={1}
                  maxLength={2000}
                  value={draftBody}
                  onChange={(e) => handleDraftChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder={
                    connected
                      ? "Write a message... (Enter to send)"
                      : "Waiting for chat connection..."
                  }
                  className="max-h-28 min-h-[44px] flex-1 resize-none rounded-xl border border-[#b3cbe2] bg-[#f2f7fc]/50 px-3.5 py-2.5 text-sm text-[#172a46] placeholder:text-[#5a6a84]/75 focus:border-[#172a46] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!connected || !draftBody.trim()}
                  className="btn-press btn-hl-yellow inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-[#f7e64a] px-4 text-sm font-bold text-[#172a46] disabled:opacity-45"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
