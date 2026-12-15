import { Input as InputPrimitive } from "@base-ui/react/input";
import * as React from "react";

import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "border-input bg-background file:text-foreground placeholder:text-subtle-foreground focus-visible:border-ring focus-visible:ring-ring/20 disabled:bg-wash disabled:text-subtle-foreground aria-invalid:border-destructive-text aria-invalid:ring-destructive-soft dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 h-10 w-full min-w-0 rounded-md border px-3 py-1 text-sm shadow-xs transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium focus-visible:ring-3 disabled:pointer-events-none disabled:cursor-not-allowed disabled:shadow-none aria-invalid:ring-3 max-md:h-11",
        className
      )}
      {...props}
    />
  );
}

export { Input };
