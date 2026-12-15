import { describe, expect, it } from "vitest";

import { deriveOrganizationSlug, withSlugSuffix } from "./organization-slug";
import { organizationSlugSchema } from "./organizations.schema";

describe(deriveOrganizationSlug, () => {
  it("joins the words of a company name with single dashes", () => {
    expect(deriveOrganizationSlug("  Northstar Freight, LLC. ")).toBe(
      "northstar-freight-llc"
    );
  });

  it("keeps accented Latin letters as their base letters", () => {
    expect(deriveOrganizationSlug("Čačak Špedicija Ñandú")).toBe(
      "cacak-spedicija-nandu"
    );
  });

  it("spells out Latin letters that have no base letter", () => {
    expect(deriveOrganizationSlug("Đorđević Straße Łódź Ærø")).toBe(
      "dordevic-strasse-lodz-aero"
    );
  });

  it.each(["Транспорт Скопје", "物流公司", "!!! ---", "🚚"])(
    "falls back to a valid slug when %j has no Latin letters or digits",
    (name) => {
      expect(deriveOrganizationSlug(name)).toBe("company");
    }
  );

  it("cuts a long name to a valid slug without a trailing dash", () => {
    // The 50th character of the dashed name is a dash.
    const slug = deriveOrganizationSlug(`${"a".repeat(49)} ${"b".repeat(50)}`);

    expect(slug).toBe("a".repeat(49));
    expect(organizationSlugSchema.safeParse(slug).success).toBeTruthy();
  });
});

describe(withSlugSuffix, () => {
  it("appends the suffix to a short slug", () => {
    expect(withSlugSuffix("northstar", "2")).toBe("northstar-2");
  });

  it("shortens a slug at the limit so the suffixed slug stays valid", () => {
    const slug = withSlugSuffix(
      `${"a".repeat(40)}-${"b".repeat(9)}`,
      "9f3c2a1b"
    );

    expect(slug).toBe(`${"a".repeat(40)}-9f3c2a1b`);
    expect(organizationSlugSchema.safeParse(slug).success).toBeTruthy();
  });
});
