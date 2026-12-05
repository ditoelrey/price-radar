import { BRAND_DOMAIN, SITE_TAGLINE } from "@/components/logo";

/**
 * The facts every SEO surface needs, in one place.
 *
 * `sitemap.xml`, `robots.txt`, `llms.txt`, the canonical tags and all four
 * flavours of JSON-LD describe the same site, and the one way to get that
 * wrong is to let each of them carry its own copy of the origin. A sitemap
 * listing `https://topcena.mk/...` under a canonical pointing at
 * `http://localhost:3000/...` is not a broken build -- it is a build that
 * ships and quietly tells Google the pages are duplicates of something it
 * cannot reach.
 */

/**
 * The public origin, with no trailing slash.
 *
 * `NEXT_PUBLIC_SITE_URL` rather than a header, because a sitemap and a
 * canonical have to be absolute at build time and in a background
 * revalidation, where there is no request to read a `Host` from. The
 * localhost default is for development only: set it in every deployed
 * environment, including previews, or every preview will claim to be
 * production.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"
).replace(/\/$/, "");

export const SITE_NAME = BRAND_DOMAIN;

/**
 * Kept under 160 characters on purpose.
 *
 * Google renders about 155-160 of a description and truncates the rest
 * mid-word, so anything past that is not a shorter sentence, it is an
 * ellipsis. Every page's own description follows the same ceiling.
 */
/**
 * Our own profiles, wherever they are.
 *
 * Read twice: the footer links them, and `organizationLd` publishes
 * them as `sameAs`. One list so the two cannot disagree about which
 * accounts are ours.
 *
 * Empty until the accounts exist, and `sameAs` is then omitted
 * rather than emitted empty. An empty array is not a statement that
 * we have no profiles -- it says nothing at all, and Google will go
 * on associating whatever else it finds. The way to stop an
 * unrelated page being attached to this entity is to name the real
 * ones here, which is only possible once they are registered.
 */
export const SOCIAL_PROFILES: ReadonlyArray<{
  label: string;
  url: string;
}> = [
  { label: "Facebook", url: "" },
  { label: "Instagram", url: "" },
  { label: "TikTok", url: "" },
  { label: "LinkedIn", url: "" },
];

export const SITE_DESCRIPTION =
    "Спореди ги цените на обувки, облека, спортска опрема и парфеми во " +
    "македонските онлајн продавници и пронајди ја најповолната понуда.";

/**
 * The card image a page uses when it has no photograph of its own.
 *
 * Needed per page rather than once in the root layout: a route that
 * declares its own `openGraph` *replaces* the parent object, it does not
 * merge into it, so the contact and legal pages inherited the title and
 * lost the image. `/za-nas` and `/za-prodavnici` override this with their
 * own photographs.
 */
export const OG_FALLBACK_IMAGE = "/images/pages/banner.jpg";

export const SITE_TAGLINE_MK = SITE_TAGLINE;

/** The only currency anything here is priced in. */
export const CURRENCY = "MKD";

/** ISO 639-1 plus region, for `og:locale` and `inLanguage`. */
export const LOCALE = "mk_MK";

/**
 * An absolute URL for a path, for canonicals, sitemaps and JSON-LD.
 *
 * Takes the path exactly as the site's own links write it -- including the
 * query string, where one is part of the canonical page -- so a caller
 * never has to assemble an origin by hand.
 */
export function absolute(path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * The shops whose prices this site compares.
 *
 * Hard-coded rather than read from `/merchants` because the two callers
 * are `llms.txt` and the Organization JSON-LD, which describe what the
 * site *is*; a shop being temporarily absent from the catalogue should not
 * rewrite the site's own description of itself. `is_active` in the
 * database is the operational truth and this is the editorial one -- when
 * they diverge for real, this list is a one-line edit.
 */
export const TRACKED_SHOPS: ReadonlyArray<{ name: string; url: string }> = [
  { name: "Sport Vision", url: "https://www.sportvision.com.mk" },
  { name: "Sport Reality", url: "https://www.sportreality.mk" },
  { name: "Buzz Sneakers", url: "https://www.buzzsneakers.mk" },
  { name: "Sport-M", url: "https://www.sport-m.com.mk" },
  { name: "Sizeer", url: "https://sizeer.mk" },
  { name: "Megasport", url: "https://www.megasport.com.mk" },
  { name: "e-Elixir", url: "https://e-elixir.mk" },
  { name: "Schatze", url: "https://schatze.mk" },
];
