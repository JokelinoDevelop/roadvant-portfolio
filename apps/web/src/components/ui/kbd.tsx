import { cn } from "@/lib/utils";

/** A keyboard key hint, e.g. in tooltips, buttons and the list footer. */
function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn(
        "border-input bg-wash text-muted-foreground text-2xs inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[5px] border px-[5px] font-sans leading-none font-normal select-none",
        "in-data-[slot=tooltip-content]:border-primary-foreground/30 in-data-[slot=tooltip-content]:text-primary-foreground/70 in-data-[slot=button]:border-current/50 in-data-[slot=button]:bg-transparent in-data-[slot=button]:text-current/60 in-data-[slot=tooltip-content]:bg-transparent",
        className
      )}
      data-slot="kbd"
      {...props}
    />
  );
}

export { Kbd };
