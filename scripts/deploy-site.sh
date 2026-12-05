#!/bin/sh
# Builds the project page and demo, then publishes build-site/ to Cloudflare (Workers static assets).
# Needs `bunx wrangler login` once, or CLOUDFLARE_API_TOKEN. Run by hand; there is no CI for it.
set -e
cd "$(dirname "$0")/.."
sh scripts/build-site.sh
bunx wrangler deploy "$@"
