"""Reconcile a packaged Metro with the HSL inventory and expand acceptance cases.

This checks the structure and completeness of test receipts. It neither creates
those receipts nor proves their physical claims. See docs/metro-acceptance-inventory.md.
"""
import argparse
from collections import Counter
import gzip
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.parse import urlparse

DEFAULT = Path(__file__).with_name('fixtures') / 'metro-public-entrances.json'
STATIONS = ('2000103', '2000102', '2000101', '1000119', '1000118', '1000101', '1000102',
            '1000103', '1000104', '1000105', '1000106', '1000107', '1000108', '1000109',
            '1000110', '1000111')
POSITIVE = {'map-listed', 'indoor-listed'}
NEGATIVE = {'closed', 'retail-only'}
ALLOWED_MATCH = {'modeled', 'missing', 'approximate', 'wrong-availability', 'wrong-topology'}
HEX64 = re.compile(r'[0-9a-f]{64}')
NEGATIVE_WITNESSES = {
    'closed': ('metroAccessBlocked',),
    'planned-nonpublic': ('metroAccessBlocked', 'notPresentedAsRealDoor'),
    'retail-only': ('metroAccessBlocked', 'retailAccessPreserved'),
    'no-fake-opening': ('solidSurfaceBlocksPassage',),
    'no-wrong-deck-shortcut': ('wrongDeckShortcutPrevented',),
    'proxy-not-advertised-as-real-door': ('notPresentedAsRealDoor',),
}

def check(ok, message):
    if not ok:
        raise ValueError(message)

def read_registry(path=DEFAULT):
    data = json.loads(path.read_text())
    stations = data['stations']
    check(tuple(s['id'] for s in stations) == STATIONS, 'Registry must cover all 16 stations in corridor order')
    all_keys = []
    for station in stations:
        url = urlparse(station['map']['url'])
        check(url.scheme == 'https' and url.hostname == 'staticfiles.hsl.fi' and url.path.endswith('.pdf')
              and station['map']['publisher'] == 'HSL', f"Invalid map evidence for {station['name']}")
        for source_date, source_title, source_url in station.get('additionalSources', []):
            evidence_url = urlparse(source_url)
            check(evidence_url.scheme == 'https' and evidence_url.hostname and source_title
                  and (source_date is None or re.fullmatch(r'\d{4}(-\d{2}(-\d{2})?)?', source_date)),
                  f"Invalid additional evidence for {station['name']}")
        excluded = station.get('nonPublic', [])
        check(len({row['id'] for row in excluded}) == len(excluded), 'Repeated excluded entrance')
        for row in excluded:
            check(row['status'] == 'planned-nonpublic' and row['name'] and
                  re.fullmatch(r'[a-z0-9-]+', row['id']) and
                  row['source'] in [s[2] for s in station.get('additionalSources', [])],
                  f'Unverified excluded entrance: {row!r}')
        labels = [r['label'] for r in station['portals']]
        check(len(labels) == len(set(labels)), f"Repeated HSL label at {station['name']}; put distinct physical approaches inside that label")
        for r in station['portals']:
            check(r['kind'] in {'named-door', 'shared-indoor-connection'}, f"Invalid door kind {r!r}")
            check(r['availability'] in POSITIVE | NEGATIVE | {'conflicting'}, f"Invalid availability {r!r}")
            check(r['lift'] in {'separate', 'shared', 'unclear', 'none-marked'}, f"Invalid lift evidence {r!r}")
            check(r['match'] in ALLOWED_MATCH and ((not r['pack']) == (r['match'] == 'missing')), f"Invalid packed match {r!r}")
            check(r['stepFreeMarker'] is None or type(r['stepFreeMarker']) is bool, f"Invalid HSL icon {r!r}")
            check(set(r['travel']) <= {'walk', 'lift'} and len(r['travel']) == len(set(r['travel']))
                  and ('lift' not in r['travel'] or r['lift'] in {'shared', 'separate'}), f"Invalid modes {r!r}")
            check(set(r['decks']) <= {'east', 'west'} and len(r['decks']) == len(set(r['decks']))
                  and ((bool(r['decks']) and bool(r['travel'])) == (r['availability'] in POSITIVE)), f"Invalid route direction {r!r}")
            check(r.get('approaches') is None or len(r['approaches']) == len(set(r['approaches'])) > 0, f"Invalid approaches {r!r}")
            paths = r.get('physicalApproaches')
            if paths is not None:
                check(r['availability'] in POSITIVE and 'approaches' not in r and paths,
                      f"Invalid physical approach group {r!r}")
                check(len({a['name'] for a in paths}) == len(paths), f"Repeated physical approach {r!r}")
                check(Counter(a_key for a in paths for a_key in a['pack']) == Counter(r['pack']),
                      f"Physical approaches do not match portal pack {r!r}")
                check(set(a_travel for a in paths for a_travel in a['travel']) == set(r['travel']),
                      f"Physical approaches do not cover the planned modes {r!r}")
                for a in paths:
                    check(a['travel'] and set(a['travel']) <= set(r['travel'])
                          and len(a['travel']) == len(set(a['travel'])), f"Invalid approach mode {a!r}")
                    check(a['match'] in ALLOWED_MATCH and ((not a['pack']) == (a['match'] == 'missing')),
                          f"Invalid approach packed match {a!r}")
            for ref in r.get('locationReferences', []) + [a['reference'] for a in paths or []]:
                ref_url = urlparse(ref)
                check(ref_url.scheme == 'https' and ref_url.hostname == 'www.openstreetmap.org'
                      and re.fullmatch(r'/(node|way)/[0-9]+', ref_url.path),
                      f"Invalid survey link {ref!r}")
            all_keys.extend(r['pack'])
        for p in station.get('packOnly', []):
            check(p['kind'] == 'proxy', f"Unknown pack-only entry {p!r}")
            all_keys.append(p['pack'])
    check(len(all_keys) == len(set(all_keys)), 'A packed threshold is assigned to more than one public label')
    return data

