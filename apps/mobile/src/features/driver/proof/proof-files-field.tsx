import type { ProofFileKind } from "@roadvant/shared/proof-of-delivery";
import { Image } from "expo-image";
import { Camera, PenLine, X } from "lucide-react-native";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { StatusBadge } from "@/components/ui/status-badge";
import { useThemeColors } from "@/lib/theme-colors";

import type { ProofUpload } from "../tracking/storage/proof-upload-store";
import {
  PROOF_FILE_KIND_LABELS,
  UPLOAD_STATUS_LABELS,
} from "./proof-file-labels";
import type { CapturedProofFile } from "./queue-stop-proof";

const SECONDARY_PHOTO_KINDS: ProofFileKind[] = [
  "cargo_photo",
  "exception_photo",
];

type ProofFilesFieldProps = {
  queued: ProofUpload[];
  captured: CapturedProofFile[];
  disabled: boolean;
  /** The BOL photo is required at this stop. */
  bolRequired: boolean;
  onCapturePhoto: (kind: ProofFileKind) => Promise<void>;
  onCollectSignature: () => void;
  onRemoveCaptured: (id: string) => void;
};

/**
 * Photos and signature for one stop. The BOL leads as a large camera tile;
 * cargo, exception and signature follow as smaller tiles. Queued files show
 * their upload status; new ones can still be removed.
 */
export function ProofFilesField({
  queued,
  captured,
  disabled,
  bolRequired,
  onCapturePhoto,
  onCollectSignature,
  onRemoveCaptured,
}: ProofFilesFieldProps) {
  // A rejected upload does not count; the form still requires a new BOL.
  const hasBol = [
    ...queued
      .filter((upload) => upload.status !== "rejected")
      .map((upload) => upload.fileKind),
    ...captured.map((file) => file.kind),
  ].includes("bol_photo");

  return (
    <View className="gap-y-3">
      <BolTile
        disabled={disabled}
        required={bolRequired}
        hasBol={hasBol}
        onPress={() => onCapturePhoto("bol_photo")}
      />
      <View className="flex-row gap-x-2">
        {SECONDARY_PHOTO_KINDS.map((kind) => (
          <CaptureTile
            key={kind}
            disabled={disabled}
            icon={Camera}
            label={PROOF_FILE_KIND_LABELS[kind]}
            accessibilityLabel={`Photograph ${PROOF_FILE_KIND_LABELS[kind]}`}
            onPress={() => onCapturePhoto(kind)}
          />
        ))}
        <CaptureTile
          disabled={disabled}
          icon={PenLine}
          label="Signature"
          accessibilityLabel="Collect signature"
          onPress={onCollectSignature}
        />
      </View>
      {queued.length + captured.length > 0 ? (
        <View className="flex-row flex-wrap gap-3">
          {queued.map((upload) => (
            <Thumbnail
              key={upload.id}
              kind={upload.fileKind}
              uri={upload.localUri}
              status={upload.status}
            />
          ))}
          {captured.map((file) => (
            <Thumbnail
              key={file.id}
              kind={file.kind}
              uri={file.localUri}
              onRemove={() => onRemoveCaptured(file.id)}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

type BolTileProps = {
  disabled: boolean;
  required: boolean;
  hasBol: boolean;
  onPress: () => void;
};

function BolTile({ disabled, required, hasBol, onPress }: BolTileProps) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityLabel={
        hasBol ? "Photograph another BOL page" : "Photograph the BOL"
      }
      accessibilityHint={
        required && !hasBol ? "Required before you depart" : undefined
      }
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="bg-raised border-border rounded-card min-h-32 flex-row items-center gap-x-4 border px-5 py-5 active:opacity-80"
    >
      <View className="bg-primary h-14 w-14 items-center justify-center rounded-full">
        <Camera color={colors.primaryForeground} size={24} strokeWidth={2} />
      </View>
      <View className="min-w-0 flex-1 gap-y-1">
        <AppText weight="semibold" className="text-section">
          {hasBol ? "Add another BOL page" : "Photograph the BOL"}
        </AppText>
        {required && !hasBol ? (
          <View className="self-start">
            <StatusBadge label="Required" tone="warning" />
          </View>
        ) : (
          <AppText className="text-muted-foreground text-meta">
            {hasBol ? "Each page as its own photo." : "Optional at this stop."}
          </AppText>
        )}
      </View>
    </Pressable>
  );
}

type CaptureTileProps = {
  icon: typeof Camera;
  label: string;
  accessibilityLabel: string;
  disabled: boolean;
  onPress: () => void;
};

function CaptureTile({
  icon: Icon,
  label,
  accessibilityLabel,
  disabled,
  onPress,
}: CaptureTileProps) {
  const colors = useThemeColors();

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      className="bg-chip rounded-panel min-h-20 flex-1 items-center justify-center gap-y-1.5 px-2 py-3 active:opacity-80"
      disabled={disabled}
      onPress={onPress}
    >
      <Icon color={colors.foreground} size={20} strokeWidth={1.8} />
      <AppText weight="semibold" className="text-label">
        {label}
      </AppText>
    </Pressable>
  );
}

type ThumbnailProps = {
  /** Always set for file uploads; null only for a malformed stored row. */
  kind: ProofFileKind | null;
  /** Null once uploaded: the phone's copy has been deleted. */
  uri: string | null;
  status?: ProofUpload["status"];
  onRemove?: () => void;
};

function Thumbnail({ kind, uri, status, onRemove }: ThumbnailProps) {
  const colors = useThemeColors();

  const label = kind ? PROOF_FILE_KIND_LABELS[kind] : "Photo";

  return (
    <View className="w-24 gap-y-1">
      <View className="bg-raised border-border size-24 overflow-hidden rounded-[14px] border">
        {uri ? (
          <Image
            accessibilityLabel={`${label} photo`}
            contentFit={kind === "signature" ? "contain" : "cover"}
            source={{ uri }}
            style={{ flex: 1, backgroundColor: colors.surface }}
          />
        ) : (
          <View className="flex-1 items-center justify-center">
            <AppText className="text-muted-foreground text-caption">
              {status === "rejected" ? "Removed" : "Sent"}
            </AppText>
          </View>
        )}
        {onRemove ? (
          <Pressable
            accessibilityLabel={`Remove ${label} photo`}
            accessibilityRole="button"
            className="absolute top-0 right-0 size-11 items-end p-1.5"
            hitSlop={4}
            onPress={onRemove}
          >
            <View className="bg-primary size-6 items-center justify-center rounded-full">
              <X color={colors.primaryForeground} size={14} strokeWidth={2} />
            </View>
          </Pressable>
        ) : null}
      </View>
      <AppText className="text-muted-foreground text-caption">{label}</AppText>
      {status ? (
        <StatusBadge
          label={UPLOAD_STATUS_LABELS[status].label}
          tone={UPLOAD_STATUS_LABELS[status].tone}
        />
      ) : null}
    </View>
  );
}
