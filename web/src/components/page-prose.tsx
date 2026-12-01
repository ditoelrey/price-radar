import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * The reading voice of the standing pages.
 *
 * Shared because the privacy policy and the terms are the same document
 * twice over -- numbered sections, bullets, an address at the bottom --
 * and two copies of this would drift apart at the first change to either.
 * `/kontakt` borrows the type scale and leaves the rest.
 */

/**
 * `text-foreground`, not a tint of it.
 *
 * The token resolves to hsl(222 24% 12%), which is slate-900 to within a
 * percentage point, so this is the crisp dark a legal page wants while
 * staying on the same palette as the rest of the site. A hard-coded
 * `text-slate-800` would read identically today and then stay black when
 * the dark theme already sitting in `globals.css` is switched on.
 */
export const BODY = "text-base leading-[1.75] text-foreground sm:text-[17px]";

/**
 * How wide a line of this is allowed to get.
 *
 * The page container is the site's full `max-w-7xl` grid, which at 1440
 * put the prose at 1 232px -- about 150 characters at 17px, close to
 * twice the comfortable measure. What breaks at that width is exactly
 * what these pages are for: the eye loses its place coming back to the
 * left margin, which is the worst thing to do to someone hunting for one
 * clause.
 *
 * Capped and *not* centred, so the left edge stays on the grid with the
 * breadcrumb, the banner title and the logo while the line stops in time.
 * Measured, 65ch lands at about 90 characters for this font and this
 * text; `ch` rather than a pixel figure because the measure that matters
 * is characters, and it should follow the font if the font changes.
 */
export const MEASURE = "max-w-[65ch]";

/**
 * One numbered section.
 *
 * The number is part of the heading text rather than an `<ol>` counter so
 * that „точка 7" in a message to us means the same thing as the heading
 * on the page, and so a link to `#7` lands on it.
 */
export function Section({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="scroll-mt-24" id={String(n)}>
      <h2 className="mb-3 mt-10 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
        {n}. {title}
      </h2>
      <div className={cn("space-y-4", BODY)}>{children}</div>
    </section>
  );
}

export function Sub({ title }: { title: string }) {
  return (
    <h3 className="mb-2 mt-6 text-lg font-semibold text-foreground sm:text-xl">
      {title}
    </h3>
  );
}

export function P({ children }: { children: ReactNode }) {
  return <p>{children}</p>;
}

export function List({ children }: { children: ReactNode }) {
  return (
    <ul className="list-disc space-y-2 pl-5 marker:text-muted-foreground">
      {children}
    </ul>
  );
}

/** The one address the site publishes, as a link rather than text to retype. */
export function Mail({ className }: { className?: string }) {
  return (
    <a
      href="mailto:kontakt@topcena.mk"
      className={cn(
        "font-medium text-primary underline-offset-2 hover:underline",
        className,
      )}
    >
      kontakt@topcena.mk
    </a>
  );
}

export function Site() {
  return (
    <a
      href="https://topcena.mk"
      className="font-medium text-primary underline-offset-2 hover:underline"
    >
      https://topcena.mk
    </a>
  );
}
