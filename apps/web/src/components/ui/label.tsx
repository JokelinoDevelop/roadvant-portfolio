import * as React from "react";

import { cn } from "@/lib/utils";

function Label({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"label"> & { variant?: "default" | "option" }) {
  return (
    <label
      data-slot="label"
      data-variant={variant}
      className={cn(
        "data-[variant=option]:bg-background data-[variant=option]:hover:border-input data-[variant=option]:focus-within:border-ring data-[variant=option]:focus-within:ring-ring/20 data-[variant=option]:has-data-checked:border-info data-[variant=option]:has-data-checked:ring-info-soft data-[variant=option]:has-data-checked:bg-selected/40 dark:data-[variant=option]:has-data-checked:bg-info/10 text-control data-[variant=option]:rounded-field flex items-center gap-2 leading-none font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50 data-[variant=option]:items-center data-[variant=option]:gap-3 data-[variant=option]:border data-[variant=option]:px-3.5 data-[variant=option]:py-3 data-[variant=option]:text-left data-[variant=option]:font-normal data-[variant=option]:transition-colors data-[variant=option]:duration-150 data-[variant=option]:focus-within:ring-3 data-[variant=option]:has-data-checked:ring-3",
        className
      )}
      {...props}
    />
  );
}

export { Label };
