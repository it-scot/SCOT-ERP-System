import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { notificationKeys } from "@/hooks/use-notifications";
import {
  assignTicket,
  createTicket,
  fetchAvailableTicketStaff,
  fetchTicket,
  fetchTicketBoard,
  fetchTicketSummary,
  fetchTickets,
  fetchTicketsPage,
  markTicketRead,
  sendTicketMessage,
  submitTicketFeedback,
  updateTicketPriority,
  updateTicketQueueNumber,
  updateTicketSolvingType,
  updateTicketStatus,
  type CreateTicketPayload,
  type TicketDetail,
  type TicketListItem,
  type TicketPriority,
  type TicketSolvingType,
  type TicketStatus,
  formatAssignees,
  type TicketsFilters,
} from "@/lib/tickets";
import type { Role } from "@/lib/users";

export const ticketKeys = {
  all: ["tickets"] as const,
  list: (filters: TicketsFilters) => ["tickets", "list", filters] as const,
  page: (filters: TicketsFilters & { page: number; limit: number }) =>
    ["tickets", "page", filters] as const,
  detail: (id: string, actorUserId: string) => ["tickets", "detail", id, actorUserId] as const,
  summary: (actorUserId: string) => ["tickets", "summary", actorUserId] as const,
  board: (actorUserId: string) => ["tickets", "board", actorUserId] as const,
  staff: (ticketId: string) => ["tickets", "staff", ticketId] as const,
};

function invalidateTicketViews(
  queryClient: ReturnType<typeof useQueryClient>,
  actorUserId?: string,
) {
  void queryClient.invalidateQueries({ queryKey: ticketKeys.all });
  void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
  if (actorUserId) {
    void queryClient.invalidateQueries({ queryKey: ticketKeys.summary(actorUserId) });
  }
}

function isActorTicketListQuery(queryKey: readonly unknown[], actorUserId: string) {
  if (queryKey[0] !== "tickets" || queryKey[1] !== "list") return false;
  const filters = queryKey[2] as TicketsFilters | undefined;
  return filters?.actorUserId === actorUserId;
}

function patchActorTicketLists(
  queryClient: ReturnType<typeof useQueryClient>,
  actorUserId: string,
  patch: (item: TicketListItem) => TicketListItem,
) {
  queryClient.setQueriesData<TicketListItem[]>(
    {
      predicate: (query) => isActorTicketListQuery(query.queryKey, actorUserId),
    },
    (current) => {
      if (!Array.isArray(current)) return current;
      return current.map(patch);
    },
  );
}

export function useTickets(filters: TicketsFilters | null) {
  return useQuery({
    queryKey: ticketKeys.list(filters ?? { actorUserId: "", actorRole: "EMPLOYEE" }),
    queryFn: () => fetchTickets(filters!),
    enabled: Boolean(filters?.actorUserId && filters.actorRole),
    // Live ticket updates arrive via Socket.IO; keep a 2m fallback poll.
    refetchInterval: 120_000,
  });
}

export function useTicketsPage(
  filters: (TicketsFilters & { page: number; limit: number }) | null,
) {
  return useQuery({
    queryKey: ticketKeys.page(
      filters ?? { actorUserId: "", actorRole: "EMPLOYEE", page: 1, limit: 20 },
    ),
    queryFn: () => fetchTicketsPage(filters!),
    enabled: Boolean(filters?.actorUserId && filters.actorRole),
    refetchInterval: 120_000,
    placeholderData: (previous) => previous,
  });
}

export function useTicket(
  id: string | null,
  actorUserId: string | null,
  actorRole: Role | null,
) {
  return useQuery({
    queryKey: ticketKeys.detail(id ?? "", actorUserId ?? ""),
    queryFn: () => fetchTicket(id!, actorUserId!, actorRole!),
    enabled: Boolean(id && actorUserId && actorRole),
    refetchInterval: 60_000,
  });
}

