"""Per-pass WebGPU + main-thread breakdown at 2560x1440 Ultra.

Runs entirely through qa/page/graphics.ts (`graphics.bill`); nothing is added to
the shipped page. Measures noon cab, square, saloon, full tram, stopped saloon,
and midnight cab, optionally alternating against a --before build with load
averages beside every round.

Run through the browser queue:
  python3 qa/turn.py browser .venv/bin/python -m qa.pass_times STAGE [--before OLD_WEB]
"""
import argparse
import json
import os
import statistics
from pathlib import Path

from qa.graphics import install
from qa.immersion import MIDNIGHT, SCENES, fly, ride
from qa.regional_rooms import expose_player, keep_step, start_on
from qa.regional_selector import ROOT, chromium, pinned_city

PASS_SCENES = {
    'cab-noon': SCENES['cab-noon'],
    'square-noon': SCENES['square-noon'],
    'saloon-noon': SCENES['saloon-noon'],
    'saloon-full-noon': ride('saloon', '12-0', 245, 14) | dict(board=14),
    'saloon-still-noon': ride('saloon', '12-0', 245, 14, speed=0),
    'midnight-cab': ride('cab', '12-0', 234, MIDNIGHT, 'clear', 'summer'),
    'cab-rain-night': SCENES['cab-rain-night'],
}

MEASURE = """async ([v, frames, warmup])=>{
  const a=window.player, s=a.stage, g=a.game
  a.loading=true; a.playing=false
  Object.assign(a.settings,{
    live:false, graphics:5, quality:2, ultra:true,
    season:v.season, weather:v.weather, resolution:1,
    shadows:true, optics:true, reflections:true, reduced:!v.speed
  })
  s.resize()
  s.damp.before=()=>v.wet??0
  if(s.midnight)s.midnight.lots.on=()=>!!v.midnight
  await s.prepare({mode:'drive', key:v.key, time:v.hour*3600, s:v.at, view:v.view||'exterior'})
  if(v.eye){
    const [x,h,z]=v.eye,[u,w,t]=v.aim,d=Math.hypot(u-x,t-z)
    await s.city.prepare({x,z,tx:(u-x)/d,tz:(t-z)/d},()=>{},true)
    const y=h<2?s.city.ground.surface(x,z,s.city.ground.height?.(x,z)??3).y+h:h
    s.lens.fly({x,y,z,pitch:Math.atan2(w-y,d),yaw:Math.atan2(x-u,z-t),fov:v.fov})
  }
  if(v.board){
    const {sections}=s.fleet.player, riders=[]
    for(let i=0;i<v.board;i++){
      const sec=sections[i%sections.length], zOff=((i%5)-2)*1.1, xOff=(i%2?1:-1)*0.28
      const p=sec.group.localToWorld(sec.group.position.clone().set(xOff,0.38,zOff))
      riders.push({id:9000+i, x:p.x, y:p.y, z:p.z, yaw:sec.group.rotation.y+(i%2?Math.PI:0), speed:0, pose:'stand'})
    }
    s.fleet.board(riders)
  }
  if(v.speed)g.train.speed=v.speed
  for(let i=0;i<warmup;i++){
    if(v.speed)g.train.s=v.at+v.speed*(i-warmup)/60
    s.frame(1/60,{})
    await new Promise(requestAnimationFrame)
  }
  if(v.speed===0)g.paused=true
  const bill=graphics.bill(s.display)
  for(let i=0;i<frames;i++){
    if(v.speed)g.train.s=v.at+v.speed*i/60
    await bill.frame(()=>s.frame(1/60,{}))
    await new Promise(requestAnimationFrame)
  }
  g.paused=false
  const out=await bill.stop()
  const gl=s.gl
  if(gl.getError()||s.city.failed.size)throw Error('Failed scene')
  return {...out, width:gl.drawingBufferWidth, height:gl.drawingBufferHeight,
    draws:s.display.info.render.drawCalls, triangles:s.display.info.render.triangles}
}"""


def run_build(stage: Path, web: Path, names: list[str], frames: int, warmup: int, width: int, height: int, trial: bool = False):
    results = {}
    with pinned_city(stage.resolve(), web.resolve(), trial=trial) as url, chromium() as browser:
        page = browser.new_page(viewport={'width': width, 'height': height}, device_scale_factor=1)
        page.set_default_timeout(180000)
        install(page)
        expose_player(page)
        start_on(page, 5)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url, wait_until='commit')
        page.wait_for_function('window.player')
        keep_step(page)
        for name in names:
            v = PASS_SCENES.get(name) or SCENES[name]
            load_before = os.getloadavg()
            row = page.evaluate(MEASURE, [v, frames, warmup])
            load_after = os.getloadavg()
            row['load'] = [round(load_before[0], 2), round(load_after[0], 2)]
            results[name] = row
        if errors:
            raise RuntimeError('Page errors: ' + '; '.join(errors))
    return results


