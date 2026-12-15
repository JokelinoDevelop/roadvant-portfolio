import type { ReactNode } from "react";

type ListPageHeaderProps = {
  title: string;
  /** The line above the title: "9 drivers · 4 on a load now". */
  eyebrow?: ReactNode;
  /** Right-aligned: search, Filter and the page's main action. */
  children?: ReactNode;
};

/** A list page's heading on the canvas, with its search and actions beside it. */
export function ListPageHeader({
  title,
  eyebrow,
  children,
}: ListPageHeaderProps) {
  return (
    <header className="flex flex-wrap items-center gap-3">
      <div className="grid min-w-0 flex-[1_1_15rem] gap-0.5">
        <p className="text-muted-foreground text-control min-h-5">{eyebrow}</p>
        <h1 className="text-2xl leading-tight font-semibold tracking-tight">
          {title}
        </h1>
      </div>
      {children ? (
        <div className="flex min-w-0 flex-[0_1_auto] flex-wrap items-center gap-3 max-sm:w-full max-sm:gap-2 max-sm:[&>[data-slot=input-group]]:flex-[1_1_10rem]">
          {children}
        </div>
      ) : null}
    </header>
  );
}
