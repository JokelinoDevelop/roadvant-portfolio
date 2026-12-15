import type { DriverCheckInResponseDtoOutput } from "@roadvant/api-client";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { FormSheet } from "@/components/ui/form-sheet";

import { CheckInAnswerForm } from "./check-in-answer-form";
import { checkInQueries } from "./check-in.queries";
import { useCheckInReminder } from "./use-check-in-reminder";
import { usePhoneMotion } from "./use-phone-motion";

type CheckInPromptProps = {
  userId: string;
  requestId: string;
  loadNumber: string;
  isFocused: boolean;
  /** Only an active delivery can have a check-in waiting. */
  deliveryActive: boolean;
  /** Where the banner sits, below the screen's top bar. */
  top: number;
};

/**
 * A check-in waiting on the delivery screen: a banner that is there without
 * any push (covering denied notification permission), and a sheet with the
 * answers. The sheet opens by itself once the phone is stationary and never
 * offers answers while it is moving.
 */
export function CheckInPrompt({
  userId,
  requestId,
  loadNumber,
  isFocused,
  deliveryActive,
  top,
}: CheckInPromptProps) {
  const isActive = isFocused && deliveryActive;

  const { data: checkIn } = useQuery({
    ...checkInQueries.open(userId, requestId),
    enabled: isActive && !!userId,
  });

  const motion = usePhoneMotion(isActive && !!checkIn);

  useCheckInReminder(userId, requestId, checkIn, motion);

  if (!(isActive && checkIn)) {
    return null;
  }

  return (
    <WaitingCheckIn
      // A new check-in starts with a closed sheet and nothing chosen.
      key={checkIn.id}
      checkIn={checkIn}
      userId={userId}
      requestId={requestId}
      loadNumber={loadNumber}
      motion={motion}
      top={top}
    />
  );
}

type WaitingCheckInProps = Omit<
  CheckInPromptProps,
  "isFocused" | "deliveryActive"
> & {
  checkIn: DriverCheckInResponseDtoOutput;
  motion: ReturnType<typeof usePhoneMotion>;
};

function WaitingCheckIn({
  checkIn,
  userId,
  requestId,
  loadNumber,
  motion,
  top,
}: WaitingCheckInProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [openedWhenStopped, setOpenedWhenStopped] = useState(false);

  // Presented once, the first time the phone is seen stationary.
  if (motion === "stationary" && !openedWhenStopped) {
    setOpenedWhenStopped(true);
    setSheetOpen(true);
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Check-in requested on load ${loadNumber}`}
        accessibilityHint="Opens the check-in"
        onPress={() => setSheetOpen(true)}
        className="bg-surface border-border absolute right-4 left-4 min-h-14 justify-center rounded-2xl border px-4 py-3 shadow-md"
        style={{ top }}
      >
        <View className="gap-0.5">
          <AppText weight="semibold" className="text-body">
            Check-in requested
          </AppText>
          <AppText className="text-muted-foreground text-meta">
            {motion === "moving"
              ? "We'll ask when you've stopped."
              : "Tap to tell your dispatcher where you are."}
          </AppText>
        </View>
      </Pressable>
      <FormSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        accessibilityLabel="Check-in"
      >
        <CheckInAnswerForm
          checkIn={checkIn}
          userId={userId}
          requestId={requestId}
          loadNumber={loadNumber}
          motion={motion}
          onDone={() => setSheetOpen(false)}
        />
      </FormSheet>
    </>
  );
}
