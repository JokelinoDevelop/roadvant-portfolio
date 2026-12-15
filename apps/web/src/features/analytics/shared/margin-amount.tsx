import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

type MarginAmountProps = { marginCents: number | null };

/** A margin in dollars; a loss reads as a warning, nothing measured as a dash. */
export function MarginAmount({ marginCents }: MarginAmountProps) {
  if (marginCents === null) {
    return <span className="text-subtle-foreground">—</span>;
  }

  return (
    <span
      className={cn("font-money", marginCents < 0 && "text-destructive-text")}
    >
      {formatMoney(marginCents, "USD")}
    </span>
  );
}
