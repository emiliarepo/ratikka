"""Estimate diffuse daytime colours and report route coverage."""
import json

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter
from shapely.geometry import Polygon

from acquire import CITY, OUT, ROOT, digest, read_city, extract
from sample import WORK, buildings


def estimate(rows, roof):
    # columns: feature, roof, decimetres N2000, azimuth sector, spread, R,G,B
    if not roof and len(rows):
        bottom, top = np.percentile(rows[:, 2], [1, 99])
        rows = rows[(rows[:, 2] > bottom + min(37, .25*(top-bottom))) &
                    (rows[:, 2] < top - .05*(top-bottom))]
    r, g, b = rows[:, 5:].astype(float).T
    y = .25*r + .6*g + .15*b
    # Shaded neutral surfaces in these atlases run blue. Keep darker warm
    # masonry and patinated roofs, but exclude foliage and sky reflections.
    mask = ((rows[:, 4] < (36 if roof else 43)) &
            (y >= (51 if roof else 75)) & (y < 246) &
            (b-r < (49 if roof else 25)) & (b-g < 19) &
            (g-np.maximum(r, b) < (24 if roof else 11)) &
            (r-g < 97) & (g-b < 72) & (g-r < (55 if roof else 21)) &
            (np.minimum(r,b) > 24))
    n = len(rows)
    count = int(mask.sum())
    if count < max(24, n*.055):
        return None, 0, [count, n, 0]
    y = y[mask]
    rgb = rows[mask, 5:].astype(float)
    sector = rows[mask, 3]
    # Prefer broad, lit patches over edge pixels, deep shade and trim.
    weights = (1 - rows[mask, 4]/55) * np.clip(y/(135 if roof else 179), .23, 1)**2
    if not roof:
        # Trim and window frames often occupy the brightest mode. Downweight
        # pale neutrals only if a sizeable warmer population competes.
        warm = (rgb[:, 0]-rgb[:, 1] > 13) & (rgb[:, 1]-rgb[:, 2] > 5)
        if warm.mean() > .15:
            weights *= np.where(warm, 1.65, 1)
            weights *= np.where((y > 192) & (rgb[:, 0]-rgb[:, 1] < 8), .65, 1)
        # Prefer evidence from better exposed sides, without imposing a
        # compass direction on imagery acquired at different times.
        exposure = np.zeros(8)
        for side in np.unique(sector):
            exposure[side] = np.percentile(y[sector == side], 80)
        weights *= np.clip(exposure[sector]/190, .45, 1)**1.5
    # Mode in luminance and two opponent channels, smoothed to tolerate
    # quantisation, weathering and exposure variation within one finish.
    colour = np.column_stack((y/17, (rgb[:, 0]-rgb[:, 1])/9, (rgb[:, 1]-rgb[:, 2])/9))
    index = np.rint(colour).astype(int) + [0, 7, 3]
    hist = np.zeros((17, 20, 13))
    np.add.at(hist, tuple(index.T), weights)
    density = gaussian_filter(hist, .95, mode='constant')
    centre = np.unravel_index(density.argmax(), hist.shape) - np.array([0, 7, 3])
    selected = np.sum((colour-centre)**2, axis=1) < 4
    support = int(selected.sum())
    if support < max(18, n*.035):
        return None, 0, [count, n, support]
    raw = np.median(rgb[selected], axis=0)
    value = raw @ [.25, .6, .15]
    # Small cast correction and shadow lift, with soft limits for rendering.
    shade = np.clip((178-value)/105, 0, 1)
    cast = np.array([7, -1, -6]) * shade
    target = np.clip(value*(.91 if roof else .86) + (13 if roof else 38),
                     65 if roof else 99, 212 if roof else 224)
    if not roof and value > 185:
        target = 197 + .51*(value-185)
    result = target + cast + (raw-value)*(.92 if roof else 1.04)
    result = np.rint(result.clip(39, 239)).astype(int)
    share = weights[selected].sum()/weights.sum()
    directions = np.count_nonzero(np.bincount(sector[selected], minlength=8) >= .08*support)
    confidence = (.44*share + .35*min(1, support/(.32*n)) + .21*min(1, support/240))
    if not roof:
        confidence *= (.84 if directions < 2 else 1) * (1-.32*shade)
    elif value < 76:
        confidence *= .76
    if not roof:
        foliage = np.mean((g-r > 4) & (g-b > 6))
        if (value < 111 and raw[1] > raw[0]+4 and raw[1] > raw[2]+3) or (
                value < 121 and foliage > .28):
            return None, 0, [count, n, support]
        if top-bottom < 80:
            confidence *= .75
        if foliage > .25:
            confidence *= .75
    if not roof and value < 145 and np.mean(y > value+55) > .14:
        confidence *= .72
    confidence *= min(1, np.sqrt(support/70))
    if confidence < .25:
        return None, 0, [count, n, support]
    return '#%02x%02x%02x' % tuple(result), round(float(confidence), 2), [count, n, support]


def measure(rows):
    record = {}
    for kind, name in enumerate(('wall', 'roof')):
        value, score, counts = estimate(rows[rows[:, 1] == kind], kind)
        record[name] = value
        record[name+'Confidence'] = score
        record[name+'Samples'] = counts
    if record['wall'] and record['roof']:
        # A low wall with the same warm mode as the roof often has the
        # roof projected onto it. Avoid claiming two independent readings.
        wall, roof = [np.array(list(bytes.fromhex(record[k][1:]))) for k in ('wall', 'roof')]
        height = np.ptp(rows[rows[:, 1] == 0, 2])
        if height < 105 and roof[0]-roof[1] > 18 and np.max(np.abs(wall-roof)) < 30:
            record['wall'], record['wallConfidence'] = None, 0
    return record


