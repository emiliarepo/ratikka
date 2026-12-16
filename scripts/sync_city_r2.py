#!/usr/bin/env python3
"""Package, verify, and upload the compacted Helsinki city bundle to Cloudflare R2.

Zero external dependencies (pure Python AWS SigV4 + parallel upload).
Required environment variables:
  R2_BUCKET             e.g. ratikka-city
  R2_ENDPOINT           e.g. https://<account-id>.r2.cloudflarestorage.com
  AWS_ACCESS_KEY_ID     Cloudflare R2 API token Access Key ID
  AWS_SECRET_ACCESS_KEY Cloudflare R2 API token Secret Access Key
"""
import concurrent.futures
import datetime
import hashlib
import hmac
import os
from pathlib import Path
import shutil
import subprocess
import sys
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[1]


def require_env(name: str) -> str:
    val = os.environ.get(name, "").strip()
    if not val:
        raise SystemExit(f"Missing required environment variable: {name}")
    return val


def sign(key: bytes, msg: str) -> bytes:
    return hmac.new(key, msg.encode("utf-8"), hashlib.sha256).digest()


def upload_city(city_dir: Path, bucket: str, endpoint: str, access_key: str, secret_key: str) -> None:
    parsed = urllib.parse.urlparse(endpoint)
    host = parsed.netloc
    scheme = parsed.scheme or "https"
    files = sorted(p.relative_to(city_dir) for p in city_dir.rglob("*") if p.is_file())
    if not files:
        raise SystemExit(f"No city files found in {city_dir}")

    def put_object(rel_path: Path) -> int:
        data = (city_dir / rel_path).read_bytes()
        key = "city/" + rel_path.as_posix()
        now = datetime.datetime.now(datetime.timezone.utc)
        amz_date = now.strftime("%Y%m%dT%H%M%SZ")
        date_stamp = now.strftime("%Y%m%d")
        payload_hash = hashlib.sha256(data).hexdigest()
        canonical_uri = "/" + bucket + "/" + urllib.parse.quote(key, safe="/")
        canonical_headers = f"host:{host}\nx-amz-content-sha256:{payload_hash}\nx-amz-date:{amz_date}\n"
        signed_headers = "host;x-amz-content-sha256;x-amz-date"
        canonical_request = f"PUT\n{canonical_uri}\n\n{canonical_headers}\n{signed_headers}\n{payload_hash}"
        credential_scope = f"{date_stamp}/auto/s3/aws4_request"
        string_to_sign = (
            f"AWS4-HMAC-SHA256\n{amz_date}\n{credential_scope}\n"
            + hashlib.sha256(canonical_request.encode()).hexdigest()
        )
        k_date = sign(("AWS4" + secret_key).encode(), date_stamp)
        k_region = sign(k_date, "auto")
        k_service = sign(k_region, "s3")
        k_signing = sign(k_service, "aws4_request")
        signature = hmac.new(k_signing, string_to_sign.encode(), hashlib.sha256).hexdigest()
        auth = (
            f"AWS4-HMAC-SHA256 Credential={access_key}/{credential_scope}, "
            f"SignedHeaders={signed_headers}, Signature={signature}"
        )
        req = urllib.request.Request(
            f"{scheme}://{host}{canonical_uri}",
            data=data,
            method="PUT",
            headers={
                "Host": host,
                "x-amz-date": amz_date,
                "x-amz-content-sha256": payload_hash,
                "Authorization": auth,
            },
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            if resp.status not in (200, 201):
                raise RuntimeError(f"PUT {key} -> HTTP {resp.status}")
        return len(data)

    print(f"Uploading {len(files)} city files to R2 bucket {bucket}...", flush=True)
    total = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=24) as pool:
        for i, sz in enumerate(pool.map(put_object, files), 1):
            total += sz
            if i % 500 == 0 or i == len(files):
                print(f"  {i}/{len(files)} files ({total / 1048576:.1f} MiB)", flush=True)


def main() -> None:
    bucket = require_env("R2_BUCKET")
    endpoint = require_env("R2_ENDPOINT")
    access_key = require_env("AWS_ACCESS_KEY_ID")
    secret_key = require_env("AWS_SECRET_ACCESS_KEY")

    stage = ROOT / ".local/cloudflare-r2-sync"
    try:
        print("1/3 Packaging compacted city bundle locally...", flush=True)
        subprocess.run(
            [sys.executable, str(ROOT / "scripts/package_site.py"), "--target", "cloudflare", "--out", str(stage)],
            cwd=ROOT,
            check=True,
        )
        print("2/3 Verifying packed elevations against web/city/tiles...", flush=True)
        subprocess.run(
            ["node", str(ROOT / "qa/packed_elevations.mjs"), "web/city/tiles", str(stage / "dist/city/tiles")],
            cwd=ROOT,
            check=True,
        )
        print("3/3 Uploading compacted city/ to R2...", flush=True)
        upload_city(stage / "dist/city", bucket, endpoint, access_key, secret_key)
        print("Done! Live /city/* requests on Cloudflare Pages will serve this updated city immediately.")
    finally:
        if stage.exists():
            shutil.rmtree(stage)


if __name__ == "__main__":
    main()
