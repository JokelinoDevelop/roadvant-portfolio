import { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

type ScrollAreaProps = Omit<
  ComponentProps<typeof ScrollAreaPrimitive.Viewport>,
  "className"
> & {
  /** The box that takes the height; it does not scroll itself. */
  className?: string;
  /** The scrolling element inside it, which holds the content. */
  viewportClassName?: string;
};

/**
 * A scroll container whose scrollbar floats over the content instead of
 * taking width beside it, so content that starts or stops scrolling never
 * moves sideways, on any system. Scrolling itself stays native. The bar
 * shows only while the content is being scrolled, then fades, and can be
 * dragged while it shows; content that fits has none. Other props go to the
 * scrolling element.
 */
export function ScrollArea({
  className,
  viewportClassName,
  children,
  ...viewportProps
}: ScrollAreaProps) {
  return (
    <ScrollAreaPrimitive.Root
      className={cn("relative flex min-h-0 flex-col", className)}
    >
      <ScrollAreaPrimitive.Viewport
        className={cn(
          "focus-visible:outline-ring min-h-0 flex-1 overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2",
          viewportClassName
        )}
        {...viewportProps}
      >
        {children}
      </ScrollAreaPrimitive.Viewport>
      {/* Above sticky headers inside the area, below menus and dialogs. */}
      <ScrollAreaPrimitive.Scrollbar className="pointer-events-none z-30 m-0.5 flex w-2 justify-center rounded-full opacity-0 transition-opacity delay-300 duration-300 hover:pointer-events-auto hover:opacity-100 hover:delay-0 data-scrolling:pointer-events-auto data-scrolling:opacity-100 data-scrolling:delay-0 data-scrolling:duration-0">
        <ScrollAreaPrimitive.Thumb className="bg-foreground/30 hover:bg-foreground/45 w-full rounded-full" />
      </ScrollAreaPrimitive.Scrollbar>
    </ScrollAreaPrimitive.Root>
  );
}
