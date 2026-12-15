import { DEFAULT_ARRIVAL_RADIUS_METERS } from "@roadvant/shared/geofence";
import { revalidateLogic } from "@tanstack/react-form";
import { useId } from "react";
import type { FormEvent } from "react";

import {
  ArrivalAreaControl,
  errorText,
} from "@/components/form/arrival-area/arrival-area-fields";
import { useAppForm } from "@/components/form/hooks";
import { TimeZoneField } from "@/components/form/time-zone/time-zone-field";
import type { MapPosition } from "@/components/map/arrival-area-geojson";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";
import { AddressSearchPicker } from "@/features/deliveries/create-delivery/address-search-picker";
import { formatFeet } from "@/lib/distance-format";

import { customerLocationFieldsSchema } from "./customer-location-fields-schema";
import type {
  CustomerLocationFieldsPayload,
  CustomerLocationFieldsValues,
} from "./customer-location-fields-schema";

/** One part of a saved place, edited on its own from its row. */
export type CustomerLocationFormSection = "address" | "arrival" | "hours";

type CustomerLocationFormProps = {
  /**
   * The part whose fields show. The rest of the place is sent as it was
   * given, so saving one part never changes another. A new place starts
   * with "address" alone and gets the rest from its row.
   */
  section: CustomerLocationFormSection;
  organizationId: string;
  defaultValues: CustomerLocationFieldsValues;
  pending: boolean;
  submitLabel: string;
  /** A prefilled draft (a typed stop address) can be saved unchanged. */
  allowUnchanged: boolean;
  onSubmit: (values: CustomerLocationFieldsPayload) => Promise<void>;
  /** The saved location's geocoded position, for the arrival area map. */
  position?: MapPosition | null;
};

/** The typed radius in meters, or the default one for an empty box. */
function radiusMetersOf(radius: string) {
  const meters = Number(radius);

  return radius.trim() !== "" && Number.isFinite(meters)
    ? meters
    : DEFAULT_ARRIVAL_RADIUS_METERS;
}

