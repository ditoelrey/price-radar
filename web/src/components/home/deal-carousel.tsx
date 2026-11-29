"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * One row of deals that scrolls sideways.
 *
 * A grid of eight cards is two rows on a desktop and four on a phone, and
 * all of it is vertical height spent before the page has said anything
 * else. One row says the same thing in a quarter of the space and makes
 * "there are more of these" something a shopper discovers by moving rather
 * than by scrolling past.
 *
 * The scrolling is the browser's -- `overflow-x-auto` with scroll snapping
 * -- so a touch swipe has native momentum and a trackpad works without
 * asking. The arrows only exist for the mouse, which has no gesture for
 * this, and they are hidden below `md` for the same reason.
 *
 * The cards come in as children, already rendered on the server. Nothing
 * about a product is computed here; this component owns the scroll
 * position and nothing else.
 */
export function DealCarousel({ children }: { children: ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(true);

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    // A pixel of slack: scrollLeft is fractional on a zoomed page and on
    // high-DPI trackpads, so an exact comparison leaves an arrow lit at the
    // end of the row with nothing left to scroll to.
    setAtStart(el.scrollLeft <= 1);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
  }, []);

  useEffect(() => {
    measure();
    const el = track.current;
    if (!el) return;
    // The row is hidden when its tab is not the open one, and a hidden
    // element measures zero. `ResizeObserver` fires when it is shown again,
    // which is when the arrows can first know whether they are needed.
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [measure]);

  const page = (direction: 1 | -1) => {
    const el = track.current;
    if (!el) return;
    // Most of a screenful, not all of it: leaving a card on screen is what
    // tells a shopper the row moved rather than replaced itself.
    el.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: "smooth" });
  };

  return (
    <div className="relative">
      <div
        ref={track}
        onScroll={measure}
        className={cn(
          "-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0",
          "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        )}
      >
        {children}
      </div>

      <Arrow side="left" hidden={atStart} onClick={() => page(-1)} />
      <Arrow side="right" hidden={atEnd} onClick={() => page(1)} />
    </div>
  );
}

function Arrow({
  side,
  hidden,
  onClick,
}: {
  side: "left" | "right";
  hidden: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={side === "left" ? "Претходни" : "Следни"}
      // Not `display: none` when it has nowhere to go: fading it keeps the
      // row from shifting under the pointer the moment it becomes usable.
      // `aria-hidden` and `tabIndex` go with the opacity so it leaves the
      // keyboard and the screen reader as well as the eye.
      aria-hidden={hidden}
      tabIndex={hidden ? -1 : 0}
      className={cn(
        "absolute top-1/2 z-10 hidden size-9 -translate-y-1/2 place-items-center rounded-full",
        "border bg-background/95 text-foreground shadow-md backdrop-blur transition-opacity",
        "hover:border-primary hover:text-primary focus-visible:outline-none",
        "focus-visible:ring-2 focus-visible:ring-ring md:grid",
        side === "left" ? "-left-4" : "-right-4",
        hidden && "pointer-events-none opacity-0",
      )}
    >
      {side === "left" ? (
        <ChevronLeft className="size-5" />
      ) : (
        <ChevronRight className="size-5" />
      )}
    </button>
  );
}
