import { Laptop, Moon, Sun } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import type { Theme } from "@/lib/theme/theme-provider";
import { THEMES, useTheme } from "@/lib/theme/theme-provider";
import { cn } from "@/lib/utils";

const THEME_ICONS: Record<Theme, LucideIcon> = {
  dark: Moon,
  light: Sun,
  system: Laptop,
};

const THEME_LABELS: Record<Theme, string> = {
  dark: "Dark",
  light: "Light",
  system: "System",
};

type ThemeToggleProps = {
  className?: string;
  /** Icon and word on each option, for a settings page; icons only otherwise. */
  labelled?: boolean;
};

/** A three-way segmented control: light, dark or follow the system. */
export function ThemeToggle({ className, labelled = false }: ThemeToggleProps) {
  const { theme, setTheme } = useTheme();

  return (
    <fieldset
      className={cn(
        "bg-muted m-0 inline-flex min-w-0 items-center gap-0.5 rounded-md border-0 p-0.5",
        className
      )}
    >
      <legend className="sr-only">Theme</legend>
      {THEMES.map((value) => {
        const Icon = THEME_ICONS[value];
        const active = theme === value;

        return (
          <button
            aria-label={labelled ? undefined : `Use ${value} theme`}
            aria-pressed={active}
            className={cn(
              "text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex items-center justify-center rounded-sm transition-colors outline-none focus-visible:ring-2",
              labelled
                ? "text-control h-8 gap-1.5 px-3 font-medium pointer-coarse:h-11"
                : "size-6 pointer-coarse:size-11",
              active && "bg-background text-foreground ring-border ring-1"
            )}
            key={value}
            onClick={(event) => {
              event.stopPropagation();
              setTheme(value);
            }}
            type="button"
          >
            <Icon aria-hidden="true" className="size-3.5" />
            {labelled ? THEME_LABELS[value] : null}
          </button>
        );
      })}
    </fieldset>
  );
}
