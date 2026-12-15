import { useQuery } from "@tanstack/react-query";
import { UserRoundCog } from "lucide-react";

import { Button } from "@/components/ui/button";
import { authQueries } from "@/features/auth/auth.queries";

import { useStopImpersonating } from "./stop-impersonating.mutation";

export function ImpersonationBanner() {
  const { data } = useQuery({
    ...authQueries.session(),
    select: (value) => value.data,
  });

  const { mutate, isPending } = useStopImpersonating();

  if (!data?.session.impersonatedBy) {
    return null;
  }

  return (
    <div className="bg-primary text-primary-foreground flex items-center justify-center gap-3 px-4 py-2 text-sm">
      <UserRoundCog className="size-4 shrink-0" />
      <span>
        You’re impersonating{" "}
        <strong className="font-medium">
          {data.user.name || data.user.email}
        </strong>
        .
      </span>
      <Button
        disabled={isPending}
        onClick={() => mutate()}
        size="sm"
        variant="secondary"
      >
        {isPending ? "Stopping..." : "Stop impersonating"}
      </Button>
    </div>
  );
}
