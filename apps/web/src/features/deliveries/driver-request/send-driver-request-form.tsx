import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { FormEvent } from "react";

import { useAppForm } from "@/components/form/hooks";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";
import { carriersQueries } from "@/features/carriers/carriers.queries";
import { useCreateCarrierDriver } from "@/features/carriers/drivers/create-carrier-driver/create-carrier-driver.mutation";
import { rosterDriversQueries } from "@/features/roster-drivers/roster-drivers.queries";

import type { DeliveryDetail } from "../deliveries.types";
import { CarrierDriverPicker } from "./carrier-driver-picker";
import { RosterDriverPicker } from "./roster-driver-picker";
import {
  requestExpiryChoices,
  sendDriverRequestFormOptions,
} from "./send-driver-request-form.options";
import { useSendDriverRequest } from "./send-driver-request.mutation";

type SendDriverRequestFormProps = {
  delivery: DeliveryDetail;
  onPendingChange: (pending: boolean) => void;
  onSent: () => void;
};

const emailKey = (email: string) => email.trim().toLowerCase();

/**
 * Lives inside the dialog content, so each opening starts from a clean form
 * with nobody picked. One of the organization's own drivers is put on the
 * load outright. Anyone else is asked and has to accept: a carrier's saved
 * driver (a new email can be saved to the carrier once the request is
 * sent), or someone invited by email. A load already run by an own driver
 * only goes to another one, which is also how it is reassigned.
 */
