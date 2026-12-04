"use client";

/**
 * The second header row: three verticals, with a full-width mega menu.
 *
 * Opening on hover is the pattern the MK shops use and the one shoppers
 * arrive expecting, but hover alone would make the whole category tree
 * unreachable without a mouse. So the same panel opens on focus, closes on
 * Escape, and each trigger is a real link that works with JavaScript off --
 * `Обувки` navigates to all footwear whether or not its menu ever opens.
 *
 * Closing is deliberately slow (a short timer) rather than immediate. The
 * trigger and the panel do not touch, and a pointer crossing that gap would
 * otherwise snap the menu shut mid-reach.
 */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";

import {
  COMING_SOON,
  CONCENTRATIONS,
  FRAGRANCE_GENDER_COLUMNS,
  GENDER_COLUMNS,
  type AudienceSlug,
  VERTICALS,
  categoriesFor,
  listingHref,
  type Vertical,
} from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** Long enough to cross the gap below the trigger, short enough to feel shut. */
const CLOSE_DELAY_MS = 120;

/**
 * One menu for every vertical that has leaves.
 *
 * This was two components, `FootwearMenu` and a `ComingSoonMenu` that drew
 * the three gender headings with "Наскоро" under each. Apparel went live
 * with 17 032 offers and still rendered the second one, so the menu showed
 * Мажи / Жени / Деца and nothing to click.
 */
/**
 * The menu for a vertical whose departments hold the same stock.
 *
 * Опрема is that vertical. Splitting it into Мажи / Жени / Деца would draw
 * thirty links where ten will do, because a men's listing already includes
 * unisex and most equipment is unisex -- 55 percent of Sport Vision's, 66 of
 * Sport Reality's. The two adult columns would be near-copies of each other.
 *
 * Kids is the exception and gets a link of its own: ролери, тротинети and
 * кациги are a genuinely different shelf.
 */
/**
 * Опрема: one general column, one for kids.
 *
 * Each column lists only the leaves worth a line in it -- `audiences` on
 * the leaf, set from live counts -- so the kids column does not promise a
 * shelf of balls and deliver 21.
 *
 * The general column's links carry `gender=adults`, not nothing. Without it
 * every leaf here would return its kids' stock too, and a shopper looking
 * at socks would be shown 19-21 baby socks beside a men's three-pack.
 */
function AdultsAndKidsMenu({ vertical }: { vertical: Vertical }) {
  const columns: ReadonlyArray<{
    audience: AudienceSlug;
    heading: string;
    allLabel: string;
  }> = [
    { audience: "adults", heading: vertical.label, allLabel: vertical.allLabel ?? "" },
    { audience: "kids", heading: "Детска опрема", allLabel: "Сета детска опрема" },
  ];
  return (
    <div className="grid grid-cols-2 gap-8">
      {columns.map((column) => {
        const categories = categoriesFor(vertical.kind, column.audience);
        return (
          <section key={column.audience}>
            <h3 className="border-b pb-2 text-base font-semibold">
              {column.heading}
            </h3>
            <ul className="mt-3 space-y-1">
              {categories.map((category) => (
                <li key={category.slug}>
                  <Link
                    href={listingHref({
                      kind: vertical.kind,
                      gender: column.audience,
                      category: category.slug,
                    })}
                    className="block py-0.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {category.label}
                  </Link>
                </li>
              ))}
            </ul>
            <Link
              href={listingHref({
                kind: vertical.kind,
                gender: column.audience,
              })}
              className="mt-3 inline-flex items-center gap-1 text-sm font-medium transition-colors hover:text-primary"
            >
              {column.allLabel}
              <ArrowRight className="size-3.5" />
            </Link>
          </section>
        );
      })}
    </div>
  );
}

