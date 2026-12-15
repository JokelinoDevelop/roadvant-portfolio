import type { DriverRequestDetailResponseDtoOutput } from "@roadvant/api-client";
import { Link } from "expo-router";
import { WifiOff } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

import { useAppDialog } from "@/components/dialog/app-dialog";
import { AppText } from "@/components/ui/app-text";
import { Button } from "@/components/ui/button";
import { SlideToConfirm } from "@/components/ui/slide-to-confirm";
import { useThemeColors } from "@/lib/theme-colors";

import type { DriverDecision } from "./driver-decision-state";

type DriverRequestActionsProps = {
  loadNumber: string;
  requestState: DriverRequestDetailResponseDtoOutput["state"];
  deliveryStatus: DriverRequestDetailResponseDtoOutput["delivery"]["status"];
  verified: boolean;
  disabled: boolean;
  isSubmitting: boolean;
  isOffline: boolean;
  onDecide: (decision: DriverDecision) => Promise<void>;
};

/**
 * Decline (confirmed in an alert) and slide-to-accept for a pending request.
 * Sliding is the deliberate confirmation for accepting, so it needs no alert.
 */
export function DriverRequestActions({
  loadNumber,
  requestState,
  deliveryStatus,
  verified,
  disabled,
  isSubmitting,
  isOffline,
  onDecide,
}: DriverRequestActionsProps) {
  const colors = useThemeColors();

  // A fresh slider per attempt: an accept the decision flow refuses before
  // submitting never toggles `isSubmitting`, so the thumb must not stay parked.
  const [acceptAttempt, setAcceptAttempt] = useState(0);
  const showDialog = useAppDialog();

  if (requestState !== "pending" || deliveryStatus !== "awaiting_driver") {
    return null;
  }

  if (!verified) {
    return (
      <View className="border-border border-t px-5 py-4">
        <Link href="/verify-email" asChild>
          <Button title="Verify email to respond" accessibilityRole="link" />
        </Link>
      </View>
    );
  }

  async function accept() {
    try {
      await onDecide("accept");
    } finally {
      setAcceptAttempt((attempt) => attempt + 1);
    }
  }

  function confirmDecline() {
    if (disabled) {
      return;
    }

    showDialog({
      title: `Decline load ${loadNumber}?`,
      message: "This request will be removed from your inbox.",
      actions: [
        {
          label: "Decline load",
          tone: "destructive",
          onPress: () => {
            void onDecide("decline");
          },
        },
      ],
      cancelLabel: "Keep request",
    });
  }

  return (
    <View className="border-border bg-surface gap-y-3 border-t px-5 pt-4 pb-3">
      {isOffline ? (
        <View
          accessibilityRole="alert"
          className="bg-raised rounded-panel flex-row items-start gap-x-2 p-3"
        >
          <WifiOff color={colors.mutedForeground} size={18} />
          <AppText className="text-meta text-muted-foreground min-w-0 flex-1">
            You’re offline. Reconnect before accepting or declining.
          </AppText>
        </View>
      ) : null}
      <View className="flex-row items-center gap-x-3">
        <View className="w-28">
          <Button
            title="Decline"
            variant="secondary"
            size="large"
            disabled={disabled}
            onPress={confirmDecline}
          />
        </View>
        <View className="min-w-0 flex-1">
          <SlideToConfirm
            key={acceptAttempt}
            label="Slide to accept"
            accessibilityLabel={`Accept load ${loadNumber}`}
            loading={isSubmitting}
            disabledReason={actionUnavailableReason(disabled, isOffline)}
            onConfirm={() => {
              void accept();
            }}
          />
        </View>
      </View>
    </View>
  );
}

function actionUnavailableReason(disabled: boolean, isOffline: boolean) {
  if (isOffline) {
    return "You’re offline. Reconnect to accept.";
  }

  return disabled ? "Unavailable while the request refreshes." : null;
}
