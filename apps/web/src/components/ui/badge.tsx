import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "group/badge focus-visible:border-ring focus-visible:ring-ring/25 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 inline-flex h-[22px] w-fit shrink-0 items-center justify-center gap-1.5 overflow-hidden rounded-4xl border border-transparent px-2.5 py-0.5 text-xs font-medium whitespace-nowrap transition-all focus-visible:ring-[3px] has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",

        secondary: "bg-accent text-foreground [a]:hover:bg-secondary",

        destructive: "bg-destructive-soft text-destructive-ink",

        success: "bg-success-soft text-success-text",

        warning: "bg-warning-soft text-warning-text",

        info: "bg-info-soft text-info-ink",

        outline: "border-input bg-background text-foreground",

        /** A reason or a person's state: white, bordered, led by a StatusDot. */
        chip: "border-input bg-background text-foreground h-5 gap-[5px] pr-2 pl-[7px]",

        "outline-success": "border-success/40 text-success-text",

        "outline-warning": "border-warning/50 text-warning-text",

        "outline-info": "border-info/40 text-primary-text",

        "outline-destructive": "border-destructive/40 text-destructive-text",

        ghost:
          "hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50",

        link: "text-primary-text underline-offset-4 hover:underline",

        count: "bg-primary text-primary-foreground size-5 px-0 tabular-nums",

        "outline-mono": "border-border text-foreground font-mono",

        "outline-muted": "border-border text-muted-foreground",
      },
    },

    defaultVariants: {
      variant: "default",
    },
  }
);

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  });
}

export type BadgeVariant = NonNullable<
  VariantProps<typeof badgeVariants>["variant"]
>;

export { Badge, badgeVariants };