def sheet(ids, result, targets, name):
    im = Image.new('RGB', (1000, 145*((len(ids)+2)//3)), '#202329')
    draw = ImageDraw.Draw(im)
    try:
        draw.font = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', 13)
    except OSError:
        draw.font = ImageFont.load_default(size=13)
    for i, key in enumerate(ids):
        x, y = 333*(i%3)+5, 145*(i//3)+4
        draw.text((x, y), f"{key}  {targets[key]['address']}", fill='white')
        for k, kind in enumerate(('wall', 'roof')):
            p = WORK / f'{key}-{k}.jpg'
            if p.exists():
                part = Image.open(p)
                part.thumbnail((155, 91))
                im.paste(part, (x, y+19))
            value = result[key][kind]
            draw.rectangle((x, y+111, x+34, y+132), fill=value or 'black')
            draw.text((x+40, y+114), f"{value or '—'}  {result[key][kind+'Confidence']}", fill='white')
            x += 162
    im.save(WORK / name)


def stats(ids, result):
    counts = dict(total=len(ids))
    for k in ('wall', 'roof'):
        counts[k] = sum(result[i][k] is not None for i in ids)
        counts[k+'Strong'] = sum(result[i][k+'Confidence'] >= .65 for i in ids)
    return counts


def main():
    targets = buildings()
    empty = measure(np.empty((0, 8), dtype=int))
    result = dict.fromkeys(targets, empty)
    manifest = json.loads((OUT / 'manifest.json').read_bytes())
    seen, missing, anonymous = {}, [], []
    for key, source in manifest['sources'].items():
        if not key.endswith('.glb'):
            continue
        path = WORK / (key.replace('/', '_')+'.npz')
        if not path.exists():
            missing.append(key)
            continue
        with np.load(path) as data:
            if str(data['sha']) != source['sha256']:
                raise ValueError(key)
            ids, rows = data['ids'], data['rows']
        if not len(ids):
            anonymous.append(key)
        for f, ratu in enumerate(ids.tolist()):
            if ratu in targets:
                seen.setdefault(ratu, []).append(key)
                if len(seen[ratu]) == 1:
                    result[ratu] = measure(rows[rows[:, 0] == f])
                else:
                    result[ratu] = empty
    cfg, routes = read_city()
    footprints = {k: max((Polygon(np.array(r[0])*[1,-1]+cfg['origin']) for r in t['rings']),
                         key=lambda polygon: polygon.area) for k,t in targets.items()}
    distance = {k: min(p.distance(r) for r in routes) for k,p in footprints.items()}
    examples = []
    zones = {}
    for label, x, z in [('Rautatientori',-100,-174), ('Kaisaniemenkatu',140,-300),
                        ('Pitkäsilta south',260,-630), ('Pitkäsilta north',315,-848),
                        ('Hakaniemi',315,-1050), ('Merihaka',870,-1000),
                        ('Nihti',1580,-970), ('Sompasaari',1620,-1400),
                        ('Kruunuvuori',3900,100), ('Laajasalo',5770,-900)]:
        centre = np.array(cfg['origin']) + [x,-z]
        near = sorted((float(np.linalg.norm(np.array(p.centroid.coords[0])-centre)), k)
                      for k,p in footprints.items())
        zones[label] = stats([k for d,k in near if d <= 300], result)
        examples.extend([k for d,k in near if d <= 300 and k not in examples and result[k]['wall']][:3])
    if examples:
        sheet(examples, result, targets, 'examples.png')
    audit_ids = [234, 2128, 2045, 401, 324, 310, 35681, 49417, 35662,
                 32206, 32693, 32305, 36702, 305, 309]
    sheet([k for k in audit_ids if k in targets], result, targets, 'audit.png')
    summary = dict(all=stats(targets, result), corridor150=stats([k for k,d in distance.items() if d<=150],result),
                   zones=zones)
    print(summary)
    output = OUT / 'colours.json'
    tmp = output.with_suffix('.tmp')
    tmp.write_text(json.dumps(result, sort_keys=True, separators=(',', ':'))+'\n')
    tmp.replace(output)
    report = dict(credit=extract.CREDIT+'; sampled textures, estimated sRGB wall and roof colours.',
                  catalogue='https://kartta.hel.fi/paikkatietohakemisto/pth/?id=457',
                  coverage=summary, corridor150Ids=sorted(k for k,d in distance.items() if d<=150),
                  sourceVersion=json.loads((OUT/'raw/tileset.json').read_bytes())['asset'],
                  pipeline={p.name:digest(p.read_bytes()) for p in (extract.HERE/'extract.py',
                            extract.HERE/'decode.cjs', *(ROOT/'compiler/sources/colours').glob('*.py'))}, unmatched=sorted(set(targets)-set(seen)),
                  tilesByRatu=seen, ambiguous=[k for k in seen if len(seen[k])>1],
                  withoutRatuColumn=anonymous, unprocessed=missing,
                  unrequestedOrFailed=sorted(set(manifest['leaves'])-set(manifest['sources'])),
                  files={p.name:digest(p.read_bytes()) for p in (output, OUT/'manifest.json', CITY/'paths.rc', CITY/'city.json')},
                  targetsSha256=digest(json.dumps(targets,sort_keys=True).encode()))
    (OUT / 'coverage.json').write_text(json.dumps(report,indent=1)+'\n')


if __name__ == '__main__':
    main()
