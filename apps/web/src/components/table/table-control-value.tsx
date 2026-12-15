import type { ReactNode } from "react";

type TableControlValueProps = {
  label: string;
  children: ReactNode;
};

export function TableControlValue({ label, children }: TableControlValueProps) {
  return (
    <span className="flex min-w-0 items-center">
      <span className="text-muted-foreground shrink-0 border-r px-3 font-normal">
        {label}
      </span>
      <span className="flex min-w-0 items-center gap-1.5 px-3">{children}</span>
    </span>
  );
}
