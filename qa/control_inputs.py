"""Isolated production input modules, without city data or a WebGL renderer."""
from browser import ROOT, serve
from playwright.sync_api import sync_playwright


def exercise(browser, url):
    page = browser.new_page(viewport={'width': 390, 'height': 820}, has_touch=True, is_mobile=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(e.stack))
    page.route(url + '/inputs', lambda route: route.fulfill(content_type='text/html', body="""
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <script type="importmap">{"imports":{"three":"./vendor/build/three.module.js","three/webgpu":"./vendor/build/three.webgpu.js","three/tsl":"./vendor/build/three.tsl.js"}}</script>
      <style>#touch,canvas{touch-action:none} #joystick,#pedals button{width:120px;height:120px}</style>
      <canvas id="world" tabindex="0"></canvas><div id="touch"></div><div hidden id="load"></div>
      <section id="screen"><button>One</button><button disabled>Two</button><button>Three</button></section>
    """))
    page.goto(url + '/inputs')
    page.evaluate("""async()=>{
      const {Controls}=await import('./ui/controls.js')
      const {Session}=await import('./travel/session.js')
      const {Timetable}=await import('./travel/service.js')
      const {PerspectiveCamera}=await import('three')
      const {createTram}=await import('./vehicles/artic/index.js')
      const game=new Session({},new Timetable({},{week:'2026-07-06',routes:{}}))
      const lens={bird:null,free:null,look:(g,x,y)=>looks.push([x,y]),zoom:n=>zooms.push(n)}
      const stage={game,lens,camera:new PerspectiveCamera(),display:{domElement:world},fleet:{player:createTram()}}
      window.looks=[]; window.zooms=[]; window.actions=[]
      window.app={stage,game,settings:{touch:true,invert:false,sensitivity:1},playing:true,
        loading:false,hidden:false,interrupted:false,pages:{type:''},title:{buttons:[],selected:0},
        action:name=>actions.push(name),back:()=>actions.push('back'),open:name=>actions.push(name)}
      window.input=new Controls(app)
      window.axes=()=>input.sample(1/15)
      window.pad={id:'QA',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
        buttons:Array.from({length:17},()=>({value:0,pressed:false}))}
      Object.defineProperty(navigator,'getGamepads',{value:()=>[null,pad]})
      window.poll=()=>input.pad.poll(app,performance.now(),1/15)
      game.mode='walk';input.draw()
    }""")
    evaluate = page.evaluate
    cdp = page.context.new_cdp_session(page)

    def touch(kind, *points):
        cdp.send('Input.dispatchTouchEvent', {'type': 'touch' + kind,
                 'touchPoints': [dict(x=x, y=y, id=i) for i, (x, y) in enumerate(points)]})

    def center(selector):
        box = page.locator(selector).bounding_box()
        return (box['x'] + box['width']/2, box['y'] + box['height']/2)

    # A key handled before Controls must not move the player or fire a command.
    page.focus('#world')
    for key in ('w', 'm'):
        evaluate("world.addEventListener('keydown', e=>e.preventDefault(), {once:true})")
        page.keyboard.down(key)
        assert evaluate("!axes().forward && !actions.length && !Object.keys(input.keys).some(k=>input.keys[k])")
        page.keyboard.up(key)
    page.keyboard.down('w')
    assert evaluate('axes().forward===1')
    page.keyboard.up('w')

    x, y = center('#joystick')
    touch('Start', (x, y))
    # Sweep through the old walk/run threshold in one-pixel steps.
    speeds = []
    for offset in range(32, 43):
        touch('Move', (x, y-offset))
        page.wait_for_function('offset=>Math.abs(input.my-offset/42)<.001', arg=offset)
        speeds.append(evaluate('axes().forward*(axes().run?4.67:1.76)'))
    assert all(0 < b-a < .7 for a, b in zip(speeds, speeds[1:])), speeds
    touch('Move', (x, y-50))
    page.wait_for_function('axes().forward===1 && axes().run')
    touch('Cancel')
    assert evaluate('axes().forward===0 && !input.holds.size && !lever.style.transform')
    touch('Start', (40, 60), (140, 60))
    touch('Move', (40, 60), (180, 60))
    page.wait_for_function('zooms.some(n=>n<0)')
    touch('End')
    evaluate("app.game.mode='drive';input.draw()")
    touch('Start', center('[data-hold=power]'), center('[data-hold=brake]'))
    assert evaluate('axes().power===1 && axes().brake===1')
    evaluate('app.hidden=true;input.draw()')
    assert evaluate('!axes().power && !axes().brake && !input.holds.size')
    touch('End')
    evaluate('app.hidden=false;app.stage.lens.bird={};input.draw()')
    touch('Start', center('[data-hold=up]'))
    assert evaluate('axes().lift===1')
    touch('End')
    assert evaluate('axes().lift===0')
    evaluate('app.stage.lens.bird=null;poll();pad.buttons[7].value=1;poll()')
    assert evaluate('axes().power===1')
    evaluate("app.game.mode='walk';poll();pad.axes[1]=-1;poll()")
    assert evaluate('axes().power===0 && axes().forward===1')
    evaluate("app.playing=false;app.pages.type='pause';poll();pad.buttons[13].pressed=true;poll()")
    assert evaluate("document.activeElement.textContent==='One'")
    evaluate("pad.buttons[13].pressed=false;poll();pad.buttons[13].pressed=true;poll()")
    assert evaluate("document.activeElement.textContent==='Three'")
    page.keyboard.press('Tab')
    assert evaluate("document.activeElement.textContent==='One'")
    evaluate("app.playing=true;app.pages.type='';input.pad.reset()")
    page.mouse.move(60, 60)
    page.mouse.down()
    page.mouse.move(90, 90)
    page.mouse.up()
    assert evaluate('looks.length>0 && !input.mouse.pending && !input.mouse.locked')
    page.mouse.click(80, 80)
    page.wait_for_function('input.mouse.active')
    evaluate('document.exitPointerLock()')
    page.wait_for_function("actions.join() === 'pause'")
    evaluate("""async()=>{
      const {instruments}=await import('./vehicles/desk/parts.js')
      const {sections}=app.stage.fleet.player
      for(const section of [sections[0],sections.at(-1)]){
        const model=instruments(section)
        const lever=model.parts.find(p=>p.action==='lever')
        if(!lever.faces.length)throw Error('Missing lever triangles')
        const {a,k,pos}=lever.vertices[0]
        model.update(lever,1,1)
        if(pos.clone().fromBufferAttribute(a.position,k).distanceTo(pos)<.00001)throw Error('Lever did not move')
        model.update(lever,0,0)
        if(!pos.clone().fromBufferAttribute(a.position,k).equals(pos))throw Error('Lever did not return')
      }
      app.game.mode='drive';app.game.view='cab'
      for(const direction of [1,-1]){
        app.game.train.direction=direction
        axes()
      }
      input.clear()
      app.stage.fleet.player.dispose()
    }""")
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    with serve(ROOT / 'web') as base, sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chromium', headless=True)
        try:
            exercise(browser, base)
            print('Touch, gamepad, keyboard, mouse lock and both cab levers passed')
        finally:
            browser.close()
