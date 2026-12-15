import { cn } from "@/lib/utils";

type LaneProps = {
  origin: string;
  destination: string;
  /**
   * `inline` puts both on one line, for compact rows and headings; each end
   * truncates with an ellipsis when the line is wider than its container.
   */
  layout?: "stacked" | "inline";
  className?: string;
};

/** Where a load goes: origin over destination, joined by a line. */
export function Lane({
  origin,
  destination,
  layout = "stacked",
  className,
}: LaneProps) {
  if (layout === "inline") {
    return (
      <span
        className={cn(
          "inline-flex max-w-full min-w-0 items-center font-medium",
          className
        )}
      >
        <span className="truncate">{origin}</span>
        <span
          aria-hidden="true"
          className="text-subtle-foreground mx-[5px] shrink-0 font-normal"
        >
          →
        </span>
        <span className="sr-only"> to </span>
        <span className="truncate">{destination}</span>
      </span>
    );
  }

  return (
    <span
      className={cn(
        "relative grid min-w-0 grid-cols-[10px_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1.5 font-medium",
        className
      )}
    >
      <span
        aria-hidden="true"
        className="bg-mark-off absolute top-3 bottom-3 left-[4.5px] w-px"
      />
      <span
        aria-hidden="true"
        className="border-foreground bg-background relative z-10 size-2 justify-self-center rounded-full border-[1.5px]"
      />
      <span className="truncate">{origin}</span>
      <span
        aria-hidden="true"
        className="border-foreground bg-foreground relative z-10 size-2 justify-self-center rounded-full border-[1.5px]"
      />
      <span className="truncate">
        <span className="sr-only">to </span>
        {destination}
      </span>
    </span>
  );
}
