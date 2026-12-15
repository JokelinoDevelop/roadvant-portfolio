import * as Clipboard from "expo-clipboard";
import type { LucideIcon } from "lucide-react-native";
import { ChevronDown, Copy, Navigation, StickyNote } from "lucide-react-native";
import { Linking, Platform, Pressable, View } from "react-native";
import Toast from "react-native-toast-message";

import { AppText } from "@/components/ui/app-text";
import { haptics } from "@/lib/motion/haptics";
import { useThemeColors } from "@/lib/theme-colors";

type StopActionsProps = {
  facility: string;
  /** Null hides Copy, e.g. on a finished stop. */
  address: string | null;
  /** Null hides Navigate. */
  directionsUrl: string | null;
  notes: string[];
  notesOpen: boolean;
  onToggleNotes: () => void;
};

/** Navigate, copy and notes for one stop; each shows only when it applies. */
export function StopActions({
  facility,
  address,
  directionsUrl,
  notes,
  notesOpen,
  onToggleNotes,
}: StopActionsProps) {
  if (!(directionsUrl || address || notes.length > 0)) {
    return null;
  }

  return (
    <View className="flex-row flex-wrap gap-2">
      {directionsUrl ? (
        <StopChip
          icon={Navigation}
          label="Navigate"
          accessibilityLabel={`Directions to ${facility}`}
          onPress={() => {
            void openDirections(directionsUrl);
          }}
        />
      ) : null}
      {address ? (
        <StopChip
          icon={Copy}
          label="Copy address"
          accessibilityLabel={`Copy the address of ${facility}`}
          onPress={() => {
            void copyAddress(address);
          }}
        />
      ) : null}
      {notes.length > 0 ? (
        <StopChip
          icon={StickyNote}
          label={`${notes.length} ${notes.length === 1 ? "note" : "notes"}`}
          accessibilityLabel={`Notes for ${facility}`}
          expanded={notesOpen}
          onPress={onToggleNotes}
        />
      ) : null}
    </View>
  );
}

type StopChipProps = {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  accessibilityLabel: string;
  expanded?: boolean;
};

function StopChip({
  icon: Icon,
  label,
  onPress,
  accessibilityLabel,
  expanded,
}: StopChipProps) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      onPress={onPress}
      hitSlop={6}
      className="bg-chip min-h-9 flex-row items-center gap-x-1.5 rounded-full px-3 active:opacity-70"
    >
      <Icon color={colors.foreground} size={15} strokeWidth={2} />
      <AppText weight="medium" className="text-meta">
        {label}
      </AppText>
      {expanded === undefined ? null : (
        <ChevronDown
          color={colors.mutedForeground}
          size={14}
          strokeWidth={2}
          style={{ transform: [{ rotate: expanded ? "180deg" : "0deg" }] }}
        />
      )}
    </Pressable>
  );
}

async function copyAddress(address: string) {
  try {
    await Clipboard.setStringAsync(address);
    haptics.success();

    // Android 13+ confirms clipboard writes itself; a second toast would repeat it.
    if (Platform.OS === "ios") {
      Toast.show({ type: "success", text1: "Address copied" });
    }
  } catch {
    haptics.error();
    Toast.show({ type: "error", text1: "Couldn’t copy the address" });
  }
}

async function openDirections(url: string) {
  try {
    await Linking.openURL(url);
  } catch {
    Toast.show({ type: "error", text1: "Couldn’t open maps" });
  }
}
