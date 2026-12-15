import { useState } from "react";
import type { ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

type StatCardProps = {
  label: string;
  /** A small mark beside the label; its tint names the metric's family. */
  icon: ReactNode;
  iconClassName: string;
  value: ReactNode;
  detail?: ReactNode;
  /** A chart or breakdown under the number, e.g. a sparkline. */
  visual?: ReactNode;
  /** Right of the value, e.g. a status pill. */
  badge?: ReactNode;
  loading?: boolean;
  className?: string;
};

/** A headline metric: label, big number, one line of context and a visual. */
export function StatCard({
  label,
  icon,
  iconClassName,
  value,
  detail,
  visual,
  badge,
  loading = false,
  className,
}: StatCardProps) {
  // Content that replaces its skeleton fades in.
  const [arrivedLoading] = useState(loading);

  return (
    <div
      className={cn(
        "bg-card flex flex-col gap-3 rounded-xl border p-4",
        className
      )}
    >
      <dt className="text-muted-foreground flex items-center gap-2 text-xs font-medium">
        <span
          aria-hidden="true"
          className={cn(
            "flex size-6 items-center justify-center rounded-md [&_svg]:size-3.5",
            iconClassName
          )}
        >
          {icon}
        </span>
        {label}
      </dt>
      <dd className="flex flex-1 flex-col gap-3">
        {loading ? (
          <>
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-3.5 w-36" />
            <Skeleton className="mt-auto h-8 w-full" />
          </>
        ) : (
          <div
            className={cn(
              "flex flex-1 flex-col gap-3",
              arrivedLoading && "motion-safe:animate-fade-in"
            )}
          >
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="text-2xl font-semibold tracking-tight tabular-nums">
                  {value}
                </span>
                {badge}
              </div>
              {detail ? (
                <span className="text-muted-foreground text-xs">{detail}</span>
              ) : null}
            </div>
            {visual ? <div className="mt-auto">{visual}</div> : null}
          </div>
        )}
      </dd>
    </div>
  );
}
