import { Fragment } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import {
  ChevronRight,
  CircleSlash,
  ImageIcon,
  Info,
  Store,
} from "lucide-react";

import { getProduct, type Offer } from "@/lib/api";
import { formatMoney, formatSizeEu, sizeDisplayLabel } from "@/lib/format";
import { OfferRow } from "@/components/catalog/offer-row";
import { LabelSizePicker } from "@/components/catalog/label-size-picker";
import {
  SizeScalePicker,
  type SizeRung,
} from "@/components/catalog/size-scale-picker";
import { SizePicker } from "@/components/catalog/size-picker";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Badge } from "@/components/ui/badge";
import { StructuredData } from "@/components/structured-data";
import { VERTICALS, listingHref } from "@/lib/navigation";
import { SITE_NAME, absolute } from "@/lib/site";
import { breadcrumbLd, productLd } from "@/lib/structured-data";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Params = Promise<{ slug: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

/**
 * Macedonian has no "+s", so both forms are given outright.
 *
 * One продавница, two продавници; one понуда, two понуди. The English
 * helper this replaces appended an `s`, which is not a rule any Slavic
 * language has -- it printed "1 продавницаs".
 */
function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function one(value: string | string[] | undefined): string | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return v && v.length > 0 ? v : undefined;
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) return { title: "Производот не е пронајден" };
  const from = product.lowestPrice
    ? ` од ${formatMoney(product.lowestPrice)}`
    : "";
  const title = `${product.name}${from}`;
  const description = product.lowestPrice
    ? `Спореди ${plural(product.offerCount, "понуда", "понуди")} за ${product.name} низ ${plural(product.merchantCount, "продавница", "продавници")} во Македонија.`
    : `${product.name} — моментално ниту една продавница што ја следиме го нема овој производ.`;
  // The bare slug, never the size the visitor happened to pick. `?size=44`
  // and `?sizeEu=42` are the same product page with one column filtered,
  // and each of a shoe's thirty sizes indexed separately is thirty
  // near-duplicates competing with the page that should rank.
  const canonical = `/products/${product.slug}`;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      url: absolute(canonical),
      type: "website",
      ...(product.imageUrl ? { images: [{ url: product.imageUrl }] } : {}),
    },
    twitter: {
      card: product.imageUrl ? "summary_large_image" : "summary",
      title,
      description,
      ...(product.imageUrl ? { images: [product.imageUrl] } : {}),
    },
  };
}

/**
 * A confection size: `38`, `40`, `38/40`.
 *
 * The one thing that tells an Italian garment size apart from the rest of
 * what the parser files under `numeric`. See the note at `labelled`.
 */
const CONFECTION = /^\d{1,3}(?:[/-]\d{1,3})?$/;

/**
 * One row per shop, cheapest total first.
 *
 * Two decisions here, both learned from looking at the rendered page:
 *
 * **One row per shop, not per size.** Buzz carries this shoe in 30 sizes at
 * one price, so a row per size buried every other shop under thirty
 * near-identical lines.
 *
 * **The representative variant must be buyable.** Sorting purely on price
 * made the top row "Best total price — EU 35.5 — Sold out": true, useless,
 * and precisely the bait the site exists to prevent. Each shop is now
 * represented by its cheapest variant that is not sold out, falling back to
 * its cheapest overall only when nothing is available, in which case the row
 * reads honestly as sold out.
 */
