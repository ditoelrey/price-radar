/**
 * What the search box knows about what was typed into it.
 *
 * Both halves of this file were defined inside `HeroSearch`, which was fine
 * while the home page was the only thing that needed them. It is not: the
 * listing has to recognise a pasted link to decide whether building a
 * sidebar is worth 1.25 seconds, and the purge endpoint has to know which
 * three searches the home page advertises so it can warm them. A client
 * component cannot be imported by either.
 */

/**
 * Enough to recognise a pasted address without parsing one.
 *
 * Deliberately loose. The cost of a false positive is small and bounded --
 * the listing defers its facet call and pays for it a moment later if the
 * paste turns out not to resolve -- while a false negative is the shopper
 * waiting for a sidebar they are about to be redirected away from.
 *
 * `www.` without a scheme counts, because that is how a link copied out of
 * a Viber message or read off a receipt usually arrives.
 */
export function looksLikeLink(value: string): boolean {
  const lower = value.toLowerCase();
  return (
    lower.includes("http://") ||
    lower.includes("https://") ||
    lower.includes("www.")
  );
}

/**
 * The three things most often typed into the box, offered as chips.
 *
 * Fixed strings, which is what makes them worth warming: the nightly purge
 * empties the cache for every query at once, so without this the first
 * shopper of the morning pays the full cold cost on the three searches the
 * home page is actively inviting them to run. See the purge endpoint.
 */
export const QUICK_SEARCHES = [
  "Nike Air Force",
  "Adidas Samba",
  "Versace Eros",
] as const;
