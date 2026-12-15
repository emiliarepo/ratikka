"""Repeatable X34 views in the streaming city. No frame timing."""
from browser import ROOT, OUT, chromium, serve, hardware
from stage import INIT, PAGE
import sys

# Route, centre station or stop name, camera, hour, traffic tier, simulation Hz.
CASES = {
    'controls': ('4-0', 'Senaatintori', 'controls', 14, 'high', 15),
    'traction': ('4-0', 1550, 'controls', 14, 'high', 60),
    'return': ('4-1', 6734, 'street', 15, 'high', 60),
    'front': ('4-0', 1550, 'front', 14, 'high', 60),
    'platform': ('4-0', 'Senaatintori', 'stop', 14, 'high', 15),
    'rear': ('4-1', 6385, 'rear', 15, 'high', 15),
    'cab': ('4-0', 1495, 'cab', 14, 'high', 60),
    'seat': ('4-1', 6410, 'seat', 15, 'high', 15),
    'saloon': ('4-1', 'Kansallismuseo', 'saloon', 13, 'high', 60),
    'entry': ('2-0', 'Eteläranta', 'entry', 15, 'high', 60),
    'dark': ('3-1', 5700, 'front', 1, 'high', 15),
    'night': ('4-1', 6300, 'cab', 1, 'high', 15),
    'inside': ('4-0', 1200, 'saloon', 1, 'high', 15),
    'bend': ('4-0', 1200, 'street', 14, 'high', 15),
    'curve': ('4-0', 2105, 'street', 14, 'high', 60),
    'far': ('4-0', 2175, 'far', 14, 'high', 60),
    'low': ('4-0', 1550, 'front', 14, 'low', 15),
    'low-return': ('4-1', 6734, 'street', 15, 'low', 60),
    'traffic': ('4-1', 'Senaatintori', 'street', 1, 'low', 60),
}
SETUP = """async()=>{
  const {T,city,display,scene,eye,paths,routes}=r
  const {file}=await import('./core/files.js')
  const {decorate}=await import('./view/decoration.js')
  const {Timetable}=await import('./core/service.js')
  const {createTrack}=await import('./view/track.js')
  const {loadOperatorMark}=await import('./tram/finishes.js')
  const {createX34}=await import('./x34/index.js')
  const {interiorCamera}=await import('./x34/camera.js')
  const {aisle}=await import('./x34/interior.js')
  const table=new Timetable(routes,await file('timetable.rc'))
  await loadOperatorMark()
  const track=createTrack(routes,paths,table)
  scene.add(track.railLayer,track.wireLayer,track.stops)
  const detail=decorate(city,await file('fronts.json'))
  const cars={high:createX34(),low:createX34({detail:'low'})}
  for(const car of Object.values(cars))scene.add(car.group)
  window.frame=async([key,at,view,hour,tier,hz])=>{
    const route=routes[key],car=cars[tier],stop=route.stops.find(p=>p.name===at)
    const s=stop?stop.s:at,speed=stop?0:8
    for(const c of Object.values(cars))c.group.visible=c===car
    const state={line:route.line,destination:route.destination,speed,doorSide:1,traction:stop?0:.85,
      doors:stop?1:0,limit:route.pose(s).limit,clock:hour*3600,weather:'clear',
      nextStop:route.stops[route.next(s,1)].name,distance:route.stops[route.next(s,1)].s-s}
    for(let i=0;i<=hz;i++){
      car.place(route,s-speed*(1-i/hz))
      car.update({...state,time:i/hz})
    }
    const front=car.sections[0].group
    const point=(x,y,z)=>front.localToWorld(new T.Vector3(x,y,z))
    const cameras={
      stop:[3.8,1.83,-10.65,0,1.65,-2.8,41],
      front:[4.6,1.77,-11,0,1.78,-3.35,40],
      street:[6.5,2.1,-13,0,1.6,.6,48],
      rear:[-5,1.72,31,0,1.62,21,46],
      far:[8.5,3.8,-28,0,1.8,5,28],
      entry:[3.15,1.88,2.1,0,1.5,2,68]}
    let fov=69
    if(view==='cab')car.cabView(eye)
    else if(view==='controls')car.cabView(eye,{yaw:.45,pitch:-.49})
    else if(view==='seat')interiorCamera(eye,car,null,3,{yaw:-.42})
    else if(view==='saloon')interiorCamera(eye,car,aisle(6.9))
    else{
      const [x,y,z,u,v,w,lens]=cameras[view]
      eye.position.copy(point(x,y,z))
      eye.lookAt(point(u,v,w))
      fov=lens
    }
    const target=eye.getWorldDirection(new T.Vector3()).add(eye.position)
    window.hook=ctx=>{
      detail.update(ctx)
      track.update(eye,ctx)
      car.update({...state,night:ctx.night})
    }
    await capture([eye.position.toArray(),target.toArray(),fov,hour,'summer','clear'])
    if(display.getContext().getError())throw Error('WebGL error')
    const result={s,night:r.ctx.night,bend:route.pose(s).curvature}
    const gl=display.getContext()
    const sample=()=>{
      display.render(scene,eye)
      const pixels=new Uint8Array(innerWidth*innerHeight*4)
      gl.readPixels(0,0,innerWidth,innerHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      return pixels
    }
    function changed(a,b){
      let count=0
      for(let i=0;i<a.length;i+=4)
        if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))>8)count++
      return count
    }
    // Reverse the opaque vehicle triangles only. Glass sorting and city
    // geometry stay fixed. Identical repeated samples are the control.
    function reverse(){
      car.group.traverse(o=>{
        if(!o.isMesh||o.material.transparent||!o.geometry.index)return
        const index=o.geometry.index, a=index.array
        for(let i=0,j=a.length-3;i<j;i+=3,j-=3)
          for(let k=0;k<3;k++){
            const tmp=a[i+k];a[i+k]=a[j+k];a[j+k]=tmp
          }
        index.needsUpdate=true
      })
    }
    const base=sample()
    result.repeat=changed(base,sample())
    reverse()
    const alt=sample()
    result.order=changed(base,alt)
    const cells={}
    for(let i=0;i<base.length;i+=4) if(Math.max(Math.abs(base[i]-alt[i]),Math.abs(base[i+1]-alt[i+1]),Math.abs(base[i+2]-alt[i+2]))>8){
      const key=[Math.floor(i/4%innerWidth/32),Math.floor((innerHeight-Math.floor(i/4/innerWidth))/32)].join(',')
      cells[key]=(cells[key]||0)+1
    }
    result.maxPer32px=Math.max(0,...Object.values(cells))
    reverse()
    sample()
    if(result.repeat)throw Error(JSON.stringify(result))
    window.roll=()=>{
      // Continue through the fixed street camera at 8 m/s. Compare
      // identical stations from the two update cadences.
      const last=[]
      for(const rate of [15,60]){
        for(let j=1;j<=rate;j++){
          car.place(route,s+speed*j/rate)
          car.update({...state,night:r.ctx.night,time:1+j/rate})
          display.render(scene,eye)
        }
        last.push(sample())
      }
      const diff=changed(last[0],last[1])
      if(diff)throw Error('Different end frames: '+diff)
      return changed(base,last[0])
    }
    return result
  }
}"""


def main():
    out = OUT/'x34'
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as browser:
        p = browser.new_page(viewport={'width': 1280, 'height': 800})
        errors = []
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        p.route(url+'/kit', lambda route: route.fulfill(body=PAGE, content_type='text/html'))
        p.goto(url+'/kit')
        print(hardware(p), flush=True)
        p.evaluate(INIT)
        p.evaluate(SETUP)
        for name in sys.argv[1:] or CASES:
            print(name, p.evaluate('args=>frame(args)', CASES[name]), flush=True)
            p.screenshot(path=out/(name+'.png'))
            if name in ('front', 'low', 'far', 'curve', 'return', 'low-return'):
                print('motion', name, p.evaluate('()=>roll()'), flush=True)
                p.screenshot(path=out/(name+'-moving.png'))
            if errors:
                raise RuntimeError(errors)


if __name__ == '__main__':
    main()