def summarize_rounds(rounds: list[dict], names: list[str]):
    summary = {}
    for name in names:
        items = [r[name] for r in rounds]
        pass_names = sorted({p for it in items for p in it['passes']})
        passes = {}
        for pname in pass_names:
            gps = [it['passes'].get(pname, {}).get('ms', 0.0) for it in items]
            cps = [it['passes'].get(pname, {}).get('cpuMs', 0.0) for it in items]
            frs = [it['passes'].get(pname, {}).get('frames', 0) for it in items]
            cls = [it['passes'].get(pname, {}).get('calls', 0.0) for it in items]
            drs = [it['passes'].get(pname, {}).get('draws', 0.0) for it in items]
            trs = [it['passes'].get(pname, {}).get('triangles', 0.0) for it in items]
            passes[pname] = {
                'ms': statistics.median(gps),
                'cpuMs': statistics.median(cps),
                'frames': statistics.median(frs),
                'calls': statistics.median(cls),
                'draws': statistics.median(drs),
                'triangles': statistics.median(trs),
            }
        summary[name] = {
            'graphics': statistics.median(it['graphics'] for it in items),
            'graphics95': statistics.median(it['graphics95'] for it in items),
            'script': statistics.median(it['script'] for it in items),
            'whole': statistics.median(it['whole'] for it in items),
            'whole95': statistics.median(it['whole95'] for it in items),
            'width': items[0]['width'],
            'height': items[0]['height'],
            'loads': [it['load'] for it in items],
            'passes': passes,
        }
    return summary


def print_table(label: str, summary: dict, names: list[str], top: int):
    print(f'\n=== {label} ===')
    for name in names:
        s = summary[name]
        print(f"\n[{name}] {s['width']}x{s['height']}  gpu={s['graphics']:.2f}ms (p95 {s['graphics95']:.2f})  "
              f"script={s['script']:.2f}ms  whole={s['whole']:.2f}ms (p95 {s['whole95']:.2f})  load={s['loads']}")
        print(f"  {'Pass':32} {'GPU ms':>8} {'CPU ms':>8} {'Frames':>7} {'Draws':>7} {'Tris':>10}")
        ordered = sorted(s['passes'].items(), key=lambda kv: kv[1]['ms'], reverse=True)
        for pname, p in ordered[:top]:
            print(f"  {pname:32} {p['ms']:8.3f} {p['cpuMs']:8.3f} {p['frames']:7.1f} {p['draws']:7.1f} {p['triangles']:10.0f}")


def print_diff(before: dict, after: dict, names: list[str], top: int):
    print('\n=== BEFORE vs AFTER ===')
    for name in names:
        b, a = before[name], after[name]
        dg = a['graphics'] - b['graphics']
        ds = a['script'] - b['script']
        dw = a['whole'] - b['whole']
        print(f"\n[{name}] gpu: {b['graphics']:.2f} -> {a['graphics']:.2f} ({dg:+.2f} ms, {100*dg/max(b['graphics'],1e-6):+.1f}%) | "
              f"script: {b['script']:.2f} -> {a['script']:.2f} ({ds:+.2f} ms, {100*ds/max(b['script'],1e-6):+.1f}%) | "
              f"whole: {b['whole']:.2f} -> {a['whole']:.2f} ({dw:+.2f} ms)")
        all_passes = sorted(set(b['passes']) | set(a['passes']),
                            key=lambda k: max(b['passes'].get(k, {}).get('ms', 0.0), a['passes'].get(k, {}).get('ms', 0.0)),
                            reverse=True)
        print(f"  {'Pass':32} {'Old GPU':>8} {'New GPU':>8} {'dGPU':>8} {'Old CPU':>8} {'New CPU':>8}")
        for pname in all_passes[:top]:
            bp = b['passes'].get(pname, {'ms': 0.0, 'cpuMs': 0.0})
            ap = a['passes'].get(pname, {'ms': 0.0, 'cpuMs': 0.0})
            print(f"  {pname:32} {bp['ms']:8.3f} {ap['ms']:8.3f} {ap['ms']-bp['ms']:+8.3f} {bp['cpuMs']:8.3f} {ap['cpuMs']:8.3f}")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    parser.add_argument('--before', type=Path)
    parser.add_argument('--scenes', nargs='+', default=['cab-noon', 'square-noon', 'saloon-noon', 'saloon-full-noon', 'saloon-still-noon', 'midnight-cab'])
    parser.add_argument('--frames', type=int, default=60)
    parser.add_argument('--warmup', type=int, default=90)
    parser.add_argument('--rounds', type=int, default=2)
    parser.add_argument('--width', type=int, default=2560)
    parser.add_argument('--height', type=int, default=1440)
    parser.add_argument('--top', type=int, default=25)
    parser.add_argument('--out', type=Path)
    parser.add_argument('--trial', action='store_true', help='Open a stage that nobody has reviewed')
    args = parser.parse_args()

    builds = ([('before', args.before)] if args.before else []) + [('after', args.web)]
    raw = {label: [] for label, _ in builds}
    for r in range(args.rounds):
        order = builds if r % 2 == 0 else list(reversed(builds))
        for label, web in order:
            print(f'Round {r + 1}/{args.rounds} [{label}] load={os.getloadavg()[0]:.2f}', flush=True)
            raw[label].append(run_build(args.stage, web, args.scenes, args.frames, args.warmup, args.width, args.height, args.trial))

    summaries = {label: summarize_rounds(rounds, args.scenes) for label, rounds in raw.items()}
    if 'before' in summaries:
        print_diff(summaries['before'], summaries['after'], args.scenes, args.top)
    else:
        print_table('after', summaries['after'], args.scenes, args.top)

    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(json.dumps({'rounds': raw, 'summary': summaries}, indent=2))
        print(f'\nWrote {args.out}')


if __name__ == '__main__':
    main()
