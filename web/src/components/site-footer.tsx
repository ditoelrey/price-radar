import type { ReactNode } from "react";
import Link from "next/link";

import {
  FacebookIcon,
  InstagramIcon,
  LinkedInIcon,
  TikTokIcon,
} from "@/components/brand-icons";
import { BRAND_DOMAIN } from "@/components/logo";
import { STATIC_ROUTES } from "@/lib/seo-routes";

/**
 * The profiles, and what to do before they exist.
 *
 * `href` is empty until a real profile URL is pasted in, and the renderer
 * below reads that: an entry with no URL is a `<span>`, an entry with one
 * is an `<a>`. No `href="#"` anywhere -- a link that goes nowhere is
 * worse than no link, because it is indistinguishable from a broken one
 * and a crawler follows it to the page it is already on.
 *
 * So wiring these up later is editing this array and nothing else.
 */
const SOCIAL_LINKS: ReadonlyArray<{
  label: string;
  href: string;
  icon: ReactNode;
}> = [
  { label: "Facebook", href: "", icon: <FacebookIcon className="size-4" /> },
  { label: "Instagram", href: "", icon: <InstagramIcon className="size-4" /> },
  { label: "TikTok", href: "", icon: <TikTokIcon className="size-4" /> },
  { label: "LinkedIn", href: "", icon: <LinkedInIcon className="size-4" /> },
];

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t bg-muted/30">
      {/* Two columns on desktop, stacked on a phone. The prose is what
          the footer is for -- it is written for an index, not for a
          reader already standing on the site -- so it takes the wider
          column and the links sit beside it rather than above. */}
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-16">
        <div className="space-y-3 text-xs leading-relaxed text-muted-foreground">
          {/* Two paragraphs, not three: the column sits beside the links
              and the socials, and a third paragraph made the left side
              taller than everything to its right. `BRAND_DOMAIN` rather
              than `BRAND_NAME`, which is "TopCena" and would drop the .mk
              from the first thing the footer says. */}
          <p>
            <span className="font-semibold text-foreground">
              {BRAND_DOMAIN}
            </span>{" "}
            ги споредува актуелните понуди за обувки, облека, спортска опрема
            и парфеми од македонските онлајн продавници — подредени по
            најниската цена.
          </p>
          <p>
            Цените и залихите се ажурираат редовно од самите продавници.
            Понудите секогаш се рангираат според цената, независно од
            комерцијалната соработка.
          </p>
          <p className="pt-2">
            © {new Date().getFullYear()} {BRAND_DOMAIN}. Сите права се задржани.
          </p>
        </div>

        <div className="flex flex-col gap-8 sm:flex-row sm:gap-12 lg:justify-end">
          {/* Read from `STATIC_ROUTES`, the same list the sitemap and
              llms.txt read. A standing page registered there is linked
              from every page on the site without a second edit -- and a
              page that is in the sitemap but linked from nowhere is an
              orphan, which is the usual fate of a privacy policy. */}
          {STATIC_ROUTES.length > 0 && (
            <nav aria-label="Информации">
              <h2 className="text-xs font-semibold text-foreground">
                Информации
              </h2>
              <ul className="mt-3 space-y-2 text-xs">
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

          <div>
            <h2 className="text-xs font-semibold text-foreground">
              Следете нè
            </h2>
            <ul className="mt-3 space-y-2 text-xs">
              {SOCIAL_LINKS.map((social) => (
                <li key={social.label}>
                  <Social {...social} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}

/**
 * One profile: a link once there is somewhere to link to, plain text
 * until then.
 *
 * `rel="noopener"` and a new tab on the real thing, because a footer
 * link to a social profile is a link off the site and should not take
 * the shopper's place in the catalogue with it.
 */
function Social({
  label,
  href,
  icon,
}: {
  label: string;
  href: string;
  icon: ReactNode;
}) {
  const inner = (
    <>
      <span className="text-muted-foreground">{icon}</span>
      {label}
    </>
  );
  const shape = "inline-flex items-center gap-2";

  if (!href) {
    // Not `aria-disabled`: there is no control here to disable. It is a
    // name with an icon, and a screen reader should read it as one.
    return (
      <span className={`${shape} text-muted-foreground`}>{inner}</span>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`${shape} text-muted-foreground underline-offset-2 hover:text-foreground hover:underline`}
    >
      {inner}
    </a>
  );
}
