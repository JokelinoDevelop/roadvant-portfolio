import { TriangleAlert } from "lucide-react";

import { AppButton } from "@/components/app/app-button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import type { Zone } from "../zones.types";
import { useDeleteZone } from "./delete-zone.mutation";

type DeleteZoneDialogProps = {
  zone: Zone;
  organizationId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenChangeComplete: (open: boolean) => void;
};

/** Confirms deleting a zone; archiving is offered as the softer choice. */
export function DeleteZoneDialog({
  zone,
  organizationId,
  open,
  onOpenChange,
  onOpenChangeComplete,
}: DeleteZoneDialogProps) {
  const { isPending, mutate } = useDeleteZone(organizationId);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && isPending) {
      return;
    }

    onOpenChange(nextOpen);
  }

  function handleDelete() {
    mutate(zone.id, {
      onSuccess: () => onOpenChange(false),
    });
  }

  return (
    <AlertDialog
      onOpenChange={handleOpenChange}
      onOpenChangeComplete={onOpenChangeComplete}
      open={open}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <TriangleAlert aria-hidden="true" className="text-destructive" />
          </AlertDialogMedia>
          <AlertDialogTitle>Delete {zone.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            The zone and the record of when trucks were in it are removed for
            good. Notifications already sent keep its name. To stop watching it
            but keep its history, archive it instead.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Keep zone</AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            onClick={handleDelete}
            render={
              <AppButton isLoading={isPending} variant="destructive">
                {isPending ? "Deleting..." : "Delete zone"}
              </AppButton>
            }
            variant="destructive"
          >
            {isPending ? "Deleting..." : "Delete zone"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
