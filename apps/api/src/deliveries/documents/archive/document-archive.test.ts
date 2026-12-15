import { Readable } from "node:stream";

import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";

import {
  safeFileName,
  streamZipArchive,
  uniquePaths,
} from "./document-archive";

async function collect(stream: Readable) {
  const chunks: Buffer[] = [];

  for await (const chunk of stream) {
    chunks.push(Buffer.from(chunk));
  }

  return new Uint8Array(Buffer.concat(chunks));
}

describe(safeFileName, () => {
  it("replaces characters that break paths and keeps the rest", () => {
    expect(safeFileName('Rate con: CRF/10492 "final".pdf', "document")).toBe(
      "Rate con- CRF-10492 -final-.pdf"
    );
  });

  it("never leaves an empty or hidden name", () => {
    expect(safeFileName("   ", "document")).toBe("document");
    expect(safeFileName("..secret", "document")).toBe("secret");
  });
});

describe(uniquePaths, () => {
  it("numbers repeated names before the extension, ignoring case", () => {
    expect(
      uniquePaths([
        "documents/BOL.pdf",
        "documents/bol.pdf",
        "documents/BOL.pdf",
      ])
    ).toStrictEqual([
      "documents/BOL.pdf",
      "documents/bol (2).pdf",
      "documents/BOL (3).pdf",
    ]);
  });

  it("numbers names without an extension at the end", () => {
    expect(uniquePaths(["a/notes", "a/notes"])).toStrictEqual([
      "a/notes",
      "a/notes (2)",
    ]);
  });
});

describe(streamZipArchive, () => {
  it("writes every file, in order, readable by a standard unzip", async () => {
    const archive = await collect(
      streamZipArchive([
        {
          path: "documents/a.txt",
          open: () => Promise.resolve(Readable.from([Buffer.from("alpha")])),
        },
        {
          path: "proof/b.txt",
          open: () =>
            Promise.resolve(
              Readable.from([Buffer.from("be"), Buffer.from("ta")])
            ),
        },
      ])
    );

    const files = unzipSync(archive);

    expect(Object.keys(files)).toStrictEqual([
      "documents/a.txt",
      "proof/b.txt",
    ]);

    expect(new TextDecoder().decode(files["proof/b.txt"])).toBe("beta");
  });

  it("breaks the stream when a file cannot be read", async () => {
    const stream = streamZipArchive([
      {
        path: "documents/a.txt",
        open: () => Promise.reject(new Error("storage is down")),
      },
    ]);

    await expect(collect(stream)).rejects.toThrow("storage is down");
  });
});
