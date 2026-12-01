import Link from "next/link";

import { BRAND_DOMAIN, BRAND_NAME } from "@/components/logo";
import { STATIC_ROUTES } from "@/lib/seo-routes";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t bg-muted/30">
      {/* Read from `STATIC_ROUTES`, the same list the sitemap and
          llms.txt read. A standing page registered there is linked from
          every page on the site without a second edit -- and, more to the
          point, a page that is in the sitemap but linked from nowhere is
          an orphan, which is the usual fate of a privacy policy. */}
      {STATIC_ROUTES.length > 0 && (
        <nav
          aria-label="Информации"
          className="mx-auto max-w-7xl px-4 pt-8 sm:px-6"
        >
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
            {STATIC_ROUTES.map((route) => (
              <li key={route.path}>
                <Link
                  href={route.path}
                  className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                >
                  {route.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <div className="mx-auto max-w-7xl space-y-2 px-4 py-8 text-xs text-muted-foreground sm:px-6">
        {/* What the site is, in the words someone would search for. The
            footer rather than the homepage body: it is written for an
            index, and a paragraph explaining a price comparison site to
            someone already standing on one is furniture. */}
        <p>
          <span className="font-semibold">{BRAND_DOMAIN}</span> ги споредува
          цените на водечките онлајн продавници во Северна Македонија — обувки,
          облека, детска облека и обувки, спортска опрема и парфеми. За секој
          производ ги прикажуваме сите пронајдени понуди, подредени од
          најниската цена, со број на продавници што го нудат и големините што
          се на залиха.
        </p>
        <p>
          Цените и достапноста ги објавуваат самите продавници и можно е во
          меѓувреме да се променети. Кај секоја понуда е прикажано кога
          последен пат била проверена.
        </p>
        <p>
          <span className="font-semibold">{BRAND_NAME}</span> остварува провизија од
          одредени кликови што водат кон продавниците. Тоа не влијае врз
          редоследот на понудите, тие секогаш се подредени според цената.
        </p>
      </div>
    </footer>
  );
}
