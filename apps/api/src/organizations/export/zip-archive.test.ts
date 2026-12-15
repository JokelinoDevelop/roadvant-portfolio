import { strFromU8, strToU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";

import { buildZipArchive } from "./zip-archive";

describe(buildZipArchive, () => {
  it("produces an archive whose files read back unchanged, including empty and multi-chunk ones", async () => {
    const large = `id,name\n${"1,Acme Freight\n".repeat(50_000)}`;

    const archive = await buildZipArchive([
      { fileName: "customers.csv", content: strToU8(large) },
      { fileName: "zones.csv", content: strToU8("") },
      { fileName: "carriers.csv", content: strToU8("id\n2\n") },
    ]);

    const files = unzipSync(archive);

    expect(Object.keys(files)).toStrictEqual([
      "customers.csv",
      "zones.csv",
      "carriers.csv",
    ]);

    expect(strFromU8(files["customers.csv"] ?? new Uint8Array())).toBe(large);
    expect(files["zones.csv"]?.byteLength).toBe(0);

    expect(strFromU8(files["carriers.csv"] ?? new Uint8Array())).toBe(
      "id\n2\n"
    );
  });
});
