"use client";

import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";

import { cn } from "@/lib/utils";

function RadioGroup({
  className,
  variant = "default",
  ...props
}: RadioGroupPrimitive.Props & {
  /** `list` joins options into one bordered, divided list. */
  variant?: "default" | "list";
}) {
  return (
    <RadioGroupPrimitive
      data-slot="radio-group"
      data-variant={variant}
      className={cn(
        "grid w-full gap-2 data-[variant=list]:gap-0 data-[variant=list]:divide-y data-[variant=list]:overflow-hidden data-[variant=list]:rounded-lg data-[variant=list]:border",
        className
      )}
      {...props}
    />
  );
}

function RadioGroupItem({ className, ...props }: RadioPrimitive.Root.Props) {
  return (
    <RadioPrimitive.Root
      data-slot="radio-group-item"
      className={cn(
        "group/radio-group-item peer border-input-strong bg-background group-has-[:focus-visible]/field-label:not-data-checked:border-input focus-visible:border-ring focus-visible:ring-ring/25 aria-invalid:border-destructive aria-invalid:ring-destructive/20 aria-invalid:aria-checked:border-info dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:data-checked:border-info dark:data-checked:bg-info data-checked:border-info data-checked:bg-info group-has-[:focus-visible]/field-label:data-checked:border-info relative flex aspect-square size-4 shrink-0 rounded-full border-[1.5px] outline-none group-has-[:focus-visible]/field-label:ring-0 after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-3",
        className
      )}
      {...props}
    >
      <RadioPrimitive.Indicator
        data-slot="radio-group-indicator"
        className="flex size-4 items-center justify-center"
      >
        <span className="bg-background absolute top-1/2 left-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full" />
      </RadioPrimitive.Indicator>
    </RadioPrimitive.Root>
  );
}

export { RadioGroup, RadioGroupItem };
