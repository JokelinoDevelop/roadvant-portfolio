import { useStore } from "@tanstack/react-form";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { FormEvent } from "react";
import { toast } from "sonner";

import { AppButton } from "@/components/app/app-button";
import { useAppForm } from "@/components/form/hooks";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import type { CustomerLocation } from "@/features/customers/customers.types";
import { useOrganizationPermission } from "@/features/organizations/organization-permissions";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { RosterDriverSelector } from "@/features/roster-drivers/selection/roster-driver-selector";
import type { SelectedRosterDriver } from "@/features/roster-drivers/selection/roster-driver-selector";

import type { DeliveryDetail } from "../deliveries.types";
import { LabelledField } from "../shared/labelled-field";
import { loadNumberConflictMessage } from "../shared/load-number-conflict";
import { timingWarning } from "../stops/appointment/stop-window";
import { useAssignNewLoad } from "./assign-new-load.mutation";
import { formIssues } from "./create-delivery-derivations";
import { createDeliveryFormOptions } from "./create-delivery-form.options";
import type {
  CreateDeliveryValues,
  PlannedStop,
} from "./create-delivery-form.options";
import { createDeliveryPayload } from "./create-delivery-payload";
import { deliveryReadiness, hasAnyPlace } from "./create-delivery-readiness";
import { useCreateDelivery } from "./create-delivery.mutation";
import { CustomerPicker } from "./customer-picker";
import { deliveryPlanningQueries } from "./delivery-planning.queries";
import type { PickedRecord } from "./picked-record";
import { placeFields, StopFields } from "./stop-fields";
import { useDriveSeconds } from "./use-drive-seconds";
import { UsualLanes } from "./usual-lanes";

type CreateDeliveryFormProps = {
  organizationId: string;
  onCancel: () => void;
  /** The load exists and its page is opening. */
  onCreated: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onPendingChange: (pending: boolean) => void;
};

/** Why the drop-off cannot be made from the pickup in time, once both are planned. */
function dropoffTimingWarning(
  pickup: PlannedStop | undefined,
  dropoff: PlannedStop | undefined,
  driveSeconds: number | null
) {
  return pickup && dropoff && driveSeconds !== null
    ? timingWarning(pickup, dropoff, driveSeconds)
    : null;
}

/**
 * The new load form: the customer, where and when it picks up and where and
 * when it delivers, and, when it is known already, which of our drivers
 * takes it. The PO, the rate and everything else are added on the load's
 * page. Nothing is saved until Create load, which then opens the new load.
 */
