import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  completeStaffRequest,
  confirmAdminHandover,
  confirmItHandover,
  completeWorkHandover,
  createHrMeeting,
  createStaffRequest,
  fetchCampusCalendar,
  fetchEligibility,
  fetchHrMeetingAvailability,
  fetchHandoverAssets,
  fetchMyRequests,
  fetchResignations,
  fetchStaffRequestFile,
  fetchStaffRequestFiles,
  fetchStaffRequestInbox,
  initiateWorkHandover,
  submitResignation,
  uploadStaffRequestDocument,
  withdrawResignation,
  type StaffRequestType,
} from "@/lib/staff-requests";
import type { Role } from "@/lib/users";
import { ApiError } from "@/lib/api";
import { assetKeys } from "@/hooks/use-assets";
import { bookingKeys } from "@/hooks/use-bookings";
import type {
  ResignationRecord,
  StaffRequestDocumentMeta,
  StaffRequestInboxGroup,
  StaffRequestRecord,
} from "@/lib/staff-requests";

export const staffRequestKeys = {
  all: ["staff-requests"] as const,
  eligibility: (userId: string) => ["staff-requests", "eligibility", userId] as const,
  mine: (userId: string) => ["staff-requests", "mine", userId] as const,
  inbox: (userId: string) => ["staff-requests", "inbox", userId] as const,
  files: (userId: string) => ["staff-requests", "files", userId] as const,
  resignations: (userId: string, role: string) =>
    ["staff-requests", "resignations", userId, role] as const,
  assets: (id: string, kind: string) => ["staff-requests", "assets", id, kind] as const,
  calendar: (userId: string, from: string, to: string) =>
    ["staff-requests", "calendar", userId, from, to] as const,
  availability: (userId: string, date: string) =>
    ["staff-requests", "hr-meeting-availability", userId, date] as const,
};

function fail(error: unknown) {
  toast.error(error instanceof ApiError ? error.message : "Something went wrong");
}

function invalidate(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: staffRequestKeys.all });
}

export function useEligibility(userId: string | null) {
  return useQuery({
    queryKey: staffRequestKeys.eligibility(userId ?? ""),
    queryFn: () => fetchEligibility(userId!),
    enabled: Boolean(userId),
  });
}

export function useMyRequests(userId: string | null) {
  return useQuery({
    queryKey: staffRequestKeys.mine(userId ?? ""),
    queryFn: () => fetchMyRequests(userId!),
    enabled: Boolean(userId),
    staleTime: 30_000,
  });
}

export function useStaffRequestInbox(userId: string | null, role: Role | null) {
  return useQuery({
    queryKey: staffRequestKeys.inbox(userId ?? ""),
    queryFn: () => fetchStaffRequestInbox(userId!, role!),
    enabled: Boolean(userId) && role === "HR",
    staleTime: 30_000,
  });
}

export function useResignations(userId: string | null, role: Role | null) {
  return useQuery({
    queryKey: staffRequestKeys.resignations(userId ?? "", role ?? ""),
    queryFn: () => fetchResignations(userId!, role!),
    enabled: Boolean(userId) && Boolean(role),
    staleTime: 30_000,
  });
}

export function useHandoverAssets(
  id: string | null,
  userId: string | null,
  kind: "admin" | "it",
  enabled: boolean,
) {
  return useQuery({
    queryKey: staffRequestKeys.assets(id ?? "", kind),
    queryFn: () => fetchHandoverAssets(id!, userId!, kind),
    enabled: Boolean(id) && Boolean(userId) && enabled,
  });
}

export function useCampusCalendar(userId: string | null, from: string, to: string) {
  return useQuery({
    queryKey: staffRequestKeys.calendar(userId ?? "", from, to),
    queryFn: () => fetchCampusCalendar(userId!, from, to),
    enabled: Boolean(userId),
    staleTime: 60_000,
  });
}

export function useCreateStaffRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createStaffRequest,
    onSuccess: () => {
      toast.success("Request submitted");
      invalidate(queryClient);
    },
    onError: fail,
  });
}

export function useStaffRequestFiles(
  userId: string | null,
  actorId: string | null,
  actorRole: Role | null,
) {
  return useQuery({
    queryKey: staffRequestKeys.files(userId ?? ""),
    queryFn: () => fetchStaffRequestFiles(actorId!, actorRole!, userId!),
    enabled: Boolean(userId) && Boolean(actorId) && Boolean(actorRole),
  });
}

