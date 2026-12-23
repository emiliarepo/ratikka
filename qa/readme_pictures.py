"""Capture the six README postcards on a pinned regional city at Ultra quality.

Run .venv/bin/python -m qa.readme_pictures STAGE [--web web] [--out docs/images] [names...]
"""
from argparse import ArgumentParser
import base64
import io
from pathlib import Path

from PIL import Image
from qa.browser import ROOT, chromium
from qa.regional_rooms import expose_player
from qa.regional_selector import pinned_city

WIDTH = 1600
HEIGHT = 900
JPEG_QUALITY = 84

SHOTS = {
    'bridge': ('shootRelative', dict(
        key='12-0', at=4155, hour=20.85, season='summer', weather='clouds',
        along=42, right=30.0, up=5.5, aimAlong=-55, aimRight=-4.2, aimUp=30.0,
        fov=44, frames=40)),
    'train': ('shootRelative', dict(
        key='I-0', at=115, hour=19.2, season='summer', weather='clouds',
        along=52, right=-14.0, up=3.2, aimAlong=-10, aimRight=2.0, aimUp=3.8,
        fov=44, frames=45)),
    'snow': ('shootRelative', dict(
        key='12-0', at=5405, hour=13.2, season='winter', weather='clear',
        along=23, right=-8.0, up=2.1, aimAlong=-4, aimRight=0.9, aimUp=2.2,
        fov=43, frames=150)),
    'rain': ('shootRelative', dict(
        key='4-0', at=2576, hour=22.1, season='autumn', weather='rain',
        stock='valmet', number=109,
        along=21, right=5.0, up=2.4, aimAlong=-10, aimRight=-0.8, aimUp=2.6,
        fov=46, frames=50, speed=5)),
    'cab': ('shootCabDrive', dict(
        key='4-0', startAt=1686, hour=22.45, season='autumn', weather='rain',
        stock='valmet', number=109, pitch=-0.055, fov=56,
        driveSteps=225, power=0.52)),
    'inspectors': ('shootInspectors', dict(
        line='M1', stationName='Urheilupuisto', direction=0,
        timeSec=22 * 3600 + 1800, frac=0.69, doorPick=0.2)),
}

