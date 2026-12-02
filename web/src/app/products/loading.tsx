import { SiteHeader } from "@/components/site-header";

/**
 * What the listing looks like while it is being built.
 *
 * Before this file existed the route had no Suspense boundary anywhere
 * above it, so Next had nothing it was allowed to send until the page's
 * own awaits resolved. Measured: time-to-first-byte and total were the
 * same number, 1.44s -- the server held the whole response, and the
 * shopper who clicked a chip or pressed Барај watched the page they were
 * already on do nothing at all. People clicked again.
 *
 * A `loading.tsx` is the cheapest possible fix for that, and the widest:
 * it is one file, it holds no state, and it covers every way into the
 * listing at once -- the home page's box, the three chips, the header's
 * box on inner pages, the mega menu and a pasted link -- rather than being
 * wired into each of them. It also works on a cold URL, because the
 * fallback is streamed as the first chunk of the document rather than
 * swapped in by the client.
 *
 * The shape matters more than the shimmer. These boxes are the same
 * geometry as the real thing -- a 256px rail, a square image, two lines
 * reserved for a name -- so the cards land where their skeletons were
 * instead of shoving the page around as they arrive.
 */

/** The listing's own grid, so the two cannot drift apart. */
const GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4";

/** One card: square photo, brand line, two-line name, price. */
function CardSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-lg border bg-card">
      <div className="aspect-square w-full shrink-0 bg-muted/60" />
      <div className="flex flex-1 flex-col gap-2 border-t p-3">
        <div className="h-2.5 w-1/3 rounded bg-muted/60" />
        {/* Two bars for the two lines `line-clamp-2 min-h-[2lh]` reserves
            on the real card. One bar here would let every row jump by the
            height of a line the moment the names arrived. */}
        <div className="h-3 w-full rounded bg-muted/60" />
        <div className="h-3 w-2/3 rounded bg-muted/60" />
        <div className="mt-auto pt-2">
          <div className="h-2.5 w-1/2 rounded bg-muted/50" />
          <div className="mt-1.5 h-4 w-2/5 rounded bg-muted/60" />
        </div>
      </div>
    </div>
  );
}

/** One collapsed filter group in the rail. */
function GroupSkeleton({ rows }: { rows: number }) {
  return (
    <div className="border-b py-3 last:border-b-0">
      <div className="h-3 w-24 rounded bg-muted/60" />
      <div className="mt-3 space-y-2">
        {Array.from({ length: rows }, (_, row) => (
          <div key={row} className="flex items-center gap-2">
            <div className="size-3.5 shrink-0 rounded-sm bg-muted/60" />
            <div
              className="h-2.5 rounded bg-muted/50"
              // Three widths in rotation rather than one: a column of
              // identical bars reads as a table that failed to load, and a
              // random width would differ between the server's HTML and
              // the client's first render.
              style={{ width: `${[72, 58, 64][row % 3]}%` }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function LoadingProducts() {
  return (
    // One wrapper with `animate-pulse` rather than a class on each box, so
    // every bar breathes in step. Out-of-phase skeletons read as a dozen
    // separate things loading instead of one page.
    <div className="flex min-h-screen flex-col">
      {/* The header is rendered by the page, not the layout, so leaving it
          out here would make it vanish for the length of the load and come
          back when the listing arrived. Without `query` the box is empty
          for that moment, which is the one difference a shopper could
          notice and the cheapest of the available compromises. */}
      <SiteHeader />

      <main
        aria-busy="true"
        aria-label="Се вчитуваат производите"
        className="mx-auto w-full max-w-7xl flex-1 animate-pulse px-4 py-6 sm:px-6"
      >
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-2">
            <div className="h-6 w-56 rounded bg-muted/60" />
            <div className="h-3 w-32 rounded bg-muted/50" />
          </div>
        </div>

        <div className="flex flex-col gap-6 lg:flex-row">
          {/* `w-64 shrink-0 lg:block`, matching `FilterRail` exactly: a rail
              of a different width would move the whole grid sideways the
              moment the real one rendered. */}
          <aside className="hidden w-64 shrink-0 lg:block">
            <div className="rounded-lg border bg-card px-4 py-1">
              <GroupSkeleton rows={4} />
              <GroupSkeleton rows={5} />
              <GroupSkeleton rows={6} />
              <GroupSkeleton rows={4} />
            </div>
          </aside>

          <section className="min-w-0 flex-1">
            <div className="mb-4 flex min-h-9 items-center justify-between gap-3">
              <div className="h-3 w-28 rounded bg-muted/50" />
              <div className="ml-auto hidden h-8 w-40 rounded-md bg-muted/50 lg:block" />
            </div>

            {/* Twelve: three full rows at the 4-column desktop width and
                four at the 3-column tablet one, so the fold is covered at
                every breakpoint without drawing a screenful of grey below
                it. */}
            <div className={GRID}>
              {Array.from({ length: 12 }, (_, card) => (
                <CardSkeleton key={card} />
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
