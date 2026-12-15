import { Temporal } from "@js-temporal/polyfill";
import { useState } from "react";

import type { CustomerLocation } from "@/features/customers/customers.types";

import { LabelledField } from "../shared/labelled-field";
import { StopDayField } from "../stops/appointment/stop-day-field";
import type { TimingWarning } from "../stops/appointment/stop-window";
import {
  appointmentDayOptions,
  moveAppointmentToDay,
  readAppointment,
  zoneAbbreviation,
} from "../stops/appointment/stop-window";
import { StopWindowField } from "../stops/appointment/stop-window-field";
import { REQUIRED_WHILE_REQUESTED } from "../stops/editor/stop-form.options";
import { stopValuesFromLocation } from "../stops/editor/stop-location-prefill";
import type { PlannedStop } from "./create-delivery-form.options";
import { hasAnyPlace, hasCompletePlace } from "./create-delivery-readiness";
import { SaveNewPlace } from "./save-new-place";
import { StopPlacePicker } from "./stop-place-picker";
import type { PickedPlace } from "./stop-place-picker";
import { TimingWarningNotice, TypedAddressFields } from "./stop-row-parts";

type StopFieldsProps = {
  organizationId: string;
  customerId: string;
  customerName: string | null;
  stop: PlannedStop;
  /** A create was attempted: missing parts are flagged. */
  attempted: boolean;
  /** A format problem in one of the stop's fields, e.g. its time zone. */
  fieldError: string | null;
  /** The drive from the pickup makes this window impossible. */
  warning?: TimingWarning | null;
  onChange: (patch: Partial<PlannedStop>) => void;
};

const stopNames = { pickup: "Pickup", dropoff: "Drop-off" } as const;

const placeQuestions = {
  pickup: "Choose where it picks up",
  dropoff: "Choose where it delivers",
} as const;

/** The fields a picked place writes on the stop. */
export function placeFields(
  place: PickedPlace,
  stop: PlannedStop
): Partial<PlannedStop> {
  if (place.source === "saved") {
    return {
      ...stopValuesFromLocation(place.location, stop),
      latitude: place.location.latitude,
      longitude: place.location.longitude,
    };
  }

  const { address } = place;

  return {
    customerLocationId: "",
    locationName: address.name,
    street: address.street ?? "",
    city: address.city ?? "",
    region: address.region ?? "",
    postalCode: address.postalCode ?? "",
    country: address.country ?? "",
    timeZone: address.timeZone,
    latitude: address.latitude,
    longitude: address.longitude,
  };
}

/** A new place named as typed, its address still to fill in. */
function newPlaceFields(name: string): Partial<PlannedStop> {
  return {
    locationName: name,
    street: "",
    city: "",
    region: "",
    postalCode: "",
    country: "",
    customerLocationId: "",
    latitude: null,
    longitude: null,
  };
}

/** "street address", "street address and city": what a driver request still needs. */
function missingAddressParts(stop: PlannedStop) {
  const labels: Record<(typeof REQUIRED_WHILE_REQUESTED)[number], string> = {
    locationName: "place name",
    street: "street address",
    city: "city",
    country: "country",
  };

  const missing = REQUIRED_WHILE_REQUESTED.filter(
    (key) => !stop[key].trim()
  ).map((key) => labels[key]);

  if (!stop.timeZone.trim()) {
    missing.push("time zone");
  }

  return new Intl.ListFormat("en-US").format(missing);
}

function placeError(stop: PlannedStop, attempted: boolean) {
  if (!attempted || hasCompletePlace(stop)) {
    return null;
  }

  return hasAnyPlace(stop)
    ? `Add the ${missingAddressParts(stop)}`
    : placeQuestions[stop.type];
}

/** The day and the time each get their own message after an attempt. */
function appointmentErrors(stop: PlannedStop, attempted: boolean) {
  if (!attempted || readAppointment(stop).kind !== "none") {
    return { day: null, time: null };
  }

  return {
    day: stop.appointmentDay ? null : "Pick a day",
    time: "Add a window or a time",
  };
}

/**
 * One stop of the new load: the place, the day and when the truck is
 * expected. Picking one of the customer's saved places brings its address,
 * zone and instructions along; an address the search cannot find is typed.
 */
