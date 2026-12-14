"""Continuous route replay through the integrated game."""
import argparse
from bisect import bisect_left, bisect_right
from collections import defaultdict
from datetime import datetime
import json
from pathlib import Path
from browser import ROOT, chromium, hardware, serve

SCRIPT = Path(__file__).with_suffix('.mjs')
VIEWS = ('cab', 'chase', 'exterior', 'saloon', 'aisle', 'front')


def launch(browser, url, key, quality, view, errors):
    page = browser.new_page(viewport={'width': 1440, 'height': 900})
    page.set_default_timeout(90000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text[:900]) if m.type == 'error' else None)
    gpu = hardware(page)
    page.add_init_script(f"localStorage.setItem('ratikka.v1.preferences',JSON.stringify({{quality:{quality}}}))")
    page.goto(url+'/?qa', wait_until='domcontentloaded')
    page.wait_for_function('window.ratikka && document.querySelector("#load").hidden')
    page.evaluate('options => ratikka.start(options)',
                  dict(mode='drive', key=key, index=0, time=63120, view=view))
    page.wait_for_function('ratikka.playing && !ratikka.loading && document.querySelector("#load").hidden')
    if not page.evaluate('([k,q]) => ratikka.game.key===k && ratikka.stage.city.quality===q', [key,quality]):
        raise RuntimeError(f'Unexpected direction or quality for {key} at quality {quality}')
    print(key, gpu['renderer'], flush=True)
    return page, gpu


