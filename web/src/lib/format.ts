import type { Money, StockState } from "@/lib/api";

/**
 * Money formatting.
 *
 * The API sends integer minor units plus the currency's exponent, and the
 * exponent is read rather than assumed: MKD is configured with `minorUnit: 0`
 * by the MK shops, so 2863 is 2 863 denars, not 28.63. Dividing by 100 out of
 * habit would show every price a hundred times too small.
 */
export function formatMoney(money: Money | null | undefined): string {
  if (!money) return "—";
  const { amount, currency } = formatMoneyParts(money);
  return `${amount} ${currency}`;
}

/**
 * The same money, split so a caller can leave the currency out.
 *
 * One caller needs this: the discount pill on a phone, where the row
 * holds a price, the pill and the button inside 315px and „ден." is
 * the 22 pixels that do not fit. Dropping it there is honest because
 * the pill sits against the price, which carries the currency.
 *
 * Returning the parts rather than a flag keeps the decision at the
 * call site, where the breakpoint is, instead of passing a boolean
 * through a formatter that has no idea how wide anything is.
 */
export function formatMoneyParts(money: Money | null | undefined): {
  amount: string;
  currency: string;
} {
  if (!money) return { amount: "—", currency: "" };
  return {
    amount: groupDigits(money.amountMinor, money.minorUnit),
    currency: currencySymbol(money.currency),
  };
}

/**
 * Macedonian digit grouping, done here rather than by `Intl`.
 *
 * `new Intl.NumberFormat("mk-MK")` is correct on the server -- Node ships
 * full ICU and groups 25145 as `25.145` -- and wrong in any browser whose
 * build does not carry Macedonian locale data. Those fall back to `en-US`
 * and produce `25,145`, which is not how the number is written here and,
 * worse, is the *decimal* separator, so a price reads as a hundredth of
 * itself.
 *
 * It also broke the page. The deals rail renders money inside a tree React
 * hydrates, and the server's `25.145 ден.` against the client's `25,145
 * ден.` is a hydration mismatch: React threw the tree away and rebuilt it
 * on every load.
 *
 * The convention is fixed and tiny -- a dot every three digits, a comma
 * before the subunit -- so it is written out and no longer depends on what
 * the browser happens to know.
 */
export function groupDigits(amountMinor: number, minorUnit: number): string {
  const sign = amountMinor < 0 ? "-" : "";
  const digits = Math.abs(amountMinor).toString().padStart(minorUnit + 1, "0");
  const whole = minorUnit === 0 ? digits : digits.slice(0, -minorUnit);
  const fraction = minorUnit === 0 ? "" : digits.slice(-minorUnit);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return fraction ? `${sign}${grouped},${fraction}` : `${sign}${grouped}`;
}

export function currencySymbol(code: string): string {
  switch (code) {
    case "MKD":
      return "ден.";
    case "EUR":
      return "€";
    case "RSD":
      return "дин.";
    default:
      return code;
  }
}

/** Percentage saved against the list price, or null when there is no saving. */
export function discountPercent(
  price: Money | null | undefined,
  listPrice: Money | null | undefined,
): number | null {
  if (!price || !listPrice) return null;
  if (listPrice.amountMinor <= price.amountMinor) return null;
  const pct = Math.round(
    ((listPrice.amountMinor - price.amountMinor) / listPrice.amountMinor) * 100,
  );
  return pct > 0 ? pct : null;
}

/**
 * EU shoe sizes the way the shops write them.
 *
 * The pipeline stores 44.667 for "44 2/3"; showing the decimal would be
 * unreadable to a shopper who has only ever seen the fraction on a shoebox.
 */
export function formatSizeEu(
  size: number | null | undefined,
  fallback = "Една големина",
): string {
  // Null-safe because a size genuinely can be absent: dsport lists one-size
  // articles as "BEZ VELICINA" and the pipeline stores those with size_eu
  // NULL rather than inventing a number. The crash that exposed this came
  // from a different direction though -- a `sizeEu!` assertion on the detail
  // page's empty state, which told TypeScript a value was present when the
  // branch could be reached with nothing selected at all.
  if (size === null || size === undefined || Number.isNaN(size)) {
    return fallback;
  }
  const whole = Math.floor(size);
  const fraction = size - whole;
  if (fraction < 0.04) return String(whole);
  if (Math.abs(fraction - 1 / 3) < 0.04) return `${whole} ⅓`;
  if (Math.abs(fraction - 0.5) < 0.04) return `${whole} ½`;
  if (Math.abs(fraction - 2 / 3) < 0.04) return `${whole} ⅔`;
  return size.toFixed(1).replace(/\.0$/, "");
}

