"use client";

import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { ToggleGroup as ToggleGroupPrimitive } from "@base-ui/react/toggle-group";
import { type VariantProps } from "class-variance-authority";
import * as React from "react";

import { toggleVariants } from "@/components/ui/toggle";
import { cn } from "@/lib/utils";

const ToggleGroupContext = React.createContext<
  VariantProps<typeof toggleVariants> & {
    spacing?: number;
    orientation?: "horizontal" | "vertical";
  }
>({
  size: "default",
  variant: "default",
  spacing: 2,
  orientation: "horizontal",
});

type Thumb = { left: number; top: number; width: number; height: number };

/**
 * Where the one pressed item of a segmented group sits, so a single thumb can
 * slide between items. Null before the first measurement, when nothing is
 * pressed, and when several are (a multiple-choice group): the items then
 * draw their own background, exactly as without a thumb.
 */
function useSegmentedThumb(enabled: boolean) {
  const groupRef = React.useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = React.useState<Thumb | null>(null);
  // The first position is taken, not travelled to.
  const [animated, setAnimated] = React.useState(false);

  React.useLayoutEffect(() => {
    const group = groupRef.current;

    if (!(enabled && group)) {
      return;
    }

    const measure = () => {
      const pressed = group.querySelectorAll<HTMLElement>(
        '[data-slot="toggle-group-item"][aria-pressed="true"]'
      );

      const [item] = pressed;

      if (pressed.length !== 1 || !item) {
        setThumb(null);

        return;
      }

      const next = {
        height: item.offsetHeight,
        left: item.offsetLeft,
        top: item.offsetTop,
        width: item.offsetWidth,
      };

      setThumb((current) =>
        current &&
        current.left === next.left &&
        current.top === next.top &&
        current.width === next.width &&
        current.height === next.height
          ? current
          : next
      );
    };

    measure();

    const frame = requestAnimationFrame(() => setAnimated(true));

    const mutations = new MutationObserver(measure);

    mutations.observe(group, {
      attributeFilter: ["aria-pressed"],
      attributes: true,
      childList: true,
      subtree: true,
    });

    const resizes = new ResizeObserver(measure);

    resizes.observe(group);

    for (const item of group.children) {
      resizes.observe(item);
    }

    return () => {
      cancelAnimationFrame(frame);
      mutations.disconnect();
      resizes.disconnect();
    };
  }, [enabled]);

  return { animated, groupRef, thumb };
}

function ToggleGroup({
  className,
  variant,
  size,
  spacing = 2,
  orientation = "horizontal",
  children,
  ...props
}: ToggleGroupPrimitive.Props &
  VariantProps<typeof toggleVariants> & {
    spacing?: number;
    orientation?: "horizontal" | "vertical";
  }) {
  const { animated, groupRef, thumb } = useSegmentedThumb(
    variant === "segmented"
  );

  return (
    <ToggleGroupPrimitive
      ref={groupRef}
      data-slot="toggle-group"
      data-thumb={thumb ? "" : undefined}
      data-variant={variant}
      data-size={size}
      data-spacing={spacing}
      data-orientation={orientation}
      style={{ "--gap": spacing } as React.CSSProperties}
      className={cn(
        "group/toggle-group flex w-fit flex-row items-center gap-[--spacing(var(--gap))] rounded-lg data-vertical:flex-col data-vertical:items-stretch data-[size=sm]:rounded-[min(var(--radius-md),10px)]",
        // Wider than its space (a phone), the strip scrolls within itself.
        variant === "segmented" &&
          "bg-accent relative isolate max-w-full [scrollbar-width:none] gap-0.5 overflow-x-auto rounded-[9px] p-[3px] shadow-[inset_0_0_0_1px_var(--border-soft)]",
        // Full width so the strip reads as the top edge of the surface it lives
        // on. The padding leaves room for a focus ring; the items' `-mb-px` puts
        // the selected rule on this border instead of above it.
        variant === "tabs" &&
          "w-full justify-start gap-1 rounded-none border-b px-1 pt-1 pb-0",
        className
      )}
      {...props}
    >
      {thumb ? (
        // The selected item's white tile, behind the labels, sliding to the
        // next choice. The items go transparent while it is there.
        <span
          aria-hidden="true"
          className={cn(
            "bg-background pointer-events-none absolute top-0 left-0 -z-1 rounded-md shadow-xs",
            animated &&
              "ease-emphasized transition-[translate,width,height] duration-250"
          )}
          data-slot="toggle-group-thumb"
          style={{
            height: thumb.height,
            translate: `${thumb.left}px ${thumb.top}px`,
            width: thumb.width,
          }}
        />
      ) : null}
      <ToggleGroupContext.Provider
        value={{ variant, size, spacing, orientation }}
      >
        {children}
      </ToggleGroupContext.Provider>
    </ToggleGroupPrimitive>
  );
}

function ToggleGroupItem({
  className,
  children,
  variant = "default",
  size = "default",
  ...props
}: TogglePrimitive.Props & VariantProps<typeof toggleVariants>) {
  const context = React.useContext(ToggleGroupContext);

  return (
    <TogglePrimitive
      data-slot="toggle-group-item"
      data-variant={context.variant || variant}
      data-size={context.size || size}
      data-spacing={context.spacing}
      className={cn(
        "shrink-0 group-data-[spacing=0]/toggle-group:rounded-none group-data-[spacing=0]/toggle-group:px-2 focus:z-10 focus-visible:z-10 group-data-[spacing=0]/toggle-group:has-data-[icon=inline-end]:pr-1.5 group-data-[spacing=0]/toggle-group:has-data-[icon=inline-start]:pl-1.5 group-data-horizontal/toggle-group:data-[spacing=0]:first:rounded-l-lg group-data-vertical/toggle-group:data-[spacing=0]:first:rounded-t-lg group-data-horizontal/toggle-group:data-[spacing=0]:last:rounded-r-lg group-data-vertical/toggle-group:data-[spacing=0]:last:rounded-b-lg group-data-horizontal/toggle-group:data-[spacing=0]:data-[variant=outline]:border-l-0 group-data-vertical/toggle-group:data-[spacing=0]:data-[variant=outline]:border-t-0 group-data-horizontal/toggle-group:data-[spacing=0]:data-[variant=outline]:first:border-l group-data-vertical/toggle-group:data-[spacing=0]:data-[variant=outline]:first:border-t",
        toggleVariants({
          variant: context.variant || variant,
          size: context.size || size,
        }),
        // The group's sliding thumb draws the selected tile instead.
        "group-data-thumb/toggle-group:aria-pressed:bg-transparent group-data-thumb/toggle-group:aria-pressed:shadow-none group-data-thumb/toggle-group:aria-pressed:hover:bg-transparent",
        className
      )}
      {...props}
    >
      {children}
    </TogglePrimitive>
  );
}

export { ToggleGroup, ToggleGroupItem };
