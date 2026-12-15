import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "group/button focus-visible:border-ring focus-visible:ring-ring/40 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 text-control inline-flex shrink-0 items-center justify-center rounded-md border border-transparent bg-clip-padding font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow,filter,opacity,translate] duration-150 outline-none select-none focus-visible:ring-3 disabled:pointer-events-none disabled:opacity-45 aria-invalid:ring-3 motion-safe:active:translate-y-px [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "from-primary-highlight to-primary text-primary-foreground shadow-primary bg-linear-to-b hover:brightness-125",
        info: "bg-info text-info-foreground hover:bg-info/90",
        outline:
          "border-input from-background to-wash text-foreground hover:to-muted aria-expanded:to-muted [&_svg]:text-muted-foreground bg-linear-to-b shadow-xs",
        secondary:
          "bg-secondary text-secondary-foreground aria-expanded:bg-secondary aria-expanded:text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)]",
        ghost:
          "text-muted-foreground hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground",
        destructive:
          "border-destructive/30 bg-background text-destructive-text hover:bg-destructive-soft/60",
        link: "text-primary-text px-0 underline-offset-4 hover:underline",
        /** On the navy map: translucent white, as the map's own chrome. */
        map: "focus-visible:ring-map-foreground/50 border-white/18 bg-white/10 text-white backdrop-blur-[6px] hover:bg-white/16 aria-expanded:bg-white/16 [&_svg]:text-white/80",
        "outline-active":
          "border-ring bg-background text-foreground ring-ring/25 hover:bg-muted aria-expanded:bg-muted ring-2",
      },
      shape: {
        default: "",
        circle: "rounded-full!",
      },
      // Below md every size reaches a 44px tap target: the larger ones grow,
      // the inline xs ones keep their look and widen an invisible hit area.
      size: {
        control: "h-9 gap-0 px-0 text-xs max-md:min-h-11",
        default:
          "h-9 gap-[7px] px-[13px] has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5 max-md:min-h-11",
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-md has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 max-md:relative max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-2.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 px-2.5 in-data-[slot=button-group]:rounded-md has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 max-md:min-h-11 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-[42px] gap-2 px-[18px] text-sm has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4 max-md:min-h-11",
        icon: "size-9 max-md:min-h-11 max-md:min-w-11",
        "icon-xs":
          "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg max-md:relative max-md:after:absolute max-md:after:-inset-2.5 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-8 in-data-[slot=button-group]:rounded-lg max-md:min-h-11 max-md:min-w-11",
        "icon-lg": "size-[42px]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
      shape: "default",
    },
  }
);

function Button({
  className,
  shape = "default",
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, shape, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
