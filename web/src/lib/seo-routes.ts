import {
  CONCENTRATIONS,
  GENDER_COLUMNS,
  VERTICALS,
  listingHref,
} from "@/lib/navigation";

/**
 * Every URL on this site that is not a product, in one list.
 *
 * `sitemap.ts` and `llms.txt` both need to enumerate the browsable pages,
 * and they need the same answer. Built from `navigation.ts` rather than
 * written out, so adding a category leaf to the menu puts it in the
 * sitemap in the same commit instead of in a later one nobody remembers.
 */

export type SeoRoute = {
  path: string;
  /** What the page is, for `llms.txt`. The sitemap ignores it. */
  label: string;
  /** Roughly how often the page's content moves. */
  changeFrequency: "daily" | "weekly" | "monthly" | "yearly";
  priority: number;
};

/**
 * The informational and legal pages.
 *
 * Its own exported list, because it is the one place a standing page has
 * to be registered: the sitemap, `llms.txt` and the site footer all read
 * it, so adding a page is a line here rather than three edits in three
 * files, two of which someone will forget.
 */
/**
 * Ordered as the footer should read them, which is also how a person
 * works down a footer: what the site is, then the two ways to reach us,
 * then the legal pair nobody opens until they need to.
 */
export const STATIC_ROUTES: ReadonlyArray<SeoRoute> = [
  {
    path: "/za-nas",
    label: "За нас",
    // The only one of these with a reason to change: what the site is
    // and which shops it covers both move.
    changeFrequency: "monthly",
    priority: 0.6,
  },
  {
    path: "/za-prodavnici",
    label: "За продавници и огласувачи",
    // The page the site is trying to be found for by the other audience,
    // and the only standing page with something to sell. Ranked with
    // `/za-nas` rather than with the legal pages for that reason, and
    // monthly because the terms it describes -- credit packs, the click
    // window -- are the kind of thing that gets revised.
    changeFrequency: "monthly",
    priority: 0.6,
  },
  {
    path: "/kontakt",
    label: "Контакт",
    // The one page here a person might actually be looking for, and the
    // one a shop looking to be listed arrives at.
    changeFrequency: "yearly",
    priority: 0.5,
  },
  {
    path: "/uslovi-za-koristenje",
    label: "Услови за користење",
    changeFrequency: "yearly",
    priority: 0.3,
  },
  {
    path: "/politika-na-privatnost",
    label: "Политика на приватност",
    changeFrequency: "yearly",
    priority: 0.3,
  },
];

/**
 * Whether a path is one of the site's standing pages.
 *
 * Read by the header, which wears a different shape on them. A listing
 * needs its search box in the header because search is how someone
 * arrives at a listing; the privacy policy is not a place anyone searches
 * their way into, and a search bar above it is a control pointing
 * somewhere else on a page that is asking to be read.
 *
 * Driven off `STATIC_ROUTES` rather than a second list, so registering
 * the next page is still the one line it is today.
 */
export function isStandingPage(pathname: string): boolean {
  return STATIC_ROUTES.some((route) => route.path === pathname);
}

/**
 * The browsable catalogue: each vertical, each of its leaves, and each
 * gender within them.
 *
 * Daily, all of it, because that is how often the crawl moves the prices
 * these pages are made of. The priorities rank by how much of the
 * catalogue a page covers, which is also roughly how likely it is to be
 * the better landing page for a broad query.
 */
export function catalogueRoutes(): SeoRoute[] {
  const routes: SeoRoute[] = [
    { path: "/", label: "Почетна", changeFrequency: "daily", priority: 1 },
    {
      path: listingHref({ kind: "all", sort: "savings" }),
      label: "Сите попусти",
      changeFrequency: "daily",
      priority: 0.9,
    },
  ];

  for (const vertical of VERTICALS) {
    if (vertical.status !== "live") continue;

    routes.push({
      path: listingHref({ kind: vertical.kind }),
      label: vertical.label,
      changeFrequency: "daily",
      priority: 0.9,
    });

    // The fragrance vertical has one category leaf and narrows by strength
    // instead, so its menu entries are concentrations. Following the menu
    // here is the point: these are the URLs the site itself links to, and
    // a sitemap listing pages nothing links to is a sitemap of orphans.
    if (vertical.byConcentration) {
      for (const c of CONCENTRATIONS) {
        routes.push({
          path: listingHref({
            kind: vertical.kind,
            concentration: c.value,
          }),
          label: `${vertical.label} — ${c.label}`,
          changeFrequency: "daily",
          priority: 0.7,
        });
      }
    }

    for (const category of vertical.categories ?? []) {
      routes.push({
        path: listingHref({ kind: vertical.kind, category: category.slug }),
        label: `${vertical.label} — ${category.label}`,
        changeFrequency: "daily",
        priority: 0.8,
      });
    }

    // Gender only where the vertical's own menu offers it. Опрема is sold
    // by age rather than by department, and a /products?kind=accessory&
    // gender=men URL that no menu links to is a page for a crawler and
    // nobody else.
    if (!vertical.genderColumns) continue;
    for (const gender of GENDER_COLUMNS) {
      routes.push({
        path: listingHref({ kind: vertical.kind, gender: gender.slug }),
        label: `${vertical.label} — ${gender.label}`,
        changeFrequency: "daily",
        priority: 0.7,
      });
      for (const category of vertical.categories ?? []) {
        routes.push({
          path: listingHref({
            kind: vertical.kind,
            category: category.slug,
            gender: gender.slug,
          }),
          label: `${gender.label} — ${category.label}`,
          changeFrequency: "daily",
          priority: 0.6,
        });
      }
    }
  }

  return routes;
}

/** Everything that is not a product page. */
export function nonProductRoutes(): SeoRoute[] {
  return [...catalogueRoutes(), ...STATIC_ROUTES];
}
