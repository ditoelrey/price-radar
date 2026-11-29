"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Check, Link2, Search } from "lucide-react";

import { listingHref } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const DEFAULT_PLACEHOLDER = "Најди ја најдобрата понуда…";
const LINK_PLACEHOLDER = "Пребарај производ со линк од продавница";

/** The three things most often typed into this box. */
const QUICK_SEARCHES = ["Nike Air Force", "Adidas Samba", "Versace Eros"];

/** Enough to recognise a pasted address without parsing one. */
function looksLikeLink(value: string): boolean {
  const lower = value.toLowerCase();
  return (
    lower.includes("http://") ||
    lower.includes("https://") ||
    lower.includes("www.")
  );
}

/**
 * The home page's search, and the only one on that page.
 *
 * Pasting a shop's link works and has for a while -- the token search
 * looks in each offer's own `product_url`, so every word of a pasted
 * address is found on exactly one product. Nothing in the interface said
 * so, and a feature nobody knows about is a feature nobody uses.
 *
 * It is still not advertised in the placeholder. "Paste a link" as the
 * first thing a shopper reads makes the box look like a tool for a
 * specific trick rather than the search for the whole catalogue, which is
 * what it mostly is. Instead the fourth chip offers it, and the box
 * confirms when it sees one: the capability is discoverable where someone
 * is looking for it and invisible to everyone else.
 */
export function HeroSearch() {
  const field = useRef<HTMLInputElement>(null);
  const [placeholder, setPlaceholder] = useState(DEFAULT_PLACEHOLDER);
  const [isLink, setIsLink] = useState(false);

  return (
    <>
      <form action="/products" className="relative mx-auto mt-6 max-w-2xl">
        {/* The search covers the whole catalogue; without this the API
            would answer "Versace" with footwear alone. */}
        <input type="hidden" name="kind" value="all" />
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
        <input
          ref={field}
          type="search"
          name="q"
          autoComplete="off"
          placeholder={placeholder}
          aria-label="Пребарај производи"
          onChange={(event) => setIsLink(looksLikeLink(event.target.value))}
          // Only while it is still empty: a shopper who pasted something
          // and clicked away should not have the hint they were given
          // pulled out from under what they typed.
          onBlur={(event) => {
            if (event.target.value === "") setPlaceholder(DEFAULT_PLACEHOLDER);
          }}
          className={cn(
            "h-12 w-full rounded-full border border-input bg-background pl-12 pr-28 text-sm shadow-sm sm:h-14 sm:text-base",
            "placeholder:text-muted-foreground focus-visible:outline-none",
            "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
          )}
        />
        <button
          type="submit"
          className="absolute right-1.5 top-1/2 h-9 -translate-y-1/2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 sm:h-11"
        >
          Барај
        </button>
      </form>

      {/* Below the field and only when there is something to confirm. It
          answers the question a shopper has at that moment -- "will this
          even work" -- before they press anything. */}
      {isLink && (
        <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-price">
          <Check className="size-3.5" />
          Препознаен линк од производ — притисни Барај
        </p>
      )}

      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {QUICK_SEARCHES.map((term) => (
          <Link
            key={term}
            href={listingHref({ kind: "all", q: term })}
            className="rounded-full border border-input bg-background px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
          >
            {term}
          </Link>
        ))}

        {/* A button, not a link: it has nowhere to send anyone. It puts the
            cursor in the box and says what to do with it. */}
        <button
          type="button"
          onClick={() => {
            setPlaceholder(LINK_PLACEHOLDER);
            field.current?.focus();
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-price/40 bg-price-muted px-3.5 py-1.5 text-xs font-medium text-price transition-colors hover:border-price"
        >
          <Link2 className="size-3.5" />
          Провери линк
        </button>
      </div>
    </>
  );
}
