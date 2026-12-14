"use client";

import { Check, CheckCheck, MessageCircle, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSubmitGuard, WriteButton } from "@/components/erp/WriteButton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useSendTicketMessage } from "@/hooks/use-tickets";
import {
  formatTicketTime,
  groupTicketMessages,
  isMessageReadByCounterpart,
  type TicketMessage,
} from "@/lib/tickets";
import { formatStaffCardName, initials, type Role } from "@/lib/users";
import { cn } from "@/lib/utils";

function ChatAvatar({
  name,
  photoUrl,
}: {
  name: string;
  photoUrl?: string | null;
}) {
  const photo = photoUrl?.trim() || "";
  return (
    <Avatar className="size-8 shrink-0 border border-slate-200/80 bg-gradient-navy dark:border-border">
      {photo ? <AvatarImage src={photo} alt={name} className="object-cover" /> : null}
      <AvatarFallback className="bg-gradient-navy text-[10px] font-semibold text-navy-foreground">
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}

function ReadReceipt({ read }: { read: boolean }) {
  if (read) {
    return (
      <span className="inline-flex items-center text-gold" title="Read" aria-label="Read">
        <CheckCheck className="size-3.5" strokeWidth={2.4} />
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center text-slate-400 dark:text-slate-500"
      title="Sent"
      aria-label="Sent"
    >
      <Check className="size-3.5" strokeWidth={2.4} />
    </span>
  );
}

export function TicketChat({
  ticketId,
  messages,
  actorUserId,
  actorRole,
  counterpartLastReadAt,
  disabled,
  loading,
}: {
  ticketId: string;
  messages: TicketMessage[];
  actorUserId: string;
  actorRole: Role;
  counterpartLastReadAt?: string | null;
  disabled?: boolean;
  loading?: boolean;
}) {
  const sendMessage = useSendTicketMessage(actorUserId);
  const guard = useSubmitGuard(sendMessage.isPending);
  const [body, setBody] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const openedFor = useRef<string | null>(null);
  const lastMessageId = messages[messages.length - 1]?.id ?? "none";
  const groups = groupTicketMessages(messages);

  useEffect(() => {
    openedFor.current = null;
    setBody("");
  }, [ticketId]);

  useEffect(() => {
    const node = scroller.current;
    if (!node) return;
    const firstOpen = openedFor.current !== ticketId;
    openedFor.current = ticketId;
    const frame = requestAnimationFrame(() => {
      node.scrollTo({
        top: node.scrollHeight,
        behavior: firstOpen ? "auto" : "smooth",
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [lastMessageId, ticketId, messages.length, loading]);

  const submit = async () => {
    const next = body.trim();
    if (!next || sendMessage.isPending || disabled) return;
    try {
      await sendMessage.mutateAsync({
        id: ticketId,
        body: next,
        senderId: actorUserId,
        actorRole,
      });
      setBody("");
    } catch {
      // toast handled by mutation
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white/70 dark:border-border dark:bg-card/80">
      <div className="border-b px-4 py-2.5">
        <p className="font-sans text-sm font-semibold text-slate-900 dark:text-slate-100">Live chat</p>
        <p className="font-sans text-[11px] text-slate-500">Opener and DI only · refreshes automatically</p>
      </div>
      <div ref={scroller} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {loading ? (
          <div className="h-full min-h-[180px] animate-pulse rounded-xl bg-muted" />
        ) : messages.length === 0 ? (
          <div className="flex h-full min-h-[180px] flex-col items-center justify-center gap-2 px-6 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-muted text-steel dark:text-primary">
              <MessageCircle className="size-5" />
            </span>
            <p className="font-sans text-sm font-medium text-slate-800 dark:text-slate-100">No messages yet</p>
            <p className="font-sans text-xs text-slate-500">
              Start the conversation. New replies will appear here automatically.
            </p>
          </div>
        ) : (
          groups.map((group) => {
            const first = group[0];
            const last = group[group.length - 1];
            if (!first || !last) return null;
            const mine = first.senderId === actorUserId;
            const lastRead = mine && isMessageReadByCounterpart(last.createdAt, counterpartLastReadAt);
            return (
              <div key={first.id} className={cn("flex gap-2", mine && "flex-row-reverse")}>
                <ChatAvatar
                  name={formatStaffCardName(first.sender)}
                  photoUrl={first.sender.profileImageUrl}
                />
                <div className={cn("max-w-[80%] space-y-1", mine && "text-right")}>
                  <p className="font-sans text-[11px] text-slate-500">
                    {formatStaffCardName(first.sender)}
                  </p>
                  {group.map((message) => (
                    <div
                      key={message.id}
                      className={cn(
                        "rounded-2xl px-3 py-2 text-left text-sm",
                        mine
                          ? "bg-navy text-navy-foreground"
                          : "bg-muted text-slate-800 dark:text-slate-100",
                      )}
                    >
                      {message.body}
                    </div>
                  ))}
                  <p
                    className={cn(
                      "flex items-center gap-1 font-sans text-[10px] text-slate-400",
                      mine && "justify-end",
                    )}
                  >
                    <span>{formatTicketTime(last.createdAt)}</span>
                    {mine ? <ReadReceipt read={lastRead} /> : null}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>
      <form
        className="flex gap-2 border-t p-3"
        onSubmit={(event) => {
          event.preventDefault();
          void guard.run(submit);
        }}
      >
        <input
          value={body}
          disabled={disabled || guard.pending}
          onChange={(event) => setBody(event.target.value)}
          placeholder={disabled ? "Chat is closed" : "Write a message…"}
          className="h-10 flex-1 rounded-lg border border-input bg-card px-3 text-sm outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
        />
        <WriteButton
          type="button"
          spinner="replace"
          guard={guard}
          pending={guard.pending}
          disabled={disabled || !body.trim()}
          onClick={() => submit()}
          className="btn-primary grid size-10 place-items-center rounded-lg transition-transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          aria-label="Send message"
        >
          <Send className="size-4" />
        </WriteButton>
      </form>
    </div>
  );
}
