import { ApiError } from "@roadvant/api-client";
import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { scheduleDeletionFormOptions } from "./schedule-deletion-form.options";
import {
  useScheduleDeletion,
  useSendDeletionCode,
} from "./schedule-deletion.mutation";

type DeleteOrganizationDialogProps = {
  organizationName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * Schedules the organization for deletion: says what is erased and when,
 * then asks for its name and the emailed code.
 */
export function DeleteOrganizationDialog({
  organizationName,
  open,
  onOpenChange,
}: DeleteOrganizationDialogProps) {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Delete {organizationName}</DialogTitle>
          <DialogDescription>
            The organization becomes read-only now and is erased in 30 days. An
            owner can cancel any time before then.
          </DialogDescription>
        </DialogHeader>
        <ScheduleDeletionForm
          onScheduled={() => onOpenChange(false)}
          organizationName={organizationName}
        />
      </DialogContent>
    </Dialog>
  );
}

type ScheduleDeletionFormProps = {
  organizationName: string;
  onScheduled: () => void;
};

function ScheduleDeletionForm({
  organizationName,
  onScheduled,
}: ScheduleDeletionFormProps) {
  const sendCode = useSendDeletionCode();
  const schedule = useScheduleDeletion();

  const form = useAppForm({
    ...scheduleDeletionFormOptions(organizationName),
    onSubmit: async ({ value }) => {
      try {
        await schedule.mutateAsync({
          name: value.confirmationName,
          code: value.organizationDeletionCode,
        });

        onScheduled();
      } catch (error) {
        // The mutation toasts the failure; the form keeps the draft.
        if (!(error instanceof ApiError)) {
          throw error;
        }
      }
    },
  });

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <ul className="text-muted-foreground list-disc space-y-1 pl-5">
        <li>
          On that date every load, customer, carrier, document and proof of
          delivery is erased for good.
        </li>
        <li>
          Until then nobody can make changes. Export your data first if you need
          it.
        </li>
        <li>Open driver requests are withdrawn now and drivers told.</li>
        <li>Every member is emailed.</li>
      </ul>

      {/* Not "name": settings shows the organization's own name field beside it. */}
      <form.AppField
        name="confirmationName"
        children={(field) => (
          <field.TextField
            autoComplete="off"
            label={`Type ${organizationName} to confirm`}
          />
        )}
      />

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-40 flex-1">
          <form.AppField
            name="organizationDeletionCode"
            children={(field) => (
              <field.TextField
                autoComplete="one-time-code"
                inputMode="numeric"
                label="Code from the email"
                maxLength={6}
                placeholder="123456"
              />
            )}
          />
        </div>
        <Button
          disabled={sendCode.isPending}
          onClick={() => sendCode.mutate()}
          type="button"
          variant="outline"
        >
          {sendCode.isSuccess ? "Send a new code" : "Email me a code"}
        </Button>
      </div>

      <form.AppForm>
        <form.SubmitButton className="w-full" variant="destructive">
          Schedule deletion
        </form.SubmitButton>
      </form.AppForm>
    </form>
  );

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();

    void form.handleSubmit();
  }
}
