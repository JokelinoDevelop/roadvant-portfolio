import { ApiError } from "@roadvant/api-client";
import { useQuery } from "@tanstack/react-query";
import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";
import { DataTableError } from "@/components/table/data-table-error";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";

import { accountDeletionQueries } from "./account-deletion.queries";
import { deleteAccountFormOptions } from "./delete-account-form.options";
import { useDeleteAccount } from "./delete-account.mutation";
import { useSendDeletionCode } from "./send-deletion-code.mutation";

type DeleteAccountDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * Explains what deleting erases and keeps, shows anything that must be
 * resolved first, then confirms with an emailed code.
 */
export function DeleteAccountDialog({
  open,
  onOpenChange,
}: DeleteAccountDialogProps) {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Delete your account</DialogTitle>
          <DialogDescription>
            This can’t be undone. You will be signed out everywhere.
          </DialogDescription>
        </DialogHeader>
        <DeleteAccountSteps />
      </DialogContent>
    </Dialog>
  );
}

function DeleteAccountSteps() {
  const preview = useQuery(accountDeletionQueries.preview());

  if (preview.isPending) {
    return <Skeleton aria-label="Checking your account" className="h-40" />;
  }

  if (preview.isError) {
    return (
      <DataTableError
        description="Check your connection and try again."
        error={preview.error}
        onRetry={() => {
          void preview.refetch();
        }}
        title="Couldn't check your account"
      />
    );
  }

  const { blockers, releasableRequestCount } = preview.data;

  return (
    <div className="space-y-5">
      <ErasedAndKept />

      {blockers.length > 0 ? (
        <div
          className="border-destructive/40 bg-destructive/5 space-y-2 rounded-lg border p-4"
          role="alert"
        >
          <p className="font-semibold">Resolve these first</p>
          <ul className="list-disc space-y-1 pl-5">
            {blockers.map((blocker) =>
              blocker.kind === "organization_owner" ? (
                <li key={`org-${blocker.organizationName}`}>
                  You own {blocker.organizationName}. Make another member the
                  owner, or delete the organization in its settings.
                </li>
              ) : (
                <li key={`load-${blocker.loadNumber}`}>
                  Load {blocker.loadNumber} is in progress. Finish it, or ask
                  your broker to reassign it.
                </li>
              )
            )}
          </ul>
        </div>
      ) : (
        <ConfirmWithCode releasableRequestCount={releasableRequestCount} />
      )}
    </div>
  );
}

function ErasedAndKept() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-1.5">
        <p className="font-semibold">Erased</p>
        <ul className="text-muted-foreground list-disc space-y-1 pl-5">
          <li>Your sign-in, email and password</li>
          <li>Phone number and profile picture</li>
          <li>Your memberships and notifications</li>
        </ul>
      </div>
      <div className="space-y-1.5">
        <p className="font-semibold">Kept by organizations</p>
        <ul className="text-muted-foreground list-disc space-y-1 pl-5">
          <li>Your name on loads, messages and history you took part in</li>
          <li>Their records of those loads, as the law requires</li>
        </ul>
      </div>
    </div>
  );
}

type ConfirmWithCodeProps = { releasableRequestCount: number };

function ConfirmWithCode({ releasableRequestCount }: ConfirmWithCodeProps) {
  const sendCode = useSendDeletionCode();
  const deleteAccount = useDeleteAccount();

  const form = useAppForm({
    ...deleteAccountFormOptions,
    onSubmit: async ({ value }) => {
      try {
        await deleteAccount.mutateAsync(value.accountDeletionCode);
      } catch (error) {
        // The mutation toasts the failure; the form keeps the code.
        if (!(error instanceof ApiError)) {
          throw error;
        }
      }
    },
  });

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      {releasableRequestCount > 0 ? (
        <p className="text-muted-foreground">
          {releasableRequestCount === 1
            ? "Your open load request will be declined and the broker told."
            : `Your ${releasableRequestCount} open load requests will be declined and the brokers told.`}
        </p>
      ) : null}

      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-40 flex-1">
          <form.AppField
            name="accountDeletionCode"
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
          Delete my account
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
