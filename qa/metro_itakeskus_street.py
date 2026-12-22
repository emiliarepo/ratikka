"""Opt-in browser rendering of a measured pedestrian proof with original Itis
triangles, independent from default app bootstrap or 16-stop service."""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
import gzip
import json
from browser import ROOT, OUT, chromium, hardware, serve

KIT = r"""async payload=>{
  const T=await import('three')
  const {itisWorld,localWalk,platformY,streetY}=await import('/metro/itakeskus/layout.js')
  const {buildItisPlatforms}=await import('/metro/itakeskus/platform.js')
  const {buildItisHalls}=await import('/metro/itakeskus/halls.js')
  const {buildItisInterchange}=await import('/metro/itakeskus/surface.js')
  const {buildItisStreetProof,itisProofFoot,itisVestibule,itisStreetRoute,advanceItisProof,streetTie}=
    await import('/metro/itakeskus/street-proof.js')
  const {dStudyCut}=await import('/metro/itakeskus/d-study-cut.js')
  const {renderTriangles}=await import('/core/spatial.js')
  const {Batch}=await import('/metro/stations/frame.js')
  if(dStudyCut.originalTileSha!==payload.tileSha||dStudyCut.originalTriangleSha!==payload.triangleSha)
    throw Error('Wrong old Itis tile or triangles')
  const city=new T.Scene()
  city.background=new T.Color(0xbfced4)
  const street=new T.Group(),shells=new T.Group()
  city.add(street,shells)
  const hall=buildItisHalls(street,'high')
  hall.update(.64)
  buildItisPlatforms(street,'high')
  buildItisStreetProof(street)
  buildItisInterchange(street,true,false)
  const sun=new T.DirectionalLight(0xffefd7,2.4)
  sun.position.set(13,20,16)
  city.add(sun,new T.HemisphereLight(0xcfdce4,0x897f73,1.3))
  const bytes=Uint8Array.from(atob(payload.tri),c=>c.charCodeAt(0))
  const input=payload.wide?new Int32Array(bytes.buffer):new Int16Array(bytes.buffer)
  const [cx,cz]=payload.centre
  const actualCut=renderTriangles(input,dStudyCut.rows,cx,cz)
  const m=new T.MeshBasicMaterial({color:0x9d8e86,side:T.DoubleSide})
  function mesh(raw,[cx,cz]) {
    const points=Array.from(raw,(v,i)=>v*.01+(i%3===0?cx:i%3===2?cz:0))
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(points,3))
    return new T.Mesh(g,m)
  }
  const old=mesh(input,[cx,cz]),cut=mesh(actualCut.renderTri,[cx,cz])
  const cbytes=Uint8Array.from(atob(payload.c.tri),c=>c.charCodeAt(0))
  const nativeC=mesh(payload.c.wide?new Int32Array(cbytes.buffer):new Int16Array(cbytes.buffer),payload.c.centre)
  nativeC.updateMatrixWorld(true)
  shells.add(old,cut)
  const render=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
  render.setSize(1008,630)
  document.body.style.margin=0;document.body.append(render.domElement)
  const cam=new T.PerspectiveCamera(63,1.6,.035,225),to=p=>new T.Vector3(...itisWorld(p))
  // Neutral underside and surroundings, not a reconstruction of remote
  // streets. Keep it separate from the witnessed pedestrian footing.
  const neutral=new Batch(itisWorld)
  neutral.box(11,10.06,-45.9,297,.16,18.3,0x847b71)
  neutral.box(-28,10.07,36,205,.18,25,0x8e8071)
  neutral.box(-106,9.98,7,10,.21,61,0x91857a)
  neutral.finish(city)
  city.updateMatrixWorld(true)
  const ray=new T.Raycaster()
  function probe(a,b,objects){
    const u=to(a),target=to(b).sub(u)
    ray.far=target.length()
    ray.set(u,target.normalize())
    return ray.intersectObjects(objects,true)
  }
  for(const d of [-.46,0,.46])for(const h of [.35,1.66,2.24]){
    const x=itisVestibule.outer.p[0]+d,y=11.02+h
    if(!probe([x,y,13.4],[x,y,16.3],[old]).length||
       probe([x,y,13.4],[x,y,16.3],[cut]).length)
      throw Error('D outside aperture flanked wrong '+[x,y])
    if(probe([x,y,13.4],[x,y,16.3],street.children).length)
      throw Error('New vestibule itself obstructs D '+[x,y])
  }
  // A down-bank viewer faces -x: positive z left, negative z right.
  // Material classification requires actual opaque vs glazed geometry.
  const side=(z)=>probe([82.95,streetY+1.68,19.34],[82.95,streetY+1.68,z],street.children)[0]
  if(side(24)?.object.material.transparent || !side(16)?.object.material.transparent)
    throw Error('D descent no longer shows opaque mall left/glazed right')
  window.stepProof=({door,hz})=>{
    const route=itisStreetRoute(door),speed=2.28
    let pos=[streetTie.at[0],streetTie.packedY,streetTie.at[1]]
    let count=0,rays=0,min=Infinity
    for(const run of [route,route.toReversed()])for(let i=1;i<run.length;i++){
      const a=run[i-1],b=run[i],d=Math.hypot(a[0]-b[0],a[2]-b[2]),n=Math.ceil(d*hz/speed)
      for(let j=1;j<=n;j++){
        const s=j/n,q=advanceItisProof(pos,a[0]+(b[0]-a[0])*s,a[2]+(b[2]-a[2])*s)
        if(!q)throw Error('obstructed '+[door,hz,i,j,pos])
        if(++count%13===0){
          const [x,y,z]=q
          const hits=probe([x,y+2.35,z],[x,y-.075,z],street.children)
          const feet=hits.filter(hit=>Math.abs(hit.point.y-y)<.018)
          if(!feet.length)throw Error('render and contact split '+[door,x,y,z,hits.map(q=>q.point.y)])
          const intrusions=hits.filter(hit=>.18<hit.point.y-y&&hit.point.y-y<2.30)
          if(intrusions.length)throw Error('physical headroom '+[door,x,y,z,intrusions.map(q=>q.point.y)])
          rays++
        }
        min=Math.min(min,Math.abs(itisProofFoot(q)-q[1]))
        pos=q
      }
    }
    return {door,hz,count,rays,drift:Math.hypot(pos[0]-streetTie.at[0],pos[2]-streetTie.at[1]),min}
  }
  const {escalatorHeight}=await import('/metro/escalator/index.js')
  window.stepInterior=({door,hz})=>{
    const route=itisStreetRoute(door),p=route.at(-1),hint=localWalk(door,door==='C'?'westbound':'eastbound')
    const interior=[p,...hint.path.slice(2)],speed=2.28
    let feet=p,seen=0,oldRoofIntrusions=0,maxYJump=0,minClearance=Infinity
    for(const run of [interior,interior.toReversed()])for(let i=1;i<run.length;i++){
      const a=run[i-1],b=run[i],d=Math.hypot(a[0]-b[0],a[2]-b[2]),n=Math.ceil(d*hz/speed)
      for(let j=1;j<=n;j++){
        const f=j/n,x=a[0]+(b[0]-a[0])*f,z=a[2]+(b[2]-a[2])*f
        const moving=door==='D'&&Math.abs(a[1]-b[1])>3
        const base=moving?platformY+escalatorHeight(x-hint.bank.bottom,d,streetY-platformY):a[1]+(b[1]-a[1])*f
        const support=probe([x,base+.24,z],[x,base-.24,z],street.children)
        const y=support[0]?.point.y
        if(y===undefined||Math.abs(y-base)>.185)
          throw Error(door+' missing contact at '+[x,base,z,y])
        if(Math.abs(y-feet[1])>.183)throw Error(door+' vertical step '+[x,y,z,feet])
        maxYJump=Math.max(maxYJump,Math.abs(y-feet[1]))
        const body=probe([x,y+2.28,z],[x,y+.19,z],door==='D'?[...street.children,cut]:street.children)
        if(door==='C'&&probe([x,y+2.28,z],[x,y+.19,z],[nativeC]).length)oldRoofIntrusions++
        if(body.length)throw Error(door+' headroom intrusion at '+[x,y,z,body[0].point.y])
        const tall=probe([x,y+12,z],[x,y+2.28,z],street.children)
        minClearance=Math.min(minClearance,...tall.map(h=>h.point.y-y))
        feet=[x,y,z]
        seen++
      }
      if(i===run.length-1&&run===interior&&Math.abs(feet[1]-platformY)>.012)
        throw Error(door+' exits onto the wrong deck '+feet)
    }
    const drift=Math.hypot(...feet.map((x,i)=>x-p[i]))
    if(drift>.015)throw Error(door+' city handoff did not return '+[feet,p])
    if(door==='C'&&!oldRoofIntrusions)throw Error('Missing stock C lower roof intrusion control')
    return {door,hz,seen,oldRoofIntrusions,maxYJump,minClearance,drift}
  }
  for(const z of [.959-.5,.959,.959+.5])for(const h of [.3,1.66,2.23]){
    if(probe([106.33,streetY+h,z],[104.68,streetY+h,z],[...street.children,nativeC]).length)
      throw Error('C real threshold obstructed '+[z,h])
  }
  const frames={
    'A-approach': [[-34.83,12.41,-10.51],[-34.42,12.52,5.08]],
    'B-approach': [[-34.53,12.65,22.58],[-34.27,12.62,13.5]],
    'C-plaza': [[111.94,12.76,1.07],[92.4,12.61,1.27]],
    'C-bank': [[90.45,12.56,2.28],[75.15,8.52,2.66]],
    'C-boarding': [[65.7,7.97,2.9],[44.84,7.99,2.92]],
    'D-blocked': [[110.65,12.56,10.52],[112.57,12.72,16.6]],
    'D-open': [[110.65,12.56,10.52],[112.57,12.72,16.6]],
    'D-street-in': [[112.54,12.64,16.84],[112.41,12.64,21.82]],
    'D-turn': [[112.37,12.64,18.39],[106.39,12.48,20.18]],
    'D-bank-down': [[84.16,12.56,19.35],[68.03,7.99,19.30]],
    'D-hall-out': [[102.35,12.57,20.03],[112.18,12.63,20.11]],
  }
  window.frame=name=>{
    const [eye,target]=frames[name]
    old.visible=name==='D-blocked'
    cut.visible=!old.visible
    cam.position.copy(to(eye));cam.lookAt(to(target));render.render(city,cam)
  }
  return Object.keys(frames)
}"""

