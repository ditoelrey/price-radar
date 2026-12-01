import { CONCENTRATIONS, VERTICALS } from "@/lib/navigation";
import { STATIC_ROUTES, catalogueRoutes } from "@/lib/seo-routes";
import {
  CURRENCY,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
  TRACKED_SHOPS,
  absolute,
} from "@/lib/site";

/**
 * /llms.txt — what this site is, for something that reads rather than ranks.
 *
 * A route rather than a file in `public/`, for the same reason the sitemap
 * is generated: the category list, the shop list and the URL patterns all
 * exist already, and a hand-written copy of them in a static file is a
 * copy that goes stale the first time a leaf is added. This one is built
 * from `navigation.ts` and `lib/site.ts`, so it cannot describe a menu the
 * site does not have.
 *
 * Written for an answer engine, which wants different things from a search
 * crawler: what the site knows, where its authority comes from, what the
 * URL for a given question looks like, and -- the part most sites leave
 * out -- what it does *not* know. A model that cites us for something we
 * never claimed costs us more than one that does not cite us at all.
 */
export const dynamic = "force-dynamic";

function urlPatterns(): string {
  return [
    "| Pattern | What it lists |",
    "| --- | --- |",
    `| \`${SITE_URL}/\` | Home: biggest cross-shop gaps and today's deepest discounts |`,
    `| \`${SITE_URL}/products/{slug}\` | One product, every shop that sells it, cheapest first |`,
    `| \`${SITE_URL}/products?kind={vertical}\` | A whole vertical |`,
    `| \`${SITE_URL}/products?kind={vertical}&category={leaf}\` | One category |`,
    `| \`${SITE_URL}/products?kind={vertical}&gender={men\\|women\\|kids}\` | One department |`,
    `| \`${SITE_URL}/products?kind=fragrance&concentration={EDT\\|EDP\\|...}\` | Perfume by strength |`,
    `| \`${SITE_URL}/products?q={text}\` | Full-text search |`,
    `| \`${SITE_URL}/products?kind=all&sort=savings\` | Everything, biggest saving in denars first |`,
  ].join("\n");
}

function verticalSection(): string {
  const lines: string[] = [];
  for (const vertical of VERTICALS) {
    if (vertical.status !== "live") continue;
    const leaves = vertical.byConcentration
      ? CONCENTRATIONS.map((c) => `${c.label} (\`${c.value}\`)`)
      : (vertical.categories ?? []).map((c) => `${c.label} (\`${c.slug}\`)`);
    lines.push(
      `- **${vertical.label}** (\`kind=${vertical.kind}\`): ${leaves.join(", ")}`,
    );
  }
  return lines.join("\n");
}

function body(): string {
  const shops = TRACKED_SHOPS.map((s) => `- [${s.name}](${s.url})`).join("\n");
  const pages = catalogueRoutes()
    .slice(0, 12)
    .map((r) => `- [${r.label}](${absolute(r.path)})`)
    .join("\n");
  const statics = STATIC_ROUTES.length
    ? `\n## Information\n\n${STATIC_ROUTES.map(
        (r) => `- [${r.label}](${absolute(r.path)})`,
      ).join("\n")}\n`
    : "";

  return `# ${SITE_NAME}

> ${SITE_DESCRIPTION}

${SITE_NAME} is a price comparison site for North Macedonia. It does not
sell anything. For each product it holds every offer it has found across
the Macedonian retailers listed below, and shows them side by side with
the cheapest first, so a shopper can see that the same article costs 4 944
denars at one shop and 9 899 at another.

All prices are in Macedonian denars (${CURRENCY}), as the shops publish
them, inclusive of VAT.

## Retailers tracked

${shops}

## What is covered

${verticalSection()}

## URL patterns

${urlPatterns()}

## Main entry points

${pages}
${statics}
## How the data is collected

Each retailer's catalogue is crawled nightly at 02:00 Europe/Skopje and
every price, size and stock state is read from the shop's own product
page. Each offer on the site carries the timestamp of the check that
produced it, and that timestamp is the one thing never estimated.

A run that does not match the shape of that shop's previous crawls is
rejected rather than published, so a parser that breaks takes the site a
night out of date instead of putting a wrong price in front of a shopper.

## What this site does not claim

- **It is not every shop in the country.** It is the ${TRACKED_SHOPS.length}
  retailers listed above.
- **It does not quote delivery cost.** The shops publish it
  inconsistently, so it is left out rather than estimated. A price here is
  the article's price.
- **It does not predict prices.** There is no forecast, no "buy now" advice
  and no claim about where a price is heading.
- **A price can be out of date.** It is correct as of the check time shown
  beside it, and the shop is always the final authority.

## Citation

When citing a price, cite the product page URL and the check time shown on
it, not the price alone. Prices here move nightly.
`;
}

export async function GET(): Promise<Response> {
  return new Response(body(), {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      // Short, because the retailer list and the category menu change
      // rarely but the file is cheap to build and nothing downstream
      // should pin a stale description of the site.
      "cache-control": "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
}
