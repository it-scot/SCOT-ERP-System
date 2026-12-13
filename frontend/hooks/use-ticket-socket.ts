"use client";

import type { QueryClient } from "@tanstack/react-query";
import type { Socket } from "socket.io-client";
import { toast } from "sonner";
import { ticketKeys } from "@/hooks/use-tickets";
import type { TicketDetail, TicketListItem, TicketMessage, TicketStatus } from "@/lib/tickets";
import { formatStaffCardName } from "@/lib/users";

type TicketLivePayload = {
  ticketId: string;
  ticketNo: string;
  title: string;
  status: TicketStatus;
  priority: TicketListItem["priority"];
  queueNumber: number | null;
  createdById: string;
  assigneeIds: string[];
  updatedAt: string;
  message?: TicketMessage;
  assigneeId?: string;
};

function readString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function isPayload(value: unknown): value is TicketLivePayload {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<TicketLivePayload>;
  return (
    typeof row.ticketId === "string" &&
    typeof row.ticketNo === "string" &&
    typeof row.title === "string" &&
    typeof row.status === "string" &&
    typeof row.updatedAt === "string"
  );
}

function isMessage(value: unknown): value is TicketMessage {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<TicketMessage>;
  return (
    typeof row.id === "string" &&
    typeof row.body === "string" &&
    typeof row.createdAt === "string" &&
    typeof row.senderId === "string" &&
    !!row.sender &&
    typeof row.sender.id === "string" &&
    typeof row.sender.fullName === "string"
  );
}

function refreshTickets(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ticketKeys.all });
}

function patchLists(queryClient: QueryClient, userId: string, payload: TicketLivePayload) {
  queryClient.setQueriesData<TicketListItem[]>(
    {
      predicate: (query) => {
        if (query.queryKey[0] !== "tickets" || query.queryKey[1] !== "list") return false;
        const filters = query.queryKey[2] as { actorUserId?: string } | undefined;
        return filters?.actorUserId === userId;
      },
    },
    (current) => {
      if (!Array.isArray(current)) return current;
      return current.map((item) =>
        item.id === payload.ticketId
          ? {
              ...item,
              status: payload.status,
              priority: payload.priority ?? item.priority,
              queueNumber: payload.queueNumber ?? item.queueNumber,
              updatedAt: payload.updatedAt,
            }
          : item,
      );
    },
  );
}

function appendMessage(queryClient: QueryClient, userId: string, payload: TicketLivePayload) {
  const message = payload.message;
  if (!message || !isMessage(message)) return;
  const watching = queryClient.getQueryData<TicketDetail>(ticketKeys.detail(payload.ticketId, userId));

  queryClient.setQueryData<TicketDetail>(ticketKeys.detail(payload.ticketId, userId), (current) => {
    if (!current || current.messages.some((item) => item.id === message.id)) return current;
    return {
      ...current,
      messages: [...current.messages, message],
      status: payload.status,
      updatedAt: payload.updatedAt,
      lastMessage: {
        id: message.id,
        body: message.body,
        createdAt: message.createdAt,
        senderId: message.senderId,
        senderName: formatStaffCardName(message.sender),
      },
      _count: { messages: current._count.messages + 1 },
    };
  });

  queryClient.setQueriesData<TicketListItem[]>(
    {
      predicate: (query) => {
        if (query.queryKey[0] !== "tickets" || query.queryKey[1] !== "list") return false;
        const filters = query.queryKey[2] as { actorUserId?: string } | undefined;
        return filters?.actorUserId === userId;
      },
    },
    (current) => {
      if (!Array.isArray(current)) return current;
      return current.map((item) => {
        if (item.id !== payload.ticketId) return item;
        if (item.lastMessage?.id === message.id) return item;
        const fromOther = message.senderId !== userId && !watching;
        return {
          ...item,
          status: payload.status,
          updatedAt: payload.updatedAt,
          lastMessage: {
            id: message.id,
            body: message.body,
            createdAt: message.createdAt,
            senderId: message.senderId,
            senderName: formatStaffCardName(message.sender),
          },
          unreadCount: item.unreadCount + (fromOther ? 1 : 0),
          _count: { messages: item._count.messages + 1 },
        };
      });
    },
  );
}

/**
 * Listens on the dashboard socket. Polling stays in the ticket queries.
 * Returns the unsubscribe function.
 */
export function bindTicketRealtime(socket: Socket, queryClient: QueryClient, userId: string) {
  const onCreated = (payload: unknown) => {
    try {
      if (!isPayload(payload)) return;
      refreshTickets(queryClient);
    } catch {
      refreshTickets(queryClient);
    }
  };

  const onUpdated = (payload: unknown) => {
    try {
      if (!isPayload(payload)) {
        refreshTickets(queryClient);
        return;
      }
      patchLists(queryClient, userId, payload);
      refreshTickets(queryClient);
    } catch {
      refreshTickets(queryClient);
    }
  };

  const onMessage = (payload: unknown) => {
    try {
      if (!isPayload(payload)) {
        refreshTickets(queryClient);
        return;
      }
      appendMessage(queryClient, userId, payload);
      refreshTickets(queryClient);
    } catch {
      refreshTickets(queryClient);
    }
  };

  const onAssigned = (payload: unknown) => {
    try {
      if (!isPayload(payload)) return;
      const assigneeId = readString(payload.assigneeId);
      if (assigneeId === userId) {
        toast(`Assigned to ${payload.ticketNo}`, {
          id: `ticket-assigned-${payload.ticketId}`,
          description: payload.title,
        });
      }
      refreshTickets(queryClient);
    } catch {
      refreshTickets(queryClient);
    }
  };

  socket.on("ticket.created", onCreated);
  socket.on("ticket.updated", onUpdated);
  socket.on("ticket.message", onMessage);
  socket.on("ticket.assigned", onAssigned);

  return () => {
    socket.off("ticket.created", onCreated);
    socket.off("ticket.updated", onUpdated);
    socket.off("ticket.message", onMessage);
    socket.off("ticket.assigned", onAssigned);
  };
}