function rowsFor(offers: Offer[], sizeEu?: number, size?: string) {
  const rows = offers.flatMap((offer) => {
    // One axis or the other. A variant carries an EU number or a letter,
    // never both, so narrowing on both at once always empties the table.
    const variants =
      sizeEu !== undefined
        ? offer.variants.filter(
            (v) => v.sizeEu !== null && Math.abs(v.sizeEu - sizeEu) < 0.005,
          )
        : size !== undefined
          ? // Matched against the same string the chip shows, which is the
            // canonical letter where there is one and the shop's own label
            // otherwise -- the only form a kids' size has.
            offer.variants.filter((v) => (v.sizeAlpha ?? v.sizeLabel) === size)
          : offer.variants;
    if (variants.length === 0) return [];

    const byPrice = [...variants].sort(
      (a, b) =>
        (a.totalPrice?.amountMinor ?? Number.MAX_SAFE_INTEGER) -
        (b.totalPrice?.amountMinor ?? Number.MAX_SAFE_INTEGER),
    );
    const buyable = byPrice.filter((v) => v.stock !== "SOLD_OUT");
    const variant = buyable[0] ?? byPrice[0];

    return [
      {
        offer,
        variant,
        availableSizes: buyable.length,
        totalSizes: variants.length,
      },
    ];
  });

  // How much we can vouch for an offer, used only to break a price tie.
  const confidence = (stock: string) =>
    stock === "IN_STOCK" ? 0 : stock === "STALE" ? 1 : 2;

  return rows.sort((a, b) => {
    // A shop with nothing buyable sinks below one that has stock, whatever
    // its sticker says.
    const aOut = a.availableSizes === 0 ? 1 : 0;
    const bOut = b.availableSizes === 0 ? 1 : 0;
    if (aOut !== bOut) return aOut - bOut;

    const byPrice =
      (a.variant.totalPrice?.amountMinor ?? Number.MAX_SAFE_INTEGER) -
      (b.variant.totalPrice?.amountMinor ?? Number.MAX_SAFE_INTEGER);
    if (byPrice !== 0) return byPrice;

    // Identical totals: prefer the shop that actually confirms stock.
    // sizeer and sport-m quote the same price for the Stan Smith, and sizeer
    // publishes no availability at all — crowning the unconfirmed one "best
    // total price" would send shoppers to the weaker of two identical offers.
    return confidence(a.variant.stock) - confidence(b.variant.stock);
  });
}

