"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { cn } from "@/lib/utils";

export type SavingsTab = {
  id: string;
  label: string;
  /** Where „Види ги сите" goes for this tab. */
  href: string;
  /** The grid, rendered on the server. See the note below. */
  panel: ReactNode;
};

/**
 * The deals rail: one row of products, five ways of asking for it.
 *
 * Tabs rather than five stacked carousels. Five rows of horizontally
 * scrolling cards is five things to scroll past on a phone before reaching
 * anything else, and it shows no more products than one row with a way to
 * change what is in it.
 *
 * Ordered by denars saved, not by percent. Percent puts four 278-denar
 * Slazenger tees at the top of the catalogue; denars put the jacket that
 * came down 25 145 there, and that is the page worth opening.
 *
 * **The grids are built on the server and passed in whole.** This component
 * only decides which one is visible. Rendering the cards here instead --
 * the obvious way, mapping over products in the client -- put `formatMoney`
 * on both sides of the hydration boundary, and the two sides disagree:
 * `Intl.NumberFormat("mk-MK")` groups with a dot where Node has the
 * Macedonian locale and with a comma where the browser falls back, so the
 * server sent `25.145 ден.` and the client insisted on `25,145 ден.`.
 * React threw out the whole tree and rebuilt it on every load. Keeping the
 * cards server-side fixes it at the source and keeps them out of the
 * bundle.
 *
 * All five panels are in the DOM and four are hidden. The images below the
 * fold are lazy and a hidden one is never fetched, so the cost is markup,
 * and the gain is that switching tabs costs nothing at all.
 */
export function SavingsTabs({ tabs }: { tabs: SavingsTab[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  if (tabs.length === 0) return null;

  const current = tabs.find((tab) => tab.id === active) ?? tabs[0];

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
          Најголеми попусти
        </h2>
        {/* On a phone it belongs up here, beside the heading: the tabs
            below it scroll sideways, and a link pinned to the right of a
            scrolling row either travels with it or sits on top of it. */}
        <SeeAll href={current.href} className="md:hidden" />
      </div>

      <div className="mb-4 flex items-center justify-between gap-4">
        {/* Edge to edge on a phone so the last tab is not cut off by the
            page gutter while still scrolling under it. */}
        <div className="-mx-4 min-w-0 flex-1 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="flex w-max items-center gap-2 sm:w-auto sm:flex-wrap">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActive(tab.id)}
                aria-pressed={tab.id === current.id}
                className={cn(
                  "h-9 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
                  tab.id === current.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-input bg-background hover:border-primary",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Where there is room, it drops to the tab row and lines up with
            the right edge of the fourth card. Up beside the heading it
            floated over the gap above the tabs, pointing at nothing. */}
        <SeeAll href={current.href} className="hidden shrink-0 md:inline-flex" />
      </div>

      {tabs.map((tab) => (
        <div key={tab.id} hidden={tab.id !== current.id}>
          {tab.panel}
        </div>
      ))}
    </section>
  );
}

/** The same link in both places, so the two cannot drift. */
function SeeAll({ href, className }: { href: string; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline",
        className,
      )}
    >
      Види ги сите
      <ArrowRight className="size-4" />
    </Link>
  );
}
