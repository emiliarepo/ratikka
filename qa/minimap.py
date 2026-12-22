"""Check the minimap in every way of travelling, and take its pictures.

    .venv/bin/python -m qa.minimap STAGE layout    corner, sizes, settings, full map
    .venv/bin/python -m qa.minimap STAGE pictures  a computer by day, at night and underground
    .venv/bin/python -m qa.minimap STAGE tablet    the same on an upright and a wide tablet
    .venv/bin/python -m qa.minimap STAGE cost      script time per frame
    .venv/bin/python -m qa.minimap STAGE phone     nothing is fetched or drawn
"""
import argparse
from contextlib import contextmanager
import json
from pathlib import Path

from playwright.sync_api import sync_playwright

from qa.regional_rooms import expose_player
from qa.regional_selector import ROOT, chromium, pinned_city

SIZES = [(744, 1133), (820, 1180), (1024, 768), (1180, 820), (1366, 768), (1920, 1080), (1024, 600)]
TRAM = dict(mode='drive', key='12-0', index=3, time=46800)
TRIPS = {
    'cab': (TRAM, 'cab'),
    'chase': (TRAM, 'chase'),
    'night': ({**TRAM, 'time': 82800}, 'chase'),
    'ride': ({**TRAM, 'mode': 'ride'}, 'saloon'),
    'walk': (dict(mode='walk', key='12-0', index=3, time=46800), None),
    'walk-night': (dict(mode='walk', key='12-0', index=3, time=82800), None),
    'train': (dict(mode='drive', key='P-0', index=6, time=46800), 'chase'),
}
METRO = {
    'metro-ride': dict(mode='ride', index=8, direction=0, time=46800),
    'metro-drive': dict(mode='drive', index=8, direction=0, time=46800),
    'metro-walk': dict(mode='walk', index=8, direction=0, time=46800),
}
# Everything the map must leave free, in whatever state it is in.
CLASH = """()=>{
  const seen=n=>n&&n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden'
  // The end of a trip and a shift each add a card.
  document.getElementById('card-stats').innerHTML='<div><dt>Stops</dt><dd>24/24</dd></div><div><dt>Hard brakes</dt><dd>12</dd></div><div><dt>Overspeed</dt><dd>120 s</dd></div>'
  document.getElementById('shift').textContent='Trip 3 of 12 · Leave in 12 min 34 s'
  for(const id of ['scorecard','shift'])document.getElementById(id).hidden=false
  const map=document.getElementById('minimap'),m=map.getBoundingClientRect(),out=[]
  if(!seen(map))return ['minimap is missing']
  if(m.left<0||m.top<0||m.right>innerWidth||m.bottom>innerHeight)out.push('off screen')
  for(const id of ['hud-station','scorecard','shift','hud-tools','gauge','context','performance','joystick','pedals','touch-doors','speech-caption','notice']){
    const n=document.getElementById(id)
    if(!seen(n))continue
    const r=n.getBoundingClientRect()
    if(r.width&&r.left<m.right+3&&r.right>m.left-3&&r.top<m.bottom+3&&r.bottom>m.top-3)out.push(id)
  }
  for(const n of document.querySelectorAll('#touch .fixed'))if(seen(n)&&n.getBoundingClientRect().top<m.bottom&&n.getBoundingClientRect().right>m.left)out.push('touch buttons')
  return out
}"""


# Set by --small: the game then believes that its city has the file.
SMALL = None


def open_page(browser, url, errors, asked=None, **shape):
    page = browser.new_page(**shape)
    page.set_default_timeout(120000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if 'inimap' in m.text else None)
    if asked is not None:
        page.on('request', lambda r: asked.append(r.url))
    expose_player(page)
    page.goto(url, wait_until='commit')
    page.wait_for_function('window.player?.subway?.cityJourney&&document.getElementById("load").hidden')
    if SMALL:
        page.evaluate("player.stage.city.meta.extras=[...player.stage.city.meta.extras??[],'minimap.rc']")
    # No notice, inspector or new sky may differ between two runs.
    page.evaluate("player.setting('live',false);player.setting('season','summer');player.setting('weather','clear');player.setting('inspectors',false)")
    return page


def travel(page, name):
    if name in METRO:
        page.evaluate('start=>{player.subway.launch(start)}', METRO[name])
        page.wait_for_function('player.metro&&player.playing&&!player.loading')
    else:
        start, view = TRIPS[name]
        page.evaluate("""async ([start,view])=>{
          await player.start(start)
          if(view)player.stage.lens.choose(player.game,view)
          player.hud.refresh()
        }""", [start, view])
        page.wait_for_function('player.playing&&!player.loading')


