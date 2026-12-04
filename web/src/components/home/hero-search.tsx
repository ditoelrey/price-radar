"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import Link, { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import { Check, Link2, Loader2, Search } from "lucide-react";

import { listingHref } from "@/lib/navigation";
import { QUICK_SEARCHES, looksLikeLink } from "@/lib/search";
import { cn } from "@/lib/utils";

const DEFAULT_PLACEHOLDER = "Најди ја најдобрата понуда…";
const LINK_PLACEHOLDER = "Пребарај производ со линк од продавница";

/**
 * The spinner on the chip that was clicked, and on no other.
 *
 * `useLinkStatus` reports the state of the nearest `Link` above it, so one
 * component rendered inside each chip gives every chip its own answer with
 * no state to lift, no id to match against and nothing to reset when the
 * navigation lands. It is also why this is a component and not a hook call
 * in the loop: the hook has to run under the `Link`, not beside it.
 *
 * Only the clicked chip changes. Fading the others would dim three things
 * to say what one spinner already says, and after the listing's loading
 * skeleton went in there is barely a frame in which any of it is on screen.
 */
function ChipSpinner() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  // 12px: large enough to read as motion next to 12px text, small enough
  // that the chip does not change width when it appears -- the gap and the
  // icon together are the padding the chip already had.
  return <Loader2 className="size-3 animate-spin" aria-hidden />;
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
  const router = useRouter();
  const [placeholder, setPlaceholder] = useState(DEFAULT_PLACEHOLDER);
  const [isLink, setIsLink] = useState(false);
  const [pending, startTransition] = useTransition();

  /**
   * Submit as a client navigation instead of a form GET.
   *
   * The form was a plain `action="/products"`, which is a full document
   * load: React is not involved, the page is replaced rather than
   * re-rendered, and nothing here can show that anything is happening. The
   * shopper pressed Барај and watched the home page sit still for about a
   * second and a half.
   *
   * `router.push` inside a transition makes it a navigation React owns, so
   * `pending` is true for exactly as long as the server is working and the
   * listing's `loading.tsx` can paint immediately.
   *
   * `action` stays on the form. Without JavaScript the button still
   * submits, to the same place, with the same two fields -- this only
   * intercepts when there is something to intercept with.
   */
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const typed = field.current?.value.trim() ?? "";
    if (!typed) return;
    event.preventDefault();
    startTransition(() => {
      router.push(listingHref({ kind: "all", q: typed }));
    });
  }

  return (
    <>
      <form
        action="/products"
        onSubmit={onSubmit}
        className="relative mx-auto mt-6 max-w-2xl"
      >
        {/* The search covers the whole catalogue; without this the API
            would answer "Versace" with footwear alone. */}
        <input type="hidden" name="kind" value="all" />
        {/* The magnifier is the one thing on this form that is purely
            decorative, which makes it the right place to say the search is
            running: nothing moves, nothing is disabled, and the icon the
            shopper was looking at when they pressed the button is the icon
            that answers them.

            Gone below 640px, where decoration costs 32px of a line that
            has to hold a 27-character placeholder. The running state is
            not lost with it -- it moves into the submit button, which on
            a phone is itself a magnifier. */}
        {pending ? (
          <Loader2 className="pointer-events-none absolute left-4 top-1/2 hidden size-5 -translate-y-1/2 animate-spin text-primary sm:block" />
        ) : (
          <Search className="pointer-events-none absolute left-4 top-1/2 hidden size-5 -translate-y-1/2 text-muted-foreground sm:block" />
        )}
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
            // 16px on a phone. Mobile Safari zooms the viewport in on any
            // focused field whose text is under 16px, and it does not zoom
            // back out -- the shopper is left on a page they have to pinch
            // to escape, having only tapped the search box. Desktop keeps
            // the smaller size.
            // pl-4 on a phone because nothing sits in that corner any
            // more, and pr-14 to clear the 40px round button rather than
            // the 112px the „Барај" pill needed. Together they give the
            // placeholder 88px it did not have.
            "h-12 w-full rounded-full border border-input bg-background pl-4 pr-14 text-base shadow-sm sm:h-14 sm:pl-12 sm:pr-28",
            "placeholder:text-muted-foreground focus-visible:outline-none",
            "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
          )}
        />
        {/* A 40px circle on a phone, the „Барај" pill above 640px. The
            word costs about 70px of a 375px line and says what the icon
            says; `aria-label` keeps the name identical either way, so
            nothing changes for a screen reader at any width.

            The flex centring is scoped to the phone as well. Above 640px
            the label is still centred the way it always was, by the
            button box itself, rather than by a rule added today. */}
        <button
          type="submit"
          aria-label="Барај"
          className="absolute right-1.5 top-1/2 h-9 -translate-y-1/2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 max-sm:inline-flex max-sm:size-10 max-sm:items-center max-sm:justify-center max-sm:px-0 sm:h-11"
        >
          {pending ? (
            <Loader2 className="size-5 animate-spin sm:hidden" aria-hidden />
          ) : (
            <Search className="size-5 sm:hidden" aria-hidden />
          )}
          <span className="max-sm:hidden">Барај</span>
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
            className="inline-flex items-center gap-1.5 rounded-full border border-input bg-background px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
          >
            {term}
            <ChipSpinner />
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
