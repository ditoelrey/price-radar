"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";

import { formatCheckedAtMany } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Past this, the dot stops claiming the catalogue is current. */
const FRESH_FOR_HOURS = 24;

function isFresh(iso: string): boolean {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return false;
  return Date.now() - then < FRESH_FOR_HOURS * 3_600_000;
}

/**
 * The hero's trust strip: a status dot, the counts, and when the prices
 * were last checked.
 *
 * The counts are the caller's — they are server data and this is a client
 * component, so they arrive as children rather than as props to re-render.
 * What this owns is the two things that must be computed in the browser.
 *
 * Both of them, and for the same reason. This page is cached, so an
 * interval rendered on the server would go on insisting the catalogue was
 * checked four hours ago for as long as the copy survived, and a dot
 * rendered green would still be green a week into a broken crawler. One
 * instant goes out; the browser derives the rest.
 *
 * It owns the dot's position too: first, before the counts, where it reads
 * as the status of everything after it rather than of the timestamp alone.
 *
 * `CheckedAt` is deliberately not reused here even though it does the same
 * arithmetic. That component says „Проверено", singular, which is right on
 * an offer row about one shop's one price and wrong on a line about 33 097
 * products. The ladder itself is shared, in `minutesSince`.
 */
export function CrawlFreshness({
  iso,
  children,
}: {
  iso: string | null;
  children: ReactNode;
}) {
  const [state, setState] = useState(() => ({
    fresh: iso ? isFresh(iso) : false,
    text: formatCheckedAtMany(iso),
  }));

  useEffect(() => {
    if (!iso) return;
    const tick = () =>
      setState({ fresh: isFresh(iso), text: formatCheckedAtMany(iso) });
    // One timer for both. The dot and the words are two readings of the
    // same instant and must never disagree on screen.
    const correction = setTimeout(tick, 0);
    const timer = setInterval(tick, 60_000);
    return () => {
      clearTimeout(correction);
      clearInterval(timer);
    };
  }, [iso]);

  return (
    <>
      {iso && (
        <span
          className="relative flex size-1.5 shrink-0"
          aria-hidden
          suppressHydrationWarning
        >
          {/* The halo only pulses while the news is good. An amber dot
              demanding attention it cannot act on is an alarm, and nobody
              reading this page can fix the crawler. */}
          {state.fresh && (
            <span
              className={cn(
                "absolute inline-flex h-full w-full rounded-full bg-price opacity-75",
                // `prefers-reduced-motion` is a real setting and this is a
                // decorative loop, which is what it is meant to stop.
                "animate-ping motion-reduce:animate-none",
              )}
            />
          )}
          <span
            className={cn(
              "relative inline-flex size-1.5 rounded-full",
              state.fresh ? "bg-price" : "bg-soldout",
            )}
          />
        </span>
      )}
      {children}
      {iso && (
        <>
          <span aria-hidden>·</span>
          <time dateTime={iso} suppressHydrationWarning>
            {state.text}
          </time>
        </>
      )}
    </>
  );
}
