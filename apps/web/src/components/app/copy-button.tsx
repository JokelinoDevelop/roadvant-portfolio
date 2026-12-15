import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type CopyButtonProps = {
  value: string;
  /** What is copied, for the accessible name and the toast: "load number". */
  label: string;
  className?: string;
};

/** Copies `value` to the clipboard without triggering a surrounding row. */
export function CopyButton({ value, label, className }: CopyButtonProps) {
  // The icon turns into a check for a moment, right where the click was.
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) {
      return;
    }

    const reset = setTimeout(() => setCopied(false), 1600);

    return () => clearTimeout(reset);
  }, [copied]);

  return (
    <Button
      aria-label={`Copy ${label}`}
      className={cn("text-subtle-foreground hover:text-foreground", className)}
      onClick={async (event) => {
        event.stopPropagation();

        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          toast.success(`Copied ${label}`);
        } catch {
          toast.error(`Couldn't copy the ${label}`);
        }
      }}
      size="icon-xs"
      type="button"
      variant="ghost"
    >
      {copied ? (
        <Check
          aria-hidden="true"
          className="text-success-text motion-safe:animate-pop"
        />
      ) : (
        <Copy aria-hidden="true" />
      )}
    </Button>
  );
}
