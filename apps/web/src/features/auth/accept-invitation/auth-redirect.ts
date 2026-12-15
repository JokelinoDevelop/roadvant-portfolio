export type InvitationRedirect = {
  to: "/accept-invitation";
  search: { invitationId: string };
};

export function getInvitationRedirect(
  value: string | undefined
): InvitationRedirect | undefined {
  if (!value || typeof window === "undefined") {
    return undefined;
  }

  let url: URL;

  try {
    url = new URL(value, window.location.origin);
  } catch {
    return undefined;
  }

  if (
    url.origin !== window.location.origin ||
    url.pathname !== "/accept-invitation"
  ) {
    return undefined;
  }

  const invitationId = url.searchParams.get("invitationId")?.trim();

  if (!invitationId) {
    return undefined;
  }

  return {
    search: { invitationId },
    to: "/accept-invitation",
  };
}
