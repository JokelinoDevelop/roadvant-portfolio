import { MAX_EQUIPMENT_NUMBER_LENGTH } from "@roadvant/shared/carriers";
import type { FormEvent } from "react";
import { useMemo, useState } from "react";

import { FieldErrors } from "@/components/form/field-errors";
import { useAppForm } from "@/components/form/hooks";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";
import { CarrierSelector } from "@/features/carriers/selection/carrier-selector";
import type { SelectedCarrier } from "@/features/carriers/selection/carrier-selector";
import type { Customer } from "@/features/customers/customers.types";
import { CustomerSelector } from "@/features/customers/selection/customer-selector";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";
import { RosterDriverSelector } from "@/features/roster-drivers/selection/roster-driver-selector";
import type { SelectedRosterDriver } from "@/features/roster-drivers/selection/roster-driver-selector";

import type { DeliveryDetail } from "../deliveries.types";
import {
  carrierLockReason,
  rosterDriverLockReason,
} from "../shared/carrier-lock";
import {
  deliveryAssigneeOf,
  DeliveryAssigneeToggle,
} from "../shared/delivery-assignee-toggle";
import type { DeliveryAssignee } from "../shared/delivery-assignee-toggle";
import { equipmentTypeItems } from "../shared/load-details";
import { createEditDeliveryDetailsFormOptions } from "./edit-details-form.options";
import {
  buildChangedDeliveryDetailsPatch,
  deliveryDetailsToFormValues,
} from "./edit-details-payload";
import type { EditDetailsSection } from "./edit-details-sections";
import { useEditDeliveryDetails } from "./edit-details.mutation";

type EditDetailsFormProps = {
  delivery: DeliveryDetail;
  /** The part of the load this dialog edits; only its fields are shown. */
  section: EditDetailsSection;
  onPendingChange: (pending: boolean) => void;
  onSuccess: () => void;
};

