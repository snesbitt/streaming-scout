#!/usr/bin/env bash
# netlify-ignore.sh — decide whether a push is worth a Netlify deploy.
#
# Netlify ignore-command contract:
#   exit 0   => SKIP the deploy (nothing user-facing changed)
#   exit !=0 => RUN the deploy
#
# Streaming Scout is a no-build static site, so the SERVED files are
# exactly what's in the repo:
#   *.html        pages (index, about, guide, roadmap)
#   style.css
#   src/**        logic.mjs, imported live as an ES module by index.html
#   fonts/**      self-hosted Lora files, referenced by every page's <style>
#   posters/**    locally-hosted poster art (e.g. posters/tucci-in-italy.jpg)
#   apple-touch-icon.png, favicon-32.png, icon-192.png, icon-512.png
#   manifest.json, robots.txt
#   netlify/**, netlify.toml, package.json/package-lock.json
# Doc/dev-only churn skips the deploy: *.md.
#
# Referenced from netlify.toml:  [build] ignore = "bash scripts/netlify-ignore.sh"

set -u

# No previous build to diff against (first build, cache cleared) -> build, to be safe.
if [ -z "${CACHED_COMMIT_REF:-}" ]; then
  echo "netlify-ignore: no cached commit ref; building."
  exit 1
fi

# Same commit as the last build -> a diff is trivially empty and would "skip",
# but that is exactly how a stale site got stuck (2026-10-19 to 2026-10-27:
# four production deploys cancelled while the live site stayed on 160ba48).
# Never trust "nothing changed" when there is nothing to compare; build.
if [ "$CACHED_COMMIT_REF" = "${COMMIT_REF:-}" ]; then
  echo "netlify-ignore: cached ref equals this commit; nothing to compare, building."
  exit 1
fi

# git diff --quiet exits 0 when the listed paths are unchanged (-> skip),
# non-zero when they changed or refs can't be compared (-> build).
if git diff --quiet "$CACHED_COMMIT_REF" "$COMMIT_REF" -- \
  '*.html' \
  style.css \
  src \
  fonts \
  posters \
  apple-touch-icon.png favicon-32.png icon-192.png icon-512.png \
  manifest.json \
  robots.txt \
  netlify \
  netlify.toml \
  package.json package-lock.json
then
  echo "netlify-ignore: no user-facing changes; skipping deploy."
  exit 0
else
  echo "netlify-ignore: user-facing changes detected; building."
  exit 1
fi
