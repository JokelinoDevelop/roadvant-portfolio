import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { SlideConfirmed } from "@/components/ui/slide-confirmed";
import { SlideToConfirm } from "@/components/ui/slide-to-confirm";

import type { NextDeliveryStep } from "../progress/next-delivery-step";

const confirmationCopy = {
  start: { label: "Slide to start delivery", spoken: "Start delivery" },
  arrival: { label: "Slide to confirm arrival", spoken: "Confirm arrival" },
  departure: {
    label: "Slide to confirm departure",
    spoken: "Confirm departure",
  },
  complete: {
    label: "Slide to complete delivery",
    spoken: "Complete delivery",
  },
} as const;

type StepConfirmationProps = {
  step: NextDeliveryStep;
  pending: boolean;
  /** Why confirming is unavailable right now, e.g. offline. */
  blockedReason: string | null;
  onConfirm: (step: NextDeliveryStep) => void;
  /** The step the server just recorded; the slider shows it as done for a moment. */
  doneMessage: string | null;
};

/** The slider for the driver's next recorded step, if any. */
export function StepConfirmation({
  step,
  pending,
  blockedReason,
  onConfirm,
  doneMessage,
}: StepConfirmationProps) {
  if (doneMessage) {
    return <SlideConfirmed message={doneMessage} />;
  }

  if (step.kind === "none") {
    return null;
  }

  const copy = confirmationCopy[step.kind];
  const subject = "stop" in step ? stopName(step.stop) : null;

  return (
    <View className="gap-y-2">
      <SlideToConfirm
        key={"stop" in step ? `${step.kind}-${step.stop.id}` : step.kind}
        label={copy.label}
        accessibilityLabel={
          subject ? `${copy.spoken} at ${subject}` : copy.spoken
        }
        loading={pending}
        disabledReason={blockedReason}
        onConfirm={() => onConfirm(step)}
      />
      {blockedReason ? (
        <AppText className="text-muted-foreground text-caption text-center">
          {blockedReason}
        </AppText>
      ) : null}
    </View>
  );
}

export function stopName(stop: {
  locationName: string | null;
  city: string | null;
  type: "pickup" | "dropoff";
}) {
  return (
    stop.locationName?.trim() ||
    stop.city?.trim() ||
    (stop.type === "pickup" ? "pickup" : "drop-off")
  );
}
