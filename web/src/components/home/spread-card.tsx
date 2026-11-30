import Link from "next/link";
import { ImageIcon } from "lucide-react";

import { type SpreadDeal } from "@/lib/api";
import { formatMoney, groupDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * One product, two shops, and the distance between them.
 *
 * This is the only number on the site that nobody selling anything can
 * show. A discount is a shop's claim about its own price and every shop
 * makes one; this is the comparison itself -- the same article, 4 944 at
 * Sport Vision and 9 899 at Sport-M, and 4 955 denars for knowing which.
 *
 * Both shops are named at every width. The point is not that one is cheap
 * but that the market disagrees, and naming only the winner would turn the
 * section into an advertisement for that shop. Everything else here can be
 * compressed; that cannot.
 *
 * Two layouts, chosen by CSS rather than by JavaScript, because the right
 * shape genuinely differs. Three of these as cards cost 792px at 375px wide
 * -- measured -- which pushed the deals rail to 1 418px down the page, two
 * full screens. As rows they cost about 380 and all three stay visible.
 */
export function SpreadCard({ deal, order }: { deal: SpreadDeal; order?: number }) {
  return (
    <Link
      href={`/products/${deal.slug}`}
      className={cn(
        "group block overflow-hidden rounded-lg border bg-card transition-all",
        "hover:border-primary/40 hover:shadow-md md:hover:-translate-y-0.5",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        // Biggest gap first on a phone, where only the top row is certain
        // to be read. The grid keeps the vertical order on a desktop, where
        // all three are on screen at once and Обувки / Облека / Парфеми is
        // the order of the menu above them.
        ORDER[order ?? 0],
      )}
    >
      <MobileRow deal={deal} />
      <DesktopCard deal={deal} />
    </Link>
  );
}

/**
 * Tailwind needs the class written out to see it.
 *
 * `md:order-none` puts every card back to 0, which inside the grid means
 * document order.
 */
const ORDER = [
  "md:order-none",
  "order-1 md:order-none",
  "order-2 md:order-none",
  "order-3 md:order-none",
];

/** ~96px: a thumbnail, the claim, and the number, on one line each. */
function MobileRow({ deal }: { deal: SpreadDeal }) {
  return (
    <div className="flex items-center gap-3 p-3 md:hidden">
      <Thumb deal={deal} className="size-14" />

      <div className="min-w-0 flex-1">
        <p className="truncate text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          {deal.categoryMk ?? deal.brand}
        </p>
        <p className="truncate text-[13px] font-medium leading-snug group-hover:text-primary">
          {deal.name}
        </p>
        {/* The sentence the section exists to say. It wraps rather than
            truncates: measured, it needs 194px and this column has 164,
            and the half that gets cut is the shop being compared against
            -- which is the half that makes it a comparison. Each shop and
            its price are held together, so the break lands at the arrow.

            Two lines here is what makes the row ~96px rather than 82. The
            section is still 405px against the 792 it was as cards. */}
        <p className="mt-0.5 text-[11px] leading-tight text-muted-foreground">
          <span className="whitespace-nowrap">
            {deal.cheapestShop}{" "}
            <span className="tnum font-semibold text-price">
              {bare(deal.cheapest)}
            </span>
          </span>
          {" → "}
          <span className="whitespace-nowrap">
            {deal.dearestShop}{" "}
            <span className="tnum line-through">{bare(deal.dearest)}</span>
          </span>
        </p>
      </div>

      <div className="shrink-0 text-right">
        <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
          разлика
        </p>
        <p className="tnum whitespace-nowrap text-sm font-bold text-discount">
          {formatMoney(deal.spread)}
        </p>
      </div>
    </div>
  );
}

function DesktopCard({ deal }: { deal: SpreadDeal }) {
  return (
    <div className="hidden h-full flex-col md:flex">
      {/* The header spans the whole card, not the text column beside the
          image. In the column it had 215px, and `ЈАКНИ И ЕЛЕЦИ` plus the
          pill is 240 -- it overflowed on the apparel card before anyone
          picked a longer leaf. The pill also drops the word `Разлика`: the
          subtitle above the section already says it, and the three words
          cost 51px that `Кациги, наочари и заштитници` needs. */}
      <div className="flex items-center justify-between gap-2 px-4 pt-3">
        <span className="min-w-0 truncate rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
          {deal.categoryMk ?? deal.brand}
        </span>
        <span className="tnum shrink-0 whitespace-nowrap rounded-full bg-discount-muted px-2.5 py-1 text-xs font-semibold text-discount">
          {formatMoney(deal.spread)}
        </span>
      </div>

      <div className="flex items-start gap-4 px-4 pb-4 pt-3">
        <Thumb deal={deal} className="size-20" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            {deal.brand}
          </p>
          <p className="line-clamp-2 text-sm font-medium leading-snug group-hover:text-primary">
            {deal.name}
          </p>
        </div>
      </div>

      <dl className="mt-auto space-y-1 border-t bg-muted/20 px-4 py-3 text-xs">
        <div className="flex items-baseline justify-between gap-2">
          <dt className="truncate text-muted-foreground">
            Најевтино: {deal.cheapestShop}
          </dt>
          <dd className="tnum shrink-0 font-semibold text-price">
            {formatMoney(deal.cheapest)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <dt className="truncate text-muted-foreground">
            Најскапо: {deal.dearestShop}
          </dt>
          <dd className="tnum shrink-0 text-muted-foreground line-through">
            {formatMoney(deal.dearest)}
          </dd>
        </div>
      </dl>
    </div>
  );
}

/** Square and out of flow, so a tall photo cannot set the row's height. */
function Thumb({ deal, className }: { deal: SpreadDeal; className?: string }) {
  return (
    <div
      className={cn(
        "relative shrink-0 overflow-hidden rounded-md bg-muted/40",
        className,
      )}
    >
      {deal.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={deal.imageUrl}
          alt=""
          loading="lazy"
          className="absolute inset-0 size-full object-contain p-1"
        />
      ) : (
        <div className="grid size-full place-items-center text-muted-foreground/40">
          <ImageIcon className="size-5" />
        </div>
      )}
    </div>
  );
}

/**
 * The figure without its unit, for the comparison line.
 *
 * `4.944 → 9.899` rather than `4.944 ден. → 9.899 ден.`: the unit is said
 * once, by the разлика beside it, and saying it three times costs 60px the
 * shop names need.
 */
function bare(money: SpreadDeal["cheapest"]): string {
  return money ? groupDigits(money.amountMinor, money.minorUnit) : "—";
}