/** „Проверена пред 4 мин." — shown against every price, never buried. */
/**
 * Whole minutes since the instant, or null if there is not one.
 *
 * Shared so the singular and plural wordings cannot drift apart on
 * where an hour becomes a day. Only the words differ between them.
 */
function minutesSince(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return null;
  return Math.max(0, Math.round((Date.now() - then) / 60000));
}

/**
 * The same thing said about the catalogue rather than one offer.
 *
 * „Проверени", plural, because the home page's line is about 33 097
 * products and „Проверено пред 21 ч." there reads as though one
 * thing had been looked at. The offer row keeps the singular, which
 * is correct for it: that line is about one shop's one price.
 */
export function formatCheckedAtMany(
  iso: string | null | undefined,
): string {
  const minutes = minutesSince(iso);
  if (minutes === null) return "сè уште не се проверени";
  if (minutes < 1) return "Токму сега проверени";
  if (minutes < 60) return `Проверени пред ${minutes} мин.`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Проверени пред ${hours} ч.`;
  const days = Math.round(hours / 24);
  return `Проверени пред ${days} ${days === 1 ? "ден" : "дена"}`;
}

export function formatCheckedAt(iso: string | null | undefined): string {
  const minutes = minutesSince(iso);
  if (minutes === null) return "сè уште не е проверено";
  if (minutes < 1) return "Токму сега проверено";
  if (minutes < 60) return `Проверено пред ${minutes} мин.`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Проверено пред ${hours} ч.`;
  const days = Math.round(hours / 24);
  // Два дена, not два денs: both forms spelled out, as everywhere else.
  return `Проверено пред ${days} ${days === 1 ? "ден" : "дена"}`;
}

/**
 * How a stock state reads to a shopper.
 *
 * `NOT_PUBLISHED` must never render as "in stock" or as "sold out". sizeer
 * genuinely does not say, and inventing either answer is the failure the
 * whole pipeline is built to avoid.
 */
export function stockLabel(stock: StockState): {
  text: string;
  tone: "good" | "bad" | "unknown";
} {
  switch (stock) {
    case "IN_STOCK":
      return { text: "На залиха", tone: "good" };
    case "SOLD_OUT":
      return { text: "Распродадено", tone: "bad" };
    case "STALE":
      return { text: "Претходно на залиха", tone: "unknown" };
    case "NOT_PUBLISHED":
    default:
      return { text: "Залихите не се објавени", tone: "unknown" };
  }
}

/**
 * The one universal-size label, whatever the shop called it.
 *
 * Six shops print at least eight spellings of "no size": "Унив." on the
 * Sport Vision family, "Една големина" on sizeer and sport-m, and the brand
 * codes their widgets carry -- NS, OS, ONE, ONESZ, UNSZ, ONE SIZE. They are
 * one thing to a shopper, and showing them as eight chips on one product
 * invites a choice that does not exist. `size_system` already says they are
 * the same thing, so the label follows it rather than the raw word.
 *
 * The raw label stays in the database. This is a display rule, and the shop's
 * own word is what a size probe has to send back to the shop.
 */
export const ONE_SIZE_LABEL = "Унив.";

export function sizeDisplayLabel(variant: {
  sizeSystem: string | null;
  sizeAlpha?: string | null;
  sizeAlphaMax?: string | null;
  sizeLabel: string;
}): string {
  if (variant.sizeSystem === "one_size") return ONE_SIZE_LABEL;
  // A label naming two sizes is shown as the shop prints it. `sizeAlpha`
  // holds only the lower end, so rendering it would turn "M/L" into "M" --
  // a size the shopper would then look for on the shop and not find under
  // that name. The range is for filtering; the label is for reading.
  if (variant.sizeAlphaMax) return variant.sizeLabel;
  return variant.sizeAlpha ?? variant.sizeLabel;
}
