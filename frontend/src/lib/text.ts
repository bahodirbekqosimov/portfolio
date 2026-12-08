/** Post text without site markup, for search engines and link previews:
 *  emoji codes (:e12:) go, links keep only their text ([text](url) -> text). */
export function plainText(text: string): string {
  return text
    .replace(/:e\d{1,9}:/g, "")
    .replace(/\[([^\]\n]+)\]\([^)\s]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** First `limit` characters of plain text, cut at a word, with "…" when shortened. */
export function excerpt(text: string, limit = 160): string {
  const plain = plainText(text);
  if (plain.length <= limit) return plain;
  const cut = plain.slice(0, limit - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 40 ? cut.lastIndexOf(" ") : cut.length)}…`;
}

/** Ids of the site emojis used in a text (:e12: -> 12). */
export function emojiIdsIn(text: string): number[] {
  return [...text.matchAll(/:e(\d{1,9}):/g)].map((m) => Number(m[1]));
}

/** The site's link-preview image (app/opengraph-image.png). Pages that set their own `openGraph` must name it,
 *  or Next.js drops the inherited one. */
export const DEFAULT_OG_IMAGE = { url: "/opengraph-image.png", width: 1200, height: 630, alt: "bahodirbek.uz" };
