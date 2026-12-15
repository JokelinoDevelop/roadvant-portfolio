import { Switch as SwitchPrimitive } from "@base-ui/react/switch";

import { cn } from "@/lib/utils";

/** An on/off setting that applies at once; navy when on. */
function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "bg-mark-off data-checked:bg-primary focus-visible:ring-ring/40 relative inline-flex h-[22px] w-[38px] shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-200 outline-none focus-visible:ring-3 data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="bg-background ease-spring pointer-events-none block size-[18px] rounded-full shadow-sm transition-transform duration-200 data-checked:translate-x-4"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
