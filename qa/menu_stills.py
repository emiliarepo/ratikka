"""After a client build, run python3 qa/turn.py browser python3 qa/menu_stills.py with a prepared web/city."""
from argparse import ArgumentParser
from io import BytesIO
from pathlib import Path
from PIL import Image
from browser import ROOT, chromium, serve


def encode(png, path):
    image = Image.open(BytesIO(png)).convert('RGB')
    for quality in range(90, 19, -4):
        data = BytesIO()
        image.save(data, format='WEBP', quality=quality, method=5)
        if data.tell() <= 60_000:
            path.write_bytes(data.getvalue())
            print(path.name, quality, data.tell(), flush=True)
            return
    raise ValueError(f'{path} exceeds 60 KB')


def capture(page, url, output):
    page.add_init_script("""localStorage.setItem('ratikka.v1.preferences',JSON.stringify({
      live:false, muted:true, reduced:true, graphics:3, time:46800, weather:'clear', season:'summer'
    }))""")
    page.goto(url+'/?qa', wait_until='domcontentloaded')
    page.wait_for_function('window.__ratikkaSmoke', timeout=120000)
    assert page.evaluate('window.__ratikkaSmoke.startsWith("PASS")'), page.evaluate('window.__ratikkaSmoke')
    page.add_style_tag(content='body > :not(#world){display:none!important}')
    skies = page.evaluate("import('/render/helsinki.js').then(m=>m.menuSkies)")
    for shape, width, height in [('landscape', 1440, 810), ('portrait', 720, 1560)]:
        page.set_viewport_size(dict(width=width, height=height))
        for season, lights in skies.items():
            for light, (hour, weather) in lights.items():
                page.evaluate("""async prefs=>{
                    const {settings,stage}=ratikka
                    Object.assign(settings,prefs)
                    stage.resize()
                    for(let i=0;i<8;i++){
                        stage.frame(0,{})
                        await new Promise(requestAnimationFrame)
                    }
                }""", dict(time=hour*3600, season=season, weather=weather))
                suffix = ('-winter' if season=='winter' else '') + ('' if light=='day' else '-'+light)
                encode(page.screenshot(), output/f'menu-{shape}{suffix}.webp')


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--output', type=Path, default=ROOT/'web/identity')
    args = parser.parse_args()
    with serve(args.web) as base, chromium() as browser:
        capture(browser.new_page(viewport=dict(width=1440, height=810)), base, args.output)
