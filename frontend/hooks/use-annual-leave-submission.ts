"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError } from "@/lib/api";
import {
  approveAnnualLeaveSubmission,
  fetchAnnualLeaveWindow,
  fetchHrAnnualLeaveSubmissions,
  fetchMyAnnualLeavePlan,
  openAnnualLeaveWindow,
  rejectAnnualLeaveSubmission,
  submitAnnualLeavePlan,
  type AnnualLeaveSubmissionStatus,
} from "@/lib/annual-leave-submission";

function apiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export const annualLeavePlanKeys = {
  all: ["annual-leave-submissions"] as const,
  window: (year?: number) => [...annualLeavePlanKeys.all, "window", year ?? "next"] as const,
  mine: (userId: string | null, year?: number) =>
    [...annualLeavePlanKeys.all, "mine", userId, year ?? "next"] as const,
  hrList: (actorUserId: string | null, year?: number, status?: AnnualLeaveSubmissionStatus) =>
    [...annualLeavePlanKeys.all, "hr-list", actorUserId, year ?? "next", status ?? "ALL"] as const,
};

export function useAnnualLeaveWindow(targetYear?: number) {
  return useQuery({
    queryKey: annualLeavePlanKeys.window(targetYear),
    queryFn: () => fetchAnnualLeaveWindow(targetYear),
    staleTime: 60_000,
  });
}

export function useMyAnnualLeavePlan(userId: string | null, targetYear?: number) {
  return useQuery({
    queryKey: annualLeavePlanKeys.mine(userId, targetYear),
    queryFn: () => fetchMyAnnualLeavePlan(userId!, targetYear),
    enabled: Boolean(userId),
    staleTime: 30_000,
  });
}

export function useHrAnnualLeaveSubmissions(
  actorUserId: string | null,
  targetYear?: number,
  status?: AnnualLeaveSubmissionStatus,
) {
  return useQuery({
    queryKey: annualLeavePlanKeys.hrList(actorUserId, targetYear, status),
    queryFn: () => fetchHrAnnualLeaveSubmissions(actorUserId!, targetYear, status),
    enabled: Boolean(actorUserId),
    staleTime: 30_000,
  });
}

export function useOpenAnnualLeaveWindow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: openAnnualLeaveWindow,
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: annualLeavePlanKeys.all });
      if (res.notifiedCount > 0) {
        toast.success(
          `${res.targetYear} annual leave submission opened — ${res.notifiedCount} employee${res.notifiedCount === 1 ? "" : "s"} notified`,
        );
      } else if (res.window.isOpen) {
        toast.success(`${res.targetYear} annual leave deadline updated`);
      } else {
        toast.success(`${res.targetYear} annual leave submission closed`);
      }
    },
    onError: (err) => toast.error(apiErrorMessage(err, "Could not update submission window")),
  });
}

export function useSubmitAnnualLeavePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: submitAnnualLeavePlan,
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: annualLeavePlanKeys.all });
      toast.success(
        `${res.targetYear} annual leave submitted (${res.totalDays} day${res.totalDays === 1 ? "" : "s"}) for HR review`,
      );
    },
    onError: (err) => toast.error(apiErrorMessage(err, "Could not submit annual leave")),
  });
}

export function useApproveAnnualLeaveSubmission() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, actorUserId }: { id: string; actorUserId: string }) =>
      approveAnnualLeaveSubmission(id, { actorUserId, actorRole: "HR" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: annualLeavePlanKeys.all });
      toast.success("Annual leave submission approved");
    },
    onError: (err) => toast.error(apiErrorMessage(err, "Could not approve submission")),
  });
}

export function useRejectAnnualLeaveSubmission() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      actorUserId,
      rejectionReason,
    }: {
      id: string;
      actorUserId: string;
      rejectionReason: string;
    }) =>
      rejectAnnualLeaveSubmission(id, {
        actorUserId,
        actorRole: "HR",
        rejectionReason,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: annualLeavePlanKeys.all });
      toast.success("Submission rejected — employee notified to resubmit");
    },
    onError: (err) => toast.error(apiErrorMessage(err, "Could not reject submission")),
  });
}
