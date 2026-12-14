"""Render both sides and both walks with fixed city update steps."""
from stage import INIT, OUT, PAGE, ROOT, chromium, serve

VIEWS = {
    'north': ((19, -33, 29.5), (19, 0, 34)),
    'south': ((21, 33, 29.5), (20, 0, 34)),
    'eastbound': ((3, -5, 34.48), (34, -5, 34.48)),
    'westbound': ((37, 5, 34.48), (3, 5, 34.48)),
}


def main():
    out = OUT/'opastinsilta'
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as browser:
        page = browser.new_page(viewport=dict(width=640, height=360))
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route(url+'/kit', lambda route: route.fulfill(body=PAGE, content_type='text/html'))
        page.goto(url+'/kit')
        page.evaluate(INIT)
        x, z, u, v, *_ = page.evaluate("r.paths.crossings.find(d=>d.way==='w358243282').axis")

        def world(s, t, h):
            return [x+s*u-t*v, h, z+s*v+t*u]

        for name, (eye, aim) in VIEWS.items():
            for hz in (15, 60):
                page.evaluate("""async ([a,b,hz])=>{
                  await capture([a,b,54,14,'summer','clear'])
                  const {city,eye,T,ctx,display,scene}=r
                  const forward=eye.getWorldDirection(new T.Vector3)
                  for(let i=1;i<=hz/5;i++){
                    ctx.time=80+i/hz
                    city.update(eye,forward,ctx)
                    display.render(scene,eye)
                  }
                }""", [world(*eye), world(*aim), hz])
                page.screenshot(path=str(out/f'{name}-{hz}.png'))
        if errors:
            raise RuntimeError(errors)
        print(out)


if __name__ == '__main__':
    main()
