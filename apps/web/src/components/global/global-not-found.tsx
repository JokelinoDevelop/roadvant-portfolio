import { Link, type NotFoundRouteProps } from "@tanstack/react-router";
import { ArrowLeft, FileQuestion } from "lucide-react";

import { GlobalRouteStatusLayout } from "@/components/global/global-route-status-layout";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function GlobalRouteNotFound(_props: NotFoundRouteProps) {
  return (
    <GlobalRouteStatusLayout
      icon={<FileQuestion className="text-primary-text size-8" />}
      iconContainerClassName="bg-primary/10"
      title="Page not found"
      description="The page you're looking for doesn't exist or may have been moved."
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Button
          className="sm:min-w-36"
          onClick={() => {
            window.history.back();
          }}
          size="lg"
          variant="outline"
        >
          <ArrowLeft />
          Go back
        </Button>

        <Link
          className={cn(buttonVariants({ size: "lg" }), "sm:min-w-36")}
          to="/"
        >
          Go home
        </Link>
      </div>
    </GlobalRouteStatusLayout>
  );
}
