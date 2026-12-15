import BottomSheet, { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import type { BottomSheetScrollViewMethods } from "@gorhom/bottom-sheet";
import type { DriverDeliveryDetailResponseDtoOutput } from "@roadvant/api-client";
import { ListOrdered, Pause, Play } from "lucide-react-native";
import type { ReactNode, RefObject } from "react";
import { useRef, useState } from "react";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { useSheetAnimationConfig } from "@/lib/motion/use-sheet-animation-config";
import { useThemeColors } from "@/lib/theme-colors";

import { StopTimeline } from "../components/stop-timeline";
import type { NextDeliveryStep } from "../progress/next-delivery-step";
import { currentStop } from "../progress/next-delivery-step";
import {
  ProofRequiredPrompt,
  ProofStatusRow,
} from "../proof/proof-sheet-prompts";
import type { StopProofState } from "../proof/stop-proof-state";
import { DeliveryOutcome } from "./delivery-outcome";
import { NextStopSummary } from "./next-stop-summary";
import { NavigateButton, SheetIconButton } from "./sheet-actions";
import { StepConfirmation } from "./step-confirmation";

/** Height used until the summary has been measured. */
const INITIAL_SUMMARY_HEIGHT = 300;
/** The handle sits above the measured content. */
const HANDLE_HEIGHT = 24;

export type RecordingControl =
  | { kind: "hidden" }
  | { kind: "pause" | "resume"; onPress: () => void; disabled: boolean };

type DeliverySheetProps = {
  sheetRef: RefObject<BottomSheet | null>;
  detail: DriverDeliveryDetailResponseDtoOutput;
  step: NextDeliveryStep;
  now: Date;
  /** Bottom safe area the collapsed summary keeps clear, e.g. the nav bar. */
  bottomInset: number;
  recording: RecordingControl;
  confirmation: {
    pending: boolean;
    /** Why confirming is unavailable right now, e.g. offline. */
    blockedReason: string | null;
    onConfirm: (step: NextDeliveryStep) => void;
  };
  /** The step the server just recorded, shown briefly; null otherwise. */
  doneMessage: string | null;
  directions: { onPress: () => void; available: boolean };
  /** The current stop's proof while the driver is there to depart; null otherwise. */
  proof: { stopProof: StopProofState; onOpen: () => void } | null;
  /** Proof items of this delivery still waiting to upload. */
  proofWaiting: number;
  onSummaryHeight: (height: number) => void;
  /** Shared paperwork, listed under the stops when the sheet is expanded. */
  documents: ReactNode;
  /** Carrier and truck/trailer numbers. */
  equipment: ReactNode;
  /** Missing numbers are asked for up front; known ones wait in the expanded sheet. */
  equipmentNeedsAttention: boolean;
};

/**
 * The delivery's bottom sheet. Collapsed it holds only what the driver needs
 * at a glance: the current stop, its clock, Navigate and the next slide.
 * Expanded it lists every stop with its progress, then equipment and paperwork.
 */
export function DeliverySheet({
  sheetRef,
  detail,
  step,
  now,
  bottomInset,
  recording,
  confirmation,
  doneMessage,
  directions,
  proof,
  proofWaiting,
  onSummaryHeight,
  documents,
  equipment,
  equipmentNeedsAttention,
}: DeliverySheetProps) {
  const colors = useThemeColors();
  const animationConfigs = useSheetAnimationConfig();
  const [summaryHeight, setSummaryHeight] = useState(INITIAL_SUMMARY_HEIGHT);
  const [isExpanded, setIsExpanded] = useState(false);
  const scrollRef = useRef<BottomSheetScrollViewMethods>(null);
  const current = currentStop(detail);
  const handleDirectionsPress = directions.onPress;

  const handleRecordingPress =
    recording.kind === "hidden" ? undefined : recording.onPress;

  return (
    <BottomSheet
      ref={sheetRef}
      index={0}
      snapPoints={[summaryHeight, "90%"]}
      enableDynamicSizing={false}
      animationConfigs={animationConfigs}
      onChange={(index) => {
        setIsExpanded(index > 0);

        // Collapsed, the sheet only fits the summary; never leave it scrolled past.
        if (index === 0) {
          scrollRef.current?.scrollTo({ y: 0, animated: true });
        }
      }}
      backgroundStyle={{
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        backgroundColor: colors.surface,
      }}
      handleIndicatorStyle={{ backgroundColor: colors.border, width: 36 }}
      accessibilityLabel="Delivery details"
    >
      <BottomSheetScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingBottom: 24 + bottomInset }}
      >
        <View
          className="gap-y-4 px-5 pt-1"
          // Keeps the stops below from peeking out under the system nav bar.
          style={{ paddingBottom: 16 + bottomInset }}
          onLayout={(event) => {
            const height =
              Math.ceil(event.nativeEvent.layout.height) + HANDLE_HEIGHT;

            setSummaryHeight(height);
            onSummaryHeight(height);
          }}
        >
          {current ? (
            <NextStopSummary
              stop={current.stop}
              stopNumber={current.stopNumber}
              stopCount={detail.stops.length}
              now={now}
            />
          ) : (
            <DeliveryOutcome detail={detail} proofWaiting={proofWaiting} />
          )}
          <View className="flex-row gap-x-2">
            {current ? (
              <NavigateButton
                disabled={!directions.available}
                onPress={handleDirectionsPress}
              />
            ) : (
              <View className="flex-1" />
            )}
            <SheetIconButton
              icon={ListOrdered}
              accessibilityLabel={isExpanded ? "Hide stops" : "Show all stops"}
              selected={isExpanded}
              onPress={() =>
                isExpanded
                  ? sheetRef.current?.collapse()
                  : sheetRef.current?.expand()
              }
            />
            {recording.kind === "hidden" || !handleRecordingPress ? null : (
              <SheetIconButton
                icon={recording.kind === "pause" ? Pause : Play}
                accessibilityLabel={
                  recording.kind === "pause"
                    ? "Pause location sharing"
                    : "Resume location sharing"
                }
                disabled={recording.disabled}
                onPress={handleRecordingPress}
              />
            )}
          </View>
          {equipmentNeedsAttention ? equipment : null}
          <NextStepArea
            step={step}
            confirmation={confirmation}
            doneMessage={doneMessage}
            proof={proof}
          />
        </View>
        <View className="border-border mx-5 gap-y-5 border-t pt-5">
          <AppText
            accessibilityRole="header"
            weight="semibold"
            className="text-section"
          >
            Stops
          </AppText>
          <StopTimeline
            variant="progress"
            stops={detail.stops}
            now={now}
            currentStopId={current?.stop.id ?? null}
          />
          {equipmentNeedsAttention ? null : equipment}
          {documents}
        </View>
      </BottomSheetScrollView>
    </BottomSheet>
  );
}

type NextStepAreaProps = Pick<
  DeliverySheetProps,
  "step" | "confirmation" | "doneMessage" | "proof"
>;

/**
 * The bottom of the collapsed sheet: proof still owed at this stop, or the
 * slider for the next step. A step just recorded holds the slider's place
 * until its moment passes, so nothing around it moves.
 */
function NextStepArea({
  step,
  confirmation,
  doneMessage,
  proof,
}: NextStepAreaProps) {
  const handleConfirm = confirmation.onConfirm;

  const slider = (
    <StepConfirmation
      step={step}
      pending={confirmation.pending}
      blockedReason={confirmation.blockedReason}
      onConfirm={handleConfirm}
      doneMessage={doneMessage}
    />
  );

  if (doneMessage || !proof) {
    return slider;
  }

  const handleOpenProof = proof.onOpen;

  return (
    <>
      <ProofStatusRow stopProof={proof.stopProof} onOpen={handleOpenProof} />
      {proof.stopProof.missing.length > 0 ? (
        <ProofRequiredPrompt
          stopProof={proof.stopProof}
          onOpen={handleOpenProof}
        />
      ) : (
        slider
      )}
    </>
  );
}
