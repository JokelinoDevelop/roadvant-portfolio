import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type LabelledFieldProps = {
  label: string;
  /** The control's id, for a native input the label points at. */
  htmlFor?: string;
  /** The label's id, for a control that names itself with `aria-labelledby`. */
  labelId?: string;
  /** Shown under the control in red; the control should point at `errorId`. */
  error?: string | null;
  errorId?: string;
  className?: string;
  children: ReactNode;
};

/** A labelled control in a load's forms, with its error underneath. */
export function LabelledField({
  label,
  htmlFor,
  labelId,
  error,
  errorId,
  className,
  children,
}: LabelledFieldProps) {
  return (
    <div
      className={cn(
        "grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-1.5",
        className
      )}
    >
      <label
        className="text-control font-medium"
        htmlFor={htmlFor}
        id={labelId}
      >
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-destructive-text text-meta font-medium" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
