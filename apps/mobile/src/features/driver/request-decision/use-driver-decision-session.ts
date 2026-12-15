import { onlineManager } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { authClient } from "@/lib/auth-client";

export function useDriverDecisionSession(userId: string) {
  // oxlint-disable-next-line react/hook-use-state -- A late decision belongs to the session that mounted it.
  const [ownerSessionId] = useState(
    () => authClient.$store.atoms.session.get().data?.session.id
  );

  const isMounted = useRef(false);

  useEffect(() => {
    isMounted.current = true;

    return () => {
      isMounted.current = false;
    };
  }, []);

  function ownsSession() {
    const currentSession = authClient.$store.atoms.session.get().data;

    return (
      !!ownerSessionId &&
      currentSession?.session.id === ownerSessionId &&
      currentSession.user.id === userId
    );
  }

  function isActive() {
    return isMounted.current && ownsSession();
  }

  function canSubmit() {
    return (
      isActive() &&
      !!authClient.$store.atoms.session.get().data?.user.emailVerified &&
      onlineManager.isOnline()
    );
  }

  return { ownsSession, isActive, canSubmit };
}
