import { OrganizationExport } from "@roadvant/api-client";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";

/** Fetches a short-lived link to a ready export and starts the download. */
export function useDownloadExport() {
  return useMutation({
    mutationFn: async (exportId: string) => {
      const { data } = await OrganizationExport.downloadUrl({
        path: { exportId },
        throwOnError: true,
      });

      return data;
    },
    onError: (error) => {
      toast.error(error.message);
    },
    onSuccess: ({ url }) => {
      window.location.assign(url);
    },
  });
}
