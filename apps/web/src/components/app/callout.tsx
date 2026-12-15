import { TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

type CalloutProps = {
  title: ReactNode;
  children?: ReactNode;
  /** One action on the right, e.g. "Create a team". */
  action?: ReactNode;
};

/**
 * A page-wide warning that needs a decision: an ochre band with an icon,
 * a bold lead, one line on why, and the action that fixes it.
 */
export function Callout({ title, children, action }: CalloutProps) {
  return (
    <div
      className="border-warning/30 bg-warning-soft/70 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border px-4 py-3"
      role="status"
    >
      <span
        aria-hidden="true"
        className="bg-warning-soft text-warning-text border-warning/25 flex size-8 shrink-0 items-center justify-center rounded-md border [&_svg]:size-4"
      >
        <TriangleAlert />
      </span>
      <div className="grid min-w-0 flex-1 basis-72 gap-0.5">
        <p className="text-sm font-semibold">{title}</p>
        {children ? (
          <p className="text-muted-foreground text-meta">{children}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}
