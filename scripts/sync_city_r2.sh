#!/usr/bin/env bash
# Sync the locally compiled Helsinki city bundle (compacted for web) to Cloudflare R2
# so GitHub Actions can package and deploy RATIKKA to Cloudflare Pages on every push to main.
#
# Required environment variables:
#   R2_BUCKET             e.g. ratikka-city
#   R2_ENDPOINT           e.g. https://<account-id>.r2.cloudflarestorage.com
#   AWS_ACCESS_KEY_ID     Cloudflare R2 API token Access Key ID
#   AWS_SECRET_ACCESS_KEY Cloudflare R2 API token Secret Access Key
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

: "${R2_BUCKET:?Set R2_BUCKET (e.g. ratikka-city)}"
: "${R2_ENDPOINT:?Set R2_ENDPOINT (e.g. https://<account-id>.r2.cloudflarestorage.com)}"
: "${AWS_ACCESS_KEY_ID:?Set AWS_ACCESS_KEY_ID (Cloudflare R2 Access Key ID)}"
: "${AWS_SECRET_ACCESS_KEY:?Set AWS_SECRET_ACCESS_KEY (Cloudflare R2 Secret Access Key)}"

PYTHON="${ROOT}/.venv/bin/python"
if [ ! -x "$PYTHON" ]; then
  PYTHON="python3"
fi

echo "1/3 Packaging compacted city bundle locally..."
"$PYTHON" scripts/package_site.py --target cloudflare --out .local/cloudflare

echo "2/3 Verifying packed elevations against web/city/tiles..."
node qa/packed_elevations.mjs web/city/tiles .local/cloudflare/dist/city/tiles

echo "3/3 Syncing compacted city/ to s3://${R2_BUCKET}/city ..."
AWS_DEFAULT_REGION=auto aws s3 sync .local/cloudflare/dist/city "s3://${R2_BUCKET}/city" \
  --endpoint-url "$R2_ENDPOINT" \
  --delete

echo "Done! Future pushes to main will automatically deploy with this city bundle."
