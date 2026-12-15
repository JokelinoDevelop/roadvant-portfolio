import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

import { FormErrorBanner } from "@/components/form/form-error-banner";
import { SafeAreaView } from "@/components/safe-area-view";
import { AppText } from "@/components/ui/app-text";
import { Button } from "@/components/ui/button";
import { ListRow } from "@/components/ui/list-row";
import { useSignOut } from "@/features/auth/sign-out/sign-out.mutation";
import { logger } from "@/lib/logger";

import { useAcceptLegal } from "./accept-legal.mutation";
import { openLegalDocument } from "./open-legal-document";

type LegalAcceptanceScreenProps = {
  userId: string;
  email: string;
  /** The versions published now, as the API reported them. */
  versions: { termsVersion: string; privacyVersion: string };
};

/** Blocks the app until the signed-in driver accepts the current documents. */
export function LegalAcceptanceScreen({
  userId,
  email,
  versions,
}: LegalAcceptanceScreenProps) {
  const [linkError, setLinkError] = useState<string | null>(null);
  const acceptLegal = useAcceptLegal(userId, versions);
  const signOut = useSignOut();
  const isBusy = acceptLegal.isPending || signOut.isPending;

  async function openDocument(document: "terms" | "privacy") {
    setLinkError(null);

    try {
      await openLegalDocument(document);
    } catch (error) {
      logger.error("Opening a legal document failed", error);
      setLinkError("Unable to open the document. Try again.");
    }
  }

  return (
    <SafeAreaView className="bg-background flex-1">
      <ScrollView contentContainerClassName="grow gap-y-6 px-6 pt-10 pb-6">
        <View className="gap-y-2">
          <AppText
            accessibilityRole="header"
            weight="semibold"
            className="text-title"
          >
            Review and accept our terms
          </AppText>
          <AppText className="text-body text-muted-foreground">
            To keep using Roadvant, read and accept the current Terms of Service
            and Privacy Policy. The privacy policy explains how your location is
            used during deliveries and who can see it.
          </AppText>
        </View>

        <View>
          <ListRow
            accessibilityRole="link"
            onPress={() => openDocument("terms")}
            position="first"
            title="Terms of Service"
          />
          <ListRow
            accessibilityRole="link"
            onPress={() => openDocument("privacy")}
            position="last"
            title="Privacy Policy"
          />
        </View>

        {linkError ? <FormErrorBanner message={linkError} /> : null}
        {acceptLegal.error ? (
          <FormErrorBanner message={acceptLegal.error.message} />
        ) : null}

        <View className="mt-auto gap-y-3">
          <Button
            disabled={isBusy}
            onPress={() => acceptLegal.mutate()}
            size="large"
            title={acceptLegal.isPending ? "Saving..." : "Accept and continue"}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: isBusy }}
            className="min-h-11 items-center justify-center"
            disabled={isBusy}
            onPress={() => signOut.mutate()}
          >
            <AppText className="text-label text-muted-foreground text-center">
              Signed in as {email}.{" "}
              <AppText weight="semibold" className="text-label text-foreground">
                Sign out
              </AppText>
            </AppText>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
