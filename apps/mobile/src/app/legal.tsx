import { useQuery } from "@tanstack/react-query";

import { useSession } from "@/features/auth/hooks/use-session";
import { LegalAcceptanceScreen } from "@/features/legal/legal-acceptance-screen";
import { legalQueries } from "@/features/legal/legal.queries";

export default function LegalAcceptanceRoute() {
  const { data: session } = useSession();
  const userId = session?.user.id ?? "";

  // The root guard opens this screen only once the answer has arrived.
  const { data: acceptance } = useQuery({
    ...legalQueries.acceptance(userId),
    enabled: userId !== "",
  });

  if (!(session && acceptance)) {
    return null;
  }

  return (
    <LegalAcceptanceScreen
      email={session.user.email}
      userId={session.user.id}
      versions={acceptance.current}
    />
  );
}
