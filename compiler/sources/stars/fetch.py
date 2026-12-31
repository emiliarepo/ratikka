"""Writes the stars that can be seen from Helsinki, brightest first, into `src/render/night/list.ts`.

usage: python3 compiler/sources/stars/fetch.py

The Bright Star Catalogue, 5th revised edition (Hoffleit and Warren, 1991). Each star becomes six bytes: right ascension and
declination of 2000 as shares of the whole circle and of the way from pole to pole, magnitude and colour (B-V).
"""
import base64
import gzip
import hashlib
import struct
import urllib.request
from pathlib import Path

URL = 'http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz'
SHA = '0471ced07fc241e625613baa689b2fa5f4b59fd733f731003e57d2d436036cdb'
ROOT = Path(__file__).resolve().parents[3]
CACHE = ROOT / '.local/stars/bsc5.gz'
FAINTEST, SOUTH = 5.0, -29.5


def rows(text):
    for line in text.splitlines():
        if not line[75:83].strip():
            continue  # A nova or a cluster that was struck off keeps its number and has no place.
        ra = (int(line[75:77]) + int(line[77:79]) / 60 + float(line[79:83]) / 3600) / 24
        dec = (int(line[84:86]) + int(line[86:88]) / 60 + int(line[88:90]) / 3600) * (-1 if line[83] == '-' else 1)
        yield float(line[102:107]), ra, dec, float(line[109:114].strip() or 0)


def main():
    if not CACHE.exists():
        CACHE.parent.mkdir(parents=True, exist_ok=True)
        request = urllib.request.Request(URL, headers={'User-Agent': 'catalogue-fetch/1.0'})
        CACHE.write_bytes(urllib.request.urlopen(request, timeout=60).read())
    raw = CACHE.read_bytes()
    if hashlib.sha256(raw).hexdigest() != SHA:
        raise SystemExit(f'{CACHE} is not the catalogue that was read before')
    stars = sorted(star for star in rows(gzip.decompress(raw).decode('latin-1')) if star[0] <= FAINTEST and star[2] > SOUTH)
    packed = b''.join(struct.pack('>HHBB', round(ra * 65536) % 65536, round((dec + 90) / 180 * 65535),
                                  round((magnitude + 2) * 32), round(min(2, max(-.4, colour)) * 100 + 40))
                      for magnitude, ra, dec, colour in stars)
    out = ROOT / 'src/render/night/list.ts'
    out.parent.mkdir(exist_ok=True)
    out.write_text(f"/** The {len(stars)} brightest stars over Helsinki, written by `compiler/sources/stars/fetch.py`. */\n"
                   f"export const STARS='{base64.b64encode(packed).decode()}'\n")
    print(len(stars), 'stars', out.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