def drawn(page):
    """Wait for ground under the map: the picture that belongs to the place shown."""
    page.wait_for_function("""()=>{
      const m=player.minimap.map
      return m?.picture&&!m.asked&&!m.stale&&m.picture.frame.under===m.under&&m.picture.frame.hero===(m.hero??'')
    }""")


def layout(browser, url, errors, out):
    page = open_page(browser, url, errors, viewport=dict(width=1440, height=900))
    page.evaluate("player.setting('fps',true)")
    count = 0
    for name in [*TRIPS, *METRO]:
        if name.endswith('night'):
            continue
        travel(page, name)
        drawn(page)
        for touch in (False, True):
            page.evaluate("""touch=>{player.setting('touch',touch);player.hud.refresh()
              const say=(id,text)=>{const n=document.getElementById(id);n.hidden=false;n.textContent=text}
              say('speech-caption','Seuraava pysäkki Kauppakorkeakoulut, nästa hållplats Handelshögskolorna, and then a long remark')
              say('notice','The car blocks the track. Ring the bell, then report it to the traffic control centre.')}""", touch)
            page.wait_for_timeout(550)
            for w, h in SIZES:
                page.set_viewport_size(dict(width=w, height=h))
                clash = page.evaluate(CLASH)
                assert not clash, (name, touch, w, h, clash)
                count += 1
    print(count, 'layouts clear', flush=True)

    page.set_viewport_size(dict(width=1440, height=900))
    page.evaluate("player.setting('touch',false)")
    travel(page, 'chase')
    travel(page, 'metro-ride')
    page.click('#minimap')
    page.wait_for_selector('#atlas canvas', state='visible')
    page.wait_for_timeout(1500)
    page.screenshot(path=out/'metro-full-map.png')
    page.keyboard.press('Escape')
    page.wait_for_selector('#minimap', state='visible')
    travel(page, 'chase')
    label = page.get_attribute('#minimap', 'aria-label')
    print(label)
    assert 'line 12' in label and 'next stop' in label and 'facing' in label
    page.click('#minimap')
    page.wait_for_selector('#atlas canvas', state='visible')
    assert page.locator('#minimap').is_hidden()
    page.keyboard.press('KeyM')
    page.wait_for_selector('#minimap', state='visible')
    # The View button of a gamepad opens and closes the map like M.
    page.evaluate("""()=>{window.held=-1
      navigator.getGamepads=()=>[{mapping:'standard',id:'qa',index:0,connected:true,axes:[0,0,0,0],timestamp:performance.now(),
        buttons:Array.from({length:17},(_,i)=>({pressed:i===held,touched:i===held,value:+(i===held)}))}]}""")
    page.wait_for_timeout(300)
    for state in ('hidden', 'visible'):
        page.evaluate('held=8')
        page.wait_for_timeout(200)
        page.evaluate('held=-1')
        page.wait_for_selector('#minimap', state=state)
        page.wait_for_timeout(200)
    page.evaluate('navigator.getGamepads=()=>[]')
    page.keyboard.press('KeyH')
    assert page.locator('#minimap').is_hidden(), 'hidden interface'
    page.keyboard.press('KeyH')
    page.keyboard.press('KeyN')
    page.wait_for_timeout(300)
    assert page.locator('#minimap').is_hidden(), 'photo mode'
    page.keyboard.press('KeyN')
    page.wait_for_selector('#minimap', state='visible')
    for size in ((600, 900), (900, 500)):
        page.set_viewport_size(dict(width=size[0], height=size[1]))
        page.wait_for_timeout(250)
        assert not page.locator('#minimap').count(), size
    page.set_viewport_size(dict(width=1440, height=900))
    page.wait_for_selector('#minimap', state='visible')
    page.evaluate("player.open('settings')")
    page.click('[data-tab=display]')
    page.locator('.switch', has=page.locator('[data-setting=minimap]')).click()
    page.evaluate('player.play()')
    page.wait_for_timeout(250)
    assert not page.locator('#minimap').count(), 'switched off'
    print('full map, hidden interface, the gamepad, photo mode, small windows and the setting passed')


def pictures(browser, url, errors, out, names, prefix, **shape):
    page = open_page(browser, url, errors, **shape)
    for name in names:
        travel(page, name)
        drawn(page)
        page.wait_for_timeout(2500)
        drawn(page)
        file = out/f'{prefix}-{name}.png'
        page.screenshot(path=file)
        print(file, page.get_attribute('#minimap', 'aria-label'), flush=True)


@contextmanager
def webkit():
    with sync_playwright() as pw:
        browser = pw.webkit.launch()
        try:
            yield browser
        finally:
            browser.close()


