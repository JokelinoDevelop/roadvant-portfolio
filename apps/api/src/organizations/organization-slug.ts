const MAX_SLUG_LENGTH = 50;
/** Used when a name has no Latin letters or digits to build a slug from. */
const FALLBACK_SLUG = "company";
const COMBINING_MARKS = /\p{M}/gu;
const NON_SLUG_CHARACTERS = /[^a-z0-9]+/gu;
const EDGE_DASHES = /^-+|-+$/gu;

/** Latin letters that Unicode does not decompose into a base letter. */
const UNDECOMPOSED_LETTERS = new Map([
  ["\u00DF", "ss"],
  ["\u00E6", "ae"],
  ["\u00F8", "o"],
  ["\u0111", "d"],
  ["\u0142", "l"],
]);

const UNDECOMPOSED_LETTER = /[\u00DF\u00E6\u00F8\u0111\u0142]/gu;

/**
 * The slug a company name maps to: lowercase Latin letters and digits joined
 * by single dashes, valid against `organizationSlugSchema`.
 */
export function deriveOrganizationSlug(name: string): string {
  const slug = toSlugCharacters(name)
    .slice(0, MAX_SLUG_LENGTH)
    .replaceAll(EDGE_DASHES, "");

  return slug || FALLBACK_SLUG;
}

/** `slug-suffix`, shortening the slug so the result still fits the limit. */
export function withSlugSuffix(slug: string, suffix: string): string {
  const shortened = slug
    .slice(0, MAX_SLUG_LENGTH - suffix.length - 1)
    .replaceAll(EDGE_DASHES, "");

  return `${shortened}-${suffix}`;
}

function toSlugCharacters(name: string): string {
  return name
    .normalize("NFKD")
    .replaceAll(COMBINING_MARKS, "")
    .toLowerCase()
    .replaceAll(
      UNDECOMPOSED_LETTER,
      (letter) => UNDECOMPOSED_LETTERS.get(letter) ?? letter
    )
    .replaceAll(NON_SLUG_CHARACTERS, "-")
    .replaceAll(EDGE_DASHES, "");
}
