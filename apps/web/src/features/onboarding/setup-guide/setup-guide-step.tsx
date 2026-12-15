import { Check, Circle } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import type { SetupStep } from "./setup-guide-steps";

type SetupGuideStepProps = {
  step: SetupStep;
  /** The first open step; the only one small screens show. */
  isNext: boolean;
  /** What completes the step; omitted once it is done. */
  action?: ReactNode;
};

export function SetupGuideStep({ step, isNext, action }: SetupGuideStepProps) {
  return (
    <li
      className={cn(
        "min-h-11 items-center gap-3 px-4 py-2",
        isNext ? "flex" : "hidden md:flex"
      )}
    >
      {step.done ? (
        <Check aria-hidden="true" className="text-success size-4 shrink-0" />
      ) : (
        <Circle
          aria-hidden="true"
          className="text-muted-foreground/60 size-4 shrink-0"
        />
      )}
      <div className="min-w-0 flex-1 text-sm">
        <span
          className={cn("font-medium", step.done && "text-muted-foreground")}
        >
          {step.title}
          {step.done ? <span className="sr-only"> (done)</span> : null}
        </span>
        {step.done ? null : (
          <span className="text-muted-foreground block truncate md:ml-2 md:inline">
            {step.reason}
          </span>
        )}
      </div>
      {step.done ? null : action}
    </li>
  );
}
