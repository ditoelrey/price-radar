import type { Metadata } from "next";
import { GoogleAnalytics } from "@next/third-parties/google";
import { Inter } from "next/font/google";

import { BRAND_DOMAIN, SITE_TAGLINE } from "@/components/logo";
import { LOCALE, SITE_DESCRIPTION, SITE_URL } from "@/lib/site";

import "./globals.css";

const inter = Inter({
  subsets: ["latin", "cyrillic"],
  display: "swap",
  variable: "--font-sans",
});

export const metadata: Metadata = {
  /**
   * Every relative URL in a child route's metadata is resolved against
   * this. Without it Next drops `alternates.canonical: "/products"` with a
   * build warning and the page ships with no canonical at all, which is
   * the opposite of the intent.
   */
  metadataBase: new URL(SITE_URL),
  // Read from the one constant the logo reads, so the tab and the
  // wordmark cannot disagree while the name is still being chosen.
  title: {
    default: `${BRAND_DOMAIN} — ${SITE_TAGLINE}`,
    template: `%s · ${BRAND_DOMAIN}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: BRAND_DOMAIN,
  // Rasters as well as the SVG, because Google Search will not use the
  // SVG. It looks for a square raster of at least 48px -- a multiple of
  // 48 for preference -- and shows the default globe when it finds none,
  // which is what the result for this site looked like.
  //
  // The SVG stays first and is still what a browser tab uses: it is one
  // drawing at every size, and the PNGs are generated from that same file
  // by tools/make-icons.mjs rather than drawn again.
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-96.png", sizes: "96x96", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    // Opaque white behind this one. iOS composites a touch icon onto the
    // home screen without a backdrop of its own, so transparency there
    // comes out as whatever wallpaper is underneath.
    apple: [
      {
        url: "/icons/apple-icon-180.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  // The site is Macedonian and so is everything in it except brand names.
  // Saying so once here is what lets a child route override only the part
  // that differs.
  openGraph: {
    type: "website",
    siteName: BRAND_DOMAIN,
    locale: LOCALE,
    title: `${BRAND_DOMAIN} — ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    /**
     * The fallback card image for every page that names no better one.
     *
     * `twitter.card` has been `summary_large_image` since this file was
     * written, which promises an image; without one, the homepage, the
     * contact page and both legal pages shared to a chat app rendered as
     * a bare grey rectangle. A child route that sets its own `images`
     * replaces this rather than adding to it.
     */
    images: [{ url: "/images/pages/banner.jpg", width: 1600, height: 1066 }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${BRAND_DOMAIN} — ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
    images: ["/images/pages/banner.jpg"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      // A price and an availability are the two things that change between
      // a crawl and a click, so the snippet should be allowed to carry
      // them in full rather than be truncated to a line.
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  },
};

/**
 * The GA4 property, or nothing.
 *
 * Read at module scope rather than inside the component because
 * `NEXT_PUBLIC_*` is substituted by the bundler at build time, not
 * looked up at runtime: this is a constant by the time it ships, and
 * writing it as one keeps that obvious.
 *
 * Unset means no tag at all. That is what keeps `next dev` clean --
 * nothing in the local environment defines it, so a developer
 * reloading a page two hundred times does not spend the property's
 * quota or put localhost traffic in the reports.
 */
const GA_ID = process.env.NEXT_PUBLIC_GA_ID;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="mk" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans`}>{children}</body>
      {/* After the body, and after hydration.

          `GoogleAnalytics` loads gtag.js with Next's
          `afterInteractive` strategy, so it is fetched once the page
          is usable rather than before first paint. The warm render is
          about 0.10s and the LCP element is the headline; an analytics
          tag must not be in front of either.

          Not Tag Manager. Its reason to exist is letting people
          without repository access add tags without a deploy, and
          there is nobody here in that position -- so it would be a
          container fetch and about 90 KB bought for nothing, and it
          is the heavier of the two on INP. */}
      {GA_ID ? <GoogleAnalytics gaId={GA_ID} /> : null}
    </html>
  );
}
