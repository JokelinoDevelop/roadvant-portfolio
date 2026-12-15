import { Link } from "expo-router";

import { Button } from "@/components/ui/button";

type ViewMessagesLinkProps = { requestId: string };

/** Opens the chat of a load the driver can no longer work, such as a cancelled one. */
export function ViewMessagesLink({ requestId }: ViewMessagesLinkProps) {
  return (
    <Link
      href={{
        pathname: "/(app)/deliveries/[requestId]/messages",
        params: { requestId },
      }}
      asChild
    >
      <Button title="View messages" accessibilityRole="link" />
    </Link>
  );
}
