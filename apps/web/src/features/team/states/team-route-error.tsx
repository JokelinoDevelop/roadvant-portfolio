import { useRouter } from "@tanstack/react-router";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { RotateCcw, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";

export function TeamRouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();

  const message =
    error instanceof Error ? error.message : "An unexpected error occurred.";

  return (
    <div className="bg-card relative isolate flex min-h-[calc(100svh-6rem)] items-center justify-center overflow-hidden rounded-xl border px-6 py-16">
      <div
        aria-hidden="true"
        className="via-border absolute inset-x-12 top-0 h-px bg-linear-to-r from-transparent to-transparent"
      />
      <div
        aria-hidden="true"
        className="bg-muted/70 absolute -top-24 left-1/2 size-80 -translate-x-1/2 rounded-full blur-3xl"
      />

      <div className="relative flex w-full max-w-lg flex-col items-center text-center">
        <div className="bg-destructive/10 text-destructive mb-10 flex size-20 items-center justify-center rounded-2xl border shadow-sm">
          <TriangleAlert className="size-9" strokeWidth={1.5} />
        </div>

        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
          Couldn’t load the team
        </h1>
        <p className="text-muted-foreground mt-4 max-w-md text-base leading-7 text-pretty">
          Something interrupted the team directory. Try loading it again.
        </p>

        {import.meta.env.DEV && (
          <p className="bg-muted/50 text-muted-foreground mt-6 w-full rounded-xl border px-4 py-3 text-left font-mono text-xs">
            {message}
          </p>
        )}

        <Button
          className="mt-8 min-w-48"
          onClick={() => {
            reset();
            void router.invalidate();
          }}
          size="lg"
        >
          <RotateCcw />
          Try again
        </Button>
      </div>
    </div>
  );
}
