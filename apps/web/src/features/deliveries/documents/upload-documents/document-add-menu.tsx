import { DELIVERY_DOCUMENT_CONTENT_TYPES } from "@roadvant/shared/delivery-documents";
import type { DeliveryDocumentKind } from "@roadvant/shared/delivery-documents";
import { Plus } from "lucide-react";
import { useRef } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { DOCUMENT_KIND_ITEMS } from "../document-labels";

/** Extensions too, so the picker offers HEIC where browsers report no type. */
const ACCEPT = [
  ...DELIVERY_DOCUMENT_CONTENT_TYPES,
  ".pdf",
  ".heic",
  ".heif",
].join(",");

type DocumentAddMenuProps = {
  onFiles: (files: File[], kind: DeliveryDocumentKind) => void;
};

/**
 * "+ Add" on the Documents card: picking what the paperwork is opens the
 * computer's file chooser straight away, and the files upload as that kind.
 */
export function DocumentAddMenu({ onFiles }: DocumentAddMenuProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  // Read when the chooser answers, so it never re-renders the menu.
  const kindRef = useRef<DeliveryDocumentKind>("other");

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <button
              aria-label="Add documents"
              className="text-primary-text text-control focus-visible:ring-ring/40 inline-flex items-center gap-1 rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 [&_svg]:size-3.5"
              type="button"
            />
          }
        >
          <Plus aria-hidden="true" />
          Add
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Upload a</DropdownMenuLabel>
            {DOCUMENT_KIND_ITEMS.map((item) => (
              <DropdownMenuItem
                key={item.value}
                onClick={() => {
                  kindRef.current = item.value;
                  inputRef.current?.click();
                }}
              >
                {item.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        accept={ACCEPT}
        aria-label="Choose documents to upload"
        className="sr-only"
        multiple
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];

          // Reset so choosing the same file again still fires a change.
          event.target.value = "";

          if (files.length > 0) {
            onFiles(files, kindRef.current);
          }
        }}
        ref={inputRef}
        tabIndex={-1}
        type="file"
      />
    </>
  );
}