export default async function ProductDetailPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  const { slug } = await params;
  const search = await searchParams;
  const sizeRaw = one(search.sizeEu);
  const sizeEu = sizeRaw ? Number(sizeRaw) : undefined;
  const size = one(search.size);

  // Fetched unfiltered on purpose, even when a size is in the URL: the page
  // needs every offer to work out whether the headline price is actually
  // available in that size. The endpoint takes `size` too, for clients that
  // only want the narrowed list.
  const product = await getProduct(slug);
  if (!product) notFound();

  // The vertical this product belongs to, for the breadcrumb's first step.
  // Looked up rather than assumed: an unclassified product has no vertical
  // and gets a plain link to everything instead of a wrong one.
  const vertical = VERTICALS.find((v) => v.kind === product.categoryKind);

  // What every step of the trail below the first one is scoped to.
  //
  // The brand step used to be built by hand -- `/products?brand=` and the
  // display name lower-cased -- which dropped the scope and guessed the
  // slug. Both halves were wrong. `/products` with no `kind` means
  // footwear, so Calvin Klein on a perfume page led to Calvin Klein
  // *trainers*, of which there are none, and Adidas on a hoodie led to
  // Adidas shoes rather than Adidas hoodies.
  //
  // `kind: "all"` where the product has no vertical: an unclassified
  // product's brand link would otherwise fall into the footwear default
  // and claim the brand has nothing, when what we actually know is that we
  // do not know where it belongs.
  const trailScope = {
    kind: vertical?.kind ?? "all",
    category: product.category ?? undefined,
  };
  const rows = rowsFor(product.offers, sizeEu, size);
  // Where the shops that have it stop and the shops that do not begin.
  // `rowsFor` has already sorted the second group to the bottom, so this
  // is the one index the table needs to know in order to put a heading
  // between them. -1 when every shop has stock, which is the common case.
  const firstSoldOut = rows.findIndex((row) => row.availableSizes === 0);
  // A bottle is sized in millilitres and the words for it are different all
  // the way down: пакување rather than големина, and a note rather than a
  // warning when the headline belongs to another one.
  const isFragrance = product.categoryKind === "fragrance";
  // The filtered size as the page says it, on whichever axis. Undefined when
  // nothing is filtered, which is also what tells the empty state and the
  // comparison subheading there is no size to name.
  const sizeText =
    sizeEu !== undefined ? `EU ${formatSizeEu(sizeEu)}` : size;
  const best = rows[0];

  // The headline across all sizes, so the page can say plainly when the
  // advertised price is not available in the size the shopper asked for.
  const overallBest = rowsFor(product.offers)[0];
  const headlineDiffers =
    (sizeEu !== undefined || size !== undefined) &&
    best &&
    overallBest &&
    best.variant.totalPrice &&
    overallBest.variant.totalPrice &&
    best.variant.totalPrice.amountMinor >
      overallBest.variant.totalPrice.amountMinor;

  const sizesWithStock = new Set(
    product.offers.flatMap((offer) =>
      offer.variants
        .filter((v) => v.stock !== "SOLD_OUT" && v.sizeEu !== null)
        .map((v) => v.sizeEu as number),
    ),
  );
  const allSizes = Array.from(
    new Set(
      product.offers.flatMap((offer) =>
        offer.variants.filter((v) => v.sizeEu !== null).map((v) => v.sizeEu as number),
      ),
    ),
  ).sort((a, b) => a - b);

  // The non-EU sizes: letters for adult garments, age bands for kids', and
  // the confection numbers a jacket or a pair of trousers is sold in. Shown
  // because the page otherwise listed a price and no sizes at all for every
  // apparel product -- 17 032 offers whose sizes we hold.
  //
  // `numeric` is the parser's catch-all rather than a real system, and most
  // of what lands in it is Sport Vision's template dictionary: every
  // garment page carries NS, 1X, 2XLT, YMD and twenty more the shop never
  // sells. One adidas tee renders 33 sizes that way, of which five are
  // real. So the whole bucket used to be dropped -- and that took the
  // Italian ladder with it, 38 / 40 / 42 on a Colmar jacket: 650 products
  // showed a price and not one size, and 495 more showed a clipped ladder.
  //
  // The shape of the label is what separates the two, and nothing else
  // does: a bare number, or two of them with a slash. That admits 5 243
  // variants, 30 per cent of them in stock, and still keeps out the 35 245
  // of dictionary, 3 per cent in stock.
  //
  // Order is the API's, which ranks each system on its own scale -- the
  // ladder for letters, months for ages. Re-sorting here would put "11-12
  // год." before "9-10 год.". The exception is a product sized only in
  // numbers: there the API has no scale to rank by and falls back to the
  // label as text, which puts 5 after 40.
  const labelled = product.offers.flatMap((offer) => offer.variants).filter(
    (v) =>
      v.sizeEu === null &&
      v.sizeSystem !== null &&
      (v.sizeSystem !== "numeric" || CONFECTION.test(v.sizeLabel)),
  );
  const otherSizes: string[] = [];
  const otherInStock = new Set<string>();
  for (const variant of labelled) {
    const label = sizeDisplayLabel(variant);
    if (!otherSizes.includes(label)) otherSizes.push(label);
    if (variant.stock !== "SOLD_OUT") otherInStock.add(label);
  }
  if (otherSizes.every((label) => /^\d{1,3}$/.test(label))) {
    otherSizes.sort((a, b) => Number(a) - Number(b));
  }

  // ---------------------------------------------------------------------
  // The second scale, where this product has one.
  //
  // Offered only when it is complete. A grid where some chips have a
  // centimetre and others do not is worse than one scale: the shopper reads
  // the gaps as sizes that do not exist. So the rule is all or nothing, per
  // product, and most products fall on the nothing side -- which is why the
  // tabs appear on roughly half of footwear and nowhere else.
  //
  // Nothing here is converted. The centimetre is the shop's own figure from
  // its size widget, and a child's height is the shop's or the one its age
  // band maps to in `kids_size_chart`. Neither is derived from the EU
  // number, because it cannot be: EU 22 is 12.0 to 14.7 cm depending on the
  // shoe.
  const variants = product.offers.flatMap((offer) => offer.variants);
  const trim = (value: number) => String(Number(value));

  const cmByEu = new Map<number, string>();
  for (const variant of variants) {
    if (variant.sizeEu !== null && variant.sizeCm != null) {
      cmByEu.set(variant.sizeEu, trim(variant.sizeCm));
    }
  }
  const euRungs: SizeRung[] | null =
    allSizes.length >= 2 && allSizes.every((size) => cmByEu.has(size))
      ? allSizes.map((size) => ({
          value: String(size),
          label: formatSizeEu(size),
          cm: cmByEu.get(size) ?? null,
          inStock: sizesWithStock.has(size),
        }))
      : null;

  // Kids' garments only: every rung an age band, every band with a height.
  // Adult apparel is letters and has no second scale to offer, fragrances
  // are millilitres, and gear is left exactly as it was.
  const heightByLabel = new Map<string, string>();
  for (const variant of labelled) {
    if (variant.sizeSystem === "age" && variant.sizeHeightCm != null) {
      heightByLabel.set(sizeDisplayLabel(variant), String(variant.sizeHeightCm));
    }
  }
  const ageRungs: SizeRung[] | null =
    otherSizes.length >= 2 &&
    labelled.every((variant) => variant.sizeSystem === "age") &&
    otherSizes.every((label) => heightByLabel.has(label))
      ? otherSizes.map((label) => ({
          value: label,
          label,
          cm: heightByLabel.get(label) ?? null,
          inStock: otherInStock.has(label),
        }))
      : null;

  // The canonical page, not this filtered view of it: the JSON-LD has to
  // describe the URL a crawler should hold, and `?size=44` is not it.
  const canonicalUrl = absolute(`/products/${product.slug}`);

  return (
    <div className="flex min-h-screen flex-col">
      {/* Product + AggregateOffer: the price band across shops, with each
          shop named as the seller of its own offer. This is the page an
          answer engine is looking for when someone asks where something is
          cheapest, and the markup is what lets it answer with a number it
          can attribute. See `lib/structured-data` for why our own URL, not
          the shop's, is on every Offer. */}
      <StructuredData
        nodes={[
          breadcrumbLd([
            { name: "Почетна", path: "/" },
            ...(vertical
              ? [{ name: vertical.label, path: listingHref({ kind: vertical.kind }) }]
              : []),
            ...(product.categoryMk && product.category
              ? [{ name: product.categoryMk, path: listingHref(trailScope) }]
              : []),
            { name: product.name, path: `/products/${product.slug}` },
          ]),
          productLd(product, canonicalUrl),
        ]}
      />
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        {/* The trail the product actually sits on. It read "Патики" for
            every product, which on a Puma t-shirt was both wrong and a dead
            end: the link went to all footwear. */}
        <nav className="mb-4 flex items-center gap-1 text-xs text-muted-foreground">
          <Link
            href={listingHref({ kind: trailScope.kind })}
            className="hover:text-foreground"
          >
            {vertical?.label ?? "Производи"}
          </Link>
          <ChevronRight className="size-3" />
          {product.categoryMk && product.category && (
            <>
              <Link
                href={listingHref(trailScope)}
                className="hover:text-foreground"
              >
                {product.categoryMk}
              </Link>
              <ChevronRight className="size-3" />
            </>
          )}
          <Link
            href={listingHref({ ...trailScope, brand: product.brandSlug })}
            className="hover:text-foreground"
          >
            {product.brand}
          </Link>
          <ChevronRight className="size-3" />
          <span className="text-foreground">{product.name}</span>
        </nav>

        {/* ---------- header ---------- */}
        <div className="grid gap-6 rounded-lg border bg-card p-5 md:grid-cols-[260px_1fr]">
          <div className="grid aspect-square place-items-center rounded-md bg-muted/40">
            {product.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={product.imageUrl}
                alt={product.name}
                className="size-full object-contain p-4"
              />
            ) : (
              <ImageIcon className="size-12 text-muted-foreground/40" />
            )}
          </div>

          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {product.brand}
            </p>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight">
              {product.name}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              {product.colorway && <span>{product.colorway}</span>}
              {product.mpn && (
                <span className="tnum">Шифра: {product.mpn}</span>
              )}
              <span className="inline-flex items-center gap-1">
                <Store className="size-3.5" />
                {/* Counts come from the summary, which a product with no
                    purchasable offer no longer has — so fall back to what is
                    actually on the page rather than printing "0 shops". */}
                {plural(
                  product.merchantCount || rows.length,
                  "продавница",
                  "продавници",
                )}{" "}
                ·{" "}
                {plural(product.offerCount || rows.length, "понуда", "понуди")}
              </span>
            </p>

            <div className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-2">
              <div>
                <p className="text-xs text-muted-foreground">
                  {!best
                    ? "Моментално недостапно"
                    : sizeEu !== undefined
                      ? `Најниска цена за EU ${formatSizeEu(sizeEu)}`
                      : size !== undefined
                        ? `Најниска цена за ${size}`
                        : "Најниска цена"}
                </p>
                <p className="tnum text-3xl font-bold text-price">
                  {/*
                    best?.totalPrice only -- never falling back to the
                    summary's lowestPrice. That fallback is what printed
                    "8 599 ден." on a product whose only shop had been
                    deactivated: the summary row outlived the offers it was
                    computed from.
                  */}
                  {best ? formatMoney(best.variant.totalPrice) : "Нема цена"}
                </p>
              </div>
              {/* Only on an unfiltered page. The range is the product's
                  across every size, so beside a headline computed for one
                  size it read "316 ден. до 316 ден." -- the same number
                  twice, which looks like a bug and is at best an answer to
                  a question the shopper has filtered out. */}
              {!sizeText && best && product.highestPrice && product.lowestPrice
                && product.highestPrice.amountMinor
                   > product.lowestPrice.amountMinor && (
                <p className="tnum pb-1 text-sm text-muted-foreground">
                  до {formatMoney(product.highestPrice)}
                </p>
              )}
            </div>

            {/* The point of the whole size filter, stated outright. */}
            {headlineDiffers && (
              <div
                className={cn(
                  "mt-3 flex items-start gap-2 rounded-md border px-3 py-2 text-sm",
                  // Two boxes, because they are two different warnings. A
                  // shoe in the wrong size is the wrong product and the
                  // shopper cannot buy it: red. A bottle in another volume
                  // is the same perfume in a different amount -- a thing
                  // they may well want -- so it is amber, a note rather
                  // than a correction.
                  isFragrance
                    ? "border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100"
                    : "border-discount/30 bg-discount-muted",
                )}
              >
                <Info
                  className={cn(
                    "mt-0.5 size-4 shrink-0",
                    isFragrance ? "text-amber-600" : "text-discount",
                  )}
                />
                {/* Says only what is true in every case: the headline
                    belongs to a size the shopper did not pick.
                    
                    It used to say the headline's shop "does not have" that
                    size, which was a guess that held for shoes and broke on
                    fragrances. One perfumery sells a bottle in 30ml, 50ml
                    and 100ml at three prices, so the headline and the
                    filtered price are routinely the same shop -- and the
                    page read "Elixir, which does not have 50ml ... the
                    cheapest is 8.930 at Elixir". */}
                {isFragrance ? (
                  <p>
                    Цената од{" "}
                    <span className="tnum font-semibold">
                      {formatMoney(overallBest.variant.totalPrice)}
                    </span>{" "}
                    е за друго пакување. Пакувањето од {sizeText} е најевтино
                    во {best.offer.merchantName} за{" "}
                    <span className="tnum font-semibold">
                      {formatMoney(best.variant.totalPrice)}
                    </span>
                    {/* No full stop: `formatMoney` ends in "ден." and the
                        two together printed "4.648 ден..". */}
                  </p>
                ) : (
                  <p>
                    Прикажаната цена од{" "}
                    <span className="tnum font-semibold">
                      {formatMoney(overallBest.variant.totalPrice)}
                    </span>{" "}
                    е за друга големина. За број {sizeText}, најниската цена е{" "}
                    <span className="tnum font-semibold">
                      {formatMoney(best.variant.totalPrice)}
                    </span>{" "}
                    во {best.offer.merchantName}.
                  </p>
                )}
              </div>
            )}

            {allSizes.length > 0 && (
              <div className="mt-5">
                {euRungs ? (
                  <SizeScalePicker
                    param="sizeEu"
                    defaultScaleLabel="Големини EU"
                    altScaleLabel="Големини CM"
                    rungs={euRungs}
                  />
                ) : (
                  <>
                    <p className="mb-2 text-sm font-semibold">
                      Големини{" "}
                      <span className="font-normal text-muted-foreground">
                        (EU)
                      </span>
                    </p>
                    <SizePicker
                      sizes={allSizes}
                      selected={sizeEu}
                      unavailable={allSizes.filter(
                        (s) => !sizesWithStock.has(s),
                      )}
                    />
                  </>
                )}
              </div>
            )}

            {otherSizes.length > 0 && (
              <div className="mt-5">
                {/* A bottle is sized in millilitres, and the shops call that
                    милилитража -- it is e-elixir's own word for the
                    attribute. "Size" is right for a hoodie and wrong here,
                    where the choice changes the price as well as the fit.
                    Only fragrances: Обувки, Облека and Опрема keep theirs. */}
                {ageRungs ? (
                  <SizeScalePicker
                    param="size"
                    defaultScaleLabel="Возраст"
                    altScaleLabel="Големини CM"
                    rungs={ageRungs}
                  />
                ) : (
                  <>
                    <p className="mb-2 text-sm font-semibold">
                      {isFragrance ? "Милилитража" : "Големини"}
                    </p>
                    <LabelSizePicker
                      sizes={otherSizes}
                      selected={size}
                      unavailable={otherSizes.filter(
                        (s) => !otherInStock.has(s),
                      )}
                    />
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ---------- comparison table ---------- */}
        <section className="mt-6 overflow-hidden rounded-lg border bg-card">
          <header className="flex flex-wrap items-baseline justify-between gap-2 p-4">
            <h2 className="text-lg font-semibold">Споредба на цени</h2>
            <p className="text-xs text-muted-foreground">
              Подредено од најниска кон највисока цена
              {sizeText && <> · само за {sizeText}</>}
            </p>
          </header>

          {rows.length === 0 ? (
            <div className="border-t p-8 text-center">
              {/* Keyed on `sizeText`, not on `sizeEu` alone. A letter or a
                  volume empties the table exactly as a shoe size does, and
                  those shoppers were being told the product has no offers at
                  all -- which is a different, much worse thing to read. */}
              {sizeText ? (
                <>
                  <p className="font-medium">Нема понуди за оваа големина</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Моментално ниту една продавница нема залиха за {sizeText}.
                  </p>
                  <Link
                    href={`/products/${product.slug}`}
                    className="mt-3 inline-block text-sm font-medium text-primary hover:underline"
                  >
                    Прикажи ги сите големини
                  </Link>
                </>
              ) : (
                <>
                  {/*
                    Reachable by direct link: every shop that listed this
                    product is currently unavailable to us, so we have no
                    live price for it. Saying nothing is the honest answer --
                    the alternative is quoting a figure nobody can buy at.
                  */}
                  <p className="font-medium">Моментално нема понуди</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Ниту една од продавниците што ги следиме моментално го нема
                    овој производ. Подобро да не прикажеме цена отколку цена по
                    која не можете да купите.
                  </p>
                  <Link
                    href="/products"
                    className="mt-3 inline-block text-sm font-medium text-primary hover:underline"
                  >
                    Разгледај ги останатите производи
                  </Link>
                </>
              )}
            </div>
          ) : (
            rows.map((row, index) => (
              <Fragment key={row.offer.id}>
                {/* The shops with nothing to sell are already sorted to
                    the bottom, so they form a block -- and a block with a
                    heading is a different section, which is a stronger
                    thing to be than a differently coloured row. The row
                    styling says "not this one"; the heading says "none of
                    the rest", once, and stops the shopper reading four
                    more prices to find that out.

                    Only when the two kinds are both present. A table
                    where every shop is out needs no heading to divide it
                    from the shops that are not out, and one where none is
                    needs no heading at all. */}
                {index === firstSoldOut && firstSoldOut > 0 && (
                  <div className="flex items-center gap-2 border-t bg-soldout-muted px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-soldout">
                    <CircleSlash className="size-3.5 shrink-0" />
                    Моментално недостапно{" "}
                    <span className="font-normal normal-case tracking-normal text-soldout/80">
                      · цените се последните што ги видовме
                    </span>
                  </div>
                )}
                <OfferRow
                  offer={row.offer}
                  variant={row.variant}
                  rank={index + 1}
                  isBest={index === 0 && row.availableSizes > 0}
                  availableSizes={row.availableSizes}
                  totalSizes={row.totalSizes}
                  sizeFiltered={sizeEu !== undefined}
                />
              </Fragment>
            ))
          )}

          <p className="flex items-start gap-2 border-t bg-muted/30 p-4 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            {product.priceDisclaimer}
          </p>
        </section>

        {product.updatedAt && (
          <p className="mt-3 text-center text-xs text-muted-foreground">
            Последна проверка кај продавниците:{" "}
            {new Date(product.updatedAt).toLocaleString("mk-MK")}
          </p>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
