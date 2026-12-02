import type { NextConfig } from "next";

/**
 * Where the Spring API lives, for the proxied routes below.
 *
 * Read here, at module scope, which means `next build` reads it: the
 * `rewrites()` result is written into the standalone server's route
 * manifest and is not re-evaluated when the server starts. So this value
 * comes from the build, not from the container's environment -- see the
 * `API_BASE_URL` build arg in `web/Dockerfile`. The default is for
 * `next dev` on a laptop, where the API really is on localhost.
 */
const API_BASE = (process.env.API_BASE_URL ?? "http://localhost:8080").replace(
  /\/$/,
  "",
);

const nextConfig: NextConfig = {
  /**
   * Ship a self-contained server bundle.
   *
   * `next start` needs the whole `node_modules` tree beside it; standalone
   * traces only what the server actually imports and writes a runnable
   * `server.js`, which is the difference between a ~1 GB production image
   * and a small one. The Dockerfile copies `.next/standalone`,
   * `.next/static` and `public`, and runs `node server.js`.
   */
  output: "standalone",

  /**
   * Proxy the outbound redirect to the Spring API.
   *
   * The API renders every buy button as a relative `/out/{variantId}`, which
   * is deliberate: the click must stay same-origin. Without this rewrite the
   * browser asks Next for `/out/368`, Next has no such route, and the button
   * 404s — the one path in the product that must never fail.
   *
   * A rewrite rather than an absolute URL to :8080, because same-origin
   * clicks keep the two services behind one domain in production, avoid a
   * cross-origin hop on the revenue path, and let the API's own
   * `Referrer-Policy: no-referrer` govern what the shop sees.
   *
   * Next passes the proxied status and headers straight through, so the
   * API's 302 and its `no-store` reach the browser unchanged.
   */
  async rewrites() {
    return [
      { source: "/out/:variantId", destination: `${API_BASE}/out/:variantId` },
      // Self-hosted product photos, served by the API from the shared media
      // volume. Same-origin keeps the storefront on one host and lets the
      // immutable cache headers do their job.
      { source: "/media/:path*", destination: `${API_BASE}/media/:path*` },
    ];
  },

  // Product photos are served through a plain <img>, not next/image.
  //
  // 30 394 of the 32 751 products with a photo are self-hosted and come
  // back from the API as a relative `/media/...`, which the rewrite above
  // carries; the remaining 2 357 have no local copy yet and are hotlinked
  // from the shop's own CDN. next/image would need a `remotePatterns`
  // allowlist for that second group — one edited every time a merchant is
  // added, and one that fails closed, blanking that shop's photos with no
  // error anywhere.
  images: { unoptimized: true },

  experimental: {
    /**
     * The client-side Router Cache, held at zero on purpose.
     *
     * A prefetched route payload is reused for this many seconds after a
     * client navigation, with no request to the server. For a page of
     * prices that is the same failure as a stale Data Cache entry, moved
     * into the browser: a shopper who opened Обувки, went back and opened
     * it again would be shown the payload from the first visit, and no
     * amount of invalidating on the server would reach it.
     *
     * `dynamic: 0` is already the default. It is written out because it is
     * the setting this site depends on, and a default that moves in a
     * minor release would take the freshness guarantee with it silently.
     *
     * `static` is left alone: Next refuses anything below 30 seconds for
     * it, and every route here is dynamic anyway, so pinning it would be
     * a number that looks meaningful and governs nothing.
     *
     * This is the Router Cache only. Prefetching still happens and is still
     * worth having: it warms the server's own caches and fetches the
     * loading state, and what it is not allowed to do is answer a later
     * navigation from a copy of the page this shopper has already seen.
     */
    staleTimes: { dynamic: 0 },
  },
};

export default nextConfig;
