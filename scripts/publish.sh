#!/bin/sh
# Usage: scripts/publish.sh <tag>   (tag made by scripts/release.sh, checked out)
# Builds, signs and publishes from this machine: GitHub release assets plus the apk feed on the
# gh-pages branch (served by Pages). No Actions run. Signing key: $NYX_SIGNING_KEY or ~/.config/nyx/apk-signing.rsa.
# Needs Apple `container` (or set NYX_CONTAINER=docker|podman) to run apk-tools v3 in Alpine edge.
set -eu
cd "$(dirname "$0")/.."
tag=${1:?usage: scripts/publish.sh vX.Y.0} v=${1#v}
key=${NYX_SIGNING_KEY:-$HOME/.config/nyx/apk-signing.rsa}
ctr=${NYX_CONTAINER:-container}
[ -f "$key" ] || { echo "signing key not found: $key" >&2; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "working tree not clean" >&2; exit 1; }
[ "$(git rev-parse "$tag^{commit}")" = "$(git rev-parse HEAD)" ] || { echo "$tag is not HEAD" >&2; exit 1; }

bun install --frozen-lockfile
bun run build # after the bump: the sidebar footer bakes in package.json's version

work=$(mktemp -d)
trap 'rm -rf "$work"; [ "$ctr" != container ] || { container builder stop; container system stop; } >/dev/null 2>&1 || true' EXIT
[ "$ctr" != container ] || container system start
mkdir "$work/nyx-$v" "$work/apk"
cp -r build router LICENSE "$work/nyx-$v/"
tar czf "$work/nyx-$v.tar.gz" -C "$work" "nyx-$v"
"$ctr" run --rm -v "$PWD:/w:ro" -v "$work/apk:/out" -v "$key:/k/signing.key:ro" -w /w alpine:edge sh -ec \
	"apk add --no-cache apk-tools >/dev/null && sh scripts/mkapk.sh $v /out && sh scripts/sign-feed.sh /out /k/signing.key router/nyx-apk.rsa.pub"

git push origin main "$tag"
notes=$(sh scripts/release-notes.sh "$tag" "**Install or upgrade on the router:** \`apk update && apk add nyx-ui nyx-ui-write\` ([details](https://github.com/ossaidqadri/nyx-openwrt#install-on-a-router)). Running a mesh satellite? See [meshkeeper](https://github.com/ossaidqadri/meshkeeper).")
gh release view "$tag" >/dev/null 2>&1 \
	&& gh release upload "$tag" "$work/nyx-$v.tar.gz" "$work"/apk/*.apk --clobber \
	|| gh release create "$tag" "$work/nyx-$v.tar.gz" "$work"/apk/*.apk --verify-tag --notes "$notes"

# The feed only ever holds the current apks, so gh-pages is one orphan commit, force-pushed.
touch "$work/apk/.nojekyll"
git -C "$work/apk" init -q -b gh-pages
git -C "$work/apk" add -A
git -C "$work/apk" -c user.name="$(git config user.name)" -c user.email="$(git config user.email)" commit -qm "feed $tag"
git -C "$work/apk" push -qf "$(git remote get-url origin)" gh-pages
echo "tarball sha256 $(shasum -a 256 "$work/nyx-$v.tar.gz" | cut -d" " -f1)"
echo "published $tag"
