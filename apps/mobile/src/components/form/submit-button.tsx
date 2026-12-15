import type { ComponentProps } from "react";

import { Button } from "@/components/ui/button";

import { useFormContext } from "./form-context";

type SubmitButtonProps = Omit<
  ComponentProps<typeof Button>,
  "children" | "loading" | "onPress"
>;

export function SubmitButton({
  title,
  loadingTitle,
  ...props
}: SubmitButtonProps) {
  const form = useFormContext();

  return (
    <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting]}>
      {([canSubmit, isSubmitting]) => (
        <Button
          {...props}
          title={title}
          loading={isSubmitting}
          loadingTitle={loadingTitle}
          disabled={!canSubmit || isSubmitting || props.disabled}
          onPress={() => {
            if (!form.state.isSubmitting) {
              void form.handleSubmit();
            }
          }}
        />
      )}
    </form.Subscribe>
  );
}