INSTALL = """() => {
  const a = window.player, s = a.stage, g = a.game;
  a.interrupted = true;
  a.loading = true;
  a.playing = false;

  const setQuality = (season, weather) => {
    Object.assign(a.settings, {
      live: false, quality: 2, ultra: true,
      season, weather, resolution: 1,
      shadows: true, optics: true, reflections: true, reduced: true,
    });
    s.resize();
  };

  const snap = () => {
    const gl = s.gl;
    if (gl.getError() || s.city.failed.size) throw Error('WebGL or city tile error');
    return s.display.domElement.toDataURL('image/png').split(',')[1];
  };

  window.shootRelative = async (opts) => {
    const {
      key, at, hour, season, weather, stock, number,
      along, right, up, aimAlong, aimRight, aimUp, fov,
      frames = 45, speed = 0,
    } = opts;
    setQuality(season, weather);
    a.tickets.reset();
    s.lens.free = null;
    await s.prepare({
      mode: 'drive', key, time: hour * 3600, s: at, view: 'exterior',
      ...(stock ? { stock } : {}), ...(number ? { number } : {}),
    });
    const p = g.routes[key].pose(at);
    const rx = -p.tz, rz = p.tx;
    const ex = p.x + p.tx * along + rx * right;
    const ez = p.z + p.tz * along + rz * right;
    const ey = p.y + up;
    const ax = p.x + p.tx * aimAlong + rx * aimRight;
    const az = p.z + p.tz * aimAlong + rz * aimRight;
    const ay = p.y + aimUp;
    const d = Math.hypot(ax - ex, az - ez);
    await s.city.prepare({ x: ex, z: ez, tx: (ax - ex) / d, tz: (az - ez) / d }, () => {}, true);
    s.lens.fly({ x: ex, y: ey, z: ez, pitch: Math.atan2(ay - ey, d), yaw: Math.atan2(ex - ax, ez - az), fov });
    for (let i = 1; i <= frames; i++) {
      g.train.s = speed ? at + speed * (i - frames) / 60 : at;
      s.frame(1 / 60, {});
    }
    return snap();
  };

  window.shootCabDrive = async (opts) => {
    const { key, startAt, hour, season, weather, stock, number, pitch = -0.055, fov = 56, driveSteps = 225, power = 0.52 } = opts;
    setQuality(season, weather);
    a.tickets.reset();
    s.lens.free = null;
    a.settings.fov = fov;
    await s.prepare({
      mode: 'drive', key, time: hour * 3600, s: startAt, view: 'cab',
      ...(stock ? { stock } : {}), ...(number ? { number } : {}),
    });
    if (g.train.open) g.train.toggleDoors();
    s.lens.yaw = 0;
    s.lens.pitch = pitch;
    for (let i = 0; i < driveSteps; i++) {
      s.frame(1 / 60, { power: g.train.speed < 7.8 ? power : 0 });
    }
    return snap();
  };

  window.shootInspectors = async ({ line, stationName, direction = 0, timeSec = 22 * 3600 + 1800, frac = 0.69, doorPick = 0.2 }) => {
    setQuality('summer', 'clear');
    a.settings.reduced = false;
    a.settings.inspectors = true;
    a.settings.captions = false;
    const pair = a.subway.service.forLine(line);
    const stIdx = pair[direction].stations.findIndex(st => st.fi === stationName);
    if (stIdx < 0) throw Error('Unknown Metro station ' + stationName);
    a.loading = false;
    a.subway.launch({ mode: 'ride', line, direction, index: stIdx, time: timeSec });
    const deadline = performance.now() + 30000;
    while ((a.loading || !a.metro) && performance.now() < deadline) {
      await new Promise(r => setTimeout(r, 50));
    }
    if (!a.metro) throw Error('Metro did not start');
    const w = a.metro, j = w.journey;
    for (let i = 0; i < 600 && !(j.train && j.train.doors > 0.95); i++) {
      j.advance(1 / 15, {});
    }
    const { metroVehicle } = await import('/scene/inspectors/vehicle.js');
    const v = metroVehicle(w);
    const side = v.now.open;
    const doors = v.cabin.doors.filter(d => d.side === side && d.z >= v.cabin.reach[0] && d.z <= v.cabin.reach[1]);
    j.rider.z = doors[Math.min(doors.length - 1, Math.floor(doors.length * doorPick))].z;
    j.rider.x = 0;
    const exit = v.throwOut('summer');
    a.tickets.leave(exit, a.tickets.crew(v));
    const duration = Math.max(1.6, 2 * exit.length / 6.4);
    const targetTime = duration * frac;
    const steps = Math.max(1, Math.round(targetTime * 30));
    for (let i = 0; i < steps; i++) {
      w.render(s.display, targetTime / steps, false);
      await new Promise(requestAnimationFrame);
    }
    // Three leaves people out while the browser still builds their shader.
    const patience = performance.now() + 10000;
    do {
      await new Promise(requestAnimationFrame);
      w.render(s.display, 0, false);
    } while (s.display.missed && performance.now() < patience);
    const pixels = snap();
    a.tickets.reset();
    a.subway.end();
    a.loading = true;
    a.playing = false;
    return pixels;
  };
  return true;
}"""


def capture(stage, web, out, names):
    out.mkdir(parents=True, exist_ok=True)
    errors = []
    with pinned_city(stage, web) as url, chromium() as browser:
        page = browser.new_page(viewport={'width': WIDTH, 'height': HEIGHT}, device_scale_factor=1)
        page.set_default_timeout(240000)
        page.add_init_script('(() => { let s = 42; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; })();')
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        expose_player(page)
        page.goto(url, wait_until='commit')
        page.wait_for_function('window.player?.subway?.cityJourney')
        page.evaluate(INSTALL)
        for name in names:
            fn, arg = SHOTS[name]
            b64_png = page.evaluate(f'arg => window.{fn}(arg)', arg)
            im = Image.open(io.BytesIO(base64.b64decode(b64_png))).convert('RGB')
            dest = out / f'{name}.jpg'
            im.save(dest, format='JPEG', quality=JPEG_QUALITY, optimize=True, progressive=True)
            print(f'{dest}: {im.size[0]}x{im.size[1]} {dest.stat().st_size // 1024} KB', flush=True)
    assert not errors, errors[:5]


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('names', nargs='*', choices=[*SHOTS, []], default=[])
    parser.add_argument('--web', type=Path, default=ROOT / 'web')
    parser.add_argument('--out', type=Path, default=ROOT / 'docs/images')
    args = parser.parse_args()
    capture(args.stage.resolve(), args.web.resolve(), args.out.resolve(), args.names or list(SHOTS))


if __name__ == '__main__':
    main()
