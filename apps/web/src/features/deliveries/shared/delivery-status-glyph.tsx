import { cn } from "@/lib/utils";

import type { DeliveryStatus } from "./delivery-status";
import { deliveryStatusLabels } from "./delivery-status";

/**
 * 14px status marks. The shape alone tells statuses apart (dashed ring,
 * quarter fill, half fill, check, cross); colour only reinforces it.
 */
const glyphs: Record<DeliveryStatus, React.ReactNode> = {
  active: (
    <>
      <circle
        className="stroke-success"
        cx="7"
        cy="7"
        fill="none"
        r="5.5"
        strokeWidth="1.5"
      />
      <path className="fill-success" d="M7 7V3.4A3.6 3.6 0 0 1 7 10.6Z" />
    </>
  ),
  awaiting_driver: (
    <>
      <circle
        className="stroke-warning"
        cx="7"
        cy="7"
        fill="none"
        r="5.5"
        strokeWidth="1.5"
      />
      <path className="fill-warning" d="M7 7V3.4A3.6 3.6 0 0 1 10.6 7Z" />
    </>
  ),
  cancelled: (
    <>
      <circle className="fill-subtle-foreground" cx="7" cy="7" r="6.2" />
      <path
        className="stroke-background"
        d="m5 5 4 4M9 5 5 9"
        strokeLinecap="round"
        strokeWidth="1.5"
      />
    </>
  ),
  completed: (
    <>
      <circle className="fill-info" cx="7" cy="7" r="6.2" />
      <path
        className="stroke-background"
        d="m4.4 7.1 1.8 1.8 3.5-3.6"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.6"
      />
    </>
  ),
  draft: (
    <circle
      className="stroke-subtle-foreground"
      cx="7"
      cy="7"
      fill="none"
      r="5.5"
      strokeDasharray="2.2 2"
      strokeWidth="1.5"
    />
  ),
};

type DeliveryStatusGlyphProps = {
  status: DeliveryStatus;
  className?: string;
};

/** The status mark on its own; pair it with a visible or accessible label. */
export function DeliveryStatusGlyph({
  status,
  className,
}: DeliveryStatusGlyphProps) {
  return (
    <svg
      aria-hidden="true"
      className={cn("size-3.5 shrink-0", className)}
      viewBox="0 0 14 14"
    >
      {glyphs[status]}
    </svg>
  );
}

type DeliveryStatusLabelProps = {
  status: DeliveryStatus;
  className?: string;
};

/** Glyph and label, the one way a delivery's status is shown. */
export function DeliveryStatusLabel({
  status,
  className,
}: DeliveryStatusLabelProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap",
        className
      )}
    >
      <DeliveryStatusGlyph status={status} />
      {deliveryStatusLabels[status]}
    </span>
  );
}
