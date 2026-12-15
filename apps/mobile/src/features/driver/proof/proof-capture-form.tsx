import { MAX_PROOF_FILES_PER_STOP } from "@roadvant/shared/proof-of-delivery";
import type { ProofFileKind } from "@roadvant/shared/proof-of-delivery";
import { useStore } from "@tanstack/react-form";
import { randomUUID } from "expo-crypto";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";

import { useAppDialog } from "@/components/dialog/app-dialog";
import { FieldErrors } from "@/components/form/field-errors";
import { useAppForm } from "@/components/form/form-hooks";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { logger } from "@/lib/logger";

import { LumperReceiptsField } from "./lumper-receipts-field";
import { deleteProofFile, saveProofSignature } from "./proof-files";
import { ProofFilesField } from "./proof-files-field";
import { photoHint, ProofFormSection } from "./proof-form-section";
import {
  proofFormOptions,
  toLumperReceipts,
  toProofRecord,
} from "./proof-form.options";
import type { ProofRecord } from "./proof-record";
import { ProofSaveBar } from "./proof-save-bar";
import type {
  CapturedLumperReceipt,
  CapturedProofFile,
} from "./queue-stop-proof";
import { SignaturePadModal } from "./signature-pad-modal";
import type { StopProofState } from "./stop-proof-state";
import { useProofCamera } from "./use-proof-camera";

const OUTCOME_OPTIONS = [
  { value: "clean", label: "Clean" },
  { value: "damaged", label: "Damaged" },
  { value: "short", label: "Short" },
  { value: "refused", label: "Refused" },
] as const;

type ProofCaptureFormProps = {
  /** Scrolls with the form, above its first section. */
  header: ReactNode;
  stopProof: StopProofState;
  isDropoff: boolean;
  /** Queues the captures; resolves false when they could not be stored. */
  onSave: (captures: {
    files: CapturedProofFile[];
    lumperReceipts: CapturedLumperReceipt[];
    record: ProofRecord;
  }) => Promise<boolean>;
  /** Leaves the screen; runs only after the queue owns the captures. */
  onSaved: () => void;
};

/**
 * Photos, signature, receiver, seal, outcome and note for one stop. New
 * captures stay on the phone until saved; leaving without saving discards them.
 */