COST = """async seconds=>{
  const m=player.minimap,update=m.update,times=[],frames=[]
  m.update=function(dt){const t=performance.now();update.call(this,dt);times.push(performance.now()-t)}
  const end=performance.now()+seconds*1000
  let last=performance.now()
  while(performance.now()<end){const t=await new Promise(requestAnimationFrame);frames.push(t-last);last=t}
  delete m.update
  const sorted=times.slice().sort((a,b)=>a-b),at=f=>+sorted[Math.floor((sorted.length-1)*f)].toFixed(3)
  // Frames here are slower than on a free computer, so also price a steady 60 a second.
  const busy=times.reduce((a,b)=>a+b,0)
  return {frames:times.length,meanMs:+(busy/times.length).toFixed(4),at60Ms:+(busy/seconds/60).toFixed(4),p95:at(.95),p99:at(.99),max:at(1)}
}"""


# Switch the map off and on again, and watch for a frame it holds up.
SETUP = """async ()=>{
  const m=player.minimap,wait=()=>new Promise(requestAnimationFrame)
  player.setting('minimap',false);await wait();await wait()
  const Minimap=(await import(new URL('./ui/map/mini.js',document.querySelector('script[src*="main.js"]').src).href)).Minimap
  const t=performance.now();m.map=new Minimap(player);const startMs=+(performance.now()-t).toFixed(2)
  player.setting('minimap',true)
  // The lines are ready first, and then the streets.
  const ready=[]
  await new Promise(done=>m.map.worker.addEventListener('message',e=>{
    if('ready' in e.data&&ready.push(Math.round(performance.now()-t))===2)done()}))
  return {startMs,linesMs:ready[0],streetsMs:ready[1]}
}"""


def cost(browser, url, errors, out):
    page = open_page(browser, url, errors, viewport=dict(width=1440, height=900), device_scale_factor=2)
    # The rest of the game at its lightest: only the map's own script time counts here.
    page.evaluate("player.setting('quality',0);player.setting('resolution',.55)")
    for name in ('chase', 'walk', 'metro-ride'):
        travel(page, name)
        drawn(page)
        if name == 'chase':
            print('setup', json.dumps(page.evaluate(SETUP)), flush=True)
            drawn(page)
            page.keyboard.down('KeyW')
        print(name, json.dumps(page.evaluate(COST, 9)), flush=True)
        page.keyboard.up('KeyW')


def phone(browser, url, errors, out):
    for shape in (dict(width=390, height=844), dict(width=932, height=430)):
        asked = []
        page = open_page(browser, url, errors, asked, viewport=shape, is_mobile=True, has_touch=True, device_scale_factor=2)
        travel(page, 'chase')
        page.wait_for_timeout(6000)
        assert not page.locator('#minimap').count()
        assert not [u for u in asked if '/map/mini' in u]
        page.evaluate("player.open('settings')")
        page.click('[data-tab=display]')
        assert not page.locator('[data-setting=minimap]').count()
        page.screenshot(path=out/f'phone-{shape["width"]}.png')
        page.close()
    print('phones fetch nothing')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('part', choices=['layout', 'pictures', 'tablet', 'cost', 'phone'])
    parser.add_argument('--out', type=Path, default=ROOT/'.local/minimap')
    parser.add_argument('--only', nargs='*')
    parser.add_argument('--engine', choices=['chromium', 'webkit'], default='chromium')
    parser.add_argument('--small', type=Path, help='a minimap.rc from compiler.minimap, before a city has it')
    args = parser.parse_args()
    SMALL = args.small
    args.out.mkdir(parents=True, exist_ok=True)
    errors = []
    with pinned_city(args.stage, ROOT/'web', SMALL) as url, (webkit if args.engine == 'webkit' else chromium)() as browser:
        names = (f'{args.engine}-' if args.engine != 'chromium' else '')+('small-' if SMALL else '')
        if args.part == 'pictures':
            pictures(browser, url, errors, args.out, args.only or [*TRIPS, 'metro-ride', 'metro-walk'], names+'computer',
                     viewport=dict(width=1440, height=900))
        elif args.part == 'tablet':
            trips = args.only or ['cab', 'walk-night', 'metro-ride']
            for label, w, h in (('upright', 820, 1180), ('wide', 1180, 820)):
                pictures(browser, url, errors, args.out, trips, names+'tablet-'+label, viewport=dict(width=w, height=h),
                         is_mobile=True, has_touch=True, device_scale_factor=2)
        else:
            globals()[args.part](browser, url, errors, args.out)
    assert not errors, errors[:5]
