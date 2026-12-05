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
import { SOCIAL_PROFILES } from "@/lib/site";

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
  { label: "Facebook", icon: <FacebookIcon className="size-4" /> },
  { label: "Instagram", icon: <InstagramIcon className="size-4" /> },
  { label: "TikTok", icon: <TikTokIcon className="size-4" /> },
  { label: "LinkedIn", icon: <LinkedInIcon className="size-4" /> },
].map((entry) => ({
  ...entry,
  // The URL comes from `SOCIAL_PROFILES`, which `organizationLd`
  // also reads. A profile linked here but not claimed in `sameAs`,
  // or the reverse, would be a quiet inconsistency about which
  // accounts are actually ours.
  href:
    SOCIAL_PROFILES.find((p) => p.label === entry.label)?.url ?? "",
}));

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t bg-muted/30">
      {/* Two columns on desktop, stacked on a phone. The prose is what
          the footer is for -- it is written for an index, not for a
          reader already standing on the site -- so it takes the wider
          column and the links sit beside it rather than above.

          Below 768px that order is wrong. A reader who has scrolled to
          the bottom of a phone screen is looking for a link, and the
          first thing they met was two paragraphs written for a crawler.
          So on a phone the links come first, the prose second and the
          copyright last -- `order-*` on the three children rather than a
          second markup tree.

          Every rule for that is `max-md:`, so nothing at 768px and above
          is touched by construction rather than by careful resetting. */}
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 py-10 max-md:gap-6 max-md:py-8 sm:px-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-16">
        <div className="space-y-3 text-xs leading-relaxed text-muted-foreground max-md:order-2 max-md:space-y-2 max-md:border-t max-md:pt-6">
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
          {/* Hidden on a phone, where the same line is rendered as the
              bottom bar below. Two copies rather than one moved element:
              moving it out would make it a grid child above 768px too,
              and that is a desktop layout this change does not touch. */}
          <p className="pt-2 max-md:hidden">
            © {new Date().getFullYear()} {BRAND_DOMAIN}. Сите права се задржани.
          </p>
        </div>

        <div className="flex flex-col gap-8 max-md:order-1 max-md:grid max-md:grid-cols-2 max-md:gap-4 sm:flex-row sm:gap-12 lg:justify-end">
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
              <ul className="mt-3 space-y-2 text-xs max-md:mt-2 max-md:space-y-1.5">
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
            {/* A row of icon buttons on a phone instead of four rows of
                text. `space-y-0` matters: `space-y-2` puts a top margin on
                every item but the first, which in a horizontal row offsets
                three of the four downwards. */}
            <ul className="mt-3 space-y-2 text-xs max-md:mt-2 max-md:flex max-md:gap-2 max-md:space-y-0">
              {SOCIAL_LINKS.map((social) => (
                <li key={social.label}>
                  <Social {...social} />
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* The phone copy of the copyright: last, centred, and the only
            thing on its row. */}
        <p className="order-3 border-t pt-4 text-center text-xs text-muted-foreground md:hidden">
          © {new Date().getFullYear()} {BRAND_DOMAIN}. Сите права се задржани.
        </p>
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
      {/* `sr-only` rather than `hidden` below 768px, and rather than an
          aria-label on the wrapper. The name a screen reader announces
          then does not depend on the viewport, and it still works for the
          `<span>` branch below, where an aria-label on a non-interactive
          element is not reliably read at all. */}
      <span className="max-md:sr-only">{label}</span>
    </>
  );
  // A 36px tappable square on a phone, where four labelled rows were the
  // tallest thing in the footer and said less than four icons do.
  const shape =
    "inline-flex items-center gap-2 max-md:size-9 max-md:justify-center max-md:rounded-md max-md:border max-md:bg-background";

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
