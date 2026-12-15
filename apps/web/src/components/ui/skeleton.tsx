import { cn } from "@/lib/utils";

function Skeleton({
  className,
  shape = "default",
  ...props
}: React.ComponentProps<"div"> & { shape?: "circle" | "default" }) {
  return (
    <div
      className={cn(
        "bg-skeleton relative overflow-hidden rounded-md data-[shape=circle]:rounded-full",
        "before:absolute before:inset-0",
        "before:animate-[shimmer_1.5s_infinite]",
        "before:bg-linear-to-r before:from-transparent before:via-white/20 before:to-transparent",
        className
      )}
      data-shape={shape}
      {...props}
    />
  );
}

export { Skeleton };