def verify_pack(stations, path):
    with gzip.open(path) as stream:
        pack = json.load(stream)
    check(tuple(s['id'] for s in pack['stations']) == STATIONS, 'Pack station order or count changed')
    count = 0
    for authored, actual in zip(stations, pack['stations']):
        expected = [n for p in authored['portals'] for n in p['pack']] + [p['pack'] for p in authored.get('packOnly', [])]
        actual_ids = [r['id'] for r in actual['entrances']]
        check(sorted(expected) == sorted(actual_ids), f"Unreconciled pack at {authored['name']}: expected {expected}, found {actual_ids}")
        count += len(expected)
    check(tuple(d['id'] for d in pack['directions']) == (0, 1)
          and all(tuple(stop['station'] for stop in d['stops']) == STATIONS[::1-2*d['id']]
                  for d in pack['directions']),
          'A match for the ordered calls in both 16-stop service directions is required')
    return count

def cases(stations):
    for station in stations:
        root = station['id']
        for p in station['portals']:
            prefix = f"{root}/{p['label']}"
            common = {'station': station['name'], 'label': p['label'], 'place': p['name'],
                      'map': station['map'], 'additionalSources': station.get('additionalSources', []),
                      'pack': p['pack'], 'gameMatch': p['match']}
            if p['availability'] == 'conflicting':
                yield {'id': f'{prefix}/evidence', 'test': 'resolve-current-access', **common}
                continue
            if p['availability'] in NEGATIVE:
                yield {'id': f'{prefix}/restricted', 'test': p['availability'], **common}
                continue
            approaches = p.get('physicalApproaches') or [
                dict(name=name, travel=p['travel'], pack=p['pack'], match=p['match'])
                for name in p.get('approaches', ['named approach'])]
            for i, approach in enumerate(approaches, 1):
                located = {**common, 'approach': approach['name'], 'pack': approach['pack'],
                           'gameMatch': approach['match'], 'locationReferences': p.get('locationReferences', [])}
                if approach.get('reference'):
                    located['locationReferences'] = [*located['locationReferences'], approach['reference']]
                for deck in p['decks']:
                    for travel in approach['travel']:
                        for leg in ('in', 'out'):
                            yield {'id': f'{prefix}/{i}/{deck}/{travel}/{leg}', 'test': 'physical-route',
                                   'deck': deck, 'travel': travel, 'leg': leg, **located}
                    if len(p['decks']) == 1:
                        other_deck = 'east' if deck == 'west' else 'west'
                        yield {'id': f'{prefix}/{i}/{other_deck}/deny-unsupported', 'deck': other_deck,
                               'test': 'no-wrong-deck-shortcut', **located}
                yield {'id': f'{prefix}/{i}/solid-panel', 'test': 'no-fake-opening', **located}
        for excluded in station.get('nonPublic', []):
            yield {'id': f"{root}/nonpublic/{excluded['id']}", 'station': station['name'],
                   'place': excluded['name'], 'test': excluded['status'], 'source': excluded['source']}
        for p in station.get('packOnly', []):
            yield {'id': f"{root}/{p['pack']}/proxy", 'station': station['name'], 'place': p['name'],
                   'test': 'proxy-not-advertised-as-real-door', 'pack': [p['pack']]}

class ClientIdentity(HTMLParser):
    keys = {'ratikka-metro-source', 'ratikka-city'}

    def __init__(self):
        super().__init__()
        self.values = {}

    def handle_starttag(self, tag, attrs):
        if tag != 'meta':
            return
        attrs = dict(attrs)
        key = attrs.get('name')
        if key in self.keys:
            check(key not in self.values, f'Duplicate app identity: {key}')
            self.values[key] = attrs.get('content')


