"""Use the planner and live finder over a railway bridge without terrain cells."""
from browser import ROOT, OUT, chromium, serve


def run(browser, url, theme, touch):
    out = OUT/'coast-map'
    out.mkdir(exist_ok=True, parents=True)
    page = browser.new_page(viewport=dict(width=390, height=844) if touch else dict(width=1344, height=836),
                            is_mobile=touch, has_touch=touch, color_scheme=theme)
    page.set_default_timeout(28000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def click(selector):
        item = page.locator(selector).first
        item.tap() if touch else item.click()

    def shot(name):
        page.wait_for_timeout(450)
        page.screenshot(path=out/f'{theme}-{name}.png')
        assert not errors, errors

    def aim(pos, metres, tap=True):
        page.evaluate('([p,m])=>ratikka.pages.map.focus(p.x,p.z,m)', [pos,metres])
        page.wait_for_timeout(420)
        if tap:
            box = page.locator('#atlas canvas').last.bounding_box()
            (page.touchscreen.tap if touch else page.mouse.click)(box['x']+box['width']/2,box['y']+box['height']/2)

    try:
        page.goto(url+'/?qa', wait_until='domcontentloaded')
        page.wait_for_selector('#load', state='hidden')
        page.wait_for_function('!!ratikka.subway')
        page.evaluate("""()=>{
          const ctx=CanvasRenderingContext2D.prototype, draw=ctx.fillText
          window.betaOnMap=[]
          ctx.fillText=function(text,...args){
            if (this.canvas.closest('#atlas') && /\\bBeta\\b/i.test(text)) window.betaOnMap.push(text)
            return draw.call(this,text,...args)
          }
        }""")
        click('[data-do=walk]:visible')
        for line in ['M1','M2','12']:
            click('#route-dir')
            beta = int(line in ('M1','M2'))
            assert page.locator(f'.line-list [data-line="{line}"] .line-beta').count()==beta
            click(f'.line-list [data-line="{line}"]')
            for n in range(2):
                key=page.evaluate('ratikka.pages.form.key')
                assert key.startswith(line+'-')
                assert page.locator('#route-dir .line-beta').count()==beta
                shot(key)
                assert not page.evaluate('window.betaOnMap'), 'Beta belongs in the line picker only'
                if line=='12':
                    aim(dict(x=2880,z=-580),2200,False)
                    shot(key+'-sea')
                if not n:
                    click('.line-swap')
        points = page.evaluate("""()=>{
          const g=ratikka.game.ground
          const b=ratikka.game.routes['12-0'].bridgeRanges.find(q=>q.name==='Kruunuvuorensilta')
          const at=d=>b.points.map(([x,,z,tx,tz])=>({x:x-tz*d,z:z+tx*d}))
          const wet=at(-34), dry=at(9.5)
          const indices=dry.map((p,i)=>i).filter(i=>{
            const p=dry[i],q=wet[i],s=g.surface(p.x,p.z),w=g.surface(q.x,q.z)
            return s.kind==='walk'&&!s.blocked&&!g.keys.has(s.tile)&&!g.keys.has(w.tile)&&w.kind==='water'
          })
          const i=indices[Math.floor(indices.length/3)]
          return {dry:dry[i],wet:wet[i],count:indices.length}
        }""")
        assert points['count']>120, points
        aim(points['dry'],130)
        shot('deck-pin')
        point=page.evaluate('ratikka.pages.form.point')
        assert point, points
        aim(points['wet'],130)
        assert page.evaluate('ratikka.pages.form.point')==point
        click('[data-do=launch]:visible')
        page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
        result=page.evaluate("""p=>{
          const {walker:w,ground:g}=ratikka.game,s=g.surface(w.x,w.z)
          return [Math.hypot(w.x-p.x,w.z-p.z),s.kind,g.keys.has(s.tile),w.y]
        }""",points['dry'])
        print(theme,points,result,flush=True)
        assert result[0]<1 and result[1:3]==['walk',False] and result[3]>5, result
        shot('walk')
        click('[data-do=map]:visible')
        aim(points['dry'],120)
        page.wait_for_selector('#find-detail button:enabled')
        shot('finder')
        click('#find-detail button:enabled')
        page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
        assert page.evaluate('p=>Math.hypot(ratikka.game.walker.x-p.x,ratikka.game.walker.z-p.z)<1',points['dry'])
        assert not errors, errors
    finally:
        page.close()


if __name__ == '__main__':
    with serve(ROOT/'web') as host, chromium() as browser:
        run(browser,host,'light',False)
        run(browser,host,'dark',True)
