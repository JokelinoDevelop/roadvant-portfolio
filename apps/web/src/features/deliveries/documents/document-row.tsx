import { Eye, FileImage, FileText, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";

import { MoreMenuTrigger } from "@/components/app/more-menu-trigger";
import { OrganizationDateTime } from "@/components/app/organization-time";
import { SectionFileRow } from "@/components/app/section-card";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

import { DeleteDocumentDialog } from "./delete-document/delete-document-dialog";
import { DOCUMENT_KIND_LABELS, formatFileSize } from "./document-labels";
import { useSetDocumentVisibility } from "./document-visibility/set-document-visibility.mutation";
import type { DeliveryDocument } from "./documents.types";
import { EditDocumentDialog } from "./edit-document/edit-document-dialog";

type DocumentRowProps = {
  organizationId: string;
  deliveryId: string;
  document: DeliveryDocument;
  canManage: boolean;
  onOpen: (document: DeliveryDocument) => void;
};

export function DocumentRow({
  organizationId,
  deliveryId,
  document,
  canManage,
  onOpen,
}: DocumentRowProps) {
  const [activeDialog, setActiveDialog] = useState<"edit" | "delete" | null>(
    null
  );

  const visibility = useSetDocumentVisibility(
    organizationId,
    deliveryId,
    document.id
  );

  const Icon =
    document.contentType === "application/pdf" ? FileText : FileImage;

  return (
    <>
      <SectionFileRow
        actions={
          <>
            <Button onClick={() => onOpen(document)} variant="outline">
              <Eye aria-hidden="true" />
              Open
            </Button>
            {canManage ? (
              <DropdownMenu>
                <MoreMenuTrigger
                  aria-label={`More actions for ${document.displayName}`}
                />
                <DropdownMenuContent align="end">
                  <DropdownMenuGroup>
                    <DropdownMenuItem onClick={() => setActiveDialog("edit")}>
                      <Pencil aria-hidden="true" />
                      Rename or change kind
                    </DropdownMenuItem>
                    <DropdownMenuCheckboxItem
                      checked={document.visibleToDriver}
                      disabled={visibility.isPending}
                      onCheckedChange={(checked) => visibility.mutate(checked)}
                    >
                      Visible to driver
                    </DropdownMenuCheckboxItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => setActiveDialog("delete")}
                      variant="destructive"
                    >
                      <Trash2 aria-hidden="true" />
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </>
        }
        detail={
          <>
            {DOCUMENT_KIND_LABELS[document.kind]} ·{" "}
            {formatFileSize(document.byteSize)} · {document.uploadedBy.name} ·{" "}
            <OrganizationDateTime value={document.uploadedAt} />
            {document.visibleToDriver ? " · Driver can see it" : ""}
          </>
        }
        icon={<Icon />}
        title={document.displayName}
      />
      {canManage ? (
        <>
          <EditDocumentDialog
            deliveryId={deliveryId}
            document={document}
            onOpenChange={(open) => setActiveDialog(open ? "edit" : null)}
            open={activeDialog === "edit"}
            organizationId={organizationId}
          />
          <DeleteDocumentDialog
            deliveryId={deliveryId}
            document={document}
            onOpenChange={(open) => setActiveDialog(open ? "delete" : null)}
            open={activeDialog === "delete"}
            organizationId={organizationId}
          />
        </>
      ) : null}
    </>
  );
}
