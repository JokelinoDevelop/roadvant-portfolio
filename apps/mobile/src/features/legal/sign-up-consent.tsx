import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { logger } from "@/lib/logger";

import { openLegalDocument } from "./open-legal-document";

type SignUpConsentProps = {
  onError: (message: string) => void;
};

/** The agreement creating an account (by email or Google) stands for. */
export function SignUpConsent({ onError }: SignUpConsentProps) {
  async function openDocument(document: "terms" | "privacy") {
    try {
      await openLegalDocument(document);
    } catch (error) {
      logger.error("Opening a legal document failed", error);
      onError("Unable to open the document. Try again.");
    }
  }

  return (
    <View className="px-2 pt-1">
      <AppText className="text-caption text-muted-foreground text-center">
        By creating an account you agree to the{" "}
        <AppText
          accessibilityRole="link"
          className="text-caption text-foreground underline"
          onPress={() => openDocument("terms")}
        >
          Terms of Service
        </AppText>{" "}
        and{" "}
        <AppText
          accessibilityRole="link"
          className="text-caption text-foreground underline"
          onPress={() => openDocument("privacy")}
        >
          Privacy Policy
        </AppText>
        .
      </AppText>
    </View>
  );
}