export function EditDetailsForm({
  delivery,
  section,
  onPendingChange,
  onSuccess,
}: EditDetailsFormProps) {
  // Keep the original fields stable while delivery data refetches.
  // oxlint-disable-next-line react/hook-use-state -- The baseline is captured once and never updated.
  const [baseline] = useState(() => deliveryDetailsToFormValues(delivery));

  const canUpdateRates = useOrganizationPermission({ rate: ["update"] });

  const { isPending, mutateAsync } = useEditDeliveryDetails(
    delivery.organizationId,
    delivery.id
  );

  // A fresh schema per render would be handed to the form on every render, so
  // the options are built once per baseline.
  const options = useMemo(
    () => createEditDeliveryDetailsFormOptions(baseline, section),
    [baseline, section]
  );

  const [selectedCustomer, setSelectedCustomer] = useState<
    Pick<Customer, "id" | "name" | "archivedAt"> | undefined
  >(delivery.customer);

  const [selectedCarrier, setSelectedCarrier] =
    useState<SelectedCarrier | null>(delivery.carrier);

  const [assignee, setAssignee] = useState<DeliveryAssignee>(() =>
    deliveryAssigneeOf(baseline)
  );

  const [selectedRosterDriver, setSelectedRosterDriver] =
    useState<SelectedRosterDriver | null>(
      delivery.rosterDriver && {
        ...delivery.rosterDriver,
        truckNumber: delivery.truckNumber,
        trailerNumber: delivery.trailerNumber,
      }
    );

  // An active request belongs to whoever runs the load, so neither side may change.
  const assigneeLockReason =
    assignee === "own"
      ? rosterDriverLockReason(delivery.currentRequest)
      : carrierLockReason(delivery.currentRequest);

  const form = useAppForm({
    ...options,
    onSubmit: async ({ value }) => {
      try {
        const payload = buildChangedDeliveryDetailsPatch(value, baseline, {
          canUpdateRates,
          section,
        });

        if (!payload) {
          onSuccess();

          return;
        }

        onPendingChange(true);
        await mutateAsync(payload);
        onSuccess();
      } catch {
        // The mutation owns the error toast; consume the rejected submission.
      } finally {
        onPendingChange(false);
      }
    },
  });

  function changeAssignee(next: DeliveryAssignee) {
    // Truck and trailer belong to whoever ran the load before.
    form.setFieldValue("truckNumber", "");
    form.setFieldValue("trailerNumber", "");

    if (next === "own") {
      form.setFieldValue("carrierId", "");
      form.setFieldValue("carrierRate", "");
      form.setFieldValue("carrierReference", "");
      setSelectedCarrier(null);
    } else {
      form.setFieldValue("rosterDriverId", "");
      setSelectedRosterDriver(null);
    }

    setAssignee(next);
  }

  const loadFields = (
    <>
      <form.AppField
        name="loadNumber"
        children={(field) => (
          <field.TextField label="Load number" maxLength={100} />
        )}
      />
      <form.AppField
        name="customerId"
        children={(field) => (
          <>
            <CustomerSelector
              organizationId={delivery.organizationId}
              value={field.state.value}
              selectedCustomer={selectedCustomer}
              onChange={(customer) => {
                field.handleChange(customer.id);
                setSelectedCustomer(customer);
              }}
              onBlur={field.handleBlur}
              disabled={isPending}
              invalid={field.state.meta.isTouched && !field.state.meta.isValid}
            />
            <FieldErrors meta={field.state.meta} />
          </>
        )}
      />
      <form.AppField
        name="customerReference"
        children={(field) => (
          <field.TextField label="Customer reference" maxLength={200} />
        )}
      />
      <div className="grid grid-cols-2 gap-3">
        <form.AppField
          name="weightLb"
          children={(field) => (
            <field.TextField inputMode="numeric" label="Weight (lb)" />
          )}
        />
        <form.AppField
          name="palletCount"
          children={(field) => (
            <field.TextField inputMode="numeric" label="Pallets" />
          )}
        />
      </div>
      <form.AppField
        name="notes"
        children={(field) => (
          <field.TextareaField label="Notes" maxLength={500} />
        )}
      />
    </>
  );

  const carrierRateField =
    canUpdateRates && assignee === "carrier" ? (
      <form.AppField
        name="carrierRate"
        children={(field) => (
          <field.TextField
            label="Carrier rate (USD)"
            inputMode="decimal"
            placeholder="Optional, e.g. 2000"
          />
        )}
      />
    ) : null;

  const assignmentFields = (
    <>
      <DeliveryAssigneeToggle
        disabled={isPending || Boolean(assigneeLockReason)}
        onValueChange={changeAssignee}
        value={assignee}
      />
      {assignee === "own" ? (
        <form.AppField
          name="rosterDriverId"
          children={(field) => (
            <RosterDriverSelector
              organizationId={delivery.organizationId}
              pickup={{ deliveryId: delivery.id }}
              value={field.state.value}
              selectedDriver={selectedRosterDriver}
              onChange={(driver) => {
                field.handleChange(driver?.id ?? "");
                form.setFieldValue("truckNumber", driver?.truckNumber ?? "");

                form.setFieldValue(
                  "trailerNumber",
                  driver?.trailerNumber ?? ""
                );

                setSelectedRosterDriver(driver);
              }}
              onBlur={field.handleBlur}
              disabled={isPending}
              lockedReason={assigneeLockReason}
            />
          )}
        />
      ) : (
        <>
          <form.AppField
            name="carrierId"
            children={(field) => (
              <CarrierSelector
                organizationId={delivery.organizationId}
                value={field.state.value}
                selectedCarrier={selectedCarrier}
                onChange={(carrier) => {
                  field.handleChange(carrier?.id ?? "");
                  setSelectedCarrier(carrier);
                }}
                onBlur={field.handleBlur}
                disabled={isPending}
                lockedReason={assigneeLockReason}
              />
            )}
          />
          <div className="grid grid-cols-2 gap-3">
            <form.AppField
              name="carrierReference"
              children={(field) => (
                <field.TextField label="Carrier reference" maxLength={200} />
              )}
            />
            {/* The rate was agreed with the carrier, so it changes with them. */}
            {carrierRateField}
          </div>
        </>
      )}
      <div className="grid grid-cols-2 gap-3">
        <form.AppField
          name="truckNumber"
          children={(field) => (
            <field.TextField
              label="Truck number"
              maxLength={MAX_EQUIPMENT_NUMBER_LENGTH}
            />
          )}
        />
        <form.AppField
          name="trailerNumber"
          children={(field) => (
            <field.TextField
              label="Trailer number"
              maxLength={MAX_EQUIPMENT_NUMBER_LENGTH}
            />
          )}
        />
        <form.AppField
          name="equipmentType"
          children={(field) => (
            <field.SelectField items={equipmentTypeItems} label="Equipment" />
          )}
        />
        <form.AppField
          name="trailerLengthFt"
          children={(field) => (
            <field.TextField inputMode="numeric" label="Trailer (ft)" />
          )}
        />
      </div>
    </>
  );

  const rateFields = (
    <div className="grid grid-cols-2 gap-3">
      <form.AppField
        name="rate"
        children={(field) => (
          <field.TextField
            label="Rate (USD)"
            inputMode="decimal"
            placeholder="Optional, e.g. 2450"
          />
        )}
      />
      {carrierRateField}
    </div>
  );

  const fields = {
    assignment: assignmentFields,
    load: loadFields,
    rates: rateFields,
  };

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <fieldset className="space-y-4" disabled={isPending}>
        {fields[section]}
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
          <form.SubmitButton disabled={isPending}>
            Save details
          </form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();

    await form.handleSubmit();
  }
}
