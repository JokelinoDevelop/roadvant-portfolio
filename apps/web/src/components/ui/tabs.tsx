import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

function Tabs({
  className,
  orientation = "horizontal",
  ...props
}: TabsPrimitive.Root.Props) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      data-orientation={orientation}
      className={cn(
        "group/tabs flex min-w-0 gap-2 data-horizontal:flex-col",
        className
      )}
      {...props}
    />
  );
}

const tabsListVariants = cva(
  "group/tabs-list text-muted-foreground inline-flex w-fit items-center justify-center rounded-lg p-[3px] group-data-horizontal/tabs:h-8 group-data-vertical/tabs:h-fit group-data-vertical/tabs:flex-col data-[variant=line]:rounded-none",
  {
    variants: {
      variant: {
        default: "bg-muted",
        /** A card's tabs: underline in the accent on the list's bottom border. */
        line: "max-w-full [scrollbar-width:none] justify-start gap-6 overflow-x-auto border-b bg-transparent p-0 group-data-horizontal/tabs:h-auto max-sm:gap-4",
        /** A section list on the canvas, e.g. settings: plain rows, the active one a white card. */
        nav: "gap-1 overflow-x-auto bg-transparent p-0 group-data-vertical/tabs:overflow-visible data-[variant=nav]:rounded-none",
        /** A page's sections: tall triggers, underline on the list's bottom border. */
        page: "max-w-full [scrollbar-width:none] justify-start gap-0.5 overflow-x-auto bg-transparent p-0 group-data-horizontal/tabs:h-10.5 data-[variant=page]:rounded-none",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

function TabsList({
  className,
  variant = "default",
  children,
  ...props
}: TabsPrimitive.List.Props & VariantProps<typeof tabsListVariants>) {
  const underlined = variant === "line" || variant === "page";

  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(
        tabsListVariants({ variant }),
        underlined && "relative",
        className
      )}
      {...props}
    >
      {children}
      {underlined ? (
        // One rule under the open tab that slides to the next one. `line`
        // lists have a bottom border, which the rule sits on.
        <TabsPrimitive.Indicator
          data-slot="tabs-indicator"
          className={cn(
            "bg-info ease-emphasized pointer-events-none absolute left-0 h-0.5 w-(--active-tab-width) translate-x-(--active-tab-left) transition-[translate,width] duration-250",
            variant === "line" ? "-bottom-px" : "bottom-0"
          )}
          renderBeforeHydration
        />
      ) : null}
    </TabsPrimitive.List>
  );
}

function TabsTrigger({ className, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className={cn(
        "text-foreground/60 hover:text-foreground focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:outline-ring dark:text-muted-foreground dark:hover:text-foreground relative inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-1.5 py-0.5 text-sm font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow] duration-150 group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start focus-visible:ring-[3px] focus-visible:outline-1 disabled:pointer-events-none disabled:opacity-50 has-data-[icon=inline-end]:pr-1 has-data-[icon=inline-start]:pl-1 aria-disabled:pointer-events-none aria-disabled:opacity-50 group-data-[variant=default]/tabs-list:data-active:shadow-sm group-data-[variant=line]/tabs-list:data-active:shadow-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        "group-data-[variant=line]/tabs-list:bg-transparent group-data-[variant=line]/tabs-list:data-active:bg-transparent dark:group-data-[variant=line]/tabs-list:data-active:border-transparent dark:group-data-[variant=line]/tabs-list:data-active:bg-transparent",
        "data-active:bg-background data-active:text-foreground dark:data-active:border-input dark:data-active:bg-input/30 dark:data-active:text-foreground",
        "group-data-[variant=nav]/tabs-list:data-active:bg-card dark:group-data-[variant=nav]/tabs-list:data-active:bg-card group-data-[variant=nav]/tabs-list:data-active:border-border group-data-[variant=nav]/tabs-list:data-active:shadow-card group-data-[variant=nav]/tabs-list:hover:bg-sidebar-hover group-data-[variant=nav]/tabs-list:data-active:hover:bg-card group-data-[variant=nav]/tabs-list:text-foreground/80 dark:group-data-[variant=nav]/tabs-list:data-active:border-input group-data-[variant=nav]/tabs-list:h-9 group-data-[variant=nav]/tabs-list:flex-none group-data-[variant=nav]/tabs-list:gap-2.5 group-data-[variant=nav]/tabs-list:rounded-lg group-data-[variant=nav]/tabs-list:px-3",
        "group-data-[variant=page]/tabs-list:data-active:text-foreground max-sm:group-data-[variant=page]/tabs-list:text-control group-data-[variant=page]/tabs-list:h-full group-data-[variant=page]/tabs-list:flex-none group-data-[variant=page]/tabs-list:rounded-none group-data-[variant=page]/tabs-list:px-3 group-data-[variant=page]/tabs-list:text-sm group-data-[variant=page]/tabs-list:data-active:bg-transparent group-data-[variant=page]/tabs-list:data-active:shadow-none max-sm:group-data-[variant=page]/tabs-list:px-1.5 dark:group-data-[variant=page]/tabs-list:data-active:border-transparent dark:group-data-[variant=page]/tabs-list:data-active:bg-transparent max-sm:group-data-[variant=page]/tabs-list:[&_svg]:hidden",
        "group-data-[variant=line]/tabs-list:text-muted-foreground group-data-[variant=line]/tabs-list:data-active:text-foreground group-data-[variant=line]/tabs-list:flex-none group-data-[variant=line]/tabs-list:gap-[7px] group-data-[variant=line]/tabs-list:rounded-none group-data-[variant=line]/tabs-list:px-0 group-data-[variant=line]/tabs-list:pt-[15px] group-data-[variant=line]/tabs-list:pb-[13px]",
        className
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props) {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      // A panel fades in when its tab opens; the one it replaces leaves at once.
      className={cn(
        "flex-1 text-sm transition-opacity duration-200 ease-out outline-none data-starting-style:opacity-0",
        className
      )}
      {...props}
    />
  );
}

/** A tab's item count, e.g. "Active 24". */
function TabsCount({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      data-slot="tabs-count"
      className={cn(
        "text-muted-foreground text-xs font-normal tabular-nums",
        className
      )}
      {...props}
    />
  );
}

export {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  TabsCount,
  tabsListVariants,
};
