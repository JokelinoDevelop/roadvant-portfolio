import { createFileRoute } from "@tanstack/react-router";

import {
  UserDetailPage,
  UserNotFound,
} from "@/features/users/user-detail/user-detail-page";
import { usersQueries } from "@/features/users/users.queries";
import { isRecordId } from "@/lib/missing-record";

export const Route = createFileRoute("/_protected/users/$userId")({
  component: RouteComponent,
  staticData: { crumb: "User details" },
  loader: async ({ context, params }) => {
    if (!isRecordId(params.userId)) {
      return null;
    }

    // The page shows its own error, so a failed load must not throw here.
    await Promise.allSettled([
      context.queryClient.query(usersQueries.detail(params.userId)),
    ]);

    return null;
  },
});

function RouteComponent() {
  const { userId } = Route.useParams();

  if (!isRecordId(userId)) {
    return <UserNotFound />;
  }

  return <UserDetailPage key={userId} userId={userId} />;
}
