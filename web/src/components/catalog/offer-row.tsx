import { AlertCircle, Check, CircleSlash } from "lucide-react";

import type { Offer, OfferVariant } from "@/lib/api";
import {
  discountPercent,
  formatMoney,
  formatSizeEu,
  sizeDisplayLabel,
  stockLabel,
} from "@/lib/format";
import { CheckedAt } from "@/components/catalog/checked-at";
import { Badge } from "@/components/ui/badge";
import { MerchantLogo } from "@/components/catalog/merchant-logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * One shop's row in the comparison table.
 *
 * Modelled on idealo's offer list with price.com's clearer separation of
 * "item price" from "what you actually pay". Four columns, in the order a
 * shopper reads them: what it is, what it costs in total, who sells it, and
 * the button.
 *
 * The total is the headline figure and the sort key. 2 863 MKD plus 400
 * postage is dearer than 3 000 delivered free, and ranking on the sticker
 * price would mislead on exactly the comparison this page exists to make.
 */
export function OfferRow({
  offer,
  variant,
  rank,
  isBest,
  availableSizes,
  totalSizes,
  sizeFiltered,
}: {
  offer: Offer;
  variant: OfferVariant;
  rank: number;
  isBest: boolean;
  /** Sizes at this shop that are not sold out. */
  availableSizes: number;
  totalSizes: number;
  sizeFiltered: boolean;
}) {
  const stock = stockLabel(variant.stock);
  const discount = discountPercent(variant.price, variant.listPrice);
  // Only claim "EU" when the EU size is actually known. Sport Vision ships
  // some rows with its own conversion missing, and the pipeline now stores
  // those with a null sizeEu while keeping the shop's printed label. Pasting
  // "EU" in front of that label would put the wrong number back on the page
  // after the ingestion side went to the trouble of removing it.
  const sizeText =
    variant.sizeEu !== null
      ? `EU ${variant.sizeLabel}`
      : sizeDisplayLabel(variant);
  const buyable = variant.stock !== "SOLD_OUT";
  // Some shops take the price down with the stock: megasport publishes none
  // at all once every size of a product is gone. The offer is still worth
  // showing -- "sold out here" is real information, and omitting the shop
  // suggests it never carried the item -- but there is no number to print,
  // and a dash where the headline price goes looks like a loading bug.
  const unpriced = !variant.totalPrice;
  // "Nothing to buy here", which arrives in two shapes: a shop that still
  // prints a price for a size it has run out of, and one that takes the
  // price down with the stock. They read the same to a shopper and so
  // they look the same here.
  //
  // Never both this and `isBest` -- the caller only marks the first row
  // best when the shop has a size left -- but the order in `cn` below
  // settles it anyway rather than relying on that staying true.
  const soldOut = !buyable || unpriced;

  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4 border-t p-4 transition-colors",
        // Every row carries the rail, transparent until there is
        // something to say with it. Colouring a border that was not
        // there would move the row's content three pixels right of the
        // rows above it.
        "border-l-[3px] border-l-transparent",
        // Fixed track widths, not `auto`. Each row is its own grid, so
        // auto-sized columns measure their own content: a row whose button
        // reads „Види сепак" rather than „Види понуда" shifts its
        // neighbours, and the logo column stops being a column. Measured
        // at 1.6px of drift between rows before pinning these.
        "sm:grid-cols-[minmax(0,1fr)_7rem_20rem] sm:items-center sm:gap-8",
        // A tint and a rail down the left edge. The tint is what makes
        // the row look unlike its neighbours; the rail is what makes a
        // run of them read as one block from the edge of the table,
        // which a tint alone did not do strongly enough.
        soldOut && "border-l-soldout/55 bg-soldout-muted",
        isBest && "bg-price-muted/50",
      )}
    >
      {/* --- what it is, and who sells it --------------------------------- */}
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* The rank and the logo fade rather than change colour. They
              are the two marks on the row that carry a shop's own identity,
              and a recoloured logo is a different logo. */}
          <span
            className={cn(
              "tnum grid size-5 shrink-0 place-items-center rounded bg-muted",
              "text-[11px] font-semibold text-muted-foreground",
              soldOut && "opacity-60",
            )}
          >
            {rank}
          </span>
          <MerchantLogo
            slug={offer.merchantSlug}
            name={offer.merchantName}
            className={cn(
              "h-6 w-20 sm:hidden",
              soldOut && "opacity-60 grayscale",
            )}
          />
          <span className="font-semibold">{offer.merchantName}</span>

          {offer.merchantRating !== null && (
            <span className="tnum text-xs text-muted-foreground">
              ★ {offer.merchantRating.toFixed(1)}
              {offer.merchantReviewCount > 0 &&
                ` (${offer.merchantReviewCount})`}
            </span>
          )}

          {isBest && (
            <Badge variant="price" className="font-semibold">
              Најниска цена
            </Badge>
          )}
        </div>

        <p className="text-sm text-muted-foreground">
          {!sizeFiltered && availableSizes > 1 ? (
            <>
              <span className="font-medium text-foreground">
                Достапни {availableSizes} од {totalSizes} големини
              </span>{" "}
              · од {sizeText}
            </>
          ) : variant.sizeLabel ? (
            <>
              Големина{" "}
              <span className="font-medium text-foreground">
                {sizeText}
              </span>
            </>
          ) : unpriced ? (
            // Not the same as a one-size article. When a shop sells out it
            // can take the size list down along with the price -- megasport
            // does -- so we hold no sizes for this offer and must not imply
            // it was ever sold as a single size.
            <span className="font-medium text-foreground">
              Големините не се достапни
            </span>
          ) : (
            // dsport lists one-size articles as "BEZ VELICINA"; the pipeline
            // stores those with no size rather than inventing one.
            <span className="font-medium text-foreground">
              Универзална големина
            </span>
          )}
          {" · "}
          <span
            className={cn(
              "font-medium",
              stock.tone === "good" && "text-price",
              // Red, and the only red on the row. The surfaces say the
              // row is inactive; this one word says why, and it is the
              // word a shopper scans for.
              stock.tone === "bad" && "text-destructive",
              stock.tone === "unknown" && "text-muted-foreground",
            )}
          >
            {stock.tone === "good" && <Check className="mr-0.5 inline size-3" />}
            {stock.tone === "bad" && (
              <CircleSlash className="mr-0.5 inline size-3" />
            )}
            {stock.tone === "unknown" && (
              <AlertCircle className="mr-0.5 inline size-3" />
            )}
            {stock.text}
            {variant.stockQty !== null && variant.stockQty > 0 && (
              <> · Уште {variant.stockQty} на залиха</>
            )}
          </span>
        </p>

        {/* Delivery is gone from this row entirely -- the line that named
            it, the estimate beside it and the price breakdown below. The
            shops publish it inconsistently and the figures we hold for it
            are the least reliable thing on the page; quoting a total built
            on them, and then explaining the build, put the weakest number
            we have in the most prominent place. */}
        {/* Honest UI: the check time sits next to the price, not in a
            footnote -- and it is computed in the browser, so a cached copy
            of this row cannot go on insisting the price was checked four
            minutes ago. See `CheckedAt`. */}
        <p className="text-xs text-muted-foreground">
          <CheckedAt iso={variant.checkedAt} />
        </p>
      </div>

      {/* --- who sells it ------------------------------------------------- */}
      <div
        className={cn(
          "hidden justify-center sm:flex",
          // Grey as well as faint. A shop's colours are the loudest thing
          // in this column, and a faded Nike swoosh is still a swoosh --
          // draining it is what makes the row read as inactive rather
          // than badly rendered.
          soldOut && "opacity-60 grayscale",
        )}
      >
        <MerchantLogo slug={offer.merchantSlug} name={offer.merchantName} />
      </div>

      {/* --- what you pay, and the way out -------------------------------- */}
      <div className="flex items-center justify-between gap-4 sm:justify-end">
        <div className="text-right">
          <p
            className={cn(
              "tnum whitespace-nowrap font-bold leading-tight",
              unpriced
                ? "text-base font-semibold text-soldout"
                : "text-xl",
              // Struck through, which is the one mark that means "this
              // number is not available" in every catalogue a shopper has
              // ever used, and the only signal here that needs no colour
              // to be read. Same size, so the column still lines up and
              // the figure is still comparable; it is the weight and the
              // colour that step back, not the number.
              !unpriced &&
                soldOut &&
                "font-semibold text-soldout line-through decoration-soldout/45 decoration-[1.5px]",
            )}
          >
            {unpriced ? "Распродадено" : formatMoney(variant.totalPrice)}
          </p>
          {/* Only the one thing left to say under a price: that there is
              none. The breakdown that used to live here split the total
              into goods and delivery, which is the mention this row no
              longer makes. */}
          {unpriced && (
            <p className="whitespace-nowrap text-xs text-soldout/80">
              Цената не е достапна
            </p>
          )}
          {discount !== null && (
            <Badge variant="discount" className="mt-1">
              −{discount}% од {formatMoney(variant.listPrice)}
            </Badge>
          )}
        </div>

        <Button
          asChild
          variant={isBest ? "buy" : "outline"}
          className={cn(
            "shrink-0",
            // `outline` draws its own white box, which on a tinted row is
            // the brightest thing in it -- the opposite of what this row
            // is saying. Transparent instead, so the button sits in the
            // tint and reads as the quiet way out that it is. Still a
            // button, still hoverable: „Види сепак" is a real offer to
            // look at the page anyway.
            soldOut &&
              "border-soldout/25 bg-transparent text-soldout hover:border-soldout/40 hover:bg-soldout/10 hover:text-soldout",
          )}
          size="lg"
        >
          {/*
            Always our own /out/{id}: the click is logged before the redirect,
            and it is what makes the offer billable. rel="sponsored nofollow"
            because these are commercial outbound links.
          */}
          <a
            href={variant.outUrl}
            rel="sponsored nofollow noopener"
            target="_blank"
          >
            {buyable ? "Види понуда" : "Види сепак"}
          </a>
        </Button>
      </div>
    </div>
  );
}

export function offerVariantsSorted(offer: Offer): OfferVariant[] {
  // Infinity, not 0: a variant with no price is sold out and belongs at the
  // bottom. Coalescing to 0 sorted it to the very top, ahead of every offer
  // a shopper could actually buy.
  return [...offer.variants].sort(
    (a, b) =>
      (a.totalPrice?.amountMinor ?? Number.POSITIVE_INFINITY) -
      (b.totalPrice?.amountMinor ?? Number.POSITIVE_INFINITY),
  );
}

export function formatVariantSize(variant: OfferVariant): string {
  return variant.sizeEu !== null
    ? formatSizeEu(variant.sizeEu)
    : sizeDisplayLabel(variant);
}