export function useUploadStaffRequestDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      actorUserId,
      actorRole,
      fileUrl,
      fileName,
    }: {
      id: string;
      actorUserId: string;
      actorRole: Role;
      fileUrl: string;
      fileName: string;
    }) =>
      uploadStaffRequestDocument(id, {
        actorUserId,
        actorRole,
        fileUrl,
        fileName,
      }),
    onSuccess: (created: StaffRequestDocumentMeta, variables) => {
      toast.success("Document submitted and handed over to employee's Profile → Files");
      queryClient.setQueriesData<StaffRequestInboxGroup[]>(
        { queryKey: ["staff-requests", "inbox"] },
        (current) =>
          current
            ? current.map((group) => ({
                ...group,
                requests: group.requests.map((req) =>
                  req.id === variables.id
                    ? {
                        ...req,
                        status: "COMPLETED",
                        documents: [created, ...(req.documents ?? [])],
                      }
                    : req,
                ),
              }))
            : current,
      );
      void queryClient.invalidateQueries({
        queryKey: ["staff-requests", "files"],
      });
    },
    onError: fail,
  });
}

export async function downloadStaffRequestFile(
  id: string,
  actorUserId: string,
  actorRole: Role,
) {
  return fetchStaffRequestFile(id, actorUserId, actorRole);
}

export function useCompleteStaffRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; actorUserId: string; actorRole: Role }) =>
      completeStaffRequest(input.id, input.actorUserId, input.actorRole),
    onSuccess: (updated: StaffRequestRecord, variables) => {
      toast.success("Request marked completed");
      queryClient.setQueriesData<StaffRequestInboxGroup[]>(
        { queryKey: ["staff-requests", "inbox"] },
        (current) =>
          current
            ? current.map((group) => ({
                ...group,
                requests: group.requests.map((req) =>
                  req.id === variables.id
                    ? { ...req, status: updated?.status ?? "COMPLETED" }
                    : req,
                ),
              }))
            : current,
      );
    },
    onError: fail,
  });
}

export function useHrMeetingAvailability(userId: string | null, date: string | null) {
  return useQuery({
    queryKey: staffRequestKeys.availability(userId ?? "", date ?? ""),
    queryFn: () => fetchHrMeetingAvailability(userId!, date!),
    enabled: Boolean(userId) && Boolean(date),
    staleTime: 15_000,
  });
}

export function useCreateHrMeeting() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createHrMeeting,
    onSuccess: () => {
      toast.success("HR meeting booked in the Boardroom");
      invalidate(queryClient);
      void queryClient.invalidateQueries({ queryKey: bookingKeys.all });
      void queryClient.invalidateQueries({
        queryKey: ["staff-requests", "hr-meeting-availability"],
      });
    },
    onError: fail,
  });
}

export function useSubmitResignation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: submitResignation,
    onSuccess: () => {
      toast.success("Resignation request submitted");
      invalidate(queryClient);
    },
    onError: fail,
  });
}

export function useWithdrawResignation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; userId: string; reason: string }) =>
      withdrawResignation(input.id, input.userId, input.reason),
    onSuccess: () => {
      toast.success("Resignation withdrawn");
      invalidate(queryClient);
    },
    onError: fail,
  });
}

function patchResignationInCache(
  queryClient: ReturnType<typeof useQueryClient>,
  updated: ResignationRecord | undefined,
) {
  if (!updated) {
    invalidate(queryClient);
    return;
  }
  queryClient.setQueriesData<ResignationRecord[]>(
    { queryKey: ["staff-requests", "resignations"] },
    (current) =>
      current
        ? current.map((row) => (row.id === updated.id ? { ...row, ...updated } : row))
        : current,
  );
  queryClient.setQueriesData<{ resignation?: ResignationRecord | null }>(
    { queryKey: ["staff-requests", "mine"] },
    (current) =>
      current?.resignation?.id === updated.id
        ? { ...current, resignation: { ...current.resignation, ...updated } }
        : current,
  );
}

export function useWorkHandover() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      id: string;
      actorUserId: string;
      actorRole: Role;
      complete?: boolean;
    }) =>
      input.complete
        ? completeWorkHandover(input.id, input.actorUserId, input.actorRole)
        : initiateWorkHandover(input.id, input.actorUserId, input.actorRole),
    onSuccess: (updated, input) => {
      toast.success(input.complete ? "Work handover completed" : "Work handover started");
      patchResignationInCache(queryClient, updated);
    },
    onError: fail,
  });
}

export function useConfirmHandover() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      id: string;
      actorUserId: string;
      actorRole: Role;
      kind: "admin" | "it";
      items: Array<{ assignmentId: string; returned: boolean; notes?: string }>;
    }) =>
      input.kind === "admin"
        ? confirmAdminHandover(input.id, input.actorUserId, input.actorRole, input.items)
        : confirmItHandover(input.id, input.actorUserId, input.actorRole, input.items),
    onSuccess: (updated, input) => {
      toast.success(
        input.kind === "admin"
          ? "Administration handover confirmed"
          : "IT handover confirmed",
      );
      patchResignationInCache(queryClient, updated);
      void queryClient.invalidateQueries({ queryKey: assetKeys.all });
    },
    onError: fail,
  });
}

export type { StaffRequestType };
