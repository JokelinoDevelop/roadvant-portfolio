import { Trash2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";

import { DeleteAccountDialog } from "./delete-account-dialog";

/** The entry point to deleting the signed-in account. */
export function DeleteAccountSection() {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <div className="grid min-w-0 flex-1 basis-80 gap-0.5">
        <p className="font-semibold">Delete your account</p>
        <p className="text-muted-foreground">
          Erases your sign-in and personal details. Organizations you worked
          with keep your name on their load records.
        </p>
      </div>
      <Button onClick={() => setOpen(true)} variant="destructive">
        <Trash2 aria-hidden="true" />
        Delete account
      </Button>
      <DeleteAccountDialog onOpenChange={setOpen} open={open} />
    </div>
  );
}
