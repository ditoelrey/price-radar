import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/site";

/**
 * What a crawler may read, and where the map is.
 *
 * Two decisions worth stating.
 *
 * **The answer engines are allowed in, by name.** A price comparison is
 * exactly the kind of question people now ask an assistant rather than a
 * search box -- "where is this jacket cheapest in Macedonia" -- and the
 * answer is this site's entire reason to exist. Being cited is traffic;
 * being invisible to the thing people asked is not a privacy win. They are
 * listed individually rather than left to the wildcard so that the
 * permission is a decision on the record and can be revoked per-bot.
 *
 * **Filtered listings are not blocked wholesale, only de-canonicalised.**
 * The obvious move is `Disallow: /products?*`, and it is wrong: those URLs
 * are how every category, brand and gender page is addressed, and blocking
 * them would hide the whole catalogue. The duplicate-content problem they
 * create is a canonical problem, and `generateMetadata` on the listing
 * solves it there.
 *
 * **The size filters are the exception, and they had to be learned the
 * hard way.** `sizeEu`, `size` and `page` are the three parameters whose
 * values combine: `sizeEu` takes a comma-separated list, so the URL space
 * is not the few hundred category pages the paragraph above is about but
 * every subset of every size ladder -- unbounded in practice.
 *
 * On 2026-12-03, the day the site went public, a crawler found that and
 * walked it at one to two requests a second: /products?sizeEu=52.5,45.333,
 * ?sizeEu=19,46,22, ?sizeEu=41.333,42, each one distinct, each one a cache
 * miss, and each one costing seven parallel facet queries of which the
 * price facet is the expensive one precisely because a size is set. Four
 * vCores could not keep up, and the storefront stopped answering at all --
 * not for the crawler, for everybody.
 *
 * None of those URLs is worth indexing. A page of trainers in EU 41.333
 * and 42 together is not a page anyone searched for.
 */
export default function robots(): MetadataRoute.Robots {
  const answerEngines = [
    // OpenAI: training-and-browsing, and the one that fetches to answer.
    "GPTBot",
    "OAI-SearchBot",
    "ChatGPT-User",
    "Anthropic-AI",
    "ClaudeBot",
    "Claude-User",
    "Claude-SearchBot",
    "PerplexityBot",
    "Perplexity-User",
    // Google's separate opt-in for Gemini and AI Overviews. Absent from
    // robots.txt it is treated as allowed, but an explicit rule is what
    // makes that a choice rather than a default nobody looked at.
    "Google-Extended",
    "Applebot-Extended",
    "CCBot",
    "Bytespider",
    "meta-externalagent",
  ];

  const disallow = [
    // The JSON surface. Nothing here renders, and `/api/revalidate` in
    // particular should not be in anyone's crawl frontier.
    "/api/",
    // The outbound click tracker: a redirect to a shop, one row of
    // click_event per hit. A crawler walking these logs thousands of
    // clicks nobody made and teaches the shops' affiliate reports a lie.
    "/out/",
    // The combinatorial listings. Wildcards are not in the original
    // robots.txt grammar, but every crawler that matters has supported
    // `*` for years, and the bots that do not will at worst keep doing
    // what they already do.
    //
    // Category, brand, gender and kind stay crawlable: those are bounded
    // sets and they are the catalogue's real pages.
    "/products?*sizeEu=",
    "/products?*size=",
    "/products?*page=",
  ];

  return {
    rules: [
      { userAgent: "*", allow: "/", disallow },
      ...answerEngines.map((userAgent) => ({
        userAgent,
        allow: "/",
        disallow,
      })),
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
