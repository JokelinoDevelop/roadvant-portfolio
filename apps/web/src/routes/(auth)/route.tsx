import {
  createFileRoute,
  Outlet,
  redirect,
  useLocation,
} from "@tanstack/react-router";

import { AuthSplitLayout } from "@/features/auth/auth-split-layout";
import { authClient } from "@/lib/better-auth/auth-client.ts";

export const Route = createFileRoute("/(auth)")({
  component: RouteComponent,
  beforeLoad: async () => {
    const session = await authClient.getSession();

    if (session.data) {
      throw redirect({ to: "/dashboard" });
    }
  },
});

/**
 * One layout for sign-in, register and the password pages, so moving between
 * them changes only the form: the photo stays mounted.
 */
function RouteComponent() {
  const pathname = useLocation({ select: (location) => location.pathname });

  return (
    <AuthSplitLayout pageKey={pathname}>
      <Outlet />
    </AuthSplitLayout>
  );
}
