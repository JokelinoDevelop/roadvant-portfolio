import type { ComponentProps, ReactNode } from "react";

import { Button } from "@/components/ui/button";

import { AppButton } from "../app/app-button";
import { useFormContext } from "./contexts";

export type SubmitButtonProps = {
  children: ReactNode;
  /**
   * When true, the button stays disabled until the form is dirty. Use for
   * edit forms where submitting unchanged values is a no-op; leave off for
   * create/action forms whose defaults are already a valid submission.
   */
  requireDirty?: boolean;
} & ComponentProps<typeof Button>;

export const SubmitButton = ({
  children,
  requireDirty = false,
  ...props
}: SubmitButtonProps) => {
  const form = useFormContext();

  return (
    <form.Subscribe
      selector={(state) => [state.canSubmit, state.isSubmitting, state.isDirty]}
    >
      {([canSubmit, isSubmitting, isDirty]) => (
        <AppButton
          {...props}
          type="submit"
          disabled={!canSubmit || (requireDirty && !isDirty) || props.disabled}
          isLoading={isSubmitting}
        >
          {children}
        </AppButton>
      )}
    </form.Subscribe>
  );
};
