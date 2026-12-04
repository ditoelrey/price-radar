import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CircleSlash,
} from "lucide-react";

import type { Offer, OfferVariant } from "@/lib/api";
import {
  discountPercent,
  formatMoney,
  formatMoneyParts,
  formatSizeEu,
  sizeDisplayLabel,
  stockLabel,
} from "@/lib/format";
import { CheckedAt } from "@/components/catalog/checked-at";
import { Badge } from "@/components/ui/badge";
import {
  hasMerchantLogo,
  MerchantLogo,
} from "@/components/catalog/merchant-logo";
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
  // Whether this row has a wordmark to show, which decides what the
  // phone layout puts in the header: the logo, or the name.
  const showsLogo = hasMerchantLogo(offer.merchantSlug);
  // Elixir ships a monogram where the other seven ship wordmarks: the
  // file is 417x414, against 4:1 for Sport-M and 3:1 for Buzz. A lone
  // „e" identifies nothing, so this is the one shop whose name stays on
  // the phone layout -- see the header below.
  const isMonogram = offer.merchantSlug === "eelixir";
  // Split, because the pill prints the currency only above 640px.
  const listPrice = formatMoneyParts(variant.listPrice);

  // The same fact, said twice: at full length, and short enough that a
  // 375px phone never wraps this line onto a second row. Both are in
  // the markup and one is hidden, because what changes is the wording
  // and not the spacing -- „Достапни 9 од 19 големини" has no
  // truncation that leaves it readable, and „9/19 гол." is not
  // something a stylesheet can derive from it.
  const sizeSummaryLong =
    !sizeFiltered && availableSizes > 1 ? (
      <>
        <span className="font-medium text-foreground">
          Достапни {availableSizes} од {totalSizes} големини
        </span>{" "}
        · од {sizeText}
      </>
    ) : variant.sizeLabel ? (
      <>
        Големина <span className="font-medium text-foreground">{sizeText}</span>
      </>
    ) : unpriced ? (
      // Not the same as a one-size article. When a shop sells out it can
      // take the size list down along with the price -- megasport does --
      // so we hold no sizes for this offer and must not imply it was ever
      // sold as a single size.
      <span className="font-medium text-foreground">
        Големините не се достапни
      </span>
    ) : (
      // dsport lists one-size articles as "BEZ VELICINA"; the pipeline
      // stores those with no size rather than inventing one.
      <span className="font-medium text-foreground">Универзална големина</span>
    );

  const sizeSummaryShort =
    !sizeFiltered && availableSizes > 1 ? (
      <span className="font-medium text-foreground">
        {availableSizes}/{totalSizes} големини
      </span>
    ) : variant.sizeLabel ? (
      <span className="font-medium text-foreground">{sizeText}</span>
    ) : unpriced ? (
      <span className="font-medium text-foreground">Нема големини</span>
    ) : (
      <span className="font-medium text-foreground">Универзална</span>
    );

  return (
    <div
      className={cn(
        // Tighter on a phone -- p-3 and a half-rem gap between the
        // stacked blocks. The desktop grid below keeps p-4 and its own
        // 2rem column gap, both untouched.
        "grid grid-cols-1 gap-2 border-t p-3 transition-colors sm:p-4",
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
          {/* On a phone: the wordmark, or the name, never the two of
              them. This row used to carry the logo and then the same
              shop's name beside it -- the widest pair of things on the
              row, saying one thing twice. Above 640px the logo has a
              column of its own and the name stays where it was.

              Elixir is the exception, because a wordmark and a monogram
              are not the same thing standing in for a name. „SPORT M"
              reads as the shop; a lone „e" is a shape. So Elixir keeps
              its name on a phone and wears the monogram after it, the
              way the brand sets it -- and the two are one flex item, so
              they wrap together or not at all.

              size-6 rather than the w-20 box the wordmarks get: the file
              is square, and in an 80px box `object-contain` would render
              24px of monogram with 28px of air either side. The gap is
              the row gap rather than nothing: set flush, the monogram
              read as a letter of the word instead of a mark beside it. */}
          {isMonogram ? (
            <span className="inline-flex items-center gap-1.5 font-semibold sm:hidden">
              {offer.merchantName}
              <MerchantLogo
                slug={offer.merchantSlug}
                name={offer.merchantName}
                className={cn(
                  "size-6",
                  soldOut && "opacity-60 grayscale",
                )}
              />
            </span>
          ) : (
            showsLogo && (
              <MerchantLogo
                slug={offer.merchantSlug}
                name={offer.merchantName}
                className={cn(
                  "h-6 w-20 sm:hidden",
                  soldOut && "opacity-60 grayscale",
                )}
              />
            )
          )}
          <span
            className={cn("font-semibold", showsLogo && "hidden sm:inline")}
          >
            {offer.merchantName}
          </span>

          {offer.merchantRating !== null && (
            <span className="tnum text-xs text-muted-foreground">
              ★ {offer.merchantRating.toFixed(1)}
              {offer.merchantReviewCount > 0 &&
                ` (${offer.merchantReviewCount})`}
            </span>
          )}

          {/* Inline after the rating, with the row gap between them. It
              used to wrap onto a line of its own on a phone; it no longer
              does, because the merchant name beside the logo is gone and
              the line has the width to spare. */}
          {isBest && (
            <Badge
              variant="price"
              className="font-semibold max-sm:whitespace-nowrap"
            >
              Најниска цена
            </Badge>
          )}
        </div>

        {/* text-xs on a phone, where this line carries three clauses
            and every pixel of width is already spoken for. */}
        <p className="text-sm text-muted-foreground max-sm:text-xs">
          <span className="hidden sm:inline">{sizeSummaryLong}</span>
          <span className="sm:hidden">{sizeSummaryShort}</span>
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
            {/* Secondary even on a desktop, and on a phone it is the
                third clause on a line that has to hold the size and
                the stock state first. */}
            {variant.stockQty !== null && variant.stockQty > 0 && (
              <span className="hidden sm:inline">
                {" "}
                · Уште {variant.stockQty} на залиха
              </span>
            )}
          </span>
          {/* Honest UI: the check time sits next to the price, not in
              a footnote -- and it is computed in the browser, so a
              cached copy of this row cannot go on insisting the price
              was checked four minutes ago. See `CheckedAt`. */}
          {/* One element, two layouts. Inline on a phone, where it
              joins the size and the stock state on a single line
              instead of claiming a third row of its own; `sm:block`
              puts it back on its own line above 640px, and sm:mt-1.5
              is the gap the parent's space-y-1.5 gave it while it was
              still a sibling paragraph. */}
          <span className="text-xs sm:mt-1.5 sm:block">
            <span className="sm:hidden"> · </span>
            <CheckedAt iso={variant.checkedAt} />
          </span>
        </p>

        {/* Delivery is gone from this row entirely -- the line that named
            it, the estimate beside it and the price breakdown below. The
            shops publish it inconsistently and the figures we hold for it
            are the least reliable thing on the page; quoting a total built
            on them, and then explaining the build, put the weakest number
            we have in the most prominent place. */}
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
      {/* gap-2 on a phone rather than gap-4. At 375px this row holds a
          price, a two-line discount pill and the button, and the four
          pixels either side of the gap are the difference between a
          five-figure price fitting and wrapping. */}
      <div className="flex items-center justify-between gap-4 max-sm:gap-1.5 sm:justify-end">
        {/* On a phone the price and the discount sit on one line,
            left-aligned with the rest of the card, so this block is one
            row tall rather than two. Above 640px it is the stacked,
            right-aligned column it has always been. */}
        <div className="text-right max-sm:flex max-sm:min-w-0 max-sm:flex-wrap max-sm:items-center max-sm:gap-1.5 max-sm:text-left">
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
          {/* The comparison in full, on one line, with „ден." dropped
              below 640px.

              −20% on its own leaves out the number it is twenty percent
              of, which is the half that makes it a comparison, so the
              figure stays. The currency is what goes: the pill sits
              against the price, which already carries it, and those 22
              pixels are the difference between one line and two.

              Measured at 375px, where the price, this pill and the
              button share 315px: 25px to spare on a four-digit price,
              and 6px on the widest the catalogue holds -- 39.992 ден.
              down from 50.290, one of 1 202 five-digit offers that
              carry a discount. */}
          {discount !== null && (
            <Badge
              variant="discount"
              className="mt-1 max-sm:mt-0 max-sm:whitespace-nowrap max-sm:px-1 max-sm:text-[10px]"
            >
              −{discount}% од {listPrice.amount}
              <span className="hidden sm:inline"> {listPrice.currency}</span>
            </Badge>
          )}
        </div>

        <Button
          asChild
          variant={isBest ? "buy" : "outline"}
          className={cn(
            "w-auto shrink-0",
            // A pill with an outbound arrow on a phone. The arrow is the
            // part that earns its width: this link leaves the site for the
            // shop, and nothing else on the row says so.
            //
            // gap-1 and a 14px glyph rather than the button base's gap-2
            // and 16px. The size has to be set through the parent, because
            // the base rule is `[&_svg]:size-4` -- a descendant selector,
            // which beats a class on the svg itself.
            "max-sm:gap-1 max-sm:rounded-full max-sm:[&_svg]:size-3.5",
            // The quiet buttons read as washed out against a white card at
            // phone size, where there is no hover to discover them with.
            // Only the plain ones: `buy` has its own colour and the
            // sold-out treatment below is deliberate.
            !isBest &&
              !soldOut &&
              "max-sm:border-foreground/20 max-sm:bg-muted/30",
            // Smaller on a phone, and only on a phone. `size="lg"` is
            // h-11 px-8 text-sm, which is 160px of button on a 375px
            // line -- half the row for two words. h-9 px-3.5 text-xs
            // brings it to about 101px and leaves the price its space.
            // px-2 rather than px-3.5: the catalogue has 6 099 five-digit
            // variants, and "39.992 ден." is 13px wider than a
            // four-digit price -- enough to clip this row without them.
            //
            // The height is overridden rather than the vertical padding,
            // because lg fixes h-11 and py alone would not move it by a
            // pixel. Everything above 640px is the lg size untouched.
            "h-9 px-2 text-xs sm:h-11 sm:px-8 sm:text-sm",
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
            {/* Phone only. Above 640px the button sits in a column of
                its own with room to read as a button already. */}
            <ArrowUpRight className="sm:hidden" aria-hidden />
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
