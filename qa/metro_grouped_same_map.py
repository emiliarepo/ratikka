"""Audit exact archived Metro topology and group same-world observation by physical deck.

A group receipt verifies only observed world continuity for its chosen path.
Every actual threshold, accessibility route and release check remains separate.
"""
from argparse import ArgumentParser
from collections import Counter
import gzip
from hashlib import sha256
import json
from math import isfinite
from pathlib import Path
import sys

from metro_entrance_registry import DEFAULT, HEX64, POSITIVE, STATIONS, ClientIdentity, check, read_registry

DECKS = ('east', 'west')
ARCHIVE_ROLES = ('city.json', 'metro.rc', 'metro-world.rc', 'timetable.rc', 'traffic.rc')
IDENTITIES = ('stage', 'city', 'camera', 'road', 'fleet', 'timetable')
CHECKPOINTS = ('street-in', 'hall', 'platform', 'street-out')
ZERO = ('teleports', 'sceneSwitches', 'depthClears', 'streetActorSuppressions',
        'clockJumps', 'cameraSnaps', 'loadingBoundaries')


def digest(data):
    return sha256(data).hexdigest()


def archive_inputs(archive, expected):
    data = (archive / 'release.json').read_bytes()
    check(HEX64.fullmatch(expected) and digest(data) == expected, 'Wrong archived release.json digest')
    index = json.loads(data)
    raw = {}
    for role in ARCHIVE_ROLES:
        raw[role] = (archive / 'city' / role).read_bytes()
        check(digest(raw[role]) == index.get(role), f'Wrong archived {role} digest')
    world = json.loads(raw['metro-world.rc'])
    check(world.get('schema') == 'ratikka:metro-world-companion:v1'
          and world['core'].get('schema') == 'ratikka:metro-world-companion-core:v1',
          'Wrong archived Metro companion schema')
    core = world['core']
    pack = json.loads(gzip.decompress(raw['metro.rc']))
    pack_world = pack['releaseWorld']
    compact_inventory = {k: v for k, v in index.items() if k not in ('metro.rc', 'metro-world.rc')}
    canonical = json.dumps(compact_inventory, sort_keys=True, separators=(',', ':')).encode()
    check(core['manifestSha256'] == pack_world['manifestSha256'] == index['city.json']
          and core['inventorySha256'] == pack_world['inventorySha256'] == digest(canonical)
          and core['metroSha256'] == index['metro.rc']
          and bool(HEX64.fullmatch(core['appSourceSha256'])),
          'Archive city manifest, compact inventory, and Metro pack/companion do not match')
    return pack, {
        'releaseSha256': expected,
        'cityManifestSha256': index['city.json'],
        'metroSha256': index['metro.rc'],
        'companionSha256': index['metro-world.rc'],
        'companionAppSourceSha256': core['appSourceSha256'],
        'timetableSha256': index['timetable.rc'],
        'trafficSha256': index['traffic.rc'],
    }


def point(value):
    return (isinstance(value, list) and len(value) == 3
            and all(type(v) in (float, int) and isfinite(v) for v in value))


def verify_call_index(pack):
    check(tuple(s['id'] for s in pack['stations']) == STATIONS,
          'Packed station list must contain all 16 stations in west-to-east order')
    check(tuple(d['id'] for d in pack['directions']) == (0, 1), 'Expected both packed running directions')
    stop_ids, codes = set(), set()
    calls = {}
    for direction, deck in zip(pack['directions'], DECKS):
        index = direction['id']
        stops = direction['stops']
        check(tuple(s['station'] for s in stops) == STATIONS[::1 - 2 * index],
              f'Wrong ordered service calls for {deck} direction')
        previous = -1
        max_s = direction['points'][-1][0]
        for s in stops:
            label = f"{s['station']} {deck} ({s['code']})"
            check(type(s['s']) in (float, int) and isfinite(s['s']) and previous < s['s'] <= max_s,
                  f'{label}: call is out of track order or extent')
            check(s['stopId'] and s['stopId'] not in stop_ids and s['code'] and s['code'] not in codes
                  and s['side'] in ('left', 'right'), f'{label}: missing or duplicate directional boarding identity')
            previous = s['s']
            stop_ids.add(s['stopId'])
            codes.add(s['code'])
            calls[s['station'], deck] = dict(stopId=s['stopId'], code=s['code'], side=s['side'])
    return calls