export function StopFields({
  organizationId,
  customerId,
  customerName,
  stop,
  attempted,
  fieldError,
  warning = null,
  onChange,
}: StopFieldsProps) {
  const name = stopNames[stop.type];
  const id = `new-load-${stop.type}`;
  const [typingAddress, setTypingAddress] = useState(false);
  /** A new place is being typed to save for the customer. */
  const [newPlace, setNewPlace] = useState(false);

  const days = appointmentDayOptions(
    stop.timeZone || "UTC",
    Temporal.Now.instant()
  );

  const shape = readAppointment(stop);
  const pickedDay = shape.date || stop.appointmentDay;
  // Times typed before a day land on tomorrow, the usual next pickup.
  const timeDay = pickedDay || (days[1]?.date ?? days[0]?.date ?? "");
  const zone = stop.timeZone ? zoneAbbreviation(stop) : "";

  const place = placeError(stop, attempted) ?? fieldError;
  const appointment = appointmentErrors(stop, attempted);

  const showAddressFields =
    typingAddress ||
    (attempted && hasAnyPlace(stop) && !hasCompletePlace(stop));

  function pickPlace(picked: PickedPlace) {
    onChange(placeFields(picked, stop));
    setTypingAddress(false);
    setNewPlace(false);
  }

  function saveAsPlace(location: CustomerLocation) {
    pickPlace({ source: "saved", location });
  }

  return (
    <fieldset className="grid min-w-0 gap-4">
      <StopLegend type={stop.type} />
      <LabelledField
        error={place}
        errorId={`${id}-place-error`}
        label="Place"
        labelId={`${id}-place-label`}
      >
        <StopPlacePicker
          customerId={customerId}
          customerName={customerName}
          describedBy={place ? `${id}-place-error` : undefined}
          id={`${id}-place`}
          invalid={place !== null}
          labelledBy={`${id}-place-label`}
          onAddPlace={(typed) => {
            onChange(newPlaceFields(typed));
            setTypingAddress(true);
            setNewPlace(true);
          }}
          onPick={pickPlace}
          onTypeAddress={() => setTypingAddress(true)}
          organizationId={organizationId}
          stop={stop}
        />
      </LabelledField>
      {showAddressFields ? (
        <>
          <TypedAddressFields onChange={onChange} stop={stop} stopName={name} />
          {newPlace ? (
            <SaveNewPlace
              customerId={customerId}
              customerName={customerName}
              onSaved={saveAsPlace}
              organizationId={organizationId}
              stop={stop}
            />
          ) : null}
        </>
      ) : null}
      <LabelledField
        error={appointment.day}
        errorId={`${id}-day-error`}
        label="Day"
        labelId={`${id}-day-label`}
      >
        <StopDayField
          days={days}
          describedBy={appointment.day ? `${id}-day-error` : undefined}
          invalid={appointment.day !== null}
          labelledBy={`${id}-day-label`}
          onChange={(date) => onChange(moveAppointmentToDay(stop, date))}
          value={pickedDay}
        />
      </LabelledField>
      <LabelledField label="Time" labelId={`${id}-window-label`}>
        <StopWindowField
          day={timeDay}
          error={appointment.time}
          errorId={`${id}-window-error`}
          labelledBy={`${id}-window-label`}
          onChange={onChange}
          stop={stop}
          stopName={name}
          zone={zone}
        />
      </LabelledField>
      {warning ? (
        <TimingWarningNotice
          onFix={() => onChange(warning.fix)}
          warning={warning}
        />
      ) : null}
    </fieldset>
  );
}

type StopLegendProps = { type: PlannedStop["type"] };

function StopLegend({ type }: StopLegendProps) {
  const pickup = type === "pickup";

  return (
    <legend className="mb-3 w-full text-base font-semibold">
      <span className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className={
            pickup
              ? "border-info size-2.5 rounded-full border-2"
              : "bg-info size-2.5 rounded-full"
          }
        />
        {stopNames[type]}
        {pickup ? (
          <span
            aria-hidden="true"
            className="border-input ml-1 hidden flex-1 border-t border-dashed lg:-mr-6 lg:block"
          />
        ) : null}
      </span>
    </legend>
  );
}
