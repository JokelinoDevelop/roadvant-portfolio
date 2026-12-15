import { focusManager, onlineManager } from "@tanstack/react-query";
import { Platform } from "react-native";

import { authClient } from "@/lib/auth-client";

import {
  cancelProofUploadRetry,
  syncProofUploads,
} from "./proof-upload-runtime";

let isListening = false;

/**
 * Uploads queued proof when success becomes likely: reconnection, app focus
 * and sign-in, on top of the retry timer and the upload started right after a
 * capture. Items of a signed-out account wait until it signs in again. Call
 * once from root composition.
 */
export function listenForProofUploads() {
  if (isListening || Platform.OS === "web") {
    return;
  }

  isListening = true;
  let signedInAccountId: string | null = null;

  const sync = () => {
    if (signedInAccountId) {
      void syncProofUploads(signedInAccountId);
    }
  };

  onlineManager.subscribe((isOnline) => {
    if (isOnline) {
      sync();
    }
  });

  focusManager.subscribe((isFocused) => {
    if (isFocused) {
      sync();
    }
  });

  authClient.$store.atoms.session.subscribe(({ data, error, isPending }) => {
    // Only a settled session or a 401 says who is signed in.
    if (isPending || (!data && error && error.status !== 401)) {
      return;
    }

    const accountId = data?.user.id ?? null;

    if (accountId === signedInAccountId) {
      return;
    }

    signedInAccountId = accountId;
    cancelProofUploadRetry();
    sync();
  });
}
