"""Measure surface instability under tiny camera movements on the same baked city."""
from browser import ROOT, OUT, serve, chromium, hardware
from stage import INIT, PAGE

VIEWS = {
    'clock': ([-104, 7, -69], [-202, 25, -108], 48),
    'cathedral': ([315, 7.5, 50], [345, 32, -56], 49),
    'city': ([-57, 57, 235], [-190, 31, -116], 41),
    'square': ([457, 47, 314], [345, 43, -56], 24),
    'mikonkatu': ([109, 55, 59], [2, 22, -58], 51),
    'redi': ([2032, 43, -1856], [1765, 58, -1915], 61),
    'harbour': ([400, 18, 445], [268, 14, 110], 48),
}

# The cross-frame difference excludes motion below 32 of 255 per colour channel.
# Keep sun, weather and all animated objects frozen, including the shadow map.
MEASURE = """async ([pos,aim,fov])=>{
  const {scene,eye,display}=r
  eye.near=.065
  await capture([pos,aim,fov,12,'summer','clear'])
  display.shadowMap.autoUpdate=false
  const gl=display.getContext(), w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
  const images=[new Uint8Array(4*w*h),new Uint8Array(4*w*h)]
  let peaks=0, changed=0
  for(let i=0;i<9;i++){
    eye.position.x=pos[0]+(i-4)*.001
    display.render(scene,eye)
    const a=images[i%2],b=images[1-i%2]
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a)
    if(i===0)continue
    let count=0
    for(let k=0;k<a.length;k+=4)
      if(Math.max(Math.abs(a[k]-b[k]),Math.abs(a[k+1]-b[k+1]),Math.abs(a[k+2]-b[k+2]))>32) count++
    changed+=count
    peaks=Math.max(peaks,count)
  }
  display.shadowMap.autoUpdate=true
  if(gl.getError()!==0)throw Error('WebGL error')
  return {changed,peaks}
}"""


def measure():
    out = OUT/'building-depth'
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as browser:
        for mode in ('perspective', 'log'):
            page = browser.new_page(viewport={'width': 880, 'height': 510})
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
            page.route(url+'/kit', lambda r: r.fulfill(body=PAGE, content_type='text/html'))
            page.goto(url+'/kit')
            print(hardware(page), flush=True)
            page.evaluate(INIT.replace('antialias:true', 'antialias:true,logarithmicDepthBuffer:'+str(mode == 'log').lower()))
            assert page.evaluate('r.display.capabilities.logarithmicDepthBuffer') == (mode == 'log')
            for name, view in VIEWS.items():
                print(mode, name, page.evaluate(MEASURE, view), flush=True)
                page.screenshot(path=out/(mode+'-'+name+'.jpg'), quality=94)
            if errors:
                raise RuntimeError(errors)
            page.close()


if __name__ == '__main__':
    measure()
