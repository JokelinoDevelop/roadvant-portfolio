import {
  BrokerDocuments,
  DeliveryActivity,
  Deliveries,
} from "@roadvant/api-client";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createActivityFixture } from "../../shared/testing/activity-fixture";
import { createDeliveryFixture } from "../../shared/testing/delivery-fixture";
import { renderDeliveryRoute } from "../../shared/testing/render-delivery-route";

const DOCUMENT_ID = "0b6f0a43-30d4-4c1e-9a0e-5f3b8d2c1a77";

function respond<T>(data: T) {
  return {
    data,
    request: new Request("http://localhost"),
    response: new Response(),
  };
}

const uploadedDocument = {
  id: DOCUMENT_ID,
  kind: "rate_confirmation" as const,
  displayName: "rate-con.pdf",
  contentType: "application/pdf",
  byteSize: 4,
  visibleToDriver: false,
  uploadedAt: "2026-11-11T10:00:00.000Z",
  uploadedBy: { id: "user-1", name: "Dana Broker" },
};

/** Storage's answer to the presigned PUT, which goes around the SDK. */
function stubStorageUpload(status: number) {
  const puts: { url: string; contentType: string | null }[] = [];

  class FakeXhr {
    status = 0;
    readonly upload = new EventTarget();
    private readonly events = new EventTarget();
    private url = "";
    private contentType: string | null = null;

    open(_method: string, url: string) {
      this.url = url;
    }

    setRequestHeader(name: string, value: string) {
      if (name === "Content-Type") {
        this.contentType = value;
      }
    }

    addEventListener(type: string, listener: () => void) {
      this.events.addEventListener(type, listener);
    }

    send() {
      puts.push({ url: this.url, contentType: this.contentType });
      this.status = status;
      queueMicrotask(() => this.events.dispatchEvent(new Event("load")));
    }
  }

  vi.stubGlobal("XMLHttpRequest", FakeXhr);

  return puts;
}

function pdf(name = "rate-con.pdf") {
  return new File(["%PDF"], name, { type: "application/pdf" });
}

async function chooseFiles(files: File[], options = {}) {
  const user = userEvent.setup(options);

  // An old link to the Documents tab still lands on the Documents card.
  await renderDeliveryRoute({
    initialEntry: "/deliveries/delivery-1?tab=documents",
  });

  const section = await screen.findByRole("region", { name: "Documents" });

  await user.click(
    within(section).getByRole("button", { name: "Add documents" })
  );

  // Saying what the paperwork is opens the file chooser.
  await user.click(
    await screen.findByRole("menuitem", { name: "Rate confirmation" })
  );

  await user.upload(
    within(section).getByLabelText("Choose documents to upload"),
    files
  );

  return section;
}

describe("document upload workflow", () => {
  beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});

    vi.spyOn(Deliveries, "get").mockResolvedValue(
      respond(createDeliveryFixture())
    );

    vi.spyOn(DeliveryActivity, "listActivity").mockResolvedValue(
      respond(createActivityFixture([]))
    );

    vi.spyOn(BrokerDocuments, "requestUpload").mockResolvedValue(
      respond({
        documentId: DOCUMENT_ID,
        upload: {
          url: "https://storage.test/upload",
          expiresAt: "2026-11-11T10:15:00.000Z",
        },
      })
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("shows a failed storage upload on its row and never lists or finalizes the file", async () => {
    const list = vi
      .spyOn(BrokerDocuments, "list")
      .mockResolvedValue(respond({ data: [] }));

    const finalize = vi.spyOn(BrokerDocuments, "finalize");
    stubStorageUpload(403);

    const section = await chooseFiles([pdf()]);

    await expect(
      within(section).findByRole("alert")
    ).resolves.toHaveTextContent("The file could not be uploaded to storage.");

    expect(finalize).not.toHaveBeenCalled();

    expect(
      within(section).queryByRole("list", { name: "Delivery documents" })
    ).toBeNull();

    expect(list).toHaveBeenCalledOnce();
  });

  it("uploads with the declared type, finalizes, and lists the document", async () => {
    vi.spyOn(BrokerDocuments, "list")
      .mockResolvedValueOnce(respond({ data: [] }))
      .mockResolvedValue(respond({ data: [uploadedDocument] }));

    const finalize = vi
      .spyOn(BrokerDocuments, "finalize")
      .mockResolvedValue(respond(uploadedDocument));

    const puts = stubStorageUpload(200);

    const section = await chooseFiles([pdf()]);

    await expect(
      within(section).findByText("rate-con.pdf")
    ).resolves.toBeInTheDocument();

    expect(BrokerDocuments.requestUpload).toHaveBeenCalledWith(
      expect.objectContaining({
        body: {
          kind: "rate_confirmation",
          displayName: "rate-con.pdf",
          contentType: "application/pdf",
          byteSize: 4,
        },
      })
    );

    expect(puts).toStrictEqual([
      { url: "https://storage.test/upload", contentType: "application/pdf" },
    ]);

    await waitFor(() =>
      expect(finalize).toHaveBeenCalledWith(
        expect.objectContaining({
          path: { deliveryId: "delivery-1", documentId: DOCUMENT_ID },
        })
      )
    );

    expect(within(section).queryByRole("alert")).toBeNull();
  });

  it("refuses an unsupported file before asking the API for an upload link", async () => {
    vi.spyOn(BrokerDocuments, "list").mockResolvedValue(respond({ data: [] }));

    const section = await chooseFiles(
      [new File(["<svg/>"], "logo.svg", { type: "image/svg+xml" })],
      { applyAccept: false }
    );

    await expect(
      within(section).findByRole("alert")
    ).resolves.toHaveTextContent(
      "Only PDF, JPEG, PNG and HEIC files can be attached."
    );

    expect(BrokerDocuments.requestUpload).not.toHaveBeenCalled();
  });
});
