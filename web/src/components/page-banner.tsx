import Image from "next/image";
import Link from "next/link";
import { ChevronRight, Home } from "lucide-react";

/**
 * The site's grid: the same container the header's inner row uses.
 *
 * One constant rather than the classes written out three times, because
 * the three places it appears are a breadcrumb, a title over a photograph
 * and a page of prose -- three files' worth of distance for something
 * whose entire job is that they line up.
 */
export const GRID = "mx-auto w-full max-w-7xl px-4 sm:px-6";

/**
 * The masthead for the site's standing pages.
 *
 * Built once here because five pages want it -- the privacy policy,
 * /za-nas, /kako-raboti, /kontakt and /uslovi-za-koristenje -- and five
 * copies of a full-bleed banner is five chances for one of them to drift
 * a gradient or a heading size and look like a different site.
 *
 * **Why the banner is not simply `w-full`.** Every page on this site puts
 * its content in a centred container, so a `w-full` banner inside one
 * stops at that container's edge and leaves white margins on a wide
 * screen. This one is rendered outside any container and is genuinely the
 * width of the viewport; the heading inside it is what gets centred.
 *
 * **One grid line for all three.** The breadcrumb, the title and the
 * prose below share `GRID` -- which is the header's own container, down
 * to the padding. `lg:px-8` is deliberately not in it: the header stops
 * at `sm:px-6`, so an extra step at `lg` would put the title eight pixels
 * right of the logo above it, which is exactly the misalignment this
 * constant exists to prevent.
 *
 * **Why the gradient is not optional.** The photograph behind it is a
 * stock shelf, which is to say it has bright patches wherever it likes. A
 * fixed overlay from near-black on the left -- where the words are -- to
 * half-strength on the right keeps white text legible whatever crop a
 * given viewport takes, rather than hoping the dark part lands under the
 * heading.
 */
export function PageBanner({
  title,
  /** The trail, excluding Почетна and excluding this page. Usually empty. */
  trail = [],
}: {
  title: string;
  trail?: ReadonlyArray<{ label: string; href: string }>;
}) {
  return (
    <>
      {/* Above the banner rather than inside it: on the 170px phone crop
          there is no room for two lines of anything, and a breadcrumb
          over a photograph is the first thing to become unreadable. */}
      <nav aria-label="Патека" className={`${GRID} py-2.5`}>
        <ol className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground sm:text-sm">
          <li className="flex items-center gap-1">
            <Link
              href="/"
              className="flex items-center gap-1 hover:text-foreground"
            >
              <Home className="size-3.5" aria-hidden />
              Почетна
            </Link>
          </li>
          {trail.map((crumb) => (
            <li key={crumb.href} className="flex items-center gap-1">
              <ChevronRight className="size-3" aria-hidden />
              <Link href={crumb.href} className="hover:text-foreground">
                {crumb.label}
              </Link>
            </li>
          ))}
          <li className="flex items-center gap-1">
            <ChevronRight className="size-3" aria-hidden />
            {/* The page you are on is not a link. `aria-current` is what
                tells a screen reader that, and it is the reason this is an
                <ol> rather than a row of spans. */}
            <span aria-current="page" className="text-foreground">
              {title}
            </span>
          </li>
        </ol>
      </nav>

      <div className="relative h-[170px] w-full overflow-hidden sm:h-[210px] md:h-[250px]">
        <Image
          src="/images/pages/banner.webp"
          alt=""
          fill
          // Above the fold on every page that uses this, and the only
          // image on most of them.
          priority
          sizes="100vw"
          className="object-cover object-center"
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-r from-slate-950/80 via-slate-900/65 to-slate-900/45"
        />
        {/* The same container as the breadcrumb above and the prose below,
            so all three line up down the left -- and with the logo in the
            header, which uses it too. */}
        <div className={`relative flex h-full items-center ${GRID}`}>
          <h1 className="text-2xl font-bold tracking-tight text-white drop-shadow-sm sm:text-3xl md:text-4xl">
            {title}
          </h1>
        </div>
      </div>
    </>
  );
}