export function CreateDeliveryForm({
  organizationId,
  onCancel,
  onCreated,
  onDirtyChange,
  onPendingChange,
}: CreateDeliveryFormProps) {
  const timeZone = useOrganizationTimeZone();
  const navigate = useNavigate();
  const canWriteRates = useOrganizationPermission({ rate: ["update"] });

  const form = useAppForm(createDeliveryFormOptions(timeZone));
  const values = useStore(form.store, (state) => state.values);

  const createDelivery = useCreateDelivery(organizationId);
  const assignDriver = useAssignNewLoad(organizationId);

  const nextLoadNumber = useQuery(
    deliveryPlanningQueries.nextLoadNumber(organizationId)
  );

  const [customer, setCustomer] = useState<PickedRecord | null>(null);
  /** Who takes the load, when that is known already; null assigns later. */
  const [driver, setDriver] = useState<SelectedRosterDriver | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [creating, setCreating] = useState(false);

  const [pickup, dropoff] = values.stops;
  const driveSeconds = useDriveSeconds(organizationId, pickup, dropoff);
  const issues = formIssues(values);

  const dropoffWarning = dropoffTimingWarning(pickup, dropoff, driveSeconds);

  const customerMissing = attempted && values.customerId === "";

  function edit(apply: () => void) {
    apply();
    onDirtyChange(true);
  }

  function changeStop(index: number, patch: Partial<PlannedStop>) {
    edit(() =>
      form.setFieldValue(
        "stops",
        form.state.values.stops.map((stop, position) =>
          position === index ? { ...stop, ...patch } : stop
        )
      )
    );
  }

  function pickCustomer(picked: PickedRecord) {
    edit(() => {
      setCustomer(picked);
      form.setFieldValue("customerId", picked.id);

      // Saved places belong to the previous customer; the stops keep their addresses.
      form.setFieldValue(
        "stops",
        form.state.values.stops.map((stop) => ({
          ...stop,
          customerLocationId: "",
        }))
      );
    });
  }

  /** Both stops from one of the customer's usual lanes. */
  function pickLane(from: CustomerLocation, to: CustomerLocation) {
    edit(() =>
      form.setFieldValue(
        "stops",
        form.state.values.stops.map((stop) => ({
          ...stop,
          ...placeFields(
            {
              location: stop.type === "pickup" ? from : to,
              source: "saved",
            },
            stop
          ),
        }))
      )
    );
  }

  /**
   * Gives the new load to the chosen driver. The load exists either way, so
   * a refusal is said and the load still opens, with the driver to assign
   * there.
   */
  async function assign(
    delivery: DeliveryDetail,
    chosen: SelectedRosterDriver
  ) {
    try {
      await assignDriver.mutateAsync({
        deliveryId: delivery.id,
        rosterDriverId: chosen.id,
      });

      toast.success(
        `Load ${delivery.loadNumber} created and assigned to ${chosen.name}`
      );
    } catch (error) {
      const reason = error instanceof Error ? ` ${error.message}` : "";

      toast.error(
        `Load ${delivery.loadNumber} was created, but ${chosen.name} could not be assigned.${reason} Assign a driver on the load.`
      );
    }
  }

  /** The next free load number, asked for again; null when it cannot be read. */
  async function readNextLoadNumber() {
    const { data } = await nextLoadNumber.refetch();

    return data?.loadNumber ?? null;
  }

  /**
   * Creates the load under `loadNumber`. A number someone took while the
   * form was being filled in is a refusal, not a doubt, so the create is
   * repeated once under the next free one.
   */
  async function createNumbered(
    current: CreateDeliveryValues
  ): Promise<DeliveryDetail> {
    try {
      return await createDelivery.mutateAsync(
        createDeliveryPayload(current, canWriteRates)
      );
    } catch (error) {
      if (!(error instanceof Error) || !loadNumberConflictMessage(error)) {
        throw error;
      }
    }

    const loadNumber = await readNextLoadNumber();

    if (!loadNumber) {
      toast.error("Could not number the load. Try again.");

      throw new Error("No load number to retry with");
    }

    form.setFieldValue("loadNumber", loadNumber);

    try {
      return await createDelivery.mutateAsync(
        createDeliveryPayload({ ...current, loadNumber }, canWriteRates)
      );
    } catch (error) {
      if (error instanceof Error && loadNumberConflictMessage(error)) {
        toast.error("Could not number the load. Try again.");
      }

      throw error;
    }
  }

  async function createLoad() {
    const filled = form.state.values;

    // The number is kept once chosen, so a create repeated after a timeout
    // sends the same load and the API answers with the first one.
    const loadNumber =
      filled.loadNumber ||
      nextLoadNumber.data?.loadNumber ||
      (await readNextLoadNumber());

    const current = { ...filled, loadNumber: loadNumber ?? "" };

    if (!deliveryReadiness(current).ready || !formIssues(current).valid) {
      setAttempted(true);

      if (!loadNumber) {
        toast.error("Could not number the load. Try again.");
      }

      return;
    }

    form.setFieldValue("loadNumber", current.loadNumber);
    setCreating(true);
    onPendingChange(true);

    try {
      const delivery = await createNumbered(current);

      if (driver) {
        await assign(delivery, driver);
      } else {
        toast.success(`Load ${delivery.loadNumber} created`);
      }

      onCreated();

      void navigate({
        params: { id: delivery.id },
        search: {},
        to: "/deliveries/$id",
      });
    } catch {
      // The mutation toasts its failure; the form keeps what was entered.
    } finally {
      setCreating(false);
      onPendingChange(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // The customer picker's "Add a new customer" dialog is a form too.
    event.stopPropagation();
    void createLoad();
  }

  const stopError = (index: number) =>
    attempted
      ? ([...issues.messages.entries()].find(([key]) =>
          key.startsWith(`stops.${index}.`)
        )?.[1] ?? null)
      : null;

  return (
    <form className="grid gap-5" noValidate onSubmit={submit}>
      <fieldset className="grid min-w-0 gap-6" disabled={creating}>
        <div className="grid gap-2">
          <LabelledField
            error={customerMissing ? "Choose a customer" : null}
            errorId="new-load-customer-error"
            label="Customer"
            labelId="new-load-customer-label"
          >
            <CustomerPicker
              customer={customer}
              describedBy={
                customerMissing ? "new-load-customer-error" : undefined
              }
              invalid={customerMissing}
              labelledBy="new-load-customer-label"
              onChange={pickCustomer}
              organizationId={organizationId}
            />
          </LabelledField>
          {/* A shortcut for an empty form only: it never overwrites a stop. */}
          {customer && values.stops.every((stop) => !hasAnyPlace(stop)) ? (
            <UsualLanes
              customerId={customer.id}
              onPick={pickLane}
              organizationId={organizationId}
            />
          ) : null}
        </div>
        <div className="grid min-w-0 items-start gap-6 lg:grid-cols-2 lg:gap-8">
          {pickup ? (
            <StopFields
              attempted={attempted}
              customerId={values.customerId}
              customerName={customer?.name ?? null}
              fieldError={stopError(0)}
              onChange={(patch) => changeStop(0, patch)}
              organizationId={organizationId}
              stop={pickup}
            />
          ) : null}
          {dropoff ? (
            <StopFields
              attempted={attempted}
              customerId={values.customerId}
              customerName={customer?.name ?? null}
              fieldError={stopError(1)}
              onChange={(patch) => changeStop(1, patch)}
              organizationId={organizationId}
              stop={dropoff}
              warning={dropoffWarning}
            />
          ) : null}
        </div>
        <div className="border-border-soft border-t pt-4">
          <RosterDriverSelector
            optional
            onChange={(next) =>
              edit(() => {
                setDriver(next);
                form.setFieldValue("rosterDriverId", next?.id ?? "");
              })
            }
            organizationId={organizationId}
            pickup={
              pickup && pickup.latitude !== null && pickup.longitude !== null
                ? { latitude: pickup.latitude, longitude: pickup.longitude }
                : null
            }
            placeholder="Assign later"
            quiet
            selectedDriver={driver}
            value={driver?.id ?? ""}
          />
        </div>
      </fieldset>
      {/* Stays in reach while a short window scrolls the form under it. */}
      <DialogFooter className="sticky -bottom-[18px] z-10">
        <Button
          disabled={creating}
          onClick={onCancel}
          type="button"
          variant="outline"
        >
          Cancel
        </Button>
        <AppButton isLoading={creating} type="submit">
          Create load
        </AppButton>
      </DialogFooter>
    </form>
  );
}
