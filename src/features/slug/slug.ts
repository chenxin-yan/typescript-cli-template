type SlugOptions = {
  /** The most characters the Slug may have. No limit when left out. */
  maxLength?: number | undefined;
};

/**
 * The Slug of a piece of text: lowercase ASCII letters and digits, in runs joined by single
 * hyphens. Accents are dropped ("Crème" gives "creme"); anything else that is not a letter or a
 * digit separates two runs. The result is empty when the text holds no ASCII letter or digit.
 */
export function slugOf(text: string, { maxLength }: SlugOptions = {}): string {
  return text
    .normalize("NFKD")
    .replaceAll(/\p{Mark}/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-|-$/g, "")
    .slice(0, maxLength)
    .replace(/-$/, "");
}
