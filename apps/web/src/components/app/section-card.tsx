import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type SectionCardProps = {
  title: ReactNode;
  /** On the title's right: "+ Add", a note such as "Times are local to each stop". */
  action?: ReactNode;
  children: ReactNode;
  "aria-label"?: string;
  id?: string;
  className?: string;
};

/** A white card with a title row: Journey, Documents, Charges. */
export function SectionCard({
  title,
  action,
  children,
  "aria-label": ariaLabel,
  id,
  className,
}: SectionCardProps) {
  return (
    <section
      aria-label={ariaLabel}
      className={cn(
        "bg-card text-card-foreground shadow-card flex scroll-mt-20 flex-col gap-4 rounded-xl border px-5 py-5",
        className
      )}
      id={id}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

type SectionCardNoteProps = { children: ReactNode };

/** A quiet note in the title row. */
export function SectionCardNote({ children }: SectionCardNoteProps) {
  return <span className="text-muted-foreground text-meta">{children}</span>;
}

type SectionCardActionProps = {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  "aria-label"?: string;
};

/** The title row's link-style action: "+ Add". */
export function SectionCardAction({
  children,
  onClick,
  disabled = false,
  "aria-label": ariaLabel,
}: SectionCardActionProps) {
  return (
    <button
      aria-label={ariaLabel}
      className="text-primary-text text-control focus-visible:ring-ring/40 inline-flex items-center gap-1 rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-3.5"
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      {children}
    </button>
  );
}

type SectionRowProps = {
  label: ReactNode;
  value: ReactNode;
  /** The row that sums the ones above it. */
  total?: boolean;
};

/** A label and an amount, for charge lines. */
export function SectionRow({ label, value, total = false }: SectionRowProps) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-3 text-sm",
        total && "border-border-soft border-t pt-3.5 font-semibold"
      )}
    >
      <span className={total ? undefined : "text-foreground/90"}>{label}</span>
      <span className="font-mono">{value}</span>
    </div>
  );
}

type SectionFileRowProps = {
  icon: ReactNode;
  title: ReactNode;
  detail: ReactNode;
  /** Open, Download, More: right-aligned. */
  actions?: ReactNode;
};

/** A file in a card: an icon tile, its name over who added it, and its actions. */
export function SectionFileRow({
  icon,
  title,
  detail,
  actions,
}: SectionFileRowProps) {
  return (
    <li className="flex min-w-0 items-center gap-3">
      <span
        aria-hidden="true"
        className="bg-accent text-foreground/80 flex size-8 shrink-0 items-center justify-center rounded-md shadow-[inset_0_0_0_1px_var(--border-soft)] [&_svg]:size-4"
      >
        {icon}
      </span>
      <div className="grid min-w-0 flex-1 leading-tight">
        <span className="truncate font-medium">{title}</span>
        <span className="text-muted-foreground text-meta truncate">
          {detail}
        </span>
      </div>
      {actions ? (
        <div className="flex shrink-0 items-center gap-1.5">{actions}</div>
      ) : null}
    </li>
  );
}
