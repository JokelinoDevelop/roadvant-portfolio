import { useEffect, useRef } from "react";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { timings } from "@/lib/motion/motion";

import type { AppearancePreference } from "./appearance.store";
import { useAppearanceStore } from "./appearance.store";

const APPEARANCE_OPTIONS = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
] as const;

/**
 * Light, dark or the phone's setting; dark suits night driving. Repainting the
 * app in the other theme takes a beat, so it starts once the control's thumb
 * has finished moving rather than stalling it halfway.
 */
export function AppearanceRow() {
  const { appearance, setAppearance } = useAppearanceStore();

  const pendingChange = useRef<{
    timer: ReturnType<typeof setTimeout>;
    appearance: AppearancePreference;
  } | null>(null);

  // Leaving before the delay ends (e.g. signing out) still keeps the choice.
  useEffect(
    () => () => {
      const pending = pendingChange.current;

      if (pending) {
        clearTimeout(pending.timer);
        useAppearanceStore.getState().setAppearance(pending.appearance);
      }
    },
    []
  );

  function handleChange(next: AppearancePreference) {
    if (pendingChange.current) {
      clearTimeout(pendingChange.current.timer);
    }

    pendingChange.current = {
      appearance: next,
      timer: setTimeout(() => {
        pendingChange.current = null;
        setAppearance(next);
      }, timings.base),
    };
  }

  return (
    <View className="bg-surface -mt-px gap-y-3 px-4 py-3.5">
      <View className="border-border -mt-3.5 border-t pt-3.5">
        <AppText weight="semibold" className="text-body">
          Appearance
        </AppText>
      </View>
      <SegmentedControl
        accessibilityLabel="Appearance"
        options={APPEARANCE_OPTIONS}
        value={appearance}
        onChange={handleChange}
      />
    </View>
  );
}