export function SendDriverRequestForm({
  delivery,
  onPendingChange,
  onSent,
}: SendDriverRequestFormProps) {
  const { carrier, rosterDriver } = delivery;

  const { isPending, mutateAsync } = useSendDriverRequest(
    delivery.organizationId,
    delivery.id
  );

  const saveDriver = useCreateCarrierDriver(delivery.organizationId);

  // Archived entries count as known: their email is taken in the address book.
  const addressBook = useQuery(
    carriersQueries.drivers(delivery.organizationId, carrier?.id ?? "", true)
  );

  const roster = useQuery(
    rosterDriversQueries.pickable(delivery.organizationId, carrier === null)
  );

  const rosterDrivers = roster.data?.data ?? [];

  const offersRoster =
    carrier === null && (rosterDriver !== null || rosterDrivers.length > 0);

  // Inviting by email is the side door while own drivers are offered, and
  // the only way otherwise.
  const [inviting, setInviting] = useState(false);
  const asksByEmail = !offersRoster || inviting;
  const canInvite = offersRoster && rosterDriver === null;

  const savedDrivers = addressBook.data ?? [];
  const pickableDrivers = savedDrivers.filter((driver) => !driver.archivedAt);

  const knownEmails = new Set(
    savedDrivers.map((driver) => emailKey(driver.email))
  );

  const form = useAppForm({
    ...sendDriverRequestFormOptions,
    onSubmit: async ({ value }) => {
      try {
        onPendingChange(true);

        await mutateAsync({
          rosterDriverId: value.rosterDriverId,
          email: value.email,
          expiry: value.expiry,
        });

        // Saving is a convenience: the request is already out, so a failure
        // here only toasts (from the mutation) and never undoes the send. It
        // needs the loaded address book to know the email is not saved yet.
        if (
          carrier &&
          addressBook.isSuccess &&
          value.saveToCarrier &&
          !knownEmails.has(emailKey(value.email))
        ) {
          saveDriver.mutate({
            carrierId: carrier.id,
            body: { name: value.driverName.trim(), email: value.email.trim() },
          });
        }

        onSent();
      } catch {
        // The mutation owns the error toast; consume the rejected submission.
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
    <form className="space-y-5" onSubmit={handleSubmit}>
      <fieldset className="space-y-5" disabled={isPending}>
        {carrier ? (
          <form.Subscribe selector={(state) => state.values.email}>
            {(email) => (
              <CarrierDriverPicker
                carrierName={carrier.name}
                disabled={isPending || addressBook.isPending}
                drivers={pickableDrivers}
                onSelect={(driver) => {
                  form.setFieldValue("email", driver?.email ?? "");
                  form.setFieldValue("saveToCarrier", false);
                }}
                selectedId={
                  pickableDrivers.find(
                    (driver) => emailKey(driver.email) === emailKey(email)
                  )?.id
                }
              />
            )}
          </form.Subscribe>
        ) : null}
        {offersRoster && !inviting ? (
          <form.Subscribe selector={(state) => state.values.rosterDriverId}>
            {(rosterDriverId) => (
              <RosterDriverPicker
                deliveryId={delivery.id}
                archivedDriverName={
                  rosterDriver?.archivedAt ? rosterDriver.name : undefined
                }
                disabled={isPending || roster.isPending}
                drivers={rosterDrivers.filter((driver) => !driver.archivedAt)}
                onSelect={(id) => {
                  form.setFieldValue("rosterDriverId", id);
                }}
                organizationId={delivery.organizationId}
                selectedId={rosterDriverId}
              />
            )}
          </form.Subscribe>
        ) : null}
        {asksByEmail ? (
          <form.AppField
            name="email"
            listeners={{
              onChange: ({ value }) => {
                if (knownEmails.has(emailKey(value))) {
                  form.setFieldValue("saveToCarrier", false);
                }
              },
            }}
            children={(field) => (
              <field.TextField
                // Typing here is the whole dialog only when nobody can be picked.
                autoFocus={inviting}
                description={
                  inviting
                    ? "They get an email with the load and have to accept it."
                    : undefined
                }
                label="Driver email"
                type="email"
                placeholder="driver@example.com"
              />
            )}
          />
        ) : null}
        {carrier ? (
          <form.Subscribe
            selector={(state) => ({
              email: state.values.email,
              saving: state.values.saveToCarrier,
            })}
          >
            {({ email, saving }) =>
              addressBook.isSuccess &&
              email.trim() &&
              !knownEmails.has(emailKey(email)) ? (
                <div className="space-y-3">
                  <form.AppField
                    name="saveToCarrier"
                    children={(field) => (
                      <field.CheckboxField
                        label={`Save to ${carrier.name}'s drivers`}
                      />
                    )}
                  />
                  {saving ? (
                    <form.AppField
                      name="driverName"
                      children={(field) => (
                        <field.TextField label="Driver name" maxLength={200} />
                      )}
                    />
                  ) : null}
                </div>
              ) : null
            }
          </form.Subscribe>
        ) : null}
        {asksByEmail ? (
          <form.AppField
            name="expiry"
            children={(field) => (
              <field.SelectField
                label="Offer expires"
                items={requestExpiryChoices}
              />
            )}
          />
        ) : null}
        {canInvite ? (
          <Button
            className="self-start"
            onClick={() => {
              // One or the other: the picked driver or the typed email.
              form.setFieldValue("rosterDriverId", "");
              form.setFieldValue("email", "");
              setInviting(!inviting);
            }}
            type="button"
            variant="link"
          >
            {inviting
              ? "Pick one of our drivers instead"
              : "Invite someone by email"}
          </Button>
        ) : null}
      </fieldset>
      <DialogFooter>
        <DialogClose
          render={
            <Button disabled={isPending} type="button" variant="outline">
              Cancel
            </Button>
          }
        />
        <form.AppForm>
          <form.Subscribe selector={(state) => state.values.rosterDriverId}>
            {(rosterDriverId) => (
              <form.SubmitButton
                // Nobody picked and no email asked for: nothing to send yet.
                disabled={isPending || !(asksByEmail || rosterDriverId)}
              >
                {asksByEmail ? "Send request" : "Assign driver"}
              </form.SubmitButton>
            )}
          </form.Subscribe>
        </form.AppForm>
      </DialogFooter>
    </form>
  );
}
