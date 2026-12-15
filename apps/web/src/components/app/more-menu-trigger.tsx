import { ChevronDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

type MoreMenuTriggerProps = {
  /** "More actions for stop 1", when "More" alone is ambiguous. */
  "aria-label"?: string;
  disabled?: boolean;
  /** `xs` inside a table row or beside a stop's name. */
  size?: "default" | "xs";
};

/** A menu's labelled trigger: "More" and a chevron, never a bare "⋯". */
export function MoreMenuTrigger({
  "aria-label": ariaLabel,
  disabled = false,
  size = "default",
}: MoreMenuTriggerProps) {
  return (
    <DropdownMenuTrigger
      render={
        <Button
          aria-label={ariaLabel}
          disabled={disabled}
          size={size}
          variant={size === "xs" ? "outline" : "ghost"}
        />
      }
    >
      More
      <ChevronDown aria-hidden="true" data-icon="inline-end" />
    </DropdownMenuTrigger>
  );
}
