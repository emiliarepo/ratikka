"""Native diagram render and actual triangle/contact QA of the Helmakuja study."""
import argparse
import json
from pathlib import Path

from browser import ROOT, OUT, chromium, hardware, serve

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('fixture',type=Path)
args=parser.parse_args()
data=json.loads(args.fixture.read_text())
if (data.get('schema')!='ratikka:helmakuja-walk-proof:v1' or data.get('playable') is not False
    or data.get('active') is not False or data.get('lift') is not None or data.get('ordinaryStreetJoin') is not False):
    parser.error('Expected an explicitly inactive standalone walk-surface fixture')

out=OUT/'helmakuja-deck'
out.mkdir(parents=True,exist_ok=True)
with serve(ROOT/'web') as url, chromium() as browser:
    page=browser.new_page(viewport=dict(width=1320,height=820))
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    print(hardware(page))
    page.route('**/study',lambda r:r.fulfill(content_type='text/html',body="""<body style="margin:0;background:#111">
<script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script></body>"""))
    page.goto(url+'/study')
    print(page.evaluate("""async data=>{
      const T=await import('three')
      const {makeHelmaSurface}=await import('/metro/tapiola/helma-surface.js')
      const surface=makeHelmaSurface(data.faces)
      const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,innerWidth/innerHeight,.1,210)
      const root=new T.Group(), deck=new T.Group()
      const origin=data.samples[0]
      root.add(deck); scene.add(root)
      root.position.set(-origin[0],0,-origin[2])
      scene.background=new T.Color('#e3e6e4')
      const r=new T.WebGLRenderer({antialias:true})
      r.setSize(innerWidth,innerHeight)
      document.body.appendChild(r.domElement)
      function mesh(verts,material,colors,uv){
        const g=new T.BufferGeometry()
        g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
        if(colors)g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
        if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
        g.computeVertexNormals()
        return new T.Mesh(g,material)
      }
      const P=(x,y,z)=>[x,y,z]
      const {origin:[x0,z0],size:[w,h],heights,colors}=data.terrain, v=[],c=[]
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){
        const a=P(x0+i,heights[j][i],z0+j),b=P(x0+i+1,heights[j][i+1],z0+j),
          d=P(x0+i,heights[j+1][i],z0+j+1),e=P(x0+i+1,heights[j+1][i+1],z0+j+1)
        v.push(...a,...d,...b,...b,...d,...e)
        const tint=new T.Color('#'+colors[j][i]).multiplyScalar(.79)
        for(let n=0;n<6;n++)c.push(tint.r,tint.g,tint.b)
      }
      root.add(mesh(v,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.9}),c))
      const uv=[]; const dv=[]
      for(const f of surface.faces)for(const [x,y,z] of f){dv.push(x,y,z);uv.push(x*.40,z*.40)}
      const canvas=document.createElement('canvas');canvas.width=canvas.height=192
      const ctx=canvas.getContext('2d')
      ctx.fillStyle='#9facaa';ctx.fillRect(0,0,192,192)
      for(let j=0;j<12;j++)for(let i=0;i<8;i++){
        const q=186+(i*19+j*7)%29
        ctx.fillStyle='rgb('+q+','+(q+7)+','+(q+6)+')'
        ctx.fillRect(i*24+(j%2?12:0),j*16,23,15)
        if(j%2&&i===7)ctx.fillRect(0,j*16,11,15)
      }
      const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
      map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4
      const upper=mesh(dv,new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.79}),undefined,uv)
      deck.add(upper)
      // Highlight the evidence boundary. These orange lines are annotation,
      // not a real handrail. Do not copy surveyed bare edges as guard design.
      const rail=new T.LineSegments(new T.BufferGeometry().setAttribute('position',
        new T.Float32BufferAttribute(surface.perimeter.flatMap(([a,b])=>[[a[0],a[1]+.026,a[2]],[b[0],b[1]+.026,b[2]]]).flat(),3)),
        new T.LineBasicMaterial({color:'#c96724'}))
      deck.add(rail)
      const route=new T.Line(new T.BufferGeometry().setFromPoints(data.samples.map(([x,y,z])=>new T.Vector3(x,y+.045,z))),
        new T.LineBasicMaterial({color:'#087973'}))
      deck.add(route)
      const markers=new T.Group()
      for(const [i,s] of data.samples.entries()){
        if(i!==0&&i!==data.samples.length-1&&i%20)continue
        const mesh=new T.Mesh(new T.SphereGeometry(i===0?.37:.11,10,7),new T.MeshBasicMaterial({color:i===0?'#006572':'#158879'}))
        mesh.position.set(s[0],s[1]+.04,s[2]);markers.add(mesh)
      }
      deck.add(markers)
      // Masts are plot markers, not doors. The lower position is the exact
      // packed surface. The upper one is the CityGML deck crossing.
      const s=data.samples[0],mast=new T.Line(new T.BufferGeometry().setFromPoints([
        new T.Vector3(s[0],s[3]+.025,s[2]),new T.Vector3(s[0],s[1]+1.4,s[2])]),
        new T.LineBasicMaterial({color:'#007078'}))
      root.add(mast)
      for(const y of [s[3],s[1]]){
        const ring=new T.Mesh(new T.RingGeometry(.19,.28,24),new T.MeshBasicMaterial({color:'#077679',side:T.DoubleSide}))
        ring.rotation.x=-Math.PI*.5;ring.position.set(s[0],y+.047,s[2]);root.add(ring)
      }
      scene.add(new T.HemisphereLight('#fff8e9','#8391a7',2.2))
      const sun=new T.DirectionalLight('#fff0d6',2.25);sun.position.set(-22,32,-50);scene.add(sun)
      // Independent CPU heights and native ray hits must agree. Check each
      // exact archived point twice, one wrong level and one right level.
      scene.updateMatrixWorld(true)
      const cast=new T.Raycaster(),down=new T.Vector3(0,-1,0)
      let maxDifference=0
      for(const [x,y,z,ground] of data.samples){
        const good=surface.contact([x,y,z])
        if(good===undefined||surface.contact([x,ground,z])!==undefined)throw Error('wrong vertical surface selected')
        cast.set(new T.Vector3(x-s[0],y+3,z-s[2]),down)
        const hit=cast.intersectObject(upper,false)[0]
        if(!hit)throw Error('missing drawn deck face')
        maxDifference=Math.max(maxDifference,Math.abs(hit.point.y-good))
      }
      if(maxDifference>.005)throw Error('physics and visual floor disagree')
      let passes=0,totalSteps=0
      const traces=[data.samples,[...data.samples].reverse()]
      for(const [a,points] of traces.entries())for(const hz of [15,30,60]){
        let [x,y,z]=points[0],p=[x,y,z]
        for(let i=1;i<points.length;i++){
          const [u,,v]=points[i],n=Math.ceil(Math.hypot(u-x,v-z)*hz/1.6)
          for(let j=1;j<=n;j++){
            const t=j/n,next=surface.move(p,x+(u-x)*t,z+(v-z)*t)
            if(!next)throw Error('walk lost continuous deck support at '+a+'/'+hz+'/'+i)
            p=next;totalSteps++
          }
          x=u;z=v
        }
        passes++
      }
      const cameras={
        paired:[[30,20,-21],[3,5.25,17]],
        eye:[[1.25,9.78,.5],[3.22,8.35,12.2]],
        oblique:[[-20,18,18],[3.3,5.75,19]],
      }
      window.captureHelma=(name,after)=>{
        const [from,to]=cameras[name]
        deck.visible=after
        camera.position.set(...from);camera.lookAt(...to);r.render(scene,camera)
      }
      return {nativeRayPoints:data.samples.length,maxDifference,walkTraces:passes,steps:totalSteps,
        twoLevelsAtH:[s[3],s[1]],deckFaces:surface.faces.length,outerBoundary:surface.perimeter.length}
    }""",data),flush=True)
    for name in ['paired','eye','oblique']:
        for after in [False, True]:
            page.evaluate('([n,on])=>captureHelma(n,on)',[name,after])
            page.screenshot(path=out/(name+('-deck.png' if after else '-ground.png')))
    assert not errors,errors
