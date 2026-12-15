import { once } from "node:events";
import { PassThrough } from "node:stream";
import type { Readable } from "node:stream";

import { Zip, ZipPassThrough } from "fflate";

export type ArchiveEntry = {
  /** Path inside the archive, "/"-separated. */
  path: string;
  /** Opens the file's bytes when its turn comes. */
  open: () => Promise<Readable>;
};

/** Characters that break a file name on some system, or a path inside a ZIP. */
const UNSAFE_NAME_CHARACTERS = /[\\/:*?"<>|]/gu;

/** Control characters (below U+0020) as hyphens, without a control-character regex. */
function withoutControlCharacters(name: string) {
  return [...name]
    .map((character) =>
      (character.codePointAt(0) ?? 0) < 0x20 ? "-" : character
    )
    .join("");
}

/** A single path segment that every operating system accepts. */
export function safeFileName(name: string, fallback: string) {
  const cleaned = withoutControlCharacters(name)
    .replaceAll(UNSAFE_NAME_CHARACTERS, "-")
    .replaceAll(/\s+/gu, " ")
    .trim()
    .replace(/^\.+/u, "");

  return (cleaned || fallback).slice(0, 120);
}

/**
 * Gives every entry a unique path, numbering repeats before the extension:
 * two "BOL.pdf" become "BOL.pdf" and "BOL (2).pdf". Comparison ignores case,
 * as Windows and macOS do.
 */
export function uniquePaths(paths: string[]) {
  const taken = new Set<string>();

  return paths.map((path) => {
    let candidate = path;

    for (let copy = 2; taken.has(candidate.toLowerCase()); copy += 1) {
      const dot = path.lastIndexOf(".");
      const slash = path.lastIndexOf("/");
      const hasExtension = dot > slash + 1;
      const stem = hasExtension ? path.slice(0, dot) : path;
      const extension = hasExtension ? path.slice(dot) : "";
      candidate = `${stem} (${copy})${extension}`;
    }

    taken.add(candidate.toLowerCase());

    return candidate;
  });
}

/**
 * Streams a ZIP of `entries` without holding it in memory: each file is read
 * from storage only when the previous one is written, and stored as is,
 * since documents and photos are already compressed. Backpressure from the
 * response pauses reading. A failure part-way destroys the stream, so the
 * client sees a broken download rather than a silently short archive.
 */
export function streamZipArchive(entries: ArchiveEntry[]): Readable {
  const output = new PassThrough();

  const archive = new Zip((error, chunk, final) => {
    if (error) {
      output.destroy(error);

      return;
    }

    output.write(chunk);

    if (final) {
      output.end();
    }
  });

  void pumpEntries(archive, entries, output);

  return output;
}

/** Writes the entries, turning a failure into a destroyed stream. */
async function pumpEntries(
  archive: Zip,
  entries: ArchiveEntry[],
  output: PassThrough
) {
  try {
    await writeEntries(archive, entries, output);
  } catch (error) {
    output.destroy(
      error instanceof Error ? error : new Error("Building the archive failed")
    );
  }
}

async function writeEntries(
  archive: Zip,
  entries: ArchiveEntry[],
  output: PassThrough
) {
  for (const entry of entries) {
    const file = new ZipPassThrough(entry.path);
    archive.add(file);

    // oxlint-disable-next-line eslint/no-await-in-loop -- one file at a time keeps memory flat
    const source = await entry.open();

    // oxlint-disable-next-line eslint/no-await-in-loop -- reading the file's chunks in order
    for await (const chunk of source) {
      // Storage streams yield Buffers, which are Uint8Arrays.
      const bytes: Uint8Array = chunk;
      file.push(bytes);

      if (output.writableNeedDrain) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- waiting for the client to catch up
        await once(output, "drain");
      }
    }

    file.push(new Uint8Array(0), true);
  }

  archive.end();
}
