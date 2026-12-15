import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type FactsPanelProps = {
  children: ReactNode;
  "aria-label"?: string;
  className?: string;
};

/** The white column of facts beside a record: sections split by hairlines. */
export function FactsPanel({
  children,
  "aria-label": ariaLabel,
  className,
}: FactsPanelProps) {
  return (
    <aside
      aria-label={ariaLabel}
      className={cn(
        "bg-card text-card-foreground shadow-card divide-border-soft flex flex-col divide-y overflow-hidden rounded-xl border",
        className
      )}
    >
      {children}
    </aside>
  );
}

type FactsSectionProps = {
  title: string;
  /** One link on the heading's right: "Change", "Edit", "Charges". */
  action?: ReactNode;
  children: ReactNode;
};

/** A titled group of facts: "DRIVER", "EQUIPMENT", "LOAD". */
export function FactsSection({ title, action, children }: FactsSectionProps) {
  return (
    <section className="flex flex-col gap-3 px-5 py-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-muted-foreground text-caps font-medium tracking-[0.05em] uppercase">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

type FactsLinkProps = {
  children: ReactNode;
  onClick: () => void;
  "aria-label"?: string;
};

/** The heading's link, as a button: it opens an editor or scrolls. */
export function FactsLink({
  children,
  onClick,
  "aria-label": ariaLabel,
}: FactsLinkProps) {
  return (
    <button
      aria-label={ariaLabel}
      className="text-primary-text text-control focus-visible:ring-ring/40 rounded-sm font-medium outline-none hover:underline focus-visible:ring-2"
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

type FactsListProps = { children: ReactNode };

/** Label and value rows in two columns. */
export function FactsList({ children }: FactsListProps) {
  return (
    <dl className="grid grid-cols-[minmax(0,7.75rem)_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-sm">
      {children}
    </dl>
  );
}

type FactRowProps = {
  label: string;
  children: ReactNode;
  /** Truck numbers, references: things people copy or compare. */
  mono?: boolean;
};

export function FactRow({ label, children, mono = false }: FactRowProps) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "flex min-w-0 items-center gap-1.5 wrap-anywhere",
          mono ? "font-mono" : "font-medium"
        )}
      >
        {children}
      </dd>
    </>
  );
}

type FactsNoteProps = { children: ReactNode };

/** Free text under the facts, such as the load's notes. */
export function FactsNote({ children }: FactsNoteProps) {
  return (
    <p className="bg-wash text-control rounded-md px-3 py-2 leading-normal wrap-break-word whitespace-pre-wrap">
      {children}
    </p>
  );
}

type FactsEmptyProps = {
  title: string;
  detail: string;
  /** Makes the whole line a button that starts filling the section in. */
  onAdd?: () => void;
};

/** A dashed circle and a line, for a section with nothing in it yet. */
export function FactsEmpty({ title, detail, onAdd }: FactsEmptyProps) {
  const content = (
    <>
      <span
        aria-hidden="true"
        className="border-input-strong text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-full border-[1.5px] border-dashed"
      >
        +
      </span>
      <span className="grid min-w-0">
        <span className="font-medium">{title}</span>
        <span className="text-muted-foreground text-meta">{detail}</span>
      </span>
    </>
  );

  // Without `onAdd` the plus is only a picture of an empty slot.
  return onAdd ? (
    <button
      className="hover:bg-wash focus-visible:outline-ring -mx-2 flex items-center gap-3 rounded-lg px-2 py-1.5 text-left focus-visible:outline-2"
      onClick={onAdd}
      type="button"
    >
      {content}
    </button>
  ) : (
    <div className="flex items-center gap-3">{content}</div>
  );
}

type MarginBarProps = {
  /** What the customer pays, in cents. */
  revenueCents: number;
  /** What the carrier or driver costs, in cents. */
  costCents: number;
};

/** Cost against revenue as one bar: the cost in grey, the margin in teal. */
export function MarginBar({ revenueCents, costCents }: MarginBarProps) {
  const costShare =
    revenueCents > 0 ? Math.min(1, Math.max(0, costCents / revenueCents)) : 1;

  return (
    <div
      aria-hidden="true"
      className="bg-track flex h-1.5 overflow-hidden rounded-[3px]"
    >
      <span
        className="bg-mark-off block h-full"
        style={{ width: `${costShare * 100}%` }}
      />
      <span className="bg-success block h-full flex-1" />
    </div>
  );
}

type FactsPersonProps = {
  /** The avatar, sized by the caller's Avatar. */
  avatar: ReactNode;
  name: ReactNode;
  detail?: ReactNode;
  /** One state on the right: "Accepted", "Completed". */
  status?: ReactNode;
};

/** A person in one row: avatar, name over a detail, and their state. */
export function FactsPerson({
  avatar,
  name,
  detail,
  status,
}: FactsPersonProps) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {avatar}
      <div className="grid min-w-0 flex-1 leading-tight">
        <span className="truncate font-semibold">{name}</span>
        {detail ? (
          <span className="text-muted-foreground text-meta truncate">
            {detail}
          </span>
        ) : null}
      </div>
      {status}
    </div>
  );
}

type FactsAmountProps = { label: string; children: ReactNode };

/** The section's headline amount: "Customer pays  $2,150.00". */
export function FactsAmount({ label, children }: FactsAmountProps) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-muted-foreground text-sm">{label}</span>
      <span className="font-money text-base font-semibold">{children}</span>
    </div>
  );
}

type FactsFootnoteProps = { children: ReactNode };

/** Small figures under an amount: "Driver cost $1,480.00 · Margin $670.00". */
export function FactsFootnote({ children }: FactsFootnoteProps) {
  return (
    <div className="text-muted-foreground text-meta [&_b]:text-foreground [&_b]:font-money flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 [&_b]:font-medium">
      {children}
    </div>
  );
}

type FactsLinkRowProps = {
  icon: ReactNode;
  title: ReactNode;
  detail: ReactNode;
  action?: ReactNode;
};

/** A shared link: an icon tile, its name over how it is used, and an action. */
export function FactsLinkRow({
  icon,
  title,
  detail,
  action,
}: FactsLinkRowProps) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span
        aria-hidden="true"
        className="bg-accent text-foreground/80 flex size-7 shrink-0 items-center justify-center rounded-md shadow-[inset_0_0_0_1px_var(--border-soft)] [&_svg]:size-3.5"
      >
        {icon}
      </span>
      <div className="grid min-w-0 flex-1 leading-tight">
        <span className="font-medium">{title}</span>
        <span className="text-muted-foreground text-meta truncate">
          {detail}
        </span>
      </div>
      {action}
    </div>
  );
}
