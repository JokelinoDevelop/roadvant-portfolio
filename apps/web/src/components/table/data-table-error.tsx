import { RotateCcw, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";

type DataTableErrorProps = {
  description: string;
  error: Error | null;
  onRetry: () => void;
  title: string;
};

/**
 * Replaces a table when its query fails. The raw error is only shown in dev —
 * users get the `title`/`description` written for their feature.
 */
export function DataTableError({
  description,
  error,
  onRetry,
  title,
}: DataTableErrorProps) {
  const message =
    error instanceof Error ? error.message : "An unexpected error occurred.";

  return (
    <div className="flex flex-col items-center gap-3 rounded-md border border-dashed py-16 text-center">
      <div className="bg-destructive/10 flex size-10 items-center justify-center rounded-full">
        <TriangleAlert className="text-destructive size-5" />
      </div>

      <div className="space-y-1">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-muted-foreground text-sm">{description}</p>
      </div>

      {import.meta.env.DEV && (
        <p className="bg-muted/50 text-muted-foreground max-w-md rounded-lg border px-3 py-2 font-mono text-xs">
          {message}
        </p>
      )}

      <Button onClick={onRetry} size="sm" variant="outline">
        <RotateCcw />
        Try again
      </Button>
    </div>
  );
}
