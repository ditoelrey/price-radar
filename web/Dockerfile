# The storefront, as something that can be deployed.
#
# Until this file existed the site ran only as `next dev --turbopack` on a
# laptop, which had two consequences beyond "there is nothing to deploy":
# the nightly sweep's cache purge posted to a dev server that might not be
# running, and nobody had ever seen the production build of the routes that
# Next treats differently when built -- `sitemap.xml` among them, which has
# already produced two framework bugs here.
#
# Three stages so the runtime image carries neither the npm cache nor the
# source: deps installs, builder compiles, runner holds the traced output.

# ---------------------------------------------------------------- deps
FROM node:22-alpine AS deps
WORKDIR /app
# Only the manifests, so this layer is reused on every build that does not
# change a dependency -- which is most of them.
COPY package.json package-lock.json* ./
RUN npm ci

# -------------------------------------------------------------- builder
FROM node:22-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Next bakes `NEXT_PUBLIC_*` into the client bundle at build time, so the
# site's own URL has to be known here rather than at startup.
ARG NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL}
# And so is `rewrites()`. `next build` evaluates it and writes the result
# into the standalone server's route manifest, so the API's address has to
# be known here as well -- a runtime `API_BASE_URL` reaches the
# server-side data fetches in `lib/api.ts` and never the rewrite.
#
# Which is why the first run of the site in Docker served every product
# photo and every buy button as a 500: the manifest had been built with
# the config's host default, and inside this network `localhost:8080` is
# the storefront's own container. The default here is the compose service.
ARG API_BASE_URL=http://api:8080
ENV API_BASE_URL=${API_BASE_URL}
# Baked for the same reason as the site URL above. Empty is a valid
# value and means the layout renders no tag at all, which is what a
# build for anywhere that is not production wants.
ARG NEXT_PUBLIC_GA_ID
ENV NEXT_PUBLIC_GA_ID=${NEXT_PUBLIC_GA_ID}
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# --------------------------------------------------------------- runner
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Not root. The storefront renders merchant-controlled strings; if one of
# them ever reaches a sink it should not do so as uid 0.
RUN addgroup -g 1001 -S nodejs && adduser -u 1001 -S nextjs -G nodejs

# `standalone` already contains the traced `node_modules` and `server.js`.
# `static` and `public` are not traced and have to come separately -- miss
# either and the site serves HTML with no CSS and no images.
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

USER nextjs
EXPOSE 3000

# No curl or wget in the slim image; node is already here.
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/robots.txt').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
