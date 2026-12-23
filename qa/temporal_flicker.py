"""Compare rendered shadow and map frames. Run python -m qa.temporal_flicker [web]."""
import json
import sys

from qa.browser import chromium, serve
from qa.graphics import REPEAT, install
from qa.trip import go


# Compare packed RGBA pixels in the browser so only counts cross Playwright.
COMPARE = """async () => {
  function changed(a,b) {
    if(!a.length || a.length!==b.length) throw Error('Incompatible frames')
    let count=0
    for(let i=0;i<a.length;i++) if(a[i]!==b[i]) count++
    return count
  }
"""

SHADOWS = COMPARE + """
  const app = window.ratikka, stage = app.stage
  const {display, optics, game} = stage
  app.loading = true
  Object.assign(app.settings, {quality:2, shadows:true, resolution:1, reduced:false,
    optics:true, reflections:false, season:'summer', weather:'clear'})
  stage.resize()
  const capture=()=>new Uint32Array(graphics.pixels(display).buffer)
  const results=[]
  async function sample(key,view,hz) {
    const rear=key==='rear'
    await stage.prepare(rear?{mode:'menu'}:{mode:'drive',key,time:43200,s:100,view})
    if(rear) stage.frame(29,{})
    else {
      game.train.speed=9
      game.train.holding=false
    }
    const shadow=display.shadowMap
    const start=game.train.s
    // The shadows of distant streets follow a jump after 20 pictures, see render/optics/distance.ts.
    for(let i=0;i<24;i++) stage.frame(1/hz,{})
    function compare() {
      const actual=capture()
      const draw=()=>{display.beginFrame();shadow.autoUpdate=true;optics.render(stage.ctx,2)}
      draw()
      const fresh=capture()
      draw()
      return {delta:changed(actual,fresh), repeat:changed(fresh,capture())}
    }
    const frames=[]
    for(let i=0;i<7;i++) {
      stage.frame(1/hz,{})
      frames.push(compare())
    }
    // Hold the previous caster pose for one frame to reproduce stale shadows.
    const pace=rest=>Object.defineProperty(shadow,'autoUpdate',{configurable:true,enumerable:true,...rest})
    pace({get:()=>false,set(){}})
    try { stage.frame(1/hz,{}) } finally { pace({value:true,writable:true}) }
    const stale=compare()
    results.push({key,view,hz,moved:game.train.s-start,stale:stale.delta,
      repeat:Math.max(stale.repeat,...frames.map(f=>f.repeat)),
      delta:Math.max(...frames.map(f=>f.delta))})
  }
  for(const hz of [15,60]) {
    await sample('rear','title',hz)
    for(const key of ['12-0','12-1']) for(const view of ['exterior','chase'])
      await sample(key,view,hz)
  }
  return results
}"""


def check_map(page):
    page.evaluate("""() => {
      const proto=CanvasRenderingContext2D.prototype, draw=proto.drawImage
      proto.drawImage=function(source,...args) {
        if(this.canvas.closest('#atlas') && source instanceof HTMLCanvasElement)
          window.atlasReady=true
        return draw.call(this,source,...args)
      }
    }""")

    def click(action):
        page.locator(f'[data-do="{action}"]:visible').first.click()

    click("trip")
    page.evaluate("""() => {
      ratikka.pages.form.key='12-0'
      ratikka.pages.form.index=0
      ratikka.pages.trip.render()
    }""")
    go(page, "drive")
    page.wait_for_function("!ratikka.loading && ratikka.game.mode==='drive'")
    click("map")
    page.wait_for_function("window.atlasReady")
    result = page.evaluate(COMPARE + """
      await document.fonts.ready
      const [base,live]=document.querySelectorAll('#atlas canvas')
      async function frame(key) {
        if(typeof key==='number') {
          const r=live.getBoundingClientRect()
          live.dispatchEvent(new WheelEvent('wheel',{deltaY:key,cancelable:true,
            clientX:r.left+r.width/2,clientY:r.top+r.height/2}))
        } else live.dispatchEvent(new KeyboardEvent('keydown',{key,cancelable:true}))
        await new Promise(requestAnimationFrame)
        const pixels=base.getContext('2d').getImageData(0,0,base.width,base.height)
        return new Uint32Array(pixels.data.buffer)
      }
      const original=await frame('Home')
      const repeat=await frame('Home')
      const zoom=await frame('+')
      const back=await frame('-')
      const secondZoom=await frame('+')
      const wheel=await frame(-80)
      const wheelBack=await frame(80)
      return {repeat:changed(original,repeat),zoom:changed(original,zoom),
        back:changed(original,back),secondZoom:changed(zoom,secondZoom),
        wheel:changed(zoom,wheel),wheelBack:changed(zoom,wheelBack)}
    }""")
    click("back")
    return result


def run(web):
    with serve(web) as url, chromium() as browser:
        page = browser.new_page(viewport={"width": 960, "height": 540})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        install(page)
        page.goto(url + "/?qa&line=12", wait_until="domcontentloaded")
        page.wait_for_function("window.ratikka?.stage && !ratikka.loading")
        atlas = check_map(page)
        shadows = page.evaluate(SHADOWS)
        print(json.dumps({"atlas": atlas, "shadows": shadows}, indent=2))
        assert atlas["zoom"] > 0 and atlas["wheel"] > 0, atlas
        assert atlas["repeat"] == atlas["back"] == atlas["secondZoom"] == atlas["wheelBack"] == 0, atlas
        for row in shadows:
            # Repeated draws differ by a few pixels, see qa/graphics.py. A stale shadow must stand out.
            noise = max(row["repeat"], row["delta"])
            assert row["moved"] > 0 and row["stale"] >= max(256, 3*noise), row
            assert noise <= 960*540/REPEAT, row
        assert not errors, errors


if __name__ == "__main__":
    run(sys.argv[1] if len(sys.argv) > 1 else "web")
