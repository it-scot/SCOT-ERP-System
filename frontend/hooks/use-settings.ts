import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  fetchSettings,
  patchBookingLeadTimes,
  patchSettings,
  type BookingLeadTimes,
  type SystemSettings,
  type UpdateSettingsPayload,
} from "@/lib/settings";

export const settingsKeys = {
  all: ["settings"] as const,
};

export function useSettings() {
  return useQuery({
    queryKey: settingsKeys.all,
    queryFn: fetchSettings,
    // Settings (logo, policy PDF, upload limits) change rarely; cache for 10m to avoid re-fetching across 27 consumers.
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
  });
}

export function useUpdateSettings() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateSettingsPayload) => patchSettings(payload),
    onSuccess: (data, payload) => {
      queryClient.setQueryData(settingsKeys.all, data);
      if (payload.otConfirmationMinutes !== undefined) {
        void queryClient.invalidateQueries({ queryKey: ["attendance"] });
      }
      toast.success(
        payload.otConfirmationMinutes !== undefined
          ? "OT confirmation interval saved"
          : payload.campusLogoUrl !== undefined
            ? "Campus logo saved"
            : payload.leavePolicyPdfUrl !== undefined
              ? payload.leavePolicyPdfUrl
                ? "Leave policy PDF saved"
                : "Leave policy PDF removed"
              : "Upload limits saved",
      );
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not save settings");
    },
  });
}

export function useUpdateBookingLeadTimes() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: BookingLeadTimes & { actorRole: UpdateSettingsPayload["actorRole"] }) =>
      patchBookingLeadTimes(payload),
    onSuccess: (data) => {
      queryClient.setQueryData<SystemSettings>(settingsKeys.all, (current) =>
        current ? { ...current, ...data } : current,
      );
      toast.success("Booking lead times saved");
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Could not save booking lead times");
    },
  });
}
