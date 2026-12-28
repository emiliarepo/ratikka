"""On a phone page by the water, every shape must get its shader once, and then stay in the picture.

A phone leaves out a shape whose shader is still being built. If two pictures of a frame, such as the mirror
and the main one, make Three.js build the same shape in two ways, it throws the shader away at every change
and the shape never appears. Time goes in pictures here, because a software renderer draws one a second."""

WATCH = """async ([start,settings,patience,pictures])=>{
  const app=window.player,{stage}=app,{display}=stage,{backend,_pipelines}=display
  Object.assign(app.settings,settings)
  stage.resize()
  await app.start(start)
  // Keep the game's own frames out of the count.
  app.loading=true
  const name=({object,material})=>[object.name||object.parent?.name||object.type,material.name].filter(Boolean).join(' / ')
  const {createRenderPipeline}=backend,{isReady}=_pipelines
  const ordered=new Map(),left=new Map()
  backend.createRenderPipeline=(drawn,links)=>{
    if(!display.preparing)ordered.set(drawn,(ordered.get(drawn)??0)+1)
    return createRenderPipeline.call(backend,drawn,links)
  }
  _pipelines.isReady=drawn=>{
    const ready=isReady.call(_pipelines,drawn)
    if(!ready)left.set(drawn,(left.get(drawn)??0)+1)
    return ready
  }
  const draw=async n=>{
    for(let i=0;i<n;i++){
      stage.frame(1/60,{})
      await new Promise(resolve=>setTimeout(resolve,20))
    }
  }
  const until=performance.now()+patience*1000
  let settling=0
  do{await draw(1);settling++}while((display.missed||stage.hold.busy)&&performance.now()<until)
  ordered.clear()
  left.clear()
  await draw(pictures)
  const list=(rows,least)=>[...rows].filter(([,n])=>n>=least).map(([drawn,n])=>name(drawn)+' '+n+'x').slice(0,12)
  return {api:display.api,settling,shaders:[...ordered.values()].reduce((a,b)=>a+b,0),
    again:list(ordered,3),missing:list(left,pictures/2)}
}"""
SETTINGS = dict(quality=1, ultra=False, shadows=True, reflections=True, optics=True, resolution=.6, season='summer',
                weather='clear', live=False, muted=True)


def check_shaders(browser, url):
    from qa.regional_rooms import expose_player
    page = browser.new_page(viewport=dict(width=420, height=746), is_mobile=True, has_touch=True)
    page.set_default_timeout(900000)
    errors = []
    page.on('pageerror', lambda error: errors.append(error.stack))
    expose_player(page)
    # Phones wait for a journey choice on the title screen. Start the local stage directly.
    page.goto(url + '/?stage', wait_until='commit')
    page.wait_for_function('window.player?.subway?.cityJourney')
    # Both trams on the bridge at Nihti, where the water mirrors the bridge, the shore and the tram.
    for start in (dict(mode='drive', key='12-0', s=4385, time=43200, view='exterior'),
                  dict(mode='drive', key='11-0', s=1825, time=43200, view='saloon', stock='x34')):
        page.evaluate('player.loading=false')
        found = page.evaluate(WATCH, [start, SETTINGS, 240, 30])
        print('Line', start['key'], found, flush=True)
        assert found['api'] == 'WebGPU', found
        assert not found['again'], f"built again and again: {found['again']}"
        assert not found['missing'], f"never in the picture: {found['missing']}"
    assert not errors, errors
    page.close()
