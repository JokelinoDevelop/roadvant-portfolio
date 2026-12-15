import { Temporal } from "@js-temporal/polyfill";
import { DEFAULT_ARRIVAL_RADIUS_METERS } from "@roadvant/shared/geofence";
import { ChevronDown } from "lucide-react";
import { useState } from "react";

import {
  ARRIVAL_AREA_HELP,
  ArrivalAreaControl,
  errorText,
} from "@/components/form/arrival-area/arrival-area-fields";
import { FieldErrors } from "@/components/form/field-errors";
import { withForm } from "@/components/form/hooks";
import { TimeZoneField } from "@/components/form/time-zone/time-zone-field";
import type { MapPosition } from "@/components/map/arrival-area-geojson";
import { Field, FieldLabel } from "@/components/ui/field";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CustomerLocationPicker } from "@/features/customers/selection/customer-location-picker";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";

import { LabelledField } from "../../shared/labelled-field";
import { StopDayField } from "../appointment/stop-day-field";
import {
  appointmentDayOptions,
  zoneAbbreviation,
} from "../appointment/stop-window";
import type { AppointmentFields } from "../appointment/stop-window";
import { StopWindowField } from "../appointment/stop-window-field";
import {
  datedWindow,
  moveWindowToDay,
  windowEndNote,
} from "./stop-editor-appointment";
import { createStopDefaultValues } from "./stop-form.options";
import {
  arrivalAreaValuesFromLocation,
  locationDraftFromStop,
  STOP_LOCATION_FIELDS,
  stopValuesFromLocation,
} from "./stop-location-prefill";

type StopFormFieldsProps = {
  organizationId: string;
  /** The load's customer, whose saved places the stop can be picked from. */
  customerId: string;
  isPending: boolean;
  /** The day picked for the appointment; "" for a stop without one. */
  appointmentDay: string;
  onAppointmentDayChange: (day: string) => void;
  initialTimeZone: string;
  /** The stop's located position, for the arrival area map. */
  position: MapPosition | null;
};

const defaultProps: StopFormFieldsProps = {
  organizationId: "",
  customerId: "",
  isPending: false,
  appointmentDay: "",
  onAppointmentDayChange: (_day: string): void => undefined,
  initialTimeZone: "",
  position: null,
};

const stopNames = { pickup: "Pickup", dropoff: "Drop-off" } as const;

/**
 * A stop's fields, essentials first: pickup or drop-off, the place, the day
 * and time it is expected, and instructions for the driver. The time zone
 * (taken from the place) and the arrival area sit behind "More details",
 * which opens by itself when one of them needs fixing.
 */
