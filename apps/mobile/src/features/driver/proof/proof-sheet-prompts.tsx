import { Camera, ChevronRight } from "lucide-react-native";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { Button } from "@/components/ui/button";
import { useThemeColors } from "@/lib/theme-colors";

import { describeStopUploads } from "./stop-proof-state";
import type { StopProofState } from "./stop-proof-state";

const REQUIREMENT_LABELS = {
  bol_photo: "BOL photo",
  receiver_name: "receiver name",
  exception_note: "exception note",
} as const;

type ProofRequiredPromptProps = {
  stopProof: StopProofState;
  onOpen: () => void;
};

/** Takes the place of departure until the stop's required proof is captured. */
export function ProofRequiredPrompt({
  stopProof,
  onOpen,
}: ProofRequiredPromptProps) {
  const missing = stopProof.missing.map(
    (requirement) => REQUIREMENT_LABELS[requirement]
  );

  return (
    <View className="gap-y-2">
      <Button onPress={onOpen} size="large" title="Add proof of delivery" />
      <AppText className="text-muted-foreground text-caption text-center">
        Needed before you depart: {joinWithAnd(missing)}. It uploads when you
        have signal.
      </AppText>
    </View>
  );
}

type ProofStatusRowProps = {
  stopProof: StopProofState;
  onOpen: () => void;
};

/**
 * The current stop's captured proof and its upload status, or the optional
 * capture at a stop that needs none; opens capture.
 */
export function ProofStatusRow({ stopProof, onOpen }: ProofStatusRowProps) {
  const colors = useThemeColors();

  const status = describeStopUploads(stopProof);

  // At a required stop with nothing captured, the required prompt says it all.
  if (!status && stopProof.role !== "other") {
    return null;
  }

  const title = status
    ? "Proof of delivery"
    : "Add proof of delivery (optional)";

  return (
    <Pressable
      accessibilityHint="Opens proof of delivery for this stop"
      accessibilityRole="button"
      className="bg-raised min-h-14 flex-row items-center gap-x-3 rounded-[14px] px-4 py-3 active:opacity-80"
      onPress={onOpen}
    >
      <Camera color={colors.foreground} size={20} strokeWidth={1.8} />
      <View className="min-w-0 flex-1">
        <AppText weight="semibold" className="text-label">
          {title}
        </AppText>
        {status ? (
          <AppText
            accessibilityLiveRegion="polite"
            className="text-muted-foreground text-meta"
          >
            {status}
          </AppText>
        ) : null}
      </View>
      <ChevronRight
        color={colors.mutedForeground}
        size={20}
        strokeWidth={1.8}
      />
    </Pressable>
  );
}

/** "BOL photo and receiver name"; Hermes has no Intl.ListFormat. */
function joinWithAnd(items: string[]) {
  if (items.length <= 1) {
    return items.join("");
  }

  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}
