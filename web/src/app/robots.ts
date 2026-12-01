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
 * **Filtered listings are not blocked, only de-canonicalised.** The
 * obvious move is `Disallow: /products?*`, and it is wrong: those URLs are
 * how every category, brand and gender page is addressed, and blocking
 * them would hide the whole catalogue. The duplicate-content problem they
 * create is a canonical problem, and `generateMetadata` on the listing
 * solves it there. What is blocked here is only what has no reading at
 * all: the JSON API and the outbound redirect.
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
