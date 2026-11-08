import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { fetchSettings, patchSettings, type UpdateSettingsPayload } from "@/lib/settings";

export const settingsKeys = {
  all: ["settings"] as const,
};

export function useSettings() {
  return useQuery({
    queryKey: settingsKeys.all,
    queryFn: fetchSettings,
  });
}

export function useUpdateSettings() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateSettingsPayload) => patchSettings(payload),
    onSuccess: (data, payload) => {
      queryClient.setQueryData(settingsKeys.all, data);
      toast.success(
        payload.campusLogoUrl !== undefined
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