def check(city, out):
    out.mkdir(exist_ok=True, parents=True)
    raw = (city/'tiles/38_-25.rc').read_bytes()
    src = json.loads(gzip.decompress(raw))
    building = next(b for b in src['buildings'] if b['id'] == 'bw6188896')
    from base64 import b64decode
    packet = dict(tileSha=sha256(raw).hexdigest(),
        triangleSha=sha256(b64decode(building['tri'])).hexdigest(),
        wide=building.get('wide', False), tri=building['tri'],
        centre=[(src['i']+.5)*192, (src['k']+.5)*192])
    c = json.loads(gzip.decompress((city/'tiles/38_-24.rc').read_bytes()))
    c_building = next(b for b in c['buildings'] if b['id'] == 'bw52084398')
    packet['c'] = dict(tri=c_building['tri'], wide=c_building.get('wide', False),
        centre=[(c['i']+.5)*192, (c['k']+.5)*192])
    with serve(ROOT/'web') as base, chromium() as client:
        with client.new_page(viewport=dict(width=1008, height=630)) as page:
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.route(base+'/', lambda p: p.fulfill(content_type='text/html', body=
                '<script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script><body></body>'))
            page.goto(base+'/')
            frames = page.evaluate(KIT, packet)
            print(hardware(page), flush=True)
            for name in frames:
                page.evaluate('name=>frame(name)', name)
                page.screenshot(path=out/(name+'.png'))
            for letter in ('A','B','C','D'):
                for hz in (15,60):
                    report=page.evaluate('args=>stepProof(args)',dict(door=letter,hz=hz))
                    assert report['drift'] < .001, report
                    print(report, flush=True)
            for door in ('C','D'):
                for hz in (15,60):
                    print('City threshold to platform landing and return:',
                          page.evaluate('args=>stepInterior(args)', dict(door=door,hz=hz)),
                          flush=True)
            assert not errors, errors

if __name__ == '__main__':
    args=ArgumentParser(description=__doc__)
    args.add_argument('--city', type=Path, required=True)
    args.add_argument('--out', type=Path, default=OUT/'metro-itakeskus-street')
    opt=args.parse_args()
    check(opt.city,opt.out)
