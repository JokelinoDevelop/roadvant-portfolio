import { cn } from "@/lib/utils";

type ChangeNoteProps = {
  /** Whole percent or points; null when there is nothing to compare with. */
  change: number | null;
  unit: "percent" | "points";
  /** Which way is good news; "neither" keeps the note neutral, as for cost. */
  goodWhen: "up" | "down" | "neither";
  /** What it is compared with, e.g. "vs previous 30 days". */
  children?: string;
};

function changeText(change: number, unit: ChangeNoteProps["unit"]) {
  const size = Math.abs(change);

  if (unit === "percent") {
    return `${size}%`;
  }

  return size === 1 ? "1 pt" : `${size} pts`;
}

function toneOf(change: number, goodWhen: ChangeNoteProps["goodWhen"]) {
  if (goodWhen === "neither") {
    return "text-muted-foreground";
  }

  const good = goodWhen === "up" ? change > 0 : change < 0;

  return good ? "text-success-text" : "text-destructive-text";
}

/** "▲ 9% vs previous 30 days", green or red by whether the change is good. */
export function ChangeNote({
  change,
  unit,
  goodWhen,
  children,
}: ChangeNoteProps) {
  if (change === null) {
    return children ? <span>No earlier range to compare</span> : null;
  }

  if (change === 0) {
    return (
      <span>
        <span className="text-muted-foreground font-medium">No change</span>
        {children ? ` ${children}` : null}
      </span>
    );
  }

  const arrow = change > 0 ? "▲" : "▼";
  const direction = change > 0 ? "up" : "down";

  return (
    <span>
      <span className={cn("font-medium", toneOf(change, goodWhen))}>
        <span aria-hidden="true">{arrow}</span>
        <span className="sr-only">{direction}</span> {changeText(change, unit)}
      </span>
      {children ? ` ${children}` : null}
    </span>
  );
}
