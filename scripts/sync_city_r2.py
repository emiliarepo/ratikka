#!/usr/bin/env python3
"""Prepare an immutable city snapshot locally; only --upload SHA256 writes R2.

Zero external dependencies (pure Python AWS SigV4 + parallel upload).
Required environment variables:
  R2_BUCKET             e.g. ratikka-city
  R2_ENDPOINT           e.g. https://<account-id>.r2.cloudflarestorage.com
  AWS_ACCESS_KEY_ID     Cloudflare R2 API token Access Key ID
  AWS_SECRET_ACCESS_KEY Cloudflare R2 API token Secret Access Key
"""
import argparse
import concurrent.futures
import datetime
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request

if __package__:
    from .city_release import sha, inventory, verify_release, require
else:
    from city_release import sha, inventory, verify_release, require

ROOT = Path(__file__).resolve().parents[1]


def require_env(name: str) -> str:
    val = os.environ.get(name, "").strip()
    if not val:
        raise SystemExit(f"Missing required environment variable: {name}")
    return val


def sign(key: bytes, msg: str) -> bytes:
    return hmac.new(key, msg.encode("utf-8"), hashlib.sha256).digest()


def r2_request(method, key, data, config):
    bucket, host, access_key, secret_key = config
    now = datetime.datetime.now(datetime.timezone.utc)
    amz_date = now.strftime("%Y%m%dT%H%M%SZ")
    date_stamp = now.strftime("%Y%m%d")
    payload_hash = sha(data or b"")
    canonical_uri = "/" + bucket + "/" + urllib.parse.quote(key, safe="/")
    headers = {"host": host, "x-amz-content-sha256": payload_hash, "x-amz-date": amz_date}
    if method == 'PUT':
        headers['if-none-match'] = '*'  # create only, even after a concurrent retry
    canonical_headers = ''.join(f"{h}:{headers[h]}\n" for h in sorted(headers))
    signed_headers = ';'.join(sorted(headers))
    canonical_request = f"{method}\n{canonical_uri}\n\n{canonical_headers}\n{signed_headers}\n{payload_hash}"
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
    headers['Authorization'] = auth
    return urllib.request.Request(f"https://{host}{canonical_uri}", data=data, method=method, headers=headers)


def store(key, data, config):
    """Retrying identical bytes is safe. Never repair or replace an existing key."""
    try:
        with urllib.request.urlopen(r2_request('PUT', key, data, config), timeout=60) as response:
            require(response.status in (200, 201), f'Could not stage {key}')
    except urllib.error.HTTPError as error:
        if error.code != 412:
            raise
    with urllib.request.urlopen(r2_request('GET', key, None, config), timeout=60) as response:
        require(response.status == 200 and response.read() == data, 'R2 read-back mismatch: ' + key)


def upload_city(city, release, revision, config):
    require(sha(release) == revision, 'Prepared city differs from requested SHA-256')
    files = json.loads(release)
    prefix = f'city/r/{revision}/'

    def put(name):
        data = (city / name).read_bytes()
        require(sha(data) == files[name], 'Staged asset changed: ' + name)
        store(prefix + name, data, config)
        return len(data)

    total = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        for i, size in enumerate(pool.map(put, files), 1):
            total += size
            if i % 500 == 0 or i == len(files):
                print(f'  {i}/{len(files)} verified ({total / 1048576:.1f} MiB)', flush=True)
    # This marker is the promotion gate. An interrupted upload cannot enable it.
    store(prefix + 'release.json', release, config)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--upload', metavar='SHA256', help='Stage exactly this prepared snapshot in R2')
    args = parser.parse_args()
    stage = ROOT / '.local/cloudflare-r2-sync'
    city = stage / 'dist/city'
    if args.upload is None:
        subprocess.run([sys.executable, 'scripts/package_site.py', '--out', str(stage)], cwd=ROOT, check=True)
        # A revision sits two directories deeper than the offline ./city/ pack.
        meta = city / 'city.json'
        meta.write_bytes(meta.read_bytes().replace(b'../data.html', b'../../../data.html'))
    subprocess.run(['node', 'qa/packed_elevations.mjs', 'web/city/tiles', str(city / 'tiles')],
                   cwd=ROOT, check=True)
    release = inventory(city)
    revision = sha(release)
    verify_release(lambda name: release if name == 'release.json' else (city / name).read_bytes(), revision)
    if args.upload is None:
        (stage / 'release.json').write_bytes(release)
        print(f'Local only. To stage the reviewed release: python3 scripts/sync_city_r2.py --upload {revision}')
        return
    require(args.upload == revision and release == (stage / 'release.json').read_bytes(),
            'Stale or mismatched release; prepare and review again')
    endpoint = require_env('R2_ENDPOINT').rstrip('/')
    require(re.fullmatch(r'https://[a-f0-9]{32}\.r2\.cloudflarestorage\.com', endpoint), 'Invalid R2 endpoint')
    config = (require_env('R2_BUCKET'), urllib.parse.urlparse(endpoint).netloc,
              require_env('AWS_ACCESS_KEY_ID'), require_env('AWS_SECRET_ACCESS_KEY'))
    upload_city(city, release, revision, config)
    print(f'Staged only. Promote in the app release commit by setting deploy/city.sha256 to {revision}.')


if __name__ == '__main__':
    main()