export function ProofCaptureForm({
  header,
  stopProof,
  isDropoff,
  onSave,
  onSaved,
}: ProofCaptureFormProps) {
  const camera = useProofCamera();
  const [isSigning, setIsSigning] = useState(false);
  const showDialog = useAppDialog();
  const unsavedUris = useRef(new Set<string>());

  const form = useAppForm({
    ...proofFormOptions({
      role: stopProof.role,
      hasQueuedBolPhoto: stopProof.files.some(
        (file) => file.fileKind === "bol_photo" && file.status !== "rejected"
      ),
      savedRecord: stopProof.record,
    }),
    onSubmit: async ({ value }) => {
      const captures = {
        files: value.files,
        lumperReceipts: toLumperReceipts(value),
        record: toProofRecord(value),
      };

      if (!(await onSave(captures))) {
        return;
      }

      // The queue owns these files now; leaving must not discard them.
      unsavedUris.current.clear();
      onSaved();
    },
  });

  const files = useStore(form.store, (state) => state.values.files);

  const lumperReceiptCount = useStore(
    form.store,
    (state) => state.values.lumperReceipts.length
  );

  // The server refuses a stop's files past the limit for good, and a refused
  // lumper receipt would lose its charge, so stop capturing before it.
  const atFileLimit =
    stopProof.files.filter((file) => file.status !== "rejected").length +
      files.length +
      lumperReceiptCount >=
    MAX_PROOF_FILES_PER_STOP;

  const outcome = useStore(form.store, (state) => state.values.outcome);

  // Captures abandoned by leaving the screen would otherwise stay on the phone.
  useEffect(() => {
    const uris = unsavedUris.current;

    return () => {
      for (const uri of uris) {
        deleteQuietly(uri);
      }
    };
  }, []);

  function addFile(file: CapturedProofFile) {
    unsavedUris.current.add(file.localUri);
    form.setFieldValue("files", (current) => [...current, file]);
  }

  async function capturePhoto(kind: ProofFileKind) {
    const file = await camera.capture(kind);

    if (file) {
      addFile(file);
    }
  }

  async function captureLumperReceipt() {
    const file = await camera.capture("lumper_receipt");

    if (file) {
      unsavedUris.current.add(file.localUri);

      form.pushFieldValue("lumperReceipts", {
        file,
        amount: "",
        paymentNote: "",
      });
    }
  }

  function removeLumperReceipt(fileId: string) {
    const receipts = form.getFieldValue("lumperReceipts");
    const index = receipts.findIndex((receipt) => receipt.file.id === fileId);
    const receipt = receipts[index];

    if (!receipt) {
      return;
    }

    unsavedUris.current.delete(receipt.file.localUri);
    deleteQuietly(receipt.file.localUri);
    void form.removeFieldValue("lumperReceipts", index);
  }

  function keepSignature(base64Jpeg: string) {
    setIsSigning(false);

    try {
      const id = randomUUID();
      addFile({ id, kind: "signature", ...saveProofSignature(base64Jpeg, id) });
    } catch (error) {
      logger.error("Could not save the signature", error);

      showDialog({
        title: "Signature not saved",
        message: "Something went wrong. Ask the receiver to sign again.",
        actions: [],
        cancelLabel: "OK",
      });
    }
  }

  function removeFile(id: string) {
    const file = files.find((candidate) => candidate.id === id);

    if (file) {
      unsavedUris.current.delete(file.localUri);
      deleteQuietly(file.localUri);
    }

    form.setFieldValue("files", (current) =>
      current.filter((candidate) => candidate.id !== id)
    );
  }

  return (
    <View className="flex-1">
      <ScrollView
        contentContainerClassName="gap-y-6 px-5 pt-2 pb-8"
        keyboardShouldPersistTaps="handled"
      >
        {header}
        <ProofFormSection
          title="Photos and signature"
          hint={photoHint(stopProof.role)}
        >
          <form.Field
            name="files"
            children={(field) => (
              <View className="gap-y-2">
                <ProofFilesField
                  captured={files}
                  disabled={camera.isCapturing || atFileLimit}
                  onCapturePhoto={capturePhoto}
                  bolRequired={stopProof.role !== "other"}
                  onCollectSignature={() => setIsSigning(true)}
                  onRemoveCaptured={removeFile}
                  queued={stopProof.files}
                />
                {/* Captures are never "touched" like a text input; show errors once validated. */}
                <FieldErrors meta={{ ...field.state.meta, isTouched: true }} />
              </View>
            )}
          />
        </ProofFormSection>

        <ProofFormSection title="Details">
          <View className="gap-y-3.5">
            {isDropoff ? (
              <form.AppField
                name="receiverName"
                children={(field) => (
                  <field.TextField
                    autoCapitalize="words"
                    autoComplete="name"
                    label={
                      stopProof.role === "final_dropoff"
                        ? "Received by"
                        : "Received by (optional)"
                    }
                    returnKeyType="next"
                  />
                )}
              />
            ) : (
              <form.AppField
                name="sealNumber"
                children={(field) => (
                  <field.TextField
                    autoCapitalize="characters"
                    label="Seal number (optional)"
                    returnKeyType="next"
                  />
                )}
              />
            )}
            <form.Field
              name="outcome"
              children={(field) => (
                <SegmentedControl
                  accessibilityLabel="Outcome"
                  onChange={field.handleChange}
                  options={OUTCOME_OPTIONS}
                  value={field.state.value}
                />
              )}
            />
            <form.AppField
              name="note"
              children={(field) => (
                <field.TextField
                  autoCapitalize="sentences"
                  label={
                    outcome === "clean" ? "Note (optional)" : "What happened?"
                  }
                  multiline
                />
              )}
            />
          </View>
        </ProofFormSection>

        <ProofFormSection
          title="Lumper"
          hint={
            atFileLimit
              ? `This stop already has ${MAX_PROOF_FILES_PER_STOP} files; no more can be added.`
              : "Paid for unloading? Photograph the receipt and enter the amount."
          }
        >
          <LumperReceiptsField
            disabled={camera.isCapturing || atFileLimit}
            form={form}
            onCapture={captureLumperReceipt}
            onRemove={removeLumperReceipt}
          />
        </ProofFormSection>
      </ScrollView>
      <form.AppForm>
        <ProofSaveBar />
      </form.AppForm>

      <SignaturePadModal
        onCancel={() => setIsSigning(false)}
        onSigned={keepSignature}
        visible={isSigning}
      />
    </View>
  );
}

function deleteQuietly(uri: string) {
  try {
    deleteProofFile(uri);
  } catch (error) {
    logger.warn("Could not discard an unsaved proof capture", error);
  }
}
