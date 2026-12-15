import { useQuery } from "@tanstack/react-query";
import { LogOut, Monitor, Smartphone } from "lucide-react";

import { SectionCard, SectionFileRow } from "@/components/app/section-card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrganizationTimeZone } from "@/features/organizations/use-organization-time-zone";
import { formatDateInZone } from "@/lib/date-formatting";

import type { User } from "../users.types";
import {
  describeSessionAddress,
  describeSessionDevice,
} from "./describe-session-device";
import { useRevokeUserSession } from "./revoke-user-session.mutation";
import { useRevokeUserSessions } from "./revoke-user-sessions.mutation";
import { userSessionsQueries } from "./user-sessions.queries";

type UserSessionsCardProps = {
  user: Pick<User, "email" | "id" | "name">;
};

/**
 * Where the user is signed in right now, each device with its own sign out,
 * and one button to sign them out everywhere.
 */
export function UserSessionsCard({ user }: UserSessionsCardProps) {
  const {
    data: sessions,
    isError,
    isPending,
  } = useQuery(userSessionsQueries.list(user.id));

  const revokeSession = useRevokeUserSession(user.id);
  const revokeAllSessions = useRevokeUserSessions();
  const timeZone = useOrganizationTimeZone();

  const displayName = user.name || user.email;
  const count = sessions?.length ?? 0;

  return (
    <SectionCard
      action={
        count > 0 ? (
          <Button
            disabled={revokeAllSessions.isPending}
            onClick={() =>
              revokeAllSessions.mutate({ name: displayName, userId: user.id })
            }
            size="sm"
            variant="destructive"
          >
            <LogOut aria-hidden="true" />
            {revokeAllSessions.isPending
              ? "Signing out…"
              : "Sign out everywhere"}
          </Button>
        ) : null
      }
      title={sessions ? `Signed-in devices · ${count}` : "Signed-in devices"}
    >
      {isPending ? (
        <div className="grid gap-3">
          <Skeleton className="h-9" />
          <Skeleton className="h-9" />
        </div>
      ) : null}

      {isError ? (
        <p className="text-muted-foreground text-sm">
          The devices couldn&apos;t load. Reload the page to try again.
        </p>
      ) : null}

      {sessions && count === 0 ? (
        <p className="text-muted-foreground text-sm">
          {displayName} is not signed in anywhere.
        </p>
      ) : null}

      {sessions && count > 0 ? (
        <ul className="-mr-2 grid max-h-96 gap-3.5 overflow-y-auto pr-2">
          {sessions.map((session) => {
            const device = describeSessionDevice(session.userAgent);
            const address = describeSessionAddress(session.ipAddress);

            const signedIn = `Signed in ${formatDateInZone(session.createdAt, timeZone)}`;
            const expires = `expires ${formatDateInZone(session.expiresAt, timeZone)}`;

            return (
              <SectionFileRow
                actions={
                  <Button
                    aria-label={`Sign out of ${device.label}`}
                    disabled={
                      revokeSession.isPending &&
                      revokeSession.variables.sessionToken === session.token
                    }
                    onClick={() =>
                      revokeSession.mutate({ sessionToken: session.token })
                    }
                    size="sm"
                    variant="outline"
                  >
                    Sign out
                  </Button>
                }
                detail={[address, signedIn, expires]
                  .filter(Boolean)
                  .join(" · ")}
                icon={device.kind === "phone" ? <Smartphone /> : <Monitor />}
                key={session.id}
                title={device.label}
              />
            );
          })}
        </ul>
      ) : null}
    </SectionCard>
  );
}
