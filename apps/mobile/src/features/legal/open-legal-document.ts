import type { LegalDocument } from "@roadvant/shared/legal-documents";
import * as WebBrowser from "expo-web-browser";
import Toast from "react-native-toast-message";

import { webUrl } from "@/lib/env";
import { logger } from "@/lib/logger";

const documentPaths: Record<LegalDocument | "delete-account", string> = {
  terms: "/legal/terms",
  privacy: "/legal/privacy",
  dpa: "/legal/dpa",
  "delete-account": "/legal/delete-account",
};

/** Opens a published legal page from the web app in the in-app browser. */
export async function openLegalDocument(document: keyof typeof documentPaths) {
  if (!webUrl) {
    throw new Error("EXPO_PUBLIC_WEB_URL is not configured");
  }

  await WebBrowser.openBrowserAsync(
    new URL(documentPaths[document], webUrl).toString()
  );
}

/** Opens a legal page from a tap; a failure is logged and shown as a toast. */
export async function openLegalDocumentFromTap(
  document: keyof typeof documentPaths
) {
  try {
    await openLegalDocument(document);
  } catch (error) {
    logger.error("Opening a legal document failed", error);
    Toast.show({ type: "error", text1: "Unable to open the document" });
  }
}