export function useTicketBoard(actorUserId: string | null, actorRole: Role | null) {
  return useQuery({
    queryKey: ticketKeys.board(actorUserId ?? ""),
    queryFn: () => fetchTicketBoard(actorUserId!, actorRole!),
    enabled: Boolean(actorUserId && actorRole),
    refetchInterval: 120_000,
  });
}

export function useAvailableTicketStaff(
  actorUserId: string | null,
  actorRole: Role | null,
  ticketId: string | null,
) {
  return useQuery({
    queryKey: ticketKeys.staff(ticketId ?? ""),
    queryFn: () => fetchAvailableTicketStaff(actorUserId!, actorRole!, ticketId ?? undefined),
    enabled: Boolean(actorUserId && actorRole === "DI" && ticketId),
  });
}

export function useTicketSummary(actorUserId: string | null, actorRole: Role | null) {
  return useQuery({
    queryKey: ticketKeys.summary(actorUserId ?? ""),
    queryFn: () => fetchTicketSummary(actorUserId!, actorRole!),
    enabled: Boolean(actorUserId && actorRole === "DI"),
    refetchInterval: 120_000,
  });
}

export function useCreateTicket(actorUserId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateTicketPayload) => createTicket(payload),
    onSuccess: (ticket) => {
      invalidateTicketViews(queryClient, actorUserId ?? undefined);
      toast.success(`Ticket ${ticket.ticketNo} raised`);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not raise ticket");
    },
  });
}

export function useUpdateTicketStatus(actorUserId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: {
      id: string;
      status: TicketStatus;
      actorUserId: string;
      actorRole: Role;
    }) =>
      updateTicketStatus(payload.id, {
        status: payload.status,
        actorUserId: payload.actorUserId,
        actorRole: payload.actorRole,
      }),
    onSuccess: (ticket) => {
      if (actorUserId) {
        queryClient.setQueryData(ticketKeys.detail(ticket.id, actorUserId), ticket);
      }
      invalidateTicketViews(queryClient, actorUserId ?? undefined);
      toast.success(`${ticket.ticketNo} moved to ${ticket.status.replace("_", " ").toLowerCase()}`);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update status");
    },
  });
}

export function useAssignTicket(actorUserId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: {
      id: string;
      assigneeIds: string[];
      actorUserId: string;
      actorRole: Role;
    }) =>
      assignTicket(payload.id, {
        assigneeIds: payload.assigneeIds,
        actorUserId: payload.actorUserId,
        actorRole: payload.actorRole,
      }),
    onSuccess: (ticket) => {
      if (actorUserId) {
        queryClient.setQueryData(ticketKeys.detail(ticket.id, actorUserId), ticket);
      }
      invalidateTicketViews(queryClient, actorUserId ?? undefined);
      toast.success(
        ticket.assignees.length > 0
          ? `${ticket.ticketNo} assigned to ${formatAssignees(ticket.assignees)}`
          : `${ticket.ticketNo} unassigned`,
      );
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not assign technicians");
    },
  });
}

export function useUpdateTicketPriority(actorUserId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: {
      id: string;
      priority: TicketPriority;
      actorUserId: string;
      actorRole: Role;
    }) =>
      updateTicketPriority(payload.id, {
        priority: payload.priority,
        actorUserId: payload.actorUserId,
        actorRole: payload.actorRole,
      }),
    onSuccess: (ticket) => {
      if (actorUserId) {
        queryClient.setQueryData(ticketKeys.detail(ticket.id, actorUserId), ticket);
      }
      invalidateTicketViews(queryClient, actorUserId ?? undefined);
      toast.success(`${ticket.ticketNo} priority set to ${ticket.priority.toLowerCase()}`);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update priority");
    },
  });
}

