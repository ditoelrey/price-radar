import { HeaderBar } from "@/components/header-bar";

/**
 * Two rows: identity and search on top, the product verticals below.
 *
 * The split is not decoration. Search is how someone who knows what they
 * want arrives, and browsing is how someone who does not does -- putting
 * them on one line makes the narrower one fight for width on every screen.
 *
 * The home page is the exception and {@link HeaderBar} owns it: there the
 * search is the hero, so the header has room to put the verticals on its
 * own row and give the rest to the deals.
 *
 * What is deliberately absent from the nav row: brands and discounts. Both
 * are filters on a listing, not verticals, and a nav bar that mixes the two
 * stops saying anything about the shape of the catalogue.
 */
export function SiteHeader({
  query,
  activeKind,
}: {
  query?: string;
  activeKind?: string;
}) {
  return (
    <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <HeaderBar query={query} activeKind={activeKind} />
    </header>
  );
}
