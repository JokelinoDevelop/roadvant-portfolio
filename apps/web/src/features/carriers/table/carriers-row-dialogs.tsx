import { useQuery } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import type { ReactNode } from "react";

import { useDialogState } from "@/components/app/use-dialog-state";

import { ArchiveCarrierDialog } from "../archive-carrier/archive-carrier-dialog";
import { BlockCarrierDialog } from "../block-carrier/block-carrier-dialog";
import { carriersQueries } from "../carriers.queries";
import type { CarrierListItem } from "../carriers.types";
import { EditCarrierDialog } from "../edit-carrier/edit-carrier-dialog";
import { UnarchiveCarrierDialog } from "../unarchive-carrier/unarchive-carrier-dialog";
import { UnblockCarrierDialog } from "../unblock-carrier/unblock-carrier-dialog";

export type CarrierRowDialog =
  | "edit"
  | "block"
  | "unblock"
  | "archive"
  | "unarchive";

type OpenRowDialog = { carrier: CarrierListItem; dialog: CarrierRowDialog };

const ShowCarrierRowDialogContext = createContext<
  ((opened: OpenRowDialog) => void) | null
>(null);

type CarriersRowDialogsProviderProps = {
  organizationId: string;
  children: ReactNode;
};

/**
 * Holds the dialogs the table's rows open. They live beside the table, not in
 * the row: a save can take the row out of the open view (blocked, archived,
 * or renamed out of the search), and a dialog in that row would vanish with it
 * instead of closing.
 */
export function CarriersRowDialogsProvider({
  organizationId,
  children,
}: CarriersRowDialogsProviderProps) {
  // The carrier stays after closing, so the dialog can animate out.
  const { hide, open, payload, show } = useDialogState<OpenRowDialog>();

  return (
    <ShowCarrierRowDialogContext value={show}>
      {children}
      {payload ? (
        <CarrierRowDialogs
          carrier={payload.carrier}
          dialog={open ? payload.dialog : null}
          onClose={hide}
          organizationId={organizationId}
        />
      ) : null}
    </ShowCarrierRowDialogContext>
  );
}

type CarrierRowDialogsProps = {
  organizationId: string;
  carrier: CarrierListItem;
  /** The open dialog; null while the last one closes. */
  dialog: CarrierRowDialog | null;
  onClose: () => void;
};

function CarrierRowDialogs({
  organizationId,
  carrier,
  dialog: activeDialog,
  onClose,
}: CarrierRowDialogsProps) {
  // The list leaves out the fields the edit form needs (notes, detention),
  // so editing loads the carrier first; the dialog opens once it is here.
  const detail = useQuery(
    carriersQueries.detail(organizationId, carrier.id, activeDialog === "edit")
  );

  function dialogProps(dialog: CarrierRowDialog) {
    return {
      organizationId,
      carrier,
      open: activeDialog === dialog,
      onOpenChange: (open: boolean) => {
        if (!open) {
          onClose();
        }
      },
    };
  }

  return (
    <>
      {detail.data ? (
        <EditCarrierDialog {...dialogProps("edit")} carrier={detail.data} />
      ) : null}
      <BlockCarrierDialog {...dialogProps("block")} />
      <UnblockCarrierDialog {...dialogProps("unblock")} />
      <ArchiveCarrierDialog {...dialogProps("archive")} />
      <UnarchiveCarrierDialog {...dialogProps("unarchive")} />
    </>
  );
}

/** Opens one of a row's dialogs for its carrier. */
export function useShowCarrierRowDialog() {
  const show = useContext(ShowCarrierRowDialogContext);

  if (!show) {
    throw new Error(
      "useShowCarrierRowDialog needs a CarriersRowDialogsProvider above it."
    );
  }

  return show;
}
