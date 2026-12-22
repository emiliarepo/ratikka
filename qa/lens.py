"""Headless Bird and Controls integration against local browser modules."""
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

WEB = Path(__file__).resolve().parents[1] / "web"
HTML = """<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="/ui/tokens.css"><link rel="stylesheet" href="/ui/style.css"><link rel="stylesheet" href="/ui/hud.css">
<link rel="stylesheet" href="/ui/photo/style.css">
<script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script>
<canvas id="world" tabindex="-1"></canvas><section id="touch" hidden></section>
<section id="notice"></section>"""
SETUP = """async touch=>{
  const {Bird}=await import('/ui/photo/index.js')
  const {Controls}=await import('/ui/controls.js')
  const {Lens}=await import('/scene/lens.js')
  const {PerspectiveCamera}=await import('three')
  const {createSoundscape}=await import('/audio/index.js')
  const camera=new PerspectiveCamera()
  const ground={meta:{sea:0,bounds:[-900,-900,900,900]},tiles:new Map(),surface:()=>({y:0})}
  const lens=new Lens(camera,ground)
  const game={mode:'drive',pose:{x:0,y:0,z:0,tx:1,tz:0},paused:false}
  const settings={touch,fov:66,reduced:true,sensitivity:1}
  const stage={lens,game,camera,sound:createSoundscape(),display:{domElement:document.querySelector('canvas')},
    city:{ground,async prepare(p){app.returned=p.toArray();throw Error('offline')}}}
  const app={stage,game,settings,playing:true,hidden:false,loading:false,
    save(){this.saved=true},pages:{hide(){this.type=''}},open(page){this.pages.type=page},
    action(name){return lens.bird.action(name)},hud:{refresh(){app.input.draw()}}}
  app.input=new Controls(app)
  document.addEventListener('click',e=>{
    const button=e.target.closest('[data-do]')
    if(button)app.action(button.dataset.do)
  })
  window.app=app
  window.bird=new Bird(app)
  window.step=()=>lens.update(game,{player:null},1/15,settings,app.input.sample(1/15))
  step()
}"""


def serve(route):
    path = urlsplit(route.request.url).path
    if path == "/":
        return route.fulfill(body=HTML, content_type="text/html")
    file = (WEB / path.lstrip("/")).resolve()
    if file.is_relative_to(WEB) and file.is_file():
        return route.fulfill(path=file)
    route.abort()


def check(browser, touch):
    page = browser.new_page(viewport=dict(width=390, height=844) if touch else dict(width=1280, height=720),
                            is_mobile=touch, has_touch=touch)
    page.set_default_timeout(4000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/*", serve)
    page.goto("https://flight.test/")
    page.evaluate(SETUP, touch)
    assert page.evaluate("app.saved && app.game.paused && app.stage.lens.bird===bird")
    pace = page.locator('[data-do="pace"]')
    if touch:
        pace.tap()
        assert page.locator("#bird aside").is_hidden()
        page.locator('[data-do="guide"]').tap()
        assert page.locator("#bird aside").is_visible()
        cdp = page.context.new_cdp_session(page)
        points = []
        for selector, offset in [("#joystick", -26), ('[data-hold="up"]', 0)]:
            box = page.locator(selector).bounding_box()
            points.append(dict(x=box["x"]+box["width"]/2, y=box["y"]+box["height"]/2+offset, id=len(points)))
            cdp.send("Input.dispatchTouchEvent", dict(type="touchStart", touchPoints=points))
        assert page.evaluate("step(); bird.y>20 && bird.x> -35")
        cdp.send("Input.dispatchTouchEvent", dict(type="touchEnd", touchPoints=[]))
        assert page.evaluate("app.input.holds.size===0")
        page.locator('[data-do="bird"]').tap()
        assert page.evaluate("app.playing && !app.game.paused && document.activeElement.id==='world'")
    else:
        pace.click()
        page.mouse.move(640, 360)
        page.mouse.wheel(0, -120)
        page.wait_for_function("bird.zoom<66")
        page.keyboard.press("o")
        assert page.locator('[data-do="orbit"]').get_attribute("aria-pressed") == "true"
        page.keyboard.press("o")
        page.keyboard.down("w")
        page.evaluate("for(let i=0;i<36;i++)step()")
        page.keyboard.up("w")
        assert page.evaluate("bird.x>90")
        page.keyboard.press("m")
        assert page.evaluate("app.pages.type==='map' && app.game.paused && app.returned.every(n=>n===0)")
        assert "could not load" in page.locator("#notice").inner_text()
    assert page.evaluate("bird.speed==='Fast' && !app.stage.lens.bird && app.stage.lens.cut && !app.loading")
    assert page.locator("#bird").count() == 0
    assert not errors, errors
    page.close()
    print("mobile" if touch else "desktop", "passed")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium", headless=True)
        for touch in (False, True):
            check(browser, touch)
        browser.close()
