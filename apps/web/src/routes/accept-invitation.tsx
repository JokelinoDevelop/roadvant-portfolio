import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useSearch } from "@tanstack/react-router";
import { z } from "zod";

import { AcceptInvitationPage } from "@/features/auth/accept-invitation/accept-invitation-page";
import { authQueries } from "@/features/auth/auth.queries";

const searchSchema = z.object({
  invitationId: z.string().trim().min(1).optional(),
});

export const Route = createFileRoute("/accept-invitation")({
  component: RouteComponent,
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => ({ invitationId: search.invitationId }),
  loader: async ({ context, deps }) => {
    const session = await context.queryClient.query(authQueries.session());

    if (!deps.invitationId) {
      return;
    }

    // Only the signed-in invitee may read the whole invitation; anyone else
    // gets the summary the link itself entitles them to. A refusal or a
    // finished invitation is resolved data the page shows, not a thrown error.
    if (session.data) {
      await context.queryClient.query(
        authQueries.invitation(deps.invitationId)
      );

      return;
    }

    await context.queryClient.query(
      authQueries.publicInvitation(deps.invitationId)
    );
  },
});

function RouteComponent() {
  const { invitationId } = useSearch({ from: "/accept-invitation" });

  const { data: session } = useSuspenseQuery({
    ...authQueries.session(),
    select: (value) => value.data,
  });

  return <AcceptInvitationPage invitationId={invitationId} session={session} />;
}
