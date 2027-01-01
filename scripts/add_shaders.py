"""Put the recorded shader lists into a packaged game: python3 scripts/add_shaders.py SITE RECORDED

RECORDED holds the files of qa/ready_shaders.py, one per start, named LIST.LINE.json. Each LIST becomes one file in app/,
and the page of the game gets their addresses. Without any recording the package stays as it is.
"""
import argparse
import hashlib
import json
from pathlib import Path


def join(starts):
    """One list for the starts of several lines, each order and each text once. `lines` says who gave an order."""
    texts, orders = {}, {}
    for line, start in starts.items():
        for order in start['orders']:
            for stage in ('vertex', 'fragment'):
                if stage in order:
                    order[stage]['module'] = texts.setdefault(start['texts'][order[stage]['module']], len(texts))
            orders.setdefault(json.dumps(order, sort_keys=True), dict(order=order, lines=[]))['lines'].append(line)
    return dict(texts=list(texts), orders=list(orders.values()))


def add(site, recorded):
    lists = {}
    for path in sorted(recorded.rglob('*.json')):
        name, line = path.stem.split('.')
        lists.setdefault(name, {})[line] = json.loads(path.read_bytes())
    addresses = []
    for name, starts in lists.items():
        data = json.dumps(join(starts), separators=(',', ':')).encode()
        addresses.append(f'app/shaders-{name}-{hashlib.sha256(data).hexdigest()[:8]}.json')
        (site / addresses[-1]).write_bytes(data)
    if addresses:
        page = site / 'play/index.html'
        html = page.read_text()
        if html.count('</title>') != 1 or 'ratikka-shaders' in html:
            raise ValueError('Unexpected page of the game.')
        page.write_text(html.replace('</title>', f'</title>\n  <meta name="ratikka-shaders" content="{" ".join("../" + a for a in addresses)}">'))
    return addresses


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('site', type=Path)
    parser.add_argument('recorded', type=Path)
    args = parser.parse_args()
    print('\n'.join(add(args.site, args.recorded)) or 'No recorded shaders. The game starts without a list.')
