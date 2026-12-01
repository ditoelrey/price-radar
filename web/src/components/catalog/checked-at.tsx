"use client";

import { useEffect, useState } from "react";

import { formatCheckedAt } from "@/lib/format";

/**
 * „Проверена пред 4 мин." — computed in the browser, not in the HTML.
 *
 * A relative time rendered on the server is only true at the moment it is
 * rendered. Every copy of this page that is cached, prerendered, held in
 * the Router Cache or simply left open in a tab goes on claiming the
 * interval it was born with, and this one sits directly beside a price: a
 * row reading „Проверена пред 2 мин." on figures from last night is a
 * stronger lie than no timestamp at all.
 *
 * So the server sends the instant and the browser does the arithmetic. The
 * first paint still carries the server's text, because an empty slot that
 * fills in after hydration is worse for a reader than a slightly stale one
 * and because a crawler with no JavaScript should see something -- hence
 * `suppressHydrationWarning`, which is load-bearing here rather than a
 * silenced warning: the two sides are *meant* to differ, by exactly the
 * time between render and hydration.
 *
 * The `<time>` element carries the machine-readable instant either way,
 * which is what a search engine reads.
 */
export function CheckedAt({
  iso,
  className,
}: {
  iso: string | null;
  className?: string;
}) {
  const [text, setText] = useState(() => formatCheckedAt(iso));

  useEffect(() => {
    if (!iso) return;
    const tick = () => setText(formatCheckedAt(iso));
    // Scheduled rather than called here. The first one corrects whatever
    // the server rendered -- which was true when it was rendered and may
    // be hours old by the time this page is read -- and doing it in a
    // timer keeps it out of the render that is currently committing.
    const correction = setTimeout(tick, 0);
    // A minute is the finest thing this phrasing says, so there is nothing
    // to gain from ticking faster -- and this renders once per offer row.
    const timer = setInterval(tick, 60_000);
    return () => {
      clearTimeout(correction);
      clearInterval(timer);
    };
  }, [iso]);

  if (!iso) return <span className={className}>{text}</span>;
  return (
    <time dateTime={iso} className={className} suppressHydrationWarning>
      {text}
    </time>
  );
}
