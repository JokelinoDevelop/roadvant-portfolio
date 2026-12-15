import { useQuery } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { useMemo, useState } from "react";

import { useGuardedClose } from "@/components/app/use-guarded-close";
import { useAppForm } from "@/components/form/hooks";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { customerContactRoleLabels } from "@/features/customers/contacts/shared/customer-contact-fields-schema";
import { customersQueries } from "@/features/customers/customers.queries";

import type { DeliveryDetail } from "../deliveries.types";
import { stopClockWithZone } from "../detail/load-format";
import { formatStopTimeZoneCityAndAbbreviation } from "../stops/progress/stop-progress-display";
import { StopProgressManualField } from "../stops/progress/stop-progress-manual-field";
import { utcTimestampToStopLocalDateTime } from "../stops/stop-time";
import type { DelayNotice } from "./delay-notice";
import {
  createNotifyCustomerFormOptions,
  expectedArrivalInstant,
  splitRecipients,
} from "./notify-customer-form.options";
import { useNotifyCustomer } from "./notify-customer.mutation";

type NotifyCustomerDialogProps = {
  delivery: DeliveryDetail;
  /** The late stop; null only while the dialog is closed. */
  notice: DelayNotice | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/**
 * Tells the customer the load runs late: with the live ETA, or with the time
 * the dispatcher expects the truck while it is not reporting.
 */
export function NotifyCustomerDialog({
  delivery,
  notice,
  open,
  onOpenChange,
}: NotifyCustomerDialogProps) {
  const { onPendingChange, requestClose } = useGuardedClose();

  return (
    <Dialog
      onOpenChange={(next) => {
        if (next || requestClose() === "closed") {
          onOpenChange(next);
        }
      }}
      open={open}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Notify customer</DialogTitle>
          <DialogDescription>
            {notice ? noticeSummary(notice) : null}
          </DialogDescription>
        </DialogHeader>
        {notice ? (
          <NotifyCustomerForm
            delivery={delivery}
            notice={notice}
            onPendingChange={onPendingChange}
            onSent={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function noticeSummary({ stop, place, etaAt }: DelayNotice) {
  return etaAt === null
    ? `The truck is not reporting where it is, so say when you expect it at ${place}. The email states that time.`
    : `New ETA ${stopClockWithZone(etaAt, stop)} at ${place}. The email says so.`;
}

/** Today's date where the stop is, with the time left to type. */
function todayAt(timeZone: string) {
  try {
    const today = utcTimestampToStopLocalDateTime(
      new Date().toISOString(),
      timeZone
    ).slice(0, 10);

    return `${today}T`;
  } catch {
    return "";
  }
}

type NotifyCustomerFormProps = {
  delivery: DeliveryDetail;
  notice: DelayNotice;
  onPendingChange: (pending: boolean) => void;
  onSent: () => void;
};

/** Lives inside the dialog content, so each opening starts from a clean form. */
function NotifyCustomerForm({
  delivery,
  notice,
  onPendingChange,
  onSent,
}: NotifyCustomerFormProps) {
  const { organizationId } = delivery;
  const { timeZone } = notice.stop;
  const typed = notice.etaAt === null;

  const notify = useNotifyCustomer(organizationId, delivery.id);

  const customer = useQuery(
    customersQueries.detail(organizationId, delivery.customer.id)
  );

  // Suggestions only: the form works without them while they load or fail.
  const { data: contacts = [] } = useQuery(
    customersQueries.contacts(organizationId, delivery.customer.id)
  );

  // oxlint-disable-next-line react/hook-use-state -- Fixed for the form's lifetime.
  const [today] = useState(() => todayAt(timeZone));
  const recipients = customer.data?.email ?? "";

  const options = useMemo(
    () =>
      createNotifyCustomerFormOptions(
        {
          expectedArrival: today,
          includeTrackingLink: true,
          message: "",
          recipients,
        },
        typed ? timeZone : null
      ),
    [recipients, timeZone, today, typed]
  );

  const form = useAppForm({
    ...options,
    onSubmit: async ({ value }) => {
      const etaAt = typed
        ? expectedArrivalInstant(value.expectedArrival, timeZone, Date.now())
        : null;

      if (typed && etaAt === null) {
        return;
      }

      onPendingChange(true);

      try {
        await notify.mutateAsync({
          etaAt: etaAt ?? undefined,
          includeTrackingLink: value.includeTrackingLink,
          message: value.message.trim() || undefined,
          recipients: splitRecipients(value.recipients),
        });

        onSent();
      } catch {
        // The mutation owns the error toast; the form stays for a retry.
      } finally {
        onPendingChange(false);
      }
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();

    void form.handleSubmit();
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <fieldset className="space-y-4" disabled={notify.isPending}>
        {typed ? (
          <div className="space-y-1.5">
            <form.AppField
              name="expectedArrival"
              children={() => (
                <StopProgressManualField
                  disabled={notify.isPending}
                  title="Expected arrival"
                  type="arrival"
                  validationError={null}
                />
              )}
            />
            <p className="text-muted-foreground text-xs">
              On the stop&apos;s clock:{" "}
              {formatStopTimeZoneCityAndAbbreviation(
                timeZone,
                new Date().toISOString()
              )}
            </p>
          </div>
        ) : null}
        <form.AppField
          name="recipients"
          children={(field) => (
            <field.TextField
              description="Separate several addresses with commas."
              label="Send to"
              list="notify-customer-contacts"
              placeholder="receiving@example.com"
            />
          )}
        />
        <datalist id="notify-customer-contacts">
          {contacts.map((contact) => (
            <option key={contact.id} value={contact.email}>
              {`${contact.name} · ${customerContactRoleLabels[contact.role]}`}
            </option>
          ))}
        </datalist>
        <form.AppField
          name="message"
          children={(field) => (
            <field.TextareaField
              label="Note (optional)"
              placeholder="Traffic on I-25. We will update you if it changes."
            />
          )}
        />
        <form.AppField
          name="includeTrackingLink"
          children={(field) => (
            <field.CheckboxField
              description="Each address gets its own link, which you can turn off later."
              label="Include a live tracking link"
            />
          )}
        />
      </fieldset>
      <DialogFooter>
        <form.AppForm>
          <form.SubmitButton disabled={notify.isPending}>
            Send notice
          </form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  );
}
