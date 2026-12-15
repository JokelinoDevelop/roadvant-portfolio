import { CircleHelp } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useOpenCreateDelivery } from "@/features/deliveries/create-delivery/create-delivery-provider";

type Shortcut = { keys: string[]; label: string };

/** The top bar's help: the app-wide keyboard shortcuts. */
export function HelpMenu() {
  const canCreateDelivery = useOpenCreateDelivery() !== null;

  const shortcuts: Shortcut[] = [
    { keys: ["⌘", "K"], label: "Search or run a command" },
    ...(canCreateDelivery ? [{ keys: ["C"], label: "New load" }] : []),
    { keys: ["F"], label: "Filter a list" },
    { keys: ["/"], label: "Search a list" },
    { keys: ["⌘", "B"], label: "Show or hide the sidebar" },
  ];

  return (
    <Popover>
      <PopoverTrigger
        render={<Button aria-label="Help" size="icon" variant="ghost" />}
      >
        <CircleHelp aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 p-1.5">
        <p className="text-muted-foreground text-caps px-2.5 pt-2 pb-1 font-medium uppercase">
          Keyboard shortcuts
        </p>
        <dl className="grid">
          {shortcuts.map((shortcut) => (
            <div
              className="text-menu flex min-h-9 items-center justify-between gap-3 px-2.5"
              key={shortcut.label}
            >
              <dt>{shortcut.label}</dt>
              <dd className="flex gap-1">
                {shortcut.keys.map((key) => (
                  <Kbd key={key}>{key}</Kbd>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </PopoverContent>
    </Popover>
  );
}
