import { Search } from "lucide-react";

import { useOpenCommandMenu } from "@/components/app/command-menu";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

type TopBarSearchProps = {
  className?: string;
};

/** The app's one search entry point: opens the command menu. */
export function TopBarSearch({ className }: TopBarSearchProps) {
  const openCommandMenu = useOpenCommandMenu();

  return (
    <Button
      aria-label="Search Roadvant or run a command"
      className={cn(
        "border-input bg-background hover:border-muted-foreground/50 hover:bg-background mr-1 w-40 justify-start gap-2 pr-2 font-normal shadow-xs lg:w-56",
        className
      )}
      onClick={openCommandMenu}
      size="sm"
      variant="ghost"
    >
      <Search aria-hidden="true" className="size-4" />
      <span>
        Search<span className="hidden lg:inline"> Roadvant</span>…
      </span>
      <Kbd aria-hidden="true" className="ml-auto">
        ⌘K
      </Kbd>
    </Button>
  );
}