def approach_rows(station, packed):
    for portal in station['portals']:
        if portal['availability'] not in POSITIVE:
            continue
        approaches = portal.get('physicalApproaches') or [
            {'name': name, 'pack': portal['pack'], 'match': portal['match'], 'travel': portal['travel']}
            for name in portal.get('approaches', ['named approach'])
        ]
        for order, approach in enumerate(approaches, 1):
            for travel in sorted(approach['travel']):
                owner_ids = approach['pack']
                decks = portal['decks']
                packed_decks = [d for d in DECKS if any(d in packed[k] for k in owner_ids)]
                reason = []
                if not owner_ids:
                    reason.append('physical approach has no packed threshold')
                for d in decks:
                    if owner_ids and d not in packed_decks:
                        reason.append(f'packed threshold has no {d} landing')
                if approach['match'] not in ('modeled', 'missing'):
                    reason.append(f"registry records {approach['match']}")
                if travel == 'lift':
                    reason.append('step-free branch needs independent ordinary-input acceptance')
                yield {
                    'id': f"{station['id']}/{portal['label']}/{order}/{travel}",
                    'label': portal['label'], 'approach': approach['name'], 'mode': travel,
                    'requiredDecks': decks, 'packedDecks': packed_decks, 'packedIds': owner_ids,
                    'reasons': reason, 'physicalAcceptance': 'not measured by this audit',
                }


def station_rows(stations, pack):
    calls = verify_call_index(pack)
    result = []
    for station, actual in zip(stations, pack['stations']):
        name, id_ = station['name'], station['id']
        check(name == actual['fi'], f'{id_}: packed station is {actual["fi"]}, expected {name}')
        expected = [n for p in station['portals'] for n in p['pack']]
        proxies = [p['pack'] for p in station.get('packOnly', [])]
        packed_ids = [entry['id'] for entry in actual['entrances']]
        check(Counter(packed_ids) == Counter(expected + proxies), f'{name}: unreconciled packed threshold IDs')

        dual = 'platforms' in actual
        surfaces = actual['platforms'] if dual else [actual['platform']]
        check(len(surfaces) == (2 if dual else 1), f'{name}: wrong number of directional decks')
        for surface in surfaces:
            check(len(surface) == 4 and all(point(p) for p in surface)
                  and len({(p[0], p[2]) for p in surface}) == 4, f'{name}: missing usable platform footprint')
        if dual:
            check(surfaces[0] != surfaces[1], f'{name}: two-direction platform collapsed onto one art footprint')
        packed = {}
        for entry in actual['entrances']:
            door = entry['id']
            check(point([entry['x'], entry['y'], entry['z']]) and point(entry['landing']),
                  f'{name} {door}: missing packed sill/landing coordinates')
            if dual:
                landings = entry.get('landings')
                check(isinstance(landings, list) and len(landings) == 2
                      and any(landing is not None for landing in landings)
                      and all(v is None or point(v) for v in landings),
                      f'{name} {door}: invalid directional landing')
                packed[door] = [d for d, landing in zip(DECKS, landings) if landing is not None]
            else:
                packed[door] = list(DECKS)
        notes = [{
            'label': p['label'], 'place': p['name'], 'access': p['availability'],
            'packedIds': p['pack'],
        } for p in station['portals'] if p['availability'] not in POSITIVE]
        result.append({
            'id': id_, 'name': name, 'hslMap': station['map'], 'registryNotes': station.get('notes', []),
            'calls': {d: calls[id_, d] for d in DECKS},
            'worldGroups': [f'{id_}/{d}' for d in DECKS] if dual else [f'{id_}/island'],
            'packedThresholdCount': len(packed), 'approaches': list(approach_rows(station, packed)),
            'restrictedOrUnclear': notes, 'excluded': station.get('nonPublic', []), 'proxyIds': proxies,
        })
    return result


def bind_witness_page(page, identity):
    client = ClientIdentity()
    client.feed(page.read_text())
    check(client.values.get('ratikka-city') == identity['releaseSha256'],
          'Grouped witness page used a different city release')
    check(client.values.get('ratikka-metro-source') == identity['companionAppSourceSha256'],
          'Grouped witness page is not the source paired to this Metro companion')


