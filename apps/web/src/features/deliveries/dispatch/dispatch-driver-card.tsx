import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { PopoverTitle } from "@/components/ui/popover";

type DriverCardHeaderProps = {
  title: string;
  /** Under the title: the load, and who it is for. */
  detail: ReactNode;
  /** Back to the step before; null on the card's first step. */
  onBack: (() => void) | null;
  disabled?: boolean;
};

/** Every step of the driver card starts the same: what it does, for which load. */
export function DriverCardHeader({
  title,
  detail,
  onBack,
  disabled = false,
}: DriverCardHeaderProps) {
  return (
    <div className="border-border-soft flex items-center gap-2 border-b px-4 py-3">
      {onBack ? (
        <Button
          aria-label="Back"
          className="-ml-1.5"
          disabled={disabled}
          onClick={onBack}
          size="icon-sm"
          variant="ghost"
        >
          <ArrowLeft aria-hidden="true" />
        </Button>
      ) : null}
      <div className="grid min-w-0 gap-0.5">
        <PopoverTitle render={<p className="text-control font-semibold" />}>
          {title}
        </PopoverTitle>
        <p className="text-muted-foreground truncate text-xs">{detail}</p>
      </div>
    </div>
  );
}

type DriverCardSectionProps = { children: ReactNode };

export function DriverCardBody({ children }: DriverCardSectionProps) {
  return <div className="grid gap-3 px-4 py-3.5">{children}</div>;
}

/** The step's question and its two answers, as a dialog's footer reads. */
export function DriverCardFooter({ children }: DriverCardSectionProps) {
  return (
    <div className="bg-wash border-border-soft grid gap-2.5 border-t px-4 py-3">
      {children}
    </div>
  );
}

export function DriverCardButtons({ children }: DriverCardSectionProps) {
  return <div className="flex justify-end gap-2">{children}</div>;
}