export function CustomerLocationForm({
  section,
  organizationId,
  defaultValues,
  pending,
  submitLabel,
  allowUnchanged,
  onSubmit,
  position = null,
}: CustomerLocationFormProps) {
  const form = useAppForm({
    defaultValues,
    validationLogic: revalidateLogic({
      mode: "submit",
      modeAfterSubmission: "change",
    }),
    validators: { onDynamic: customerLocationFieldsSchema },
    onSubmit: async ({ value }) => {
      await onSubmit(customerLocationFieldsSchema.parse(value));
    },
  });

  const addressSearchLabelId = useId();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // The stop editor around a "save as location" dialog is a form too.
    event.stopPropagation();
    void form.handleSubmit();
  }

  const address = (
    <>
      <form.AppField
        name="name"
        children={(field) => (
          <field.TextField
            autoFocus
            label="Name"
            maxLength={200}
            placeholder="e.g. Main DC"
          />
        )}
      />
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-1 text-sm font-medium">Address</legend>
        <div className="grid gap-1.5 sm:col-span-2">
          <span className="sr-only" id={addressSearchLabelId}>
            Search the address
          </span>
          <AddressSearchPicker
            disabled={pending}
            fallback="Type the address below."
            labelledBy={addressSearchLabelId}
            onPick={(found) => {
              // The search fills the boxes; they stay editable.
              form.setFieldValue("street", found.street ?? "");
              form.setFieldValue("city", found.city ?? "");
              form.setFieldValue("region", found.region ?? "");
              form.setFieldValue("postalCode", found.postalCode ?? "");

              if (found.country) {
                form.setFieldValue("country", found.country);
              }
            }}
            organizationId={organizationId}
            placeholder="Search an address to fill these in"
          />
        </div>
        <div className="sm:col-span-2">
          <form.AppField
            name="street"
            children={(field) => (
              <field.TextField label="Street" maxLength={300} />
            )}
          />
        </div>
        <form.AppField
          name="city"
          children={(field) => <field.TextField label="City" maxLength={100} />}
        />
        <form.AppField
          name="region"
          children={(field) => (
            <field.TextField label="State or region" maxLength={100} />
          )}
        />
        <form.AppField
          name="postalCode"
          children={(field) => (
            <field.TextField label="Postal code" maxLength={30} />
          )}
        />
        <form.AppField
          name="country"
          children={(field) => (
            <field.TextField label="Country" maxLength={100} />
          )}
        />
      </fieldset>
      <form.AppField
        name="timeZone"
        children={() => (
          <TimeZoneField
            description="Appointments at this place are in its local time."
            disabled={pending}
            initialTimeZone={defaultValues.timeZone}
          />
        )}
      />
    </>
  );

  const hours = (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <form.AppField
          name="receivingHours"
          children={(field) => (
            <field.TextareaField
              className="min-h-16"
              label="Receiving hours"
              maxLength={500}
              placeholder="e.g. Mon–Fri 06:00–14:00"
            />
          )}
        />
        <form.AppField
          name="dockNotes"
          children={(field) => (
            <field.TextareaField
              className="min-h-16"
              label="Dock and gate notes"
              maxLength={2000}
              placeholder="e.g. Dock 4, check in at security"
            />
          )}
        />
      </div>
      <form.AppField
        name="defaultInstructions"
        children={(field) => (
          <field.TextareaField
            className="min-h-16"
            description="Filled into a stop's instructions when this place is picked."
            label="Instructions for drivers"
            maxLength={2000}
          />
        )}
      />
    </>
  );

  const arrival = (
    <fieldset className="grid gap-3">
      {/* The dialog's title and description already say what this is. */}
      <legend className="sr-only">Arrival area</legend>
      <form.Subscribe
        selector={(state) => ({
          values: {
            arrivalKind: state.values.arrivalKind,
            arrivalRadius: state.values.arrivalRadius,
            arrivalOutline: state.values.arrivalOutline,
          },
          outlineError: state.fieldMeta.arrivalOutline?.errors[0],
        })}
      >
        {({ values, outlineError }) => (
          <ArrivalAreaControl
            center={position}
            disabled={pending}
            onKindChange={(kind) => form.setFieldValue("arrivalKind", kind)}
            onOutlineChange={(outline) =>
              form.setFieldValue("arrivalOutline", outline)
            }
            outlineError={errorText(outlineError)}
            radiusField={
              <form.AppField
                name="arrivalRadius"
                children={(field) => (
                  <field.TextField
                    // People here think in feet; the radius is kept
                    // in meters, so the field says what that comes to.
                    description={`About ${formatFeet(radiusMetersOf(values.arrivalRadius))}`}
                    iconRight={
                      <span className="text-muted-foreground">meters</span>
                    }
                    inputMode="numeric"
                    label="Radius"
                    placeholder={String(DEFAULT_ARRIVAL_RADIUS_METERS)}
                  />
                )}
              />
            }
            values={values}
          />
        )}
      </form.Subscribe>
    </fieldset>
  );

  const sections = { address, arrival, hours };

  return (
    <form className="space-y-4" onSubmit={submit}>
      <fieldset className="space-y-4" disabled={pending}>
        {sections[section]}
      </fieldset>
      <DialogFooter>
        <DialogClose
          render={
            <Button disabled={pending} type="button" variant="outline">
              Cancel
            </Button>
          }
        />
        <form.AppForm>
          <form.Subscribe selector={(state) => state.isDefaultValue}>
            {(isDefaultValue) => (
              <form.SubmitButton
                disabled={pending || (isDefaultValue && !allowUnchanged)}
              >
                {submitLabel}
              </form.SubmitButton>
            )}
          </form.Subscribe>
        </form.AppForm>
      </DialogFooter>
    </form>
  );
}
