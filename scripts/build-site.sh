#!/bin/sh
# Builds the project page and the demo, and puts the demo under /nyx/ of the page: build-site/.
set -e
cd "$(dirname "$0")/.."
rm -rf build-site build-site-pages build-demo
bunx vite build --mode demo
bunx vite build --config vite.site.config.ts
mv build-site-pages build-site
cp -R build-demo build-site/nyx
cp -R static/hairline build-site/hairline # the hero loads the same router figure as the login page
cp docs/install-with-ai.md build-site/install-with-ai.md # agents read the raw markdown, like Cloudflare's docs
echo "build-site/ ready"
