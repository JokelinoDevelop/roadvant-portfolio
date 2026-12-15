import { cn } from "@/lib/utils";

type SegmentedOption<T extends string> = {
  label: string;
  value: T;
};

export function FilterSegmentedControl<T extends string>({
  options,
  value,
  onChange,
}: {
  onChange: (next: T | undefined) => void;
  options: readonly SegmentedOption<T>[];
  value: T | undefined;
}) {
  const segments = [
    { active: value === undefined, key: "all", label: "All", value: undefined },
    ...options.map((option) => ({
      active: value === option.value,
      key: option.value,
      label: option.label,
      value: option.value,
    })),
  ];

  return (
    <div className="bg-muted grid grid-cols-3 gap-1 rounded-lg p-1">
      {segments.map((segment) => (
        <button
          className={cn(
            "inline-flex h-7 items-center justify-center rounded-md text-xs font-medium transition-colors",
            segment.active
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
          key={segment.key}
          onClick={() => onChange(segment.value)}
          type="button"
        >
          {segment.label}
        </button>
      ))}
    </div>
  );
}
