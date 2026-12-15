import { MAX_DELIVERY_DOCUMENT_BYTES } from "@roadvant/shared/delivery-documents";
import { describe, expect, it } from "vitest";

import { requestDocumentUploadSchema } from "./delivery-document.dto";

const validUpload = {
  kind: "rate_confirmation",
  displayName: "Rate confirmation.pdf",
  contentType: "application/pdf",
  byteSize: 1024,
};

describe("document upload request", () => {
  it.each(["application/pdf", "image/jpeg", "image/png", "image/heic"])(
    "accepts %s",
    (contentType) => {
      expect(
        requestDocumentUploadSchema.safeParse({ ...validUpload, contentType })
          .success
      ).toBeTruthy();
    }
  );

  it.each(["image/svg+xml", "text/html", "application/octet-stream", ""])(
    "rejects %s, which could run script or hide what the file is",
    (contentType) => {
      expect(
        requestDocumentUploadSchema.safeParse({ ...validUpload, contentType })
          .success
      ).toBeFalsy();
    }
  );

  it("accepts exactly the size limit and rejects one byte more or an empty file", () => {
    const parse = (byteSize: number) =>
      requestDocumentUploadSchema.safeParse({ ...validUpload, byteSize })
        .success;

    expect(parse(MAX_DELIVERY_DOCUMENT_BYTES)).toBeTruthy();
    expect(parse(MAX_DELIVERY_DOCUMENT_BYTES + 1)).toBeFalsy();
    expect(parse(0)).toBeFalsy();
    expect(parse(1.5)).toBeFalsy();
  });

  it("trims the name and rejects blank or multi-line names, which become download file names", () => {
    expect(
      requestDocumentUploadSchema.parse({
        ...validUpload,
        displayName: "  BOL 1042.pdf  ",
      }).displayName
    ).toBe("BOL 1042.pdf");

    for (const displayName of [
      "   ",
      "bol\r\nSet-Cookie: x",
      "bol\u0000.pdf",
    ]) {
      expect(
        requestDocumentUploadSchema.safeParse({ ...validUpload, displayName })
          .success
      ).toBeFalsy();
    }
  });
});
