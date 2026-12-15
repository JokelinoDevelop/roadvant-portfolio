import type { ReactNode } from "react";

import { Illustration } from "@/components/illustration";
import type { IllustrationName } from "@/components/illustration";
import { cn } from "@/lib/utils";

type EmptyStateProps = {
  illustration: IllustrationName;
  title: string;
  description?: ReactNode;
  /** What to do about it: one main action, e.g. "New load" or "Clear filters". */
  action?: ReactNode;
  /** A dashed frame, for a section inside a card rather than a table body. */
  framed?: boolean;
  /** Smaller art and spacing for a list inside a detail page. */
  compact?: boolean;
};

/** Nothing to show yet: a small illustration, one sentence, one main action. */
export function EmptyState({
  illustration,
  title,
  description,
  action,
  compact = false,
  framed = false,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "motion-safe:animate-rise-in flex flex-col items-center gap-2 px-4 py-10 text-center sm:px-6 sm:py-12",
        framed && "rounded-xl border border-dashed sm:py-10",
        compact && "py-6 sm:py-6"
      )}
    >
      <Illustration
        className={compact ? "h-18 w-24" : "mb-2 h-24 w-32 sm:h-30 sm:w-40"}
        name={illustration}
      />
      <p
        className={cn(
          "text-foreground font-semibold",
          framed || compact ? "text-base" : "text-xl tracking-[-0.025em]"
        )}
      >
        {title}
      </p>
      {description ? (
        <p className="text-muted-foreground max-w-sm text-sm text-balance">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