def stats(values):
    data = sorted(values)
    n = len(data)
    if not n:
        return {'n': 0}
    return {'n': n, 'mean': round(sum(data)/n, 3), 'max': round(data[-1], 3),
            **{f'p{q}': round(data[(n*q-1)//100], 3) for q in (50, 95, 99)},
            **{f'pctOver{limit}': round(100*sum(v > limit for v in data)/n, 3)
               for limit in (22, 33, 50)}}


def timings(rows):
    return {k: stats(r[k] for r in rows) for k in ('gap', 'raf', 'main')}


def summarize(data):
    rows = data['frames']
    origin = rows[0]['t']
    end = rows[-1]['t'] + rows[-1]['gap']
    times = [r['t'] for r in rows]
    groups = defaultdict(list)
    methods = defaultdict(list)
    for i, r in enumerate(rows):
        prev = rows[max(0, i-1)]
        for label, value in r['ms'].items():
            methods[label].append(value)
        groups['tiles' if r['tiles'] else 'noTiles'].append(r)
        if any(tile[1] is None for tile in r['tiles']):
            groups['activation'].append(r)
        if any(tile[1] is not None for tile in r['tiles']):
            groups['lod'].append(r)
        if i and prev['tiles']:
            groups['afterTiles'].append(r)
        if r['shaderOps']:
            groups['shader'].append(r)
        if r['cut']:
            groups['cut'].append(r)
        if r.get('queue') or r.get('pending'):
            groups['streaming'].append(r)
        if r.get('heap') and prev['heap']-r['heap'] > 2**20:
            groups['heapDrop'].append(r)
            groups['beforeHeapDrop'].append(prev)
        groups['multiPass' if r['passes'] > 1 else 'singlePass'].append(r)
    windows = []
    final_start = max(0, (end-origin)/1000-5)
    starts = list(range(int(final_start)+1))
    if final_start > starts[-1]:
        starts.append(final_start)
    for second in starts:
        t = origin + second*1000
        part = rows[bisect_left(times,t):bisect_left(times,t+5000)]
        if part:
            windows.append(dict(second=second, start=part[0]['s'], stop=part[-1]['s'],
                                views=sorted({r['view'] for r in part}), **timings(part)))
    long_tasks = []
    for t, ms in data['tasks']:
        if t < end and t+ms > origin:
            i = max(0, bisect_right(times,t)-1)
            part = rows[i:bisect_left(times,t+ms)]
            if part:
                worst = max(part, key=lambda r:r['main'])
                long_tasks.append(dict(t=t, duration=ms, frame=worst))
    problems = [r for r in data['probes'] if r['issues']]
    reads = data.get('reads', [])
    for event in reads:
        event['s'] = rows[max(0, bisect_right(times,event['t'])-1)]['s']
    backlog = []
    start = None
    for i, r in enumerate(rows):
        if r.get('pending') or r.get('queue'):
            if start is None:
                start = i
        elif start is not None:
            backlog.append(dict(start=rows[start]['s'], stop=r['s'], ms=r['t']-times[start]))
            start = None
    if start is not None:
        backlog.append(dict(start=rows[start]['s'], stop=rows[-1]['s'], ms=end-times[start], open=True))
    return dict(key=data['key'], options=data['options'], hardware=data['hardware'],
                settings=data['settings'], buffer=data['buffer'], hooks=data['hooks'],
                seconds=round((end-origin)/1000, 3), fps=round(1000*len(rows)/(end-origin), 2),
                distance=data['last']-data['first'], overall=timings(rows),
                views={v: timings([r for r in rows if r['view']==v]) for v in dict.fromkeys(data['options']['views'])},
                groups={k: timings(v) for k,v in groups.items()},
                methods={k: stats(v) for k,v in methods.items()},
                resources={k: stats(r[k] for r in rows if r.get(k) is not None)
                           for k in ('probeMs','heap','geometries','textures','calls','triangles','queue','pending','programs')},
                readMs=stats(e['ms'] for e in reads),
                slowReads=sorted(reads, key=lambda e:-e['ms'])[:15],
                backlog=sorted(backlog, key=lambda e:-e['ms'])[:15],
                tiles=sum(len(r['tiles']) for r in rows), longTasks=long_tasks,
                top={k: sorted(rows, key=lambda r:-r[k])[:15] for k in ('gap','main')},
                windows=windows, probes=len(data['probes']), problems=problems,
                failed=data['failed'], gl=data['gl'], errors=data['errors'])


def report(data, out):
    summary = summarize(data)
    key = data['key']
    (out/(key+'-summary.json')).write_text(json.dumps(summary, indent=2))
    print(key, summary['seconds'], 'seconds', summary['fps'], 'fps', summary['overall'],
          len(summary['longTasks']), 'long tasks', len(summary['problems']), 'suspect probes',
          summary['failed'], summary['errors'], flush=True)
    return bool(summary['errors'] or summary['gl'] or summary['failed'] or summary['problems'])


def capture(browser, url, key, quality, views, first, last, out):
    """Repeat fixed positions in a fresh page after the timed runs."""
    errors, shots = [], []
    page, gpu = launch(browser, url, key, quality, views[0], errors)
    for index, fraction in enumerate((0, .25, .5, .75, 1)):
        position = first + fraction*(last-first)
        view = views[min(len(views)-1, int(fraction*len(views)))]
        page.evaluate("""async options => {
            const a = ratikka
            await a.start(options)
            a.game.paused = true
            a.hintUntil = 0
            a.stage.lens.reset()
        }""", dict(mode='drive', key=key, s=position, view=view, time=63120))
        page.wait_for_function("""() => {
            const {stage:{city},playing} = ratikka
            return playing && document.querySelector('#load').hidden &&
                !city.pending?.size && !city.renderQueue?.length && !city.loadQueue?.length
        }""")
        state = page.evaluate("""async () => {
            const {stage:s,game:g} = ratikka
            const {Raycaster,Vector3} = await import('three')
            const {cellKey} = await import('/core/spatial.js')
            const ray = new Raycaster(new Vector3(),new Vector3(0,-1,0))
            const terrain = [], holes = []
            for (const d of [-20,0,20,60,120]) for (const side of [-15,0,15]) {
                const p = g.route.pose(Math.min(g.route.last,Math.max(g.route.first,g.train.s+d)),side)
                const key = cellKey(p.x,p.z)
                if (!s.city.ground.keys.has(key)) continue
                const field = s.city.active.get(key)?.field
                ray.ray.origin.set(p.x,p.y+200,p.z)
                const hit = field && ray.intersectObject(field,true)[0]
                const sample = {key,d,side,x:p.x,z:p.z,y:hit?.point.y}
                terrain.push(sample)
                if (!Number.isFinite(sample.y)) holes.push(sample)
            }
            return {terrain,holes,s:g.train.s,view:g.view,camera:s.camera.position.toArray(),
              quaternion:s.camera.quaternion.toArray(),fov:s.camera.fov,
              failed:[...s.city.failed],gl:s.gl.getError(),tiles:s.city.active.size,
              calls:s.display.info.render.calls,triangles:s.display.info.render.triangles}
        }""")
        if state['view'] != view or abs(state['s']-position) > .01:
            raise RuntimeError(f'Unexpected capture state {state}')
        name = f'{key}-{index}-{view}.png'
        page.screenshot(path=out/name)
        shots.append(dict(file=name, **state))
    page.close()
    (out/(key+'-captures.json')).write_text(json.dumps(dict(hardware=gpu, shots=shots, errors=errors), indent=2))
    return bool(errors or any(r['gl'] or r['failed'] or r['holes'] or not r['calls'] for r in shots))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--quality', type=int, choices=range(3), default=1)
    parser.add_argument('--speed', type=float, default=15, help='Metres per wall second (default 15)')
    parser.add_argument('--distance', type=float, help='Limit metres from first stop')
    parser.add_argument('--line', default='12',help='Line number in the active city')
    parser.add_argument('--direction', choices=['0','1','both'], default='both')
    parser.add_argument('--views', help='Equal distance bands from '+','.join(VIEWS),
                        default='cab,chase,exterior,saloon,cab,chase,exterior,saloon')
    parser.add_argument('--shots', action='store_true', help='Capture five settled positions after profiling')
    opts = parser.parse_args()
    views = opts.views.split(',')
    if not all(v in VIEWS for v in views) or not 0 < opts.speed < float('inf') or (
            opts.distance is not None and not 0 < opts.distance < float('inf')):
        parser.error('Invalid speed, distance or view')
    out = ROOT/'.local/traverse'/datetime.now().strftime('%Y%m%d-%H%M%S-%f')
    out.mkdir(parents=True)
    print(out, flush=True)
    failed = False
    routes = []
    with serve(ROOT/'web') as base, chromium() as browser:
        for direction in ('01' if opts.direction == 'both' else opts.direction):
            key = opts.line+'-'+direction
            errors = []
            page, gpu = launch(browser, base, key, opts.quality, views[0], errors)
            args = dict(speed=opts.speed, distance=opts.distance, views=views)
            duration = page.evaluate('() => ratikka.game.route.last-ratikka.game.route.first')
            seconds = min(duration, opts.distance or duration)/opts.speed
            page.evaluate("opts => { ("+SCRIPT.read_text()+")(opts).then(data => {window.traverseData=data}, "
                          "e => {window.traverseError=String(e)}) }", args)
            page.wait_for_function('window.traverseData !== undefined || window.traverseError !== undefined',
                                   polling=1000, timeout=90000+seconds*1500)
            result = json.loads(page.evaluate("""() => {
                if (window.traverseError) throw Error(window.traverseError)
                return JSON.stringify(window.traverseData)
            }"""))
            result.update(hardware=gpu, errors=errors, key=key, options=args)
            (out/(key+'.json')).write_text(json.dumps(result, separators=(',',':')))
            page.close()
            failed |= report(result, out)
            routes.append((key, result['first'], result['last']))
            del result
        if opts.shots:
            for key, first, last in routes:
                failed |= capture(browser, base, key, opts.quality, views, first, last, out)
    if failed:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
