import { ApiError, DriverDocuments } from "@roadvant/api-client";
import type { DriverDocumentsControllerListResponse } from "@roadvant/api-client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as WebBrowser from "expo-web-browser";
import { FileImage, FileText } from "lucide-react-native";
import { useState } from "react";
import { ActivityIndicator, View } from "react-native";

import { useAppDialog } from "@/components/dialog/app-dialog";
import { AppText } from "@/components/ui/app-text";
import { ListRow, listRowPosition } from "@/components/ui/list-row";
import { useThemeColors } from "@/lib/theme-colors";

import { driverKeys } from "../driver.keys";
import { driverQueries } from "../driver.queries";

type DriverDocument = DriverDocumentsControllerListResponse["data"][number];

const KIND_LABELS: Record<DriverDocument["kind"], string> = {
  rate_confirmation: "Rate confirmation",
  bill_of_lading: "Bill of lading",
  invoice: "Invoice",
  receipt: "Receipt",
  other: "Document",
};

type DriverDocumentsListProps = {
  userId: string;
  requestId: string;
};

/**
 * Read-only paperwork the broker shared for this delivery. Each file opens
 * through a short-lived link in the system viewer, which renders PDFs and
 * photos. Nothing shows until the broker shares something.
 */
export function DriverDocumentsList({
  userId,
  requestId,
}: DriverDocumentsListProps) {
  const colors = useThemeColors();

  const queryClient = useQueryClient();
  const [openingId, setOpeningId] = useState<string | null>(null);
  const showDialog = useAppDialog();

  const { data: documents, isError } = useQuery({
    ...driverQueries.documents(userId, requestId),
    enabled: !!userId,
  });

  async function open(document: DriverDocument) {
    setOpeningId(document.id);

    try {
      const { data } = await DriverDocuments.downloadUrl({
        path: { requestId, documentId: document.id },
        throwOnError: true,
      });

      await WebBrowser.openBrowserAsync(data.url);
    } catch (error) {
      // A 404 means the broker deleted the file or stopped sharing it since
      // the list loaded; refresh so the row goes away.
      if (error instanceof ApiError && error.status === 404) {
        void queryClient.invalidateQueries({
          queryKey: driverKeys.documents(userId, requestId),
        });

        showDialog({
          title: "Document no longer available",
          message: "The broker removed this document or stopped sharing it.",
          actions: [],
          cancelLabel: "OK",
        });
      } else {
        showDialog({
          title: "Could not open document",
          message: "Check your connection and try again.",
          actions: [],
          cancelLabel: "OK",
        });
      }
    } finally {
      setOpeningId(null);
    }
  }

  // A failed refresh keeps showing the documents that already loaded.
  if (isError && !documents) {
    return (
      <AppText className="text-muted-foreground text-meta">
        Documents could not be loaded.
      </AppText>
    );
  }

  if (!documents || documents.length === 0) {
    return null;
  }

  return (
    <View className="gap-y-2">
      <AppText
        accessibilityRole="header"
        weight="semibold"
        className="text-label"
      >
        Documents
      </AppText>
      <View>
        {documents.map((document, index) => {
          const Icon =
            document.contentType === "application/pdf" ? FileText : FileImage;

          return (
            <ListRow
              key={document.id}
              accessibilityHint="Opens the document"
              disabled={openingId !== null}
              leading={
                openingId === document.id ? (
                  <ActivityIndicator color={colors.mutedForeground} />
                ) : (
                  <Icon color={colors.mutedForeground} size={20} />
                )
              }
              onPress={() => {
                void open(document);
              }}
              position={listRowPosition(index, documents.length)}
              subtitle={KIND_LABELS[document.kind]}
              title={document.displayName}
            />
          );
        })}
      </View>
    </View>
  );
}
