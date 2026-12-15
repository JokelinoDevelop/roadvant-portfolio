import { View } from "react-native";

import { useFormContext } from "@/components/form/form-context";
import { SubmitButton } from "@/components/form/submit-button";
import { AppText } from "@/components/ui/app-text";

/**
 * Save, pinned under the scrolling form so it never slides off screen. When
 * validation blocks it, it says why instead of only greying out.
 */
export function ProofSaveBar() {
  const form = useFormContext();

  return (
    <View className="bg-surface border-border gap-y-2 border-t px-5 pt-3 pb-2">
      <form.Subscribe selector={(state) => state.canSubmit}>
        {(canSubmit) =>
          canSubmit ? null : (
            <AppText
              accessibilityLiveRegion="polite"
              className="text-destructive text-meta text-center"
            >
              Fix the items marked above to save.
            </AppText>
          )
        }
      </form.Subscribe>
      <SubmitButton loadingTitle="Saving…" size="large" title="Save proof" />
    </View>
  );
}
