import { Check } from "lucide-react";

import { useFormContext } from "@/components/form/contexts";
import { SubmitButton } from "@/components/form/submit-button";
import { Button } from "@/components/ui/button";

import { SettingsCardFooter } from "./settings-card";

type SettingsFormActionsProps = { submitLabel: string };

/**
 * A settings section's own save, in the card's footer band: says whether the
 * section has unsaved changes, offers to discard them, and saves only when
 * there is something to save. Render inside `form.AppForm`.
 */
export function SettingsFormActions({ submitLabel }: SettingsFormActionsProps) {
  const form = useFormContext();

  return (
    <form.Subscribe
      selector={(state) => [!state.isDefaultValue, state.isSubmitting] as const}
    >
      {([hasChanges, isSubmitting]) =>
        hasChanges || isSubmitting ? (
          <SettingsCardFooter>
            <span
              aria-live="polite"
              className="text-muted-foreground text-meta mr-auto"
            >
              {isSubmitting ? "Saving…" : "Unsaved changes"}
            </span>
            <Button
              disabled={isSubmitting}
              onClick={() => form.reset()}
              size="sm"
              type="button"
              variant="ghost"
            >
              Discard
            </Button>
            <SubmitButton disabled={!hasChanges} size="sm">
              <Check aria-hidden="true" />
              {submitLabel}
            </SubmitButton>
          </SettingsCardFooter>
        ) : (
          // Prevent implicit Enter submission when a single field is unchanged.
          <button disabled hidden type="submit">
            {submitLabel}
          </button>
        )
      }
    </form.Subscribe>
  );
}
