"use client";

import {
  CheckIcon,
  InfoIcon,
  TriangleAlertIcon,
  Loader2Icon,
} from "lucide-react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

import { useTheme } from "@/lib/theme/theme-provider";

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme } = useTheme();

  return (
    <Sonner
      theme={theme}
      className="toaster group"
      icons={{
        success: <CheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <TriangleAlertIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--toast)",
          "--normal-text": "var(--toast-foreground)",
          "--normal-border": "transparent",
          "--border-radius": "var(--radius-lg)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast:
            "cn-toast shadow-toast! gap-2.5! py-2.5! pr-3! pl-3.5! text-menu!",
          title: "font-normal!",
          description: "text-toast-foreground/75!",
          error: "[--normal-bg:var(--toast-destructive)]",
          actionButton:
            "text-toast-action! ml-auto! h-auto! bg-transparent! px-0! text-menu! font-medium!",
          cancelButton:
            "text-toast-foreground/70! h-auto! bg-transparent! px-0! text-menu!",
          icon: "text-toast-foreground!",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
