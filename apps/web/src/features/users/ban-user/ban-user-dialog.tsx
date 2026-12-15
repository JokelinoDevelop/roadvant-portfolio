import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { User } from "../users.types";
import { BanUserForm } from "./ban-user-form";

type BanUserDialogProps = {
  onOpenChange: (open: boolean) => void;
  open: boolean;
  user: User;
};

export function BanUserDialog({
  user,
  open,
  onOpenChange,
}: BanUserDialogProps) {
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ban {user.name || user.email}?</DialogTitle>
          <DialogDescription>
            They will be signed out and blocked from signing in until the ban is
            lifted.
          </DialogDescription>
        </DialogHeader>

        <BanUserForm onSuccess={() => onOpenChange(false)} user={user} />
      </DialogContent>
    </Dialog>
  );
}