export const StopFormFields = withForm({
  defaultValues: createStopDefaultValues,
  props: defaultProps,
  // oxlint-disable-next-line func-name-matching -- This render callback is a React component that uses hooks.
  render: function StopFormFields({
    form,
    organizationId,
    customerId,
    isPending,
    appointmentDay,
    onAppointmentDayChange,
    initialTimeZone,
    position,
  }) {
    const organizationTimeZone = useOrganizationTimeZone();
    const [moreOpen, setMoreOpen] = useState(false);

    const addressFields = (
      <>
        <form.AppField
          name="locationName"
          children={(field) => (
            <field.TextField label="Place name" maxLength={200} />
          )}
        />
        <form.AppField
          name="street"
          children={(field) => (
            <field.TextField label="Street address" maxLength={300} />
          )}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <form.AppField
            name="city"
            children={(field) => (
              <field.TextField label="City" maxLength={100} />
            )}
          />
          <form.AppField
            name="region"
            children={(field) => (
              <field.TextField label="State / region" maxLength={100} />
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
        </div>
      </>
    );

    return (
      <fieldset className="grid min-w-0 gap-4" disabled={isPending}>
        <form.AppField
          name="type"
          children={(field) => (
            <Field>
              <FieldLabel>Stop type</FieldLabel>
              <ToggleGroup
                aria-label="Stop type"
                className="w-full"
                variant="segmented"
                value={[field.state.value]}
                onValueChange={(values) => {
                  const [value] = values;

                  if (value === "pickup" || value === "dropoff") {
                    field.handleChange(value);
                  }
                }}
              >
                <ToggleGroupItem
                  className="flex-1"
                  value="pickup"
                  disabled={isPending}
                >
                  Pickup
                </ToggleGroupItem>
                <ToggleGroupItem
                  className="flex-1"
                  value="dropoff"
                  disabled={isPending}
                >
                  Drop-off
                </ToggleGroupItem>
              </ToggleGroup>
              <FieldErrors meta={field.state.meta} />
            </Field>
          )}
        />
        <div className="grid gap-3">
          <h3 className="text-control font-medium">Place</h3>
          {customerId ? (
            <form.Subscribe selector={(state) => state.values}>
              {(values) => (
                <CustomerLocationPicker
                  address={values}
                  plannedStop={values}
                  customerId={customerId}
                  disabled={isPending}
                  idPrefix="stop"
                  locationDraft={locationDraftFromStop(
                    values,
                    organizationTimeZone
                  )}
                  onPick={(location) => {
                    if (!location) {
                      form.setFieldValue("customerLocationId", "");

                      return;
                    }

                    const prefill = stopValuesFromLocation(location, values);

                    for (const name of STOP_LOCATION_FIELDS) {
                      form.setFieldValue(name, prefill[name]);
                    }

                    const area = arrivalAreaValuesFromLocation(location);
                    form.setFieldValue("arrivalKind", area.arrivalKind);
                    form.setFieldValue("arrivalRadius", area.arrivalRadius);
                    form.setFieldValue("arrivalOutline", area.arrivalOutline);
                  }}
                  organizationId={organizationId}
                  selectedId={values.customerLocationId}
                >
                  {addressFields}
                </CustomerLocationPicker>
              )}
            </form.Subscribe>
          ) : (
            addressFields
          )}
        </div>
        <form.Subscribe
          selector={(state) => ({
            timeZone: state.values.timeZone,
            type: state.values.type,
          })}
        >
          {({ timeZone, type }) => (
            // Both ends are form fields, so writing them marks the form changed.
            <form.AppField
              name="appointmentStart"
              children={(startField) => (
                <form.AppField
                  name="appointmentEnd"
                  children={(endField) => {
                    const appointment = {
                      appointmentDay,
                      appointmentEnd: endField.state.value,
                      appointmentStart: startField.state.value,
                    };

                    const zone = timeZone || organizationTimeZone;

                    const days = appointmentDayOptions(
                      zone,
                      Temporal.Now.instant()
                    );

                    const write = (
                      day: string,
                      window: Pick<
                        AppointmentFields,
                        "appointmentStart" | "appointmentEnd"
                      >
                    ) => {
                      onAppointmentDayChange(day);
                      startField.handleChange(window.appointmentStart);
                      endField.handleChange(window.appointmentEnd);
                    };

                    return (
                      <>
                        <LabelledField label="Day" labelId="stop-day-label">
                          <StopDayField
                            allowPast
                            days={days}
                            invalid={false}
                            labelledBy="stop-day-label"
                            onChange={(day) =>
                              write(day, moveWindowToDay(appointment, day))
                            }
                            value={appointmentDay}
                          />
                        </LabelledField>
                        <LabelledField label="Time" labelId="stop-window-label">
                          <StopWindowField
                            // Times typed before a day land on tomorrow, the usual next stop.
                            day={
                              appointmentDay ||
                              (days[1]?.date ?? days[0]?.date ?? "")
                            }
                            error={
                              errorText(startField.state.meta.errors[0]) ??
                              errorText(endField.state.meta.errors[0])
                            }
                            errorId="stop-window-error"
                            labelledBy="stop-window-label"
                            note={windowEndNote(appointment)}
                            onChange={(fields) =>
                              write(fields.appointmentDay, datedWindow(fields))
                            }
                            overnight
                            stop={appointment}
                            stopName={stopNames[type]}
                            zone={zoneAbbreviation({
                              ...appointment,
                              timeZone: zone,
                            })}
                          />
                          {appointmentDay ||
                          appointment.appointmentStart ||
                          appointment.appointmentEnd ? (
                            <button
                              className="text-primary-text text-control focus-visible:ring-ring/40 justify-self-start rounded-sm font-medium outline-none hover:underline focus-visible:ring-3"
                              onClick={() =>
                                write("", {
                                  appointmentEnd: "",
                                  appointmentStart: "",
                                })
                              }
                              type="button"
                            >
                              Remove appointment
                            </button>
                          ) : null}
                        </LabelledField>
                      </>
                    );
                  }}
                />
              )}
            />
          )}
        </form.Subscribe>
        <form.AppField
          name="instructions"
          children={(field) => (
            <field.TextareaField
              label="Instructions"
              maxLength={2000}
              placeholder="Optional: gate access, loading dock, or contact details"
            />
          )}
        />
        <form.Subscribe
          selector={(state) =>
            // A problem in a hidden field would block the save unseen.
            [
              state.fieldMeta.timeZone,
              state.fieldMeta.arrivalRadius,
              state.fieldMeta.arrivalOutline,
            ].some((meta) => (meta?.errors.length ?? 0) > 0)
          }
        >
          {(hasHiddenError) => {
            const open = moreOpen || hasHiddenError;

            return (
              <div className="grid gap-4">
                <button
                  aria-controls="stop-more-details"
                  aria-expanded={open}
                  className="text-primary-text text-control focus-visible:ring-ring/40 inline-flex items-center gap-1 justify-self-start rounded-sm font-medium outline-none hover:underline focus-visible:ring-3"
                  onClick={() => setMoreOpen(!open)}
                  type="button"
                >
                  More details
                  <ChevronDown aria-hidden="true" className="size-4" />
                </button>
                {open ? (
                  <div
                    className="motion-safe:animate-rise-in grid gap-4"
                    id="stop-more-details"
                  >
                    <form.AppField
                      name="timeZone"
                      children={() => (
                        <TimeZoneField
                          disabled={isPending}
                          initialTimeZone={initialTimeZone}
                        />
                      )}
                    />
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
                          disabled={isPending}
                          onKindChange={(kind) =>
                            form.setFieldValue("arrivalKind", kind)
                          }
                          onOutlineChange={(outline) =>
                            form.setFieldValue("arrivalOutline", outline)
                          }
                          outlineError={errorText(outlineError)}
                          radiusField={
                            <form.AppField
                              name="arrivalRadius"
                              children={(field) => (
                                <field.TextField
                                  description={ARRIVAL_AREA_HELP}
                                  inputMode="numeric"
                                  label="Arrival area radius (meters)"
                                  placeholder={String(
                                    DEFAULT_ARRIVAL_RADIUS_METERS
                                  )}
                                />
                              )}
                            />
                          }
                          values={values}
                        />
                      )}
                    </form.Subscribe>
                  </div>
                ) : null}
              </div>
            );
          }}
        </form.Subscribe>
      </fieldset>
    );
  },
});
