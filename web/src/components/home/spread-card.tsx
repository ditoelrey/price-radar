import Link from "next/link";
import { ImageIcon } from "lucide-react";

import { type SpreadDeal } from "@/lib/api";
import { formatMoney } from "@/lib/format";

/**
 * One product, two shops, and the distance between them.
 *
 * This is the only number on the site that nobody selling anything can
 * show. A discount is a shop's claim about its own price and every shop
 * makes one; this is the comparison itself -- the same article, 4 944 at
 * Sport Vision and 9 899 at Sport-M, and 4 955 denars for knowing which.
 *
 * Both shops are named. The point is not that one is cheap but that the
 * market disagrees, and naming only the winner would read as an
 * advertisement for it.
 */
export function SpreadCard({ deal }: { deal: SpreadDeal }) {
  return (
    <Link
      href={`/products/${deal.slug}`}
      className="group flex flex-col overflow-hidden rounded-lg border bg-card transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-start gap-4 p-4">
        {/* Square and out of flow, as the listing card's is: a tall photo
            must not be allowed to set the height of a row of three. */}
        <div className="relative size-20 shrink-0 overflow-hidden rounded-md bg-muted/40">
          {deal.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={deal.imageUrl}
              alt=""
              loading="lazy"
              className="absolute inset-0 size-full object-contain p-1.5"
            />
          ) : (
            <div className="grid size-full place-items-center text-muted-foreground/40">
              <ImageIcon className="size-6" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          {deal.categoryMk && (
            <span className="inline-block rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              {deal.categoryMk}
            </span>
          )}
          <p className="mt-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {deal.brand}
          </p>
          <p className="line-clamp-2 text-sm font-medium leading-snug group-hover:text-primary">
            {deal.name}
          </p>
        </div>
      </div>

      <dl className="mt-auto space-y-1 border-t bg-muted/20 px-4 py-3 text-xs">
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-muted-foreground">Најевтино: {deal.cheapestShop}</dt>
          <dd className="tnum shrink-0 font-semibold text-price">
            {formatMoney(deal.cheapest)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-muted-foreground">Најскапо: {deal.dearestShop}</dt>
          <dd className="tnum shrink-0 text-muted-foreground line-through">
            {formatMoney(deal.dearest)}
          </dd>
        </div>
      </dl>

      <div className="border-t px-4 py-2.5">
        <span className="tnum inline-flex items-center rounded-full bg-discount-muted px-2.5 py-1 text-xs font-semibold text-discount">
          Разлика: {formatMoney(deal.spread)}
        </span>
      </div>
    </Link>
  );
}
