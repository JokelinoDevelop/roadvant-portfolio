import { useState } from "react";

import { Input } from "@/components/ui/input";

type RangeDateInputProps = {
  label: string;
  /** The date the URL currently holds. */
  value: string;
  min?: string;
  max?: string;
  /** Receives every complete date; the caller ignores ones that make no usable range. */
  onEdit: (value: string) => void;
};

/**
 * A date input that shows what the user is typing while it has focus, rather
 * than the URL's date. Typing a year digit by digit passes through dates such
 * as 0002-03-05 that the caller rejects; a controlled input would snap back to
 * the URL's date on each one. Leaving the field shows the URL's date again.
 */
export function RangeDateInput({
  label,
  value,
  min,
  max,
  onEdit,
}: RangeDateInputProps) {
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <Input
      aria-label={label}
      className="h-9 w-40"
      max={max}
      min={min}
      onBlur={() => setEditing(null)}
      onChange={(event) => {
        const next = event.target.value;

        setEditing(next);

        if (next) {
          onEdit(next);
        }
      }}
      type="date"
      value={editing ?? value}
    />
  );
}
