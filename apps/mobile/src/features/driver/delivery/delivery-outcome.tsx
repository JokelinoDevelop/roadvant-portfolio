import type { DriverDeliveryDetailResponseDtoOutput } from "@roadvant/api-client";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { StatusBadge } from "@/components/ui/status-badge";

type DeliveryOutcomeProps = {
  detail: DriverDeliveryDetailResponseDtoOutput;
  proofWaiting: number;
};

/** Takes the stop summary's place once every stop is departed. */
export function DeliveryOutcome({
  detail,
  proofWaiting,
}: DeliveryOutcomeProps) {
  const completed = detail.delivery.status === "completed";

  return (
    <View className="gap-y-2">
      <StatusBadge
        label={completed ? "Completed" : "All stops done"}
        tone={completed ? "success" : "neutral"}
      />
      <AppText
        accessibilityRole="header"
        weight="semibold"
        className="text-title"
      >
        Load {detail.delivery.loadNumber}
      </AppText>
      <AppText className="text-muted-foreground text-label">
        {completed
          ? "This delivery is complete. Its recorded path stays on the map."
          : "Every stop is departed. Complete the delivery to finish."}
      </AppText>
      {proofWaiting > 0 ? (
        <AppText
          accessibilityLiveRegion="polite"
          className="text-warning text-label"
        >
          {proofWaiting === 1
            ? "1 proof item is"
            : `${proofWaiting} proof items are`}{" "}
          still on this phone. Keep the app installed; it uploads when you have
          signal.
        </AppText>
      ) : null}
    </View>
  );
}
