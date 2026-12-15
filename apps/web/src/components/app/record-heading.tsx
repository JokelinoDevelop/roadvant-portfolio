import type { ReactNode } from "react";

type RecordHeadingProps = {
  /** The small line above: number, status, customer, live. */
  meta: ReactNode;
  title: ReactNode;
  /** Right-aligned buttons. */
  actions?: ReactNode;
};

/** A record's heading on the canvas, outside a map: meta line, title, actions. */
export function RecordHeading({ meta, title, actions }: RecordHeadingProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="grid min-w-0 gap-0.5">
        <div className="text-muted-foreground text-control [&_code]:text-foreground flex flex-wrap items-center gap-x-2.5 gap-y-1 [&_code]:font-mono">
          {meta}
        </div>
        <h1 className="text-2xl leading-tight font-semibold tracking-tight text-balance">
          {title}
        </h1>
      </div>
      {actions ? (
        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2 max-sm:w-full max-sm:[&>[data-slot=input-group]]:flex-[1_1_10rem]">
          {actions}
        </div>
      ) : null}
    </div>
  );
}
