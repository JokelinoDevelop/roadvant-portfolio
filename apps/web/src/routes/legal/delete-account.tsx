import { createFileRoute } from "@tanstack/react-router";

import { DeleteAccountPage } from "@/features/legal/delete-account-page";

export const Route = createFileRoute("/legal/delete-account")({
  component: DeleteAccountPage,
  head: () => ({ meta: [{ title: "Delete your account · Roadvant" }] }),
});
