"""Exercise the city map with the real Pages, Session and city files, without the 3D stage."""
from browser import ROOT, OUT, serve, sync_playwright


def run(browser, url, touch):
    page = browser.new_page(viewport=dict(width=390 if touch else 1280, height=844),
                            is_mobile=touch, has_touch=touch, device_scale_factor=3 if touch else 1)
    page.set_default_timeout(6000)
    errors, fallback = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: fallback.append(r.url) if r.url.endswith('map.webp') else None)
    html = (ROOT/'web/index.html').read_text().replace('<script type="module" src="../main.js"></script>', '')
    page.route(url+'/', lambda r: r.fulfill(content_type='text/html', body=html))
    page.goto(url+'/')
    page.evaluate("""async () => {
      const context=CanvasRenderingContext2D.prototype,draw=context.drawImage
      context.drawImage=function(image,...args){
        if(this.canvas.closest('#atlas')&&image instanceof HTMLCanvasElement)window.atlasBuffer=image
        return draw.call(this,image,...args)
      }
      const [{file},{routesFrom},{dutyRoutes,DutyTable},{Session},{Ground},{fitBridges,section},{Pages}] =
        await Promise.all(['town/ground/files','core/route','travel/duties','travel/session','town/ground/spatial',
          'town/bridges/index','ui/pages'].map(p=>import('/'+p+'.js')))
      const [meta,paths,network,timetable]=await Promise.all(
        ['city.json','paths.rc','network.rc','timetable.rc'].map(file))
      paths.bridges=fitBridges(paths.bridges,paths.routes)
      const routes=dutyRoutes(routesFrom(paths),paths.turns)
      const table=new DutyTable(routes,timetable,paths.turns)
      const game=new Session(routes,table,new Ground(meta,paths,section))
      game.clock=17*3600+32*60
      game.refresh()
      document.querySelector('#load').hidden=true
      window.pages=new Pages({stage:{meta,routes,network,table,game}})
      pages.show('map')
    }""")

    def click(selector):
        item = page.locator(selector).first
        item.tap() if touch else item.click()

    try:
        # A decoded atlas paints non-paper land/water across the map.
        page.wait_for_function("""()=>{
          const c=document.querySelector('#atlas canvas'),g=c.getContext('2d')
          return g.getImageData(0,0,c.width,c.height).data.some((v,i,a)=>
            i%4===0&&v===179&&a[i+1]===217&&a[i+2]===220)
        }""")
        sizes = page.evaluate("""async()=>{
          const layers=[...document.querySelectorAll('#atlas canvas'),window.atlasBuffer]
          const pixels=()=>layers.map(c=>c.width*c.height)
          const shown=pixels()
          pages.map.hide()
          await new Promise(requestAnimationFrame)
          const hidden=pixels()
          pages.map.show({frame:'keep'})
          await new Promise(requestAnimationFrame)
          return {shown,hidden,reopened:pixels()}
        }""")
        print('map pixels',sizes,flush=True)
        assert all(sizes['shown']) and sizes['shown']==sizes['reopened']
        assert not any(sizes['hidden'])
        # Check the rendered winding rule independently of the lookup used by taps.
        page.evaluate("""async()=>{
          const {coverage}=await import('/ui/map/atlas.js')
          const {SIZE,cellKey}=await import('/town/ground/spatial.js')
          const c=document.createElement('canvas').getContext('2d')
          const screen=(x,z)=>[x*.07+95,z*.07+113]
          for(const keys of [pages.stage.meta.cells,
            ['-1_-1','0_-1','1_-1','-1_0','1_0','-1_1','0_1','1_1','2_2','4_4']]){
            const area=coverage(keys),path=area.path({screen}),cells=new Set(keys)
            const [l,t,r,b]=area.bounds
            for(let x=l-SIZE/2;x<=r+SIZE/2;x+=SIZE)for(let z=t-SIZE/2;z<=b+SIZE/2;z+=SIZE){
              const expected=cells.has(cellKey(x,z))
              if(c.isPointInPath(path,...screen(x,z),'evenodd')!==expected||area.contains(x,z)!==expected)
                throw Error('Map mismatch at '+cellKey(x,z))
            }
          }
        }""")
        # Tap just inside a missing tile adjacent to installed ground. A raw pin
        # there must not trigger a landing probe or a stale navigation action.
        gap = page.evaluate("""async()=>{
          const {SIZE}=await import('/town/ground/spatial.js')
          const cells=pages.g.ground.keys
          for(const key of cells){
            const [x,z]=key.split('_').map(Number)
            if(!cells.has((x+1)+'_'+z)&&cells.has((x+2)+'_'+z)){
              pages.map.focus((x+1.5)*SIZE,(z+.5)*SIZE,100)
              return true
            }
          }
          return false
        }""")
        if gap:
            page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            box = page.locator('#atlas canvas').last.bounding_box()
            (page.touchscreen.tap if touch else page.mouse.click)(
                box['x']+box['width']/2,box['y']+box['height']/2)
            assert page.evaluate('pages.finder.selected===null')
        click('#find-dir')
        click('.line-network')
        assert page.get_attribute('#find-dir','value') == ''
        # Five playable lines share three quick buttons. Use the directory
        # so the test is independent of which lines appear in that strip.
        click('#find-dir')
        click('.line-book[open] [data-key="12-0"]')
        assert page.get_attribute('#find-dir','value') == '12-0'
        click('.line-swap')
        assert page.get_attribute('#find-dir','value') == '12-1'
        click('#find-me')
        page.fill('#find-place', 'H0303')
        click('.find-row')
        page.wait_for_selector('#find-detail button:enabled')
        click('.connections')
        click('.line-list [data-key^="3-"]')
        assert page.get_attribute('#find-dir','value').startswith('3-')
        click('#find-me')
        page.fill('#find-place', '')
        if touch:
            click('#map-sheet')
            assert page.get_attribute('#map-sheet','aria-expanded') == 'false'
        keys = ['12-0','12-1']
        if page.evaluate('!!pages.stage.routes["15-0"]'):
            keys += ['15-0','15-1']
        for key in keys:
            uid = page.evaluate("""key=>{
              const car=pages.finder.cars.find(c=>c.dir.key===key&&Math.hypot(
                c.x-pages.g.pose.x,c.z-pages.g.pose.z)>100)
              pages.map.line(car.dir.line,key)
              pages.map.focus(car.x,car.z,260)
              return car.entry.uid
            }""", key)
            page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))")
            box = page.locator('#atlas canvas').last.bounding_box()
            (page.touchscreen.tap if touch else page.mouse.click)(
                box['x']+box['width']/2,box['y']+box['height']/2)
            assert page.evaluate('pages.finder.selected?.entry?.uid') == uid
        OUT.mkdir(exist_ok=True, parents=True)
        page.screenshot(path=OUT/('kartasto-touch.png' if touch else 'kartasto-desktop.png'))
        assert not fallback, fallback
        print('touch' if touch else 'desktop', 'passed')
    finally:
        page.close()
        assert not errors, errors


if __name__ == '__main__':
    with serve(ROOT/'web') as url, sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chromium',headless=True)
        for touch in (False, True):
            run(browser,url,touch)
        browser.close()
