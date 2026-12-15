import { createContext, useCallback, useContext, useState } from "react";

import { useOrganizationPermission } from "@/features/organizations/organization-permissions";

import { CreateDeliveryDialog } from "./create-delivery-dialog";

/**
 * Opens the new load dialog, or `null` when there is no organization to
 * create in or the role may not create deliveries.
 */
const OpenCreateDeliveryContext = createContext<(() => void) | null>(null);

type CreateDeliveryProviderProps = {
  organizationId: string | null | undefined;
  children: React.ReactNode;
};

/**
 * One way to start a load, so the New load button, the `C` shortcut, page
 * actions and the command menu all open the same dialog over the page that
 * is showing, and hide themselves for a role that cannot create.
 */
export function CreateDeliveryProvider({
  organizationId,
  children,
}: CreateDeliveryProviderProps) {
  const canCreate = useOrganizationPermission({ delivery: ["create"] });
  const [open, setOpen] = useState(false);

  // Takes no argument, so callers can hand it straight to `onClick`.
  const openDialog = useCallback(() => setOpen(true), []);

  const createIn = canCreate && organizationId ? organizationId : null;

  return (
    <OpenCreateDeliveryContext value={createIn ? openDialog : null}>
      {children}
      {createIn ? (
        <CreateDeliveryDialog
          // Switching organizations starts a fresh load.
          key={createIn}
          onOpenChange={setOpen}
          open={open}
          organizationId={createIn}
        />
      ) : null}
    </OpenCreateDeliveryContext>
  );
}

export function useOpenCreateDelivery() {
  return useContext(OpenCreateDeliveryContext);
}
