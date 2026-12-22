"""Offline Ratikka-renderer check for Itäkeskus public architectural kit.

No Metro pack substitution. Local geometry, bank animation, open apertures
and exact-height reference views only; live route/door alignment is separate.
"""
from argparse import ArgumentParser
from pathlib import Path
from browser import ROOT, OUT, chromium, hardware, serve

SETUP = r"""async quality => {
  const T=await import('three')
  const {itisWorld,doors,localWalk,banks,railY,platformY,streetY}=await import('/metro/itakeskus/layout.js')
  const {buildItisHalls}=await import('/metro/itakeskus/halls.js')
  const {buildItisPlatforms}=await import('/metro/itakeskus/platform.js')
  const {buildItisInterchange}=await import('/metro/itakeskus/surface.js')
  const {escalatorHeight}=await import('/metro/escalator/index.js')
  const {Batch}=await import('/metro/stations/frame.js')
  const scene=new T.Scene(),kit=new T.Group(),backdrop=new T.Group()
  scene.add(kit,backdrop)
  scene.background=new T.Color(0xb7c9d4)
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
  renderer.setSize(960,600)
  const cam=new T.PerspectiveCamera(64,1.6,.035,225)
  document.body.style.margin=0
  document.body.append(renderer.domElement)
  const sun=new T.DirectionalLight(0xffe6c6,2.4)
  sun.position.set(12,21,15)
  scene.add(sun,new T.HemisphereLight(0xc9d9e8,0x867c6d,1.26))
  const hall=buildItisHalls(kit,quality),platform=buildItisPlatforms(kit,quality)
  const surface=buildItisInterchange(kit,quality)

  // Neutral perspective context for the isolated model, not shipped city
  // meshes or a claim that the real buildings/tracks are reproduced here.
  const context=new Batch(itisWorld)
  context.box(-36,10.45,-13,160,.41,6,0x8c817b)
  context.box(89,10.41,-6.4,49,.46,4,0x9e8e83)
  context.box(89,10.41,25.9,49,.46,4.6,0x9e8e83)
  context.box(76,10.42,32,63,12.4,14,0x8c9ca2)
  context.box(91,10.42,-18,62,11.38,11,0x9f9083)
  context.box(-32,10.41,-33,144,14.4,12,0xa69c8c)
  for(const z of [-2.57,12.15,14.95]){
    context.box(21,railY-.19,z,173,.14,3.55,0x4e4b46)
    for(const k of [-1,1])context.box(21,railY-.047,z+k*.76,173,.053,.079,0x737779)
    for(let x=-65;x<107;x+=.57)context.box(x,railY-.105,z,.107,.04,2.48,0x766c61)
  }
  context.finish(backdrop)
  const ray=new T.Raycaster()
  const to=p=>new T.Vector3(...itisWorld(p))
  const scenePick=(a,b,far)=>{
    ray.set(to(a),to(b).sub(to(a)).normalize())
    ray.near=.0001
    ray.far=far
    return ray.intersectObject(kit,true)
  }
  const snapshots={
    'A-red-canopy':[[-40,streetY+1.66,-3.22],[-33,streetY+1.67,6.32]],
    'A-threshold':[[-34.56,streetY+1.66,2.12],[-34.57,streetY+1.66,10.14]],
    'B-threshold':[[-34.52,streetY+1.66,18.19],[-34.54,streetY+1.65,7.6]],
    'AB-shared-hall':[[-33.27,streetY+1.66,11.31],[-12.38,streetY+1.58,11.27]],
    'AB-reverse':[[-12.4,streetY+1.66,11.32],[-34.54,streetY+1.58,11.3]],
    'AB-bank':[[-13.49,streetY+1.66,4.0],[3.1,platformY+1.37,3.95]],
    'C-exterior':[[108,streetY+1.64,4.68],[88.84,streetY+1.74,2.27]],
    'C-threshold':[[107.92,streetY+1.66,.958],[98.56,streetY+1.66,.98]],
    'C-hall':[[88.99,streetY+1.65,1.97],[74.9,platformY+1.84,1.97]],
    'C-reverse':[[72.38,streetY+1.66,4.58],[101.92,streetY+1.75,2.03]],
    'D-mall-link':[[105.41,streetY+1.66,19.5],[81.72,streetY+1.64,19.45]],
    'D-bank':[[84.16,streetY+1.66,19.35],[68.03,platformY+1.68,19.3]],
    'E-boarding':[[21,platformY+1.66,17.74],[87.9,platformY+1.6,17.74]],
    'W-boarding':[[22,platformY+1.66,2.38],[-46.2,platformY+1.6,2.53]],
  }
  hall.update(.34);scene.updateMatrixWorld(true)
  function check(door,deck) {
    const walk=localWalk(door,deck)
    if(!walk)throw Error('Missing fixture walk '+[door,deck])
    const {bank,path}=walk,offset=(bank.lanes===1?.26:.27)
    let marks=0,minClearance=Infinity,maxFootGap=0
    for(let i=1;i<path.length;i++){
      const l=path[i-1],r=path[i]
      const dx=r[0]-l[0],dz=r[2]-l[2],d=Math.hypot(dx,dz)
      if(d<.02)continue
      const n=Math.ceil(d/.128)
      for(let j=1;j<n;j++){
        const f=j/n,shifting=i!==path.length-2&&i!==path.length-1
        const base=(r[1]+(l[1]-r[1])*(1-f))
        const y=bank.lanes===3&&l[1]>r[1]
          ? platformY+escalatorHeight((1-f)*d,d,streetY-platformY):base
        for(const z of [0,offset,-offset]){
          const x=l[0]+dx*f-(shifting?z:0)*dz/d
          const v=l[2]+dz*f+(shifting?z:0)*dx/d
          const hits=scenePick([x,y+8,v],[x,y-4,v],10.7).map(p=>p.point.y-y)
          const feet=hits.filter(h=>Math.abs(h)<.21)
          if(!feet.length)throw Error(JSON.stringify({quality,door,deck,i,x,y,v,hits}))
          maxFootGap=Math.max(maxFootGap,Math.min(...feet.map(Math.abs)))
          const ceiling=hits.filter(h=>h>.21&&h<2.31)
          if(ceiling.length)throw Error(JSON.stringify({quality,door,deck,i,x,y,v,blocked:ceiling}))
          minClearance=Math.min(minClearance,...hits.filter(h=>h>=2.31))
          marks++
        }
      }
    }
    const p=doors[door],a=p.outside,b=p.at
    const dx=b[0]-a[0],dz=b[1]-a[1],d=Math.hypot(dx,dz)
    for(const u of [-.54,0,.54])for(const h of [.3,1.66,2.23]){
      const x=b[0]-dx/d*.55-u*dz/d,z=b[1]-dz/d*.55+u*dx/d
      const hits=scenePick([x,streetY+h,z],[x+dx,streetY+h,z+dz],1.16)
      if(hits.length)throw Error('Solid public threshold '+[door,u,h,hits[0].distance])
    }
    return {door,deck,marks,minClearance,maxFootGap}
  }
  window.validate=()=>['A','B','C','D'].flatMap(door=>
    ['westbound','eastbound'].filter(deck=>localWalk(door,deck)).map(deck=>check(door,deck)))
  window.snapshot=key=>{
    const [eye,target]=snapshots[key]
    cam.position.copy(to(eye));cam.lookAt(to(target));renderer.render(scene,cam)
  }
  return Object.keys(snapshots)
}"""

def browser_pass(out):
    out.mkdir(parents=True, exist_ok=True)
    with serve(ROOT/'web') as base, chromium() as client:
        for quality in ('high', 'light'):
            with client.new_page(viewport=dict(width=960, height=600)) as page:
                errors = []
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
                page.route(base+'/', lambda route: route.fulfill(content_type='text/html', body=
                    '<script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script><body></body>'))
                page.goto(base+'/')
                shots = page.evaluate(SETUP, quality)
                if quality == 'high':
                    for key in shots:
                        page.evaluate('key=>snapshot(key)', key)
                        page.screenshot(path=out/(key+'.png'))
                print(hardware(page), quality, flush=True)
                for row in page.evaluate('validate()'):
                    print(row, flush=True)
                assert not errors, errors

if __name__ == '__main__':
    args=ArgumentParser(description=__doc__)
    args.add_argument('--out',type=Path,default=OUT/'metro-itakeskus')
    browser_pass(args.parse_args().out)
