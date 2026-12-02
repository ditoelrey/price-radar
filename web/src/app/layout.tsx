import type { Metadata } from "next";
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

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="mk" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans`}>{children}</body>
    </html>
  );
}
