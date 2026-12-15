import * as Location from "expo-location";
import Toast from "react-native-toast-message";

import { useAppDialog } from "@/components/dialog/app-dialog";
import { openLegalDocumentFromTap } from "@/features/legal/open-legal-document";
import { logger } from "@/lib/logger";

import {
  LOCATION_DISCLOSURE,
  LOCATION_DISCLOSURE_MESSAGE,
} from "./location-disclosure";
import { trackingNative } from "./tracking-native";

type LocationDisclosureRequest = {
  /**
   * The permission `proceed` may ask for: `always` for recording a delivery,
   * `foreground` for the one-off "Near me" lookup.
   */
  access: "always" | "foreground";
  /** May show the system location prompt; runs only after "Continue". */
  proceed: () => void | Promise<void>;
  /** Runs when the driver leaves without continuing, so callers can reset. */
  onDecline?: () => void;
};

/** Whether no system prompt would appear; an unreadable status shows the disclosure. */
async function isAlreadyAllowed(access: LocationDisclosureRequest["access"]) {
  try {
    if (access === "always") {
      return await trackingNative.hasPermissions();
    }

    const foreground = await Location.getForegroundPermissionsAsync();

    return foreground.status === "granted";
  } catch (error) {
    logger.warn("Reading location permission failed", error);

    return false;
  }
}

/**
 * Shows the location disclosure before any system location prompt, as
 * Google Play requires. When the permission is already granted there is no
 * prompt to precede, so `proceed` runs at once. "Not now" and reading the
 * privacy policy close the disclosure without asking for anything. A failure
 * in `proceed` is logged and reported here, since it may run after the sheet
 * closes, outside the caller's own error handling.
 */
export function useLocationDisclosure() {
  const showDialog = useAppDialog();

  return async function afterLocationDisclosure({
    access,
    proceed,
    onDecline,
  }: LocationDisclosureRequest) {
    const runProceed = () => {
      void runReportingFailure(proceed);
    };

    if (await isAlreadyAllowed(access)) {
      runProceed();

      return;
    }

    showDialog({
      title: LOCATION_DISCLOSURE.title,
      message: LOCATION_DISCLOSURE_MESSAGE,
      actions: [
        { label: "Continue", tone: "primary", onPress: runProceed },
        {
          label: "Read the privacy policy",
          onPress: () => {
            onDecline?.();
            void openLegalDocumentFromTap("privacy");
          },
        },
      ],
      cancelLabel: "Not now",
      onCancel: onDecline,
    });
  };
}

async function runReportingFailure(proceed: () => void | Promise<void>) {
  try {
    await proceed();
  } catch (error) {
    logger.error("Location permission step failed", error);

    Toast.show({
      type: "error",
      text1: "That didn’t work",
      text2: "Try again, or change it later in Account.",
    });
  }
}
