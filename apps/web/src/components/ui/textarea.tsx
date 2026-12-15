import * as React from "react";

import { cn } from "@/lib/utils";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "border-input bg-background placeholder:text-subtle-foreground focus-visible:border-ring focus-visible:ring-ring/20 disabled:bg-wash disabled:text-subtle-foreground aria-invalid:border-destructive-text aria-invalid:ring-destructive-soft dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 flex field-sizing-content min-h-16 w-full rounded-md border px-3 py-2.5 text-sm shadow-xs transition-colors outline-none focus-visible:ring-3 disabled:cursor-not-allowed disabled:shadow-none aria-invalid:ring-3",
        className
      )}
      {...props}
    />
  );
}

export { Textarea };
