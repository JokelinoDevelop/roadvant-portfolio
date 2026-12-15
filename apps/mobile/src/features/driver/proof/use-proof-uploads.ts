import { useEffect, useState } from "react";
import { Platform } from "react-native";

import { logger } from "@/lib/logger";

import type { ProofUpload } from "../tracking/storage/proof-upload-store";
import { proofUploadStore } from "../tracking/storage/tracking-database";

/** Live view of this account's queued proof for one delivery. */
export function useProofUploads(accountId: string, requestId: string) {
  const [uploads, setUploads] = useState<ProofUpload[]>([]);

  useEffect(() => {
    if (!accountId || Platform.OS === "web") {
      return;
    }

    let active = true;
    let unsubscribe: (() => void) | undefined;

    async function watch() {
      try {
        const store = await proofUploadStore();

        if (!active) {
          return;
        }

        const load = () =>
          setUploads(store.listForRequest(accountId, requestId));

        load();
        unsubscribe = store.subscribe(load);
      } catch (error) {
        logger.error("Could not read queued proof of delivery", error);
      }
    }

    void watch();

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [accountId, requestId]);

  return uploads;
}
