"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Percent } from "lucide-react";

import { HeaderSearch } from "@/components/header-search";
import { BRAND_DOMAIN, Logo } from "@/components/logo";
import { MainNav } from "@/components/nav/main-nav";
import { MobileNav } from "@/components/nav/mobile-nav";
import { listingHref } from "@/lib/navigation";

/** The deals page the header's own button opens. */
const ALL_DEALS = listingHref({ kind: "all", sort: "savings" });

/**
 * The header, which is one row on the home page and two everywhere else.
 *
 * Everywhere else the two rows are doing two jobs: search for someone who
 * knows what they want, the verticals for someone who does not, and on one
 * line the narrower of them fights for width on every screen.
 *
 * The home page has no header search -- the hero is the search -- so the
 * second row would be a strip carrying four words and a great deal of
 * nothing, pushing the page's own first sentence further down. The
 * verticals move up beside the logo and the row that is left goes to the
 * deals, which is the other thing this site is for.
 *
 * A client component for one reason: `usePathname`. Everything it renders
 * was already on the client.
 */
export function HeaderBar({
  query,
  activeKind,
}: {
  query?: string;
  activeKind?: string;
}) {
  const onHome = usePathname() === "/";

  return (
    <>
      <div className="relative mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:gap-4 sm:px-6">
        <MobileNav />

        <Link
          href="/"
          aria-label={BRAND_DOMAIN}
          className="shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Logo />
        </Link>

        {onHome ? (
          <>
            <MainNav activeKind={activeKind} variant="inline" />
            <DealsButton />
          </>
        ) : (
          <>
            <HeaderSearch query={query} />
            {/* `ml-auto` so it keeps the right edge whatever sits to its
                left. */}
            <span className="ml-auto hidden shrink-0 text-xs text-muted-foreground lg:block">
              Споредуваме цени · Македонија
            </span>
          </>
        )}
      </div>

      {!onHome && <MainNav activeKind={activeKind} />}
    </>
  );
}

/**
 * The one thing the home page's header asks for.
 *
 * Short on a phone, where it is competing with the wordmark for a 375px
 * row, and spelled out from `sm` up. Same destination either way, and the
 * same one „Види ги сите" points at further down the page.
 */
function DealsButton() {
  return (
    <Link
      href={ALL_DEALS}
      className="ml-auto inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-discount px-3.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 sm:px-4 sm:text-sm"
    >
      <span className="sm:hidden">Попусти</span>
      <span className="hidden sm:inline">Сите попусти</span>
      <Percent className="size-3.5" />
    </Link>
  );
}
