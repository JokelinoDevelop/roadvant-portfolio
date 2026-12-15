import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type SettingsCardProps = {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  /** Owners' destructive actions: a red title and a red hairline. */
  tone?: "default" | "danger";
};

/**
 * One settings section as a white card: title, what it covers, its fields.
 * A form inside ends with `SettingsCardFooter`, which carries its own save.
 */
export function SettingsCard({
  title,
  description,
  children,
  tone = "default",
}: SettingsCardProps) {
  const titleId = `settings-${title.toLowerCase().replaceAll(" ", "-")}`;

  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        "bg-card text-card-foreground shadow-card flex flex-col gap-4 rounded-2xl border p-5 text-sm",
        tone === "danger" && "border-destructive-soft"
      )}
    >
      <div className="grid gap-0.5">
        <h2
          className={cn(
            "text-base font-semibold",
            tone === "danger" && "text-destructive-text"
          )}
          id={titleId}
        >
          {title}
        </h2>
        {description ? (
          <p className="text-muted-foreground text-meta">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

type SettingsColumnsProps = {
  /** The section's main forms. */
  children: ReactNode;
  /** Lighter cards that sit beside them once the page is wide enough. */
  aside: ReactNode;
};

/**
 * A section's cards in two columns: forms at a readable width, the smaller
 * cards beside them instead of further down the page. Narrower than the
 * `settings` container's breakpoint, the aside follows the forms.
 */
export function SettingsColumns({ children, aside }: SettingsColumnsProps) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 @4xl/settings:grid-cols-[minmax(0,1fr)_22.5rem]">
      <div className="grid min-w-0 gap-4">{children}</div>
      <div className="grid min-w-0 gap-4">{aside}</div>
    </div>
  );
}

type SettingsCardFooterProps = { children: ReactNode };

/** The band across a card's bottom: what is unsaved, and the save. */
export function SettingsCardFooter({ children }: SettingsCardFooterProps) {
  return (
    <div className="bg-wash -mx-5 mt-1 -mb-5 flex flex-wrap items-center gap-3 rounded-b-2xl border-t px-5 py-3">
      {children}
    </div>
  );
}

type SettingsRowProps = {
  label: string;
  value: ReactNode;
};

/** A setting someone may read but not change: its name over its value. */
export function SettingsReadOnlyRow({ label, value }: SettingsRowProps) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-muted-foreground text-meta">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