export function useUpdateTicketQueue(actorUserId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: {
      id: string;
      queueNumber: number;
      actorUserId: string;
      actorRole: Role;
    }) =>
      updateTicketQueueNumber(payload.id, {
        queueNumber: payload.queueNumber,
        actorUserId: payload.actorUserId,
        actorRole: payload.actorRole,
      }),
    onSuccess: (ticket) => {
      if (actorUserId) {
        queryClient.setQueryData(ticketKeys.detail(ticket.id, actorUserId), ticket);
      }
      invalidateTicketViews(queryClient, actorUserId ?? undefined);
      toast.success(
        ticket.queueNumber != null
          ? `${ticket.ticketNo} moved to queue #${ticket.queueNumber}`
          : `${ticket.ticketNo} left the queue`,
      );
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update queue number");
    },
  });
}

export function useUpdateSolvingType(actorUserId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: {
      id: string;
      solvingType: TicketSolvingType;
      actorUserId: string;
      actorRole: Role;
    }) =>
      updateTicketSolvingType(payload.id, {
        solvingType: payload.solvingType,
        actorUserId: payload.actorUserId,
        actorRole: payload.actorRole,
      }),
    onSuccess: (ticket) => {
      if (actorUserId) {
        queryClient.setQueryData(ticketKeys.detail(ticket.id, actorUserId), ticket);
      }
      invalidateTicketViews(queryClient, actorUserId ?? undefined);
      toast.success(
        `${ticket.ticketNo} set to ${ticket.solvingType === "ONSITE" ? "On-site" : "Remote"}`,
      );
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not update solving type");
    },
  });
}

export function useMarkTicketRead(actorUserId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: { id: string; actorUserId: string; actorRole: Role }) =>
      markTicketRead(payload.id, {
        actorUserId: payload.actorUserId,
        actorRole: payload.actorRole,
      }),
    onMutate: (payload) => {
      if (!actorUserId) return;
      patchActorTicketLists(queryClient, actorUserId, (item) =>
        item.id === payload.id ? { ...item, unreadCount: 0 } : item,
      );
    },
    onSuccess: (ticket) => {
      if (actorUserId) {
        queryClient.setQueryData(ticketKeys.detail(ticket.id, actorUserId), ticket);
        patchActorTicketLists(queryClient, actorUserId, (item) =>
          item.id === ticket.id
            ? { ...item, unreadCount: 0, lastMessage: ticket.lastMessage }
            : item,
        );
      }
      void queryClient.invalidateQueries({ queryKey: ticketKeys.all });
    },
  });
}

export function useSendTicketMessage(actorUserId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: {
      id: string;
      body: string;
      senderId: string;
      actorRole: Role;
    }) =>
      sendTicketMessage(payload.id, {
        body: payload.body,
        senderId: payload.senderId,
        actorRole: payload.actorRole,
      }),
    onSuccess: (ticket) => {
      if (actorUserId) {
        queryClient.setQueryData(ticketKeys.detail(ticket.id, actorUserId), ticket);
      }
      void queryClient.invalidateQueries({ queryKey: ticketKeys.all });
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not send message");
    },
  });
}

export function useSubmitTicketFeedback(actorUserId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: {
      id: string;
      issueFixed: boolean;
      rating: number;
      comment?: string;
      submittedById: string;
      actorRole: Role;
    }) =>
      submitTicketFeedback(payload.id, {
        issueFixed: payload.issueFixed,
        rating: payload.rating,
        comment: payload.comment,
        submittedById: payload.submittedById,
        actorRole: payload.actorRole,
      }),
    onSuccess: (ticket) => {
      if (actorUserId) {
        queryClient.setQueryData<TicketDetail>(ticketKeys.detail(ticket.id, actorUserId), ticket);
      }
      invalidateTicketViews(queryClient, actorUserId ?? undefined);
      toast.success(
        ticket.status === "CLOSED"
          ? "Thanks — this ticket is now closed"
          : "Ticket reopened and sent back to DI",
      );
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not submit feedback");
    },
  });
}