def validate_witnesses(rows, archive_identity, receipts, logs):
    """Check declared raw observation bindings, never infer that a different route passes."""
    check(receipts['identity'] == archive_identity, 'Grouped witness archive/app identity is stale or mismatched')
    by_group = {g: s for s in rows for g in s['worldGroups']}
    accepted = {}
    for r in receipts['groups']:
        group = r['group']
        check(group in by_group and group not in accepted, f'{group}: unknown or duplicate same-world group')
        station = by_group[group]
        deck = r['deck']
        check(deck in DECKS and group.rsplit('/', 1)[1] in (deck, 'island')
              and r['stopId'] == station['calls'][deck]['stopId'], f'{group}: wrong platform or directional call')
        approaches = {a['id']: a for a in station['approaches']}
        entered, exited = (approaches.get(r[field]) for field in ('entered', 'exited'))
        check(all(a and deck in a['requiredDecks'] for a in (entered, exited)),
              f'{group}: wrong/unknown physical approach (aliases and closed doors are not witnesses)')
        check(r['ordinaryInput'] is True and r['qaEnabled'] is False,
              f'{group}: witness was not ordinary no-QA gameplay')
        trail = r['checkpoints']
        check(tuple(p['phase'] for p in trail) == CHECKPOINTS,
              f'{group}: missing street → hall → platform → street checkpoints')
        first = trail[0]['identities']
        check(set(first) == set(IDENTITIES) and all(isinstance(k, str) and k for k in first.values())
              and all(p['identities'] == first for p in trail),
              f'{group}: original Stage/city/camera/road/fleet/timetable identity changed')
        counts = r['zeroEvents']
        check(set(counts) == set(ZERO) and all(type(n) is int and n == 0 for n in counts.values()),
              f'{group}: scene/load/camera/clock/actor continuity failed')
        for phase in trail:
            check(phase['stageRendered'] is True and phase['nativeActorRenderObserved'] is True
                  and phase['correctContact'] is True, f"{group}: missing real draw/contact at {phase['phase']}")
        raw = r['rawSha256']
        check(isinstance(raw, str) and HEX64.fullmatch(raw), f'{group}: invalid raw witness digest')
        path = logs / f'{raw}.log'
        check(path.is_file() and digest(path.read_bytes()) == raw, f'{group}: missing or changed raw witness log')
        accepted[group] = {'entered': entered['id'], 'exited': exited['id'], 'rawSha256': raw}
    return accepted


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--archive', type=Path, required=True)
    parser.add_argument('--archive-sha', required=True)
    parser.add_argument('--registry', type=Path, default=DEFAULT)
    parser.add_argument('--witnesses', type=Path)
    parser.add_argument('--raw-logs', type=Path)
    parser.add_argument('--app-html', type=Path)
    parser.add_argument('--require-grouped-witnesses', action='store_true')
    opts = parser.parse_args()
    if opts.witnesses and not (opts.raw_logs and opts.app_html):
        parser.error('--witnesses also requires --app-html and --raw-logs')
    try:
        pack, identity = archive_inputs(opts.archive, opts.archive_sha)
        registry = read_registry(opts.registry)
        rows = station_rows(registry['stations'], pack)
        received = {}
        if opts.witnesses:
            bind_witness_page(opts.app_html, identity)
            received = validate_witnesses(rows, identity, json.loads(opts.witnesses.read_text()), opts.raw_logs)
        missing_groups = [g for r in rows for g in r['worldGroups'] if g not in received]
        for row in rows:
            row['worldWitnesses'] = {g: received.get(g) for g in row['worldGroups']}
        print(json.dumps({
            'scope': 'exact archive topology and optional same-world group observations only',
            'identity': identity,
            'stationCount': len(rows),
            'packedThresholdCount': sum(r['packedThresholdCount'] for r in rows),
            'noGroupedWitnessFor': missing_groups,
            'releaseQualified': False,
            'stations': rows,
        }, ensure_ascii=False, indent=2))
        if opts.require_grouped_witnesses and missing_groups:
            print('Missing same-map evidence: ' + ', '.join(missing_groups), file=sys.stderr)
            return 1
    except (OSError, ValueError, KeyError, TypeError) as error:
        print(f'Metro grouped audit: {error}', file=sys.stderr)
        return 2
    return 0


if __name__ == '__main__':
    sys.exit(main())
