import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { PropsWithChildren } from "react";

import { createQueryClient } from "./query-client";

export function SessionQueryProvider({
  sessionId,
  children,
}: PropsWithChildren<{ sessionId: string | null }>) {
  return <QueryScope key={sessionId ?? "signed-out"}>{children}</QueryScope>;
}

function QueryScope({ children }: PropsWithChildren) {
  // oxlint-disable-next-line react/hook-use-state -- The client stays fixed for this session's lifetime.
  const [client] = useState(createQueryClient);

  useEffect(
    () => () => {
      // Destroying the old client cancels reads; late mutations only retain that old client.
      client.clear();
    },
    [client]
  );

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
