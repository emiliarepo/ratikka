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
import http.client
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

if __package__:
    from .package_site import metro_source_digest
    from .city_release import sha, inventory, verify_release, require
    from .city_release_v2 import verify_v2
    from . import city_release_v3 as v3
else:
    from package_site import metro_source_digest
    from city_release import sha, inventory, verify_release, require
    from city_release_v2 import verify_v2
    import city_release_v3 as v3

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


def store(key, data, config, attempts=5):
    """Retrying identical bytes is safe. Never repair or replace an existing key."""
    for attempt in range(1, attempts + 1):
        try:
            return store_once(key, data, config)
        except (OSError, http.client.HTTPException) as error:
            refused = isinstance(error, urllib.error.HTTPError) and error.code < 500 and error.code != 429
            if refused or attempt == attempts:
                raise
            time.sleep(2 ** attempt)


def store_once(key, data, config):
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
    if files.get('format') == 3:
        require(v3.reviewed(revision), 'Unreviewed regional release')
        files = files['files']
    prefix = f'city/r/{revision}/'

    def put(name):
        data = (city / name).read_bytes()
        require(sha(data) == files[name], 'Staged asset changed: ' + name)
        store(prefix + name, data, config)
        return len(data)

    total = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=32) as pool:
        for i, size in enumerate(pool.map(put, files), 1):
            total += size
            if i % 500 == 0 or i == len(files):
                print(f'  {i}/{len(files)} verified ({total / 1048576:.1f} MiB)', flush=True)
    # This marker is the promotion gate. An interrupted upload cannot enable it.
    store(prefix + 'release.json', release, config)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--upload', metavar='SHA256', help='Stage exactly this prepared snapshot in R2')
    prepared = parser.add_mutually_exclusive_group()
    prepared.add_argument("--prepared-v3", type=Path, help="Verify a local regional stage offline")
    prepared.add_argument("--prepared-v2", type=Path, help="Pre-qualified local V2 folder containing city/ and release.json")
    parser.add_argument("--approval-receipt", help="Exact independently verified external approval receipt SHA for the V2 companion")
    args = parser.parse_args()
    if args.prepared_v3 is not None:
        require(args.approval_receipt is None, "V2 receipt cannot qualify a regional stage")
        stage = args.prepared_v3
        city = stage / 'city'
        marker = stage / 'release.json'
        require(stage.is_dir() and city.is_dir() and marker.is_file() and
                not any(p.is_symlink() for p in (stage, city, marker)), "Unsafe prepared V3 paths")
        release = marker.read_bytes()
        revision = sha(release)
        require(release == v3.marker(json.loads(inventory(city))), "Prepared V3 file inventory is not exact")
        v3.verify_v3(lambda n: release if n == 'release.json' else (city / n).read_bytes(),
                     revision, deep=True, expected_app=v3.PRODUCER)
        if args.upload is not None:
            require(args.upload == revision, 'Requested upload is not exact V3 revision')
            return approved_upload(city, release, revision)
        print(f"Local V3 only: {revision} (no R2 action)")
        return
    if args.prepared_v2 is not None:
        # Never route a V2 build through the historic raw staging directory.
        # Entries must be regular local files, verified before any key read.
        stage = args.prepared_v2.resolve(strict=True)
        require(not args.prepared_v2.is_symlink() and stage.is_dir(), "Prepared V2 root cannot be a symlink")
        city = stage / "city"
        marker = stage / "release.json"
        require(not city.is_symlink() and not marker.is_symlink() and marker.is_file(), "Unsafe prepared V2 paths")
        release = marker.read_bytes()
        revision = sha(release)
        require(inventory(city)==release, "Prepared V2 file inventory is not exact")
        require(re.fullmatch(r"[a-f0-9]{64}", args.approval_receipt or ""), "No exact independently verified approval receipt SHA")
        verify_v2(lambda n: release if n=="release.json" else (city/n).read_bytes(), revision, deep=True,
                  expected_approval=args.approval_receipt, expected_app=metro_source_digest("HEAD"))
        if args.upload is None:
            print(f"Local V2 only: {revision} (no R2 action)")
            return
        require(args.upload == revision, "Requested upload is not exact V2 revision")
        return approved_upload(city, release, revision)
    require(args.approval_receipt is None, "--approval-receipt requires --prepared-v2")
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
    verify_release(lambda name: release if name == 'release.json' else (city / name).read_bytes(),
                   expected_app=metro_source_digest("HEAD"), revision=revision)
    if args.upload is None:
        (stage / 'release.json').write_bytes(release)
        print(f'Local only. To stage the reviewed release: python3 scripts/sync_city_r2.py --upload {revision}')
        return
    require(args.upload == revision and release == (stage / 'release.json').read_bytes(),
            'Stale or mismatched release; prepare and review again')
    return approved_upload(city, release, revision)


def storage():
    """The bucket and its keys, from the environment."""
    endpoint = require_env('R2_ENDPOINT').rstrip('/')
    require(re.fullmatch(r'https://[a-f0-9]{32}\.r2\.cloudflarestorage\.com', endpoint), 'Invalid R2 endpoint')
    return (require_env('R2_BUCKET'), urllib.parse.urlparse(endpoint).netloc,
            require_env('AWS_ACCESS_KEY_ID'), require_env('AWS_SECRET_ACCESS_KEY'))


def approved_upload(city, release, revision):
    upload_city(city, release, revision, storage())
    print(f'Staged only. Promote in the app release commit by updating both release pins for {revision}.')


if __name__ == '__main__':
    main()