function CategoryMenu({ vertical }: { vertical: Vertical }) {
  const categories = categoriesFor(vertical.kind);
  return (
    <div>
      <ul className="grid grid-cols-2 gap-x-8 gap-y-1 sm:grid-cols-3">
        {categories.map((category) => (
          <li key={category.slug}>
            <Link
              href={listingHref({
                kind: vertical.kind,
                category: category.slug,
              })}
              className="block py-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
              {category.label}
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t pt-3">
        <Link
          href={listingHref({ kind: vertical.kind, gender: "kids" })}
          className="flex items-center gap-1 text-sm font-medium transition-colors hover:text-primary"
        >
          {vertical.label} за деца
          <ArrowRight className="size-3.5" />
        </Link>
        <Link
          href={listingHref({ kind: vertical.kind })}
          className="flex items-center gap-1 text-sm font-medium transition-colors hover:text-primary"
        >
          {vertical.allLabel}
          <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}

function FragranceMenu({ vertical }: { vertical: Vertical }) {
  return (
    <div className="grid grid-cols-3 gap-8">
      {FRAGRANCE_GENDER_COLUMNS.map((gender) => (
        <section key={gender.slug}>
          <h3 className="border-b pb-2 text-base font-semibold">
            {gender.label}
          </h3>
          <ul className="mt-3 space-y-1">
            {CONCENTRATIONS.map((concentration) => (
              <li key={concentration.value}>
                <Link
                  href={listingHref({
                    kind: vertical.kind,
                    gender: gender.slug,
                    concentration: concentration.value,
                  })}
                  className="block py-0.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  {/* "EDT - Тоалетни води": the abbreviation a shopper who
                      knows fragrances scans for, then the words the rest
                      read. The last entry has no abbreviation, because
                      "Парфем - Парфеми" is the same word twice. */}
                  {concentration.short
                    ? `${concentration.short} - ${concentration.label}`
                    : concentration.label}
                </Link>
              </li>
            ))}
          </ul>

          <Link
            href={listingHref({ kind: vertical.kind, gender: gender.slug })}
            className="mt-3 flex items-center gap-1 border-t pt-3 text-sm font-medium transition-colors hover:text-primary"
          >
            {vertical.allLabel}
            <ArrowRight className="size-3.5" />
          </Link>
        </section>
      ))}
    </div>
  );
}

function VerticalMenu({ vertical }: { vertical: Vertical }) {
  // Strengths rather than leaves, and its own three columns. Checked before
  // genderColumns because the fragrance vertical has neither category leaves
  // to draw nor Деца to draw them for.
  if (vertical.byConcentration) {
    return <FragranceMenu vertical={vertical} />;
  }
  if (vertical.adultsAndKids) {
    return <AdultsAndKidsMenu vertical={vertical} />;
  }
  if (vertical.genderColumns === false) {
    return <CategoryMenu vertical={vertical} />;
  }
  return (
    <div className="grid grid-cols-3 gap-8">
      {GENDER_COLUMNS.map((gender) => {
        const categories = categoriesFor(vertical.kind, gender.slug);
        return (
          <section key={gender.slug}>
            {/* text-base against the leaves' text-sm. Both were text-sm
                first, which left weight and colour doing all the work and the
                column reading as five similar links. */}
            <h3 className="border-b pb-2 text-base font-semibold">
              {gender.label}
            </h3>
            {/* The leaves carry the weight here, so they are set smaller and
                tighter than the column head. Apparel brings eleven of them
                against footwear's four, so the list scrolls with the panel
                rather than setting its own height. */}
            <ul className="mt-3 space-y-1">
              {categories.map((category) => (
                <li key={category.slug}>
                  <Link
                    href={listingHref({
                      kind: vertical.kind,
                      gender: gender.slug,
                      category: category.slug,
                    })}
                    className="block py-0.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {category.label}
                  </Link>
                </li>
              ))}
            </ul>

            {/* Last, not first. The "view all" link is the escape hatch for
                someone the leaves did not serve, and a shopper who knows
                they want Копачки should not have to read past "everything"
                to find it. Separated by a rule so it reads as a different
                kind of link rather than one more category. */}
            <Link
              href={listingHref({ kind: vertical.kind, gender: gender.slug })}
              className="mt-3 flex items-center gap-1 border-t pt-3 text-sm font-medium transition-colors hover:text-primary"
            >
              {vertical.allLabel}
              <ArrowRight className="size-3.5" />
            </Link>
          </section>
        );
      })}
    </div>
  );
}

export function MainNav({
  activeKind,
  variant = "row",
}: {
  activeKind?: string;
  /**
   * `row` is the bar of its own under the header, four equal columns wide.
   *
   * `inline` is the same four triggers sitting in the header's own row,
   * which is what the home page uses: that page has no header search, so
   * the second row would be a strip holding four words and a great deal of
   * nothing.
   *
   * The mega menu is anchored differently in the two. In `row` this
   * element is the positioning context and the panel spans it; `inline`
   * drops `relative` so the panel anchors to the sticky `<header>`
   * instead, which is the full width of the page rather than the width of
   * four buttons.
   */
  variant?: "row" | "inline";
}) {
  const inline = variant === "inline";
  const [openKind, setOpenKind] = useState<string | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const navRef = useRef<HTMLDivElement>(null);
  /**
   * The vertical whose panel a click has just dismissed.
   *
   * Clicking a category closes the menu, but the pointer is still
   * sitting on the row that opened it, and `mouseenter` fires again the
   * moment the panel disappears from under it -- so without this the
   * menu reappears instantly and the click looks like it did nothing.
   *
   * A ref rather than state: nothing renders from it, and it must be
   * readable by the very next pointer event rather than after a commit.
   */
  const dismissed = useRef<string | null>(null);

  const cancelClose = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  /**
   * @param viaPointer whether a hover asked for this, rather than focus.
   *
   * Only hover is suppressed. A keyboard user tabbing on after
   * activating a link has made a new, deliberate request and may never
   * generate the `mouseleave` that clears the flag.
   */
  const open = (kind: string, viaPointer = false) => {
    if (viaPointer && dismissed.current === kind) return;
    cancelClose();
    setOpenKind(kind);
  };

  /**
   * Shut the menu now, because the shopper has chosen something.
   *
   * Not `scheduleClose`: that exists so the pointer can cross the gap
   * between the row and the panel without the menu vanishing, and a
   * quarter of a second of open menu over a page that is already
   * navigating reads as a bug.
   */
  const dismiss = (kind: string | null) => {
    cancelClose();
    dismissed.current = kind;
    setOpenKind(null);
  };

  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = setTimeout(() => setOpenKind(null), CLOSE_DELAY_MS);
  };

  useEffect(() => cancelClose, []);

  useEffect(() => {
    if (!openKind) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenKind(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [openKind]);

  // Driven by the data now, not by naming the one vertical that lacks
  // leaves: a vertical with no categories has nothing to open.
  const hasMenu = (vertical: Vertical) => Boolean(vertical.categories);

  return (
    <div
      ref={navRef}
      className={cn(
        "hidden md:block",
        inline ? "min-w-0 flex-1" : "relative border-t",
      )}
      onMouseLeave={() => {
        // Away from the whole bar: the next hover is a fresh approach.
        dismissed.current = null;
        scheduleClose();
      }}
      onBlur={(event) => {
        if (!navRef.current?.contains(event.relatedTarget as Node)) {
          setOpenKind(null);
        }
      }}
    >
      {/* Four equal columns rather than four buttons bunched at the left.
          They were about a third of a 1280px bar with the rest empty, which
          made the whole row read as a detail of the header instead of as the
          site's own top level -- and gave each vertical a hit area the width
          of its word, so Опрема was a smaller target than Парфеми for no
          reason a shopper could see. */}
      <div
        className={cn(
          "items-stretch",
          inline
            // Centred in what the logo and the pill leave, rather than
            // spread across the page: in one row the four words are a
            // group, not a ruler.
            ? "flex justify-center"
            : "mx-auto grid max-w-7xl grid-cols-4 px-4 sm:px-6",
        )}
      >
        {VERTICALS.map((vertical) => {
          const isOpen = openKind === vertical.kind;
          const isActive = activeKind === vertical.kind;
          const Icon = vertical.icon;
          const shared = cn(
            "flex items-center justify-center gap-2 py-3",
            inline ? "px-3" : "w-full px-4",
            "text-sm font-medium transition-colors",
            // The underline spans the whole column now, so the active
            // vertical is marked by a quarter of the bar rather than by a
            // dash under one word.
            "border-b-2",
            isActive || isOpen
              ? "border-primary bg-primary/5 text-foreground"
              : "border-transparent",
          );

          if (vertical.status === "soon" && !hasMenu(vertical)) {
            return (
              <span
                key={vertical.kind}
                title={COMING_SOON}
                aria-disabled="true"
                className={cn(shared, "cursor-default text-muted-foreground")}
              >
                <Icon className="size-5 opacity-70" />
                {vertical.label}
                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-normal text-muted-foreground">
                  {COMING_SOON}
                </span>
              </span>
            );
          }

          const trigger =
            vertical.status === "live" ? (
              <Link
                href={listingHref({ kind: vertical.kind })}
                className={cn(shared, "hover:text-primary")}
                aria-expanded={isOpen}
                aria-haspopup="true"
              >
                <Icon className="size-5 opacity-70" />
                {vertical.label}
                <ChevronDown className="size-3.5 opacity-60" />
              </Link>
            ) : (
              <button
                type="button"
                className={cn(shared, "text-muted-foreground")}
                aria-expanded={isOpen}
                aria-haspopup="true"
              >
                <Icon className="size-5 opacity-70" />
                {vertical.label}
                <ChevronDown className="size-3.5 opacity-60" />
              </button>
            );

          return (
            <div
              key={vertical.kind}
              className={cn("flex", !inline && "flex-1")}
              onMouseEnter={() => open(vertical.kind, true)}
              onFocus={() => open(vertical.kind)}
              onClick={() => dismiss(vertical.kind)}
            >
              {trigger}
            </div>
          );
        })}
      </div>

      {openKind && (
        <div
          className="absolute inset-x-0 top-full z-40 border-y bg-background shadow-lg"
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
          // One handler on the panel rather than a callback threaded
          // through `VerticalMenu` and every list it renders: the links
          // are several components deep and all this needs to know is
          // that one of them was clicked.
          onClick={(event) => {
            if ((event.target as HTMLElement).closest("a")) {
              dismiss(openKind);
            }
          }}
        >
          <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
            {(() => {
              const vertical = VERTICALS.find((v) => v.kind === openKind);
              // A vertical earns a panel by having something to put in it,
              // which is leaves OR strengths. Testing `categories` alone
              // was right while every vertical had leaves: Парфеми has
              // none -- its menu is concentrations -- so the panel opened
              // and rendered nothing at all.
              const hasMenu =
                vertical && (vertical.categories || vertical.byConcentration);
              return hasMenu ? <VerticalMenu vertical={vertical} /> : null;
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
