import { cn } from "@/lib/utils.ts";

type BrandMarkProps = {
  className?: string;
};

// Small master of the symbol from brand/logo/roadvant-symbol-small.svg. On the
// blue tile both lanes are white, as on the app icon and favicon.
const SYMBOL_OUTER_LANE =
  "M5.3 21V13.2A10.2 10.2 0 0 1 15.5 3H19.3V6.8H15.5A6.4 6.4 0 0 0 9.1 13.2V21Z";
const SYMBOL_INNER_LANE =
  "M11.6 21V13.2A3.9 3.9 0 0 1 15.5 9.3H19.3V13.1H15.5A0.1 0.1 0 0 0 15.4 13.2V21Z";

/**
 * The Roadvant symbol on the 32px brand tile, in the slot of an organization
 * mark. Decorative: the name always sits beside it.
 */
export function BrandMark({ className }: BrandMarkProps) {
  return (
    <span
      className={cn(
        "from-brand-highlight to-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-md bg-linear-160",
        className
      )}
    >
      <svg
        aria-hidden="true"
        className="size-6"
        viewBox="0 0 24 24"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path d={SYMBOL_OUTER_LANE} fill="currentColor" />
        <path d={SYMBOL_INNER_LANE} fill="currentColor" />
      </svg>
    </span>
  );
}
