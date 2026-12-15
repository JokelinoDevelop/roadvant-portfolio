import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { CarrierDriver } from "@/features/carriers/carriers.types";

const TYPED_EMAIL = "typed";

type CarrierDriverPickerProps = {
  carrierName: string;
  /** The carrier's current (unarchived) drivers. */
  drivers: CarrierDriver[];
  /** The driver whose email the form holds, if any. */
  selectedId: string | undefined;
  onSelect: (driver: CarrierDriver | null) => void;
  disabled: boolean;
};

/** Picks one of the carrier's saved drivers, which fills the email below. */
export function CarrierDriverPicker({
  carrierName,
  drivers,
  selectedId,
  onSelect,
  disabled,
}: CarrierDriverPickerProps) {
  const items = [
    { value: TYPED_EMAIL, label: "Someone else (type an email)" },
    ...drivers.map((driver) => ({
      value: driver.id,
      label: `${driver.name} · ${driver.email}`,
    })),
  ];

  return (
    <Field>
      <FieldLabel htmlFor="carrier-driver">
        {carrierName}&apos;s driver
      </FieldLabel>
      <Select
        disabled={disabled}
        items={items}
        onValueChange={(value) => {
          onSelect(drivers.find((driver) => driver.id === value) ?? null);
        }}
        value={selectedId ?? TYPED_EMAIL}
      >
        <SelectTrigger className="w-full" id="carrier-driver">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {drivers.length === 0 ? (
        <FieldDescription>
          No saved drivers yet. Type an email and save it below.
        </FieldDescription>
      ) : null}
    </Field>
  );
}
