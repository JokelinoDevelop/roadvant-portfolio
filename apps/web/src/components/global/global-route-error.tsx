import {
  Link,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { RotateCcw, TriangleAlert } from "lucide-react";

import { GlobalRouteStatusLayout } from "@/components/global/global-route-status-layout";
import { Button } from "@/components/ui/button.tsx";

export function GlobalRouteError({ error }: ErrorComponentProps) {
  const router = useRouter();
  const message =
    error instanceof Error ? error.message : "An unexpected error occurred.";

  return (
    <GlobalRouteStatusLayout
      icon={<TriangleAlert className="text-destructive size-8" />}
      iconContainerClassName="bg-destructive/10"
      title="Something went wrong"
      description="We couldn't load this page. Please try again."
    >
      {import.meta.env.DEV && (
        <p className="bg-muted/50 text-muted-foreground rounded-xl border px-4 py-3 text-left font-mono text-xs">
          {message}
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Button
          className="sm:min-w-36"
          onClick={() => {
            void router.invalidate();
          }}
          size="lg"
        >
          <RotateCcw />
          Try again
        </Button>

        <Button
          className="sm:min-w-36"
          nativeButton={false}
          render={<Link to="/" />}
          size="lg"
          variant="outline"
        >
          Go home
        </Button>
      </div>
    </GlobalRouteStatusLayout>
  );
}
