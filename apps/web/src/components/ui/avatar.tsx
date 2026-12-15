import { Avatar as AvatarPrimitive } from "@base-ui/react/avatar";
import * as React from "react";

import { cn } from "@/lib/utils";

function Avatar({
  className,
  shape = "circle",
  size = "default",
  tone = "default",
  ...props
}: AvatarPrimitive.Root.Props & {
  /**
   * `brand` is the 32px organization mark on a navy gradient; `record` is
   * the same mark at 56px, heading a driver's or customer's page.
   */
  shape?: "circle" | "square" | "brand" | "record";
  /** `xl` is the 56px picture on a profile. */
  size?: "default" | "sm" | "lg" | "xl";
  tone?: "default" | "sidebar" | "info" | "selected" | "unassigned";
}) {
  return (
    <AvatarPrimitive.Root
      data-slot="avatar"
      data-shape={shape}
      data-size={size}
      data-tone={tone}
      className={cn(
        "group/avatar after:border-foreground/6 relative flex size-7 shrink-0 rounded-full select-none after:absolute after:inset-0 after:rounded-full after:border after:mix-blend-darken data-[shape=brand]:size-8 data-[shape=brand]:rounded-md data-[shape=brand]:after:rounded-md data-[shape=record]:size-14 data-[shape=record]:rounded-2xl data-[shape=record]:after:rounded-2xl data-[shape=square]:rounded-lg data-[shape=square]:after:rounded-lg data-[size=lg]:size-10 data-[size=sm]:size-6 data-[size=xl]:size-14 data-[tone=selected]:after:hidden data-[tone=unassigned]:after:hidden dark:after:mix-blend-lighten",
        className
      )}
      {...props}
    />
  );
}

function AvatarImage({ className, ...props }: AvatarPrimitive.Image.Props) {
  return (
    <AvatarPrimitive.Image
      data-slot="avatar-image"
      className={cn(
        "aspect-square size-full rounded-full object-cover group-data-[shape=brand]/avatar:rounded-md group-data-[shape=record]/avatar:rounded-2xl group-data-[shape=square]/avatar:rounded-lg",
        className
      )}
      {...props}
    />
  );
}

function AvatarFallback({
  className,
  ...props
}: AvatarPrimitive.Fallback.Props) {
  return (
    <AvatarPrimitive.Fallback
      data-slot="avatar-fallback"
      className={cn(
        "bg-secondary text-foreground/85 group-data-[tone=selected]/avatar:bg-primary group-data-[tone=selected]/avatar:text-primary-foreground group-data-[tone=unassigned]/avatar:border-input-strong group-data-[tone=unassigned]/avatar:bg-background group-data-[tone=unassigned]/avatar:text-muted-foreground group-data-[tone=sidebar]/avatar:bg-sidebar-primary group-data-[tone=sidebar]/avatar:text-sidebar-primary-foreground group-data-[tone=info]/avatar:bg-info-soft group-data-[tone=info]/avatar:text-primary-text group-data-[shape=brand]/avatar:from-brand-highlight group-data-[shape=brand]/avatar:to-primary group-data-[shape=brand]/avatar:text-primary-foreground group-data-[shape=record]/avatar:from-brand-highlight group-data-[shape=record]/avatar:to-primary group-data-[shape=record]/avatar:text-primary-foreground group-data-[size=lg]/avatar:text-control flex size-full items-center justify-center rounded-full text-xs font-semibold group-data-[shape=brand]/avatar:rounded-md group-data-[shape=brand]/avatar:bg-linear-160 group-data-[shape=brand]/avatar:tracking-wide group-data-[shape=record]/avatar:rounded-2xl group-data-[shape=record]/avatar:bg-linear-160 group-data-[shape=record]/avatar:text-lg group-data-[shape=record]/avatar:tracking-wide group-data-[shape=square]/avatar:rounded-lg group-data-[size=xl]/avatar:text-lg group-data-[tone=info]/avatar:font-medium group-data-[tone=unassigned]/avatar:border-[1.5px] group-data-[tone=unassigned]/avatar:border-dashed group-data-[tone=unassigned]/avatar:font-normal",
        className
      )}
      {...props}
    />
  );
}

function AvatarBadge({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="avatar-badge"
      className={cn(
        "bg-primary text-primary-foreground ring-background absolute right-0 bottom-0 z-10 inline-flex items-center justify-center rounded-full bg-blend-color ring-2 select-none",
        "group-data-[size=sm]/avatar:size-2 group-data-[size=sm]/avatar:[&>svg]:hidden",
        "group-data-[size=default]/avatar:size-2.5 group-data-[size=default]/avatar:[&>svg]:size-2",
        "group-data-[size=lg]/avatar:size-3 group-data-[size=lg]/avatar:[&>svg]:size-2",
        className
      )}
      {...props}
    />
  );
}

function AvatarGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="avatar-group"
      className={cn(
        "group/avatar-group *:data-[slot=avatar]:ring-background flex -space-x-2 *:data-[slot=avatar]:ring-2",
        className
      )}
      {...props}
    />
  );
}

function AvatarGroupCount({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="avatar-group-count"
      className={cn(
        "bg-muted text-muted-foreground ring-background relative flex size-8 shrink-0 items-center justify-center rounded-full text-sm ring-2 group-has-data-[size=lg]/avatar-group:size-10 group-has-data-[size=sm]/avatar-group:size-6 [&>svg]:size-4 group-has-data-[size=lg]/avatar-group:[&>svg]:size-5 group-has-data-[size=sm]/avatar-group:[&>svg]:size-3",
        className
      )}
      {...props}
    />
  );
}

export {
  Avatar,
  AvatarImage,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarBadge,
};
