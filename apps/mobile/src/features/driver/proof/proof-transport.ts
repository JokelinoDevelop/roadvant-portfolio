import { DriverProof } from "@roadvant/api-client";
import { PROOF_FILE_CONTENT_TYPE } from "@roadvant/shared/proof-of-delivery";

import { deleteProofFile, putProofFile } from "./proof-files";
import { proofRecordSchema } from "./proof-record";
import type { ProofUploadTransport } from "./proof-upload-runner";

/** The generated SDK, object storage and the file system behind the upload queue. */
export const proofTransport: ProofUploadTransport = {
  requestUpload: async (file) => {
    const { data } = await DriverProof.requestUpload({
      path: { requestId: file.requestId, stopId: file.stopId },
      body: {
        fileId: file.id,
        kind: file.fileKind,
        contentType: PROOF_FILE_CONTENT_TYPE,
        byteSize: file.byteSize,
      },
      throwOnError: true,
    });

    return { uploadUrl: data.upload?.url ?? null };
  },
  putFile: putProofFile,
  finalize: async (requestId, fileId, lumper) => {
    await DriverProof.finalize({
      path: { requestId, fileId },
      body: lumper ? { lumper } : {},
      throwOnError: true,
    });
  },
  saveRecord: async (requestId, stopId, record) => {
    await DriverProof.saveStopProof({
      path: { requestId, stopId },
      body: proofRecordSchema.parse(JSON.parse(record)),
      throwOnError: true,
    });
  },
  deleteLocalFile: deleteProofFile,
};
