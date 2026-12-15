import { canManageOrganizationInvitations } from "@/features/organizations/organization-permissions";
import { useActiveOrganization } from "@/features/organizations/organization-picker/use-active-organization";

export function useCanManageInvitations() {
  const { activeOrganization } = useActiveOrganization();

  if (!activeOrganization) {
    return false;
  }

  return canManageOrganizationInvitations(activeOrganization.role);
}
