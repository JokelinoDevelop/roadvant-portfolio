import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

type MarginValueProps = { marginCents: number };

/** A negative margin means the load loses money, so it reads as a warning. */
export function MarginValue({ marginCents }: MarginValueProps) {
  return (
    <span
      className={cn("font-money", marginCents < 0 && "text-destructive-text")}
    >
      {formatMoney(marginCents, "USD")}
    </span>
  );
}