def bind_receipts(receipt, app_html, city_release, pack):
    # Reuse the packaging contract for user/UI evidence: city pin is the
    # release.json SHA and app source is the emitted reviewed source digest.
    app = ClientIdentity()
    app.feed(app_html.read_text())
    manifest = city_release.read_bytes()
    city_sha = sha256(manifest).hexdigest()
    check(app.values.get('ratikka-city') == city_sha, 'This app did not use this city release')
    check(json.loads(manifest).get('metro.rc') == sha256(pack.read_bytes()).hexdigest(),
          'Metro pack is not in this city release')
    check(receipt.get('citySha256') == city_sha, 'Receipts refer to another city revision')
    app_sha = app.values.get('ratikka-metro-source')
    check(isinstance(app_sha, str) and HEX64.fullmatch(app_sha)
          and receipt.get('appSourceSha256') == app_sha, 'Receipts refer to another app revision')


def validate_receipts(rows, receipt):
    for key in ('appSourceSha256', 'citySha256'):
        value = receipt.get(key)
        check(isinstance(value, str) and HEX64.fullmatch(value), f'Missing exact build identity: {key}')
    by_id = {}
    for result in receipt['results']:
        i = result['id']
        check(i not in by_id, f'Duplicate receipt case: {i}')
        by_id[i] = result
    expected = {r['id'] for r in rows}
    check(by_id.keys() <= expected, f'Unknown receipt cases: {sorted(by_id.keys() - expected)}')
    accepted = set()
    for row in rows:
        result = by_id.get(row['id'])
        if not result or result.get('passed') is not True:
            continue
        check(row['test'] != 'resolve-current-access', f"Resolve official evidence in the registry first: {row['id']}")
        check(isinstance(result.get('evidence'), str) and result['evidence'].strip(), f"Missing browser evidence: {row['id']}")
        if row['test'] == 'physical-route':
            check(all(result.get(k) is True for k in ('ordinaryInput', 'correctDeck', 'continuousContact',
                'continuousRender', 'posePreserved', 'continueVerified')),
                f"Incomplete physical witness: {row['id']}")
            check(result.get('teleported') is False, f"Shortcut used or not reported: {row['id']}")
            check(row['travel'] != 'lift' or result.get('actualLift') is True, f"Lift was not exercised: {row['id']}")
        else:
            check(result.get('negativeControl') is True and all(
                result.get(k) is True for k in NEGATIVE_WITNESSES[row['test']]),
                f"Missing negative control: {row['id']}")
        accepted.add(row['id'])
    return accepted

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--registry', type=Path, default=DEFAULT)
    parser.add_argument('--pack', type=Path, help='Exact paired gzip Metro asset')
    parser.add_argument('--write-checklist', type=Path)
    parser.add_argument('--receipts', type=Path)
    parser.add_argument('--app-html', type=Path, help='Exact index.html served by the tested client')
    parser.add_argument('--city-release', type=Path, help='Exact release.json used by that client')
    parser.add_argument('--require-complete', action='store_true')
    args = parser.parse_args()
    stations = read_registry(args.registry)['stations']
    rows = list(cases(stations))
    check(len({r['id'] for r in rows}) == len(rows), 'Duplicate generated case ID')
    summary = dict(stations=len(stations), officialLabelsAndConnections=sum(len(s['portals']) for s in stations),
                   inventoryStatus=dict(Counter(p['availability'] for s in stations for p in s['portals'])),
                   gameMatch=dict(Counter(p['match'] for s in stations for p in s['portals'])),
                   cases=dict(Counter(r['test'] for r in rows)), passed=0)
    if args.pack:
        summary['packedThresholdsMatched'] = verify_pack(stations, args.pack)
    if args.write_checklist:
        args.write_checklist.write_text(json.dumps(rows, indent=2, ensure_ascii=False)+'\n')
    if args.receipts:
        check(args.pack and args.app_html and args.city_release, 'Receipts need the tested app, city manifest and Metro pack')
        receipt = json.loads(args.receipts.read_text())
        bind_receipts(receipt, args.app_html, args.city_release, args.pack)
        passed = validate_receipts(rows, receipt)
    else:
        passed = set()
    summary['passed'] = len(passed)
    print(json.dumps(summary, indent=2, ensure_ascii=False))
    if args.require_complete:
        check(args.pack and args.receipts, 'Complete gate requires packed asset plus real browser receipts')
        blocked = [f"{s['name']} {p['label']}" for s in stations for p in s['portals']
                   if p['availability'] == 'conflicting' or p['availability'] in POSITIVE and p['match'] != 'modeled'
                   or p['match'] == 'wrong-availability']
        blocked.extend(f"{s['name']} {p['label']} ({a['name']})"
                       for s in stations for p in s['portals'] for a in p.get('physicalApproaches', [])
                       if a['match'] != 'modeled')
        check(not blocked, f"Public geometry/status work unresolved: {', '.join(blocked)}")
        check(len(passed) == len(rows), f'{len(rows) - len(passed)} entrance cases not proven')

if __name__ == '__main__':
    main()
