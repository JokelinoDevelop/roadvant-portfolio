import { TriangleAlert } from "lucide-react";
import { useId } from "react";

import { TimeZoneCombobox } from "@/components/form/time-zone/time-zone-combobox";
import { Input } from "@/components/ui/input";

import type { TimingWarning } from "../stops/appointment/stop-window";
import type { PlannedStop } from "./create-delivery-form.options";

type TimingWarningNoticeProps = {
  warning: TimingWarning;
  onFix: () => void;
};

/** The drive makes the drop-off's window impossible; one click moves it. */
export function TimingWarningNotice({
  warning,
  onFix,
}: TimingWarningNoticeProps) {
  return (
    <div
      className="bg-warning-soft flex items-start gap-2.5 rounded-lg px-3 py-2.5 text-sm"
      role="alert"
    >
      <TriangleAlert
        aria-hidden="true"
        className="text-warning-text mt-0.5 size-3.75 shrink-0"
      />
      <span className="flex-1">{warning.message}</span>
      <button
        className="text-warning-text font-semibold whitespace-nowrap hover:underline"
        onClick={onFix}
        type="button"
      >
        {warning.fix.label}
      </button>
    </div>
  );
}

type TypedAddressFieldsProps = {
  stop: PlannedStop;
  /** "Pickup" or "Drop-off", to name the group. */
  stopName: string;
  onChange: (patch: Partial<PlannedStop>) => void;
};

const ADDRESS_FIELDS = [
  { key: "locationName", label: "Place name", maxLength: 200 },
  { key: "street", label: "Street address", maxLength: 300 },
  { key: "city", label: "City", maxLength: 100 },
  { key: "region", label: "State / region", maxLength: 100 },
  { key: "postalCode", label: "Postal code", maxLength: 30 },
  { key: "country", label: "Country", maxLength: 100 },
] as const;

/** The stop's address typed by hand: for a place the search cannot find, or to complete one. */
export function TypedAddressFields({
  stop,
  stopName,
  onChange,
}: TypedAddressFieldsProps) {
  const id = useId();

  return (
    <fieldset
      aria-label={`${stopName} address`}
      className="bg-muted/50 grid gap-2.5 rounded-lg border p-3"
    >
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {ADDRESS_FIELDS.map(({ key, label, maxLength }) => (
          <div
            className={
              key === "locationName" || key === "street"
                ? "col-span-2 grid gap-1"
                : "grid gap-1"
            }
            key={key}
          >
            <label
              className="text-muted-foreground text-xs"
              htmlFor={`${id}-${key}`}
            >
              {label}
            </label>
            <Input
              id={`${id}-${key}`}
              maxLength={maxLength}
              // A typed address is not on the map until the API locates it.
              onChange={(event) =>
                onChange({
                  [key]: event.target.value,
                  customerLocationId: "",
                  latitude: null,
                  longitude: null,
                })
              }
              value={stop[key]}
            />
          </div>
        ))}
      </div>
      <div className="grid gap-1">
        <label className="text-muted-foreground text-xs" htmlFor={`${id}-zone`}>
          Time zone · appointments are local to the stop
        </label>
        <TimeZoneCombobox
          id={`${id}-zone`}
          onChange={(timeZone) => onChange({ timeZone })}
          savedTimeZone={stop.timeZone}
          value={stop.timeZone}
        />
      </div>
    </fieldset>
  );
}
