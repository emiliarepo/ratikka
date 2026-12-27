import {complete} from '../../../core/works.js'
import {normalSteps} from '../../../render/panels.js'
import * as THREE from 'three'
type XZ = readonly [x: number,z: number]
type Point = readonly [x: number,y: number,z: number]
type Ground = (x: number,z: number)=>number
interface Batch {p: number[]; uv: number[]; rgb: number[]; idx: number[]; mat: THREE.MeshStandardMaterial}

// Helsinki 2025 building register, simplified to centimetres in RATIKKA X,Z.
// Rings start at the north-west and run east along the plaza.
export const hall: XZ[] = [[2026.47,-772.91],[2038.05,-771.54],[2038.17,-772.62],
  [2049.17,-771.40],[2049.06,-770.32],[2051.36,-770.07],[2077.51,-781.68],
  [2112.92,-780.86],[2103.6,-776.77],[2106.04,-771.22],[2099.13,-768.19],
  [2096.75,-773.61],[2057.24,-756.28],[2025.32,-759.81],[2025.07,-757.59],
  [2022.98,-757.82],[2023.82,-765.59],[2025.63,-765.38]]
export const security: XZ[] = [[1998.08,-776.04],[2018.89,-773.75],[2011.8,-764.11],
  [2000.66,-772.30],[1999.64,-773.30],[1999.21,-773.96]]
export const foundation = 4.979

// Quadratic fillets at the two bends in the northern eave.
export const footprint: XZ[] = [[1998.08,-776.04],[2012,-775.77],[2046,-772.65]]
function bend(cx: number,cz: number,x: number,z: number) {
  const [a,b]=footprint[footprint.length-1]
  for(let i=1;i<=12;i++){
    const t=i/12, s=1-t
    footprint.push([a*s*s+2*s*t*cx+x*t*t,b*s*s+2*s*t*cz+z*t*t])
  }
}
bend(2050.7,-772.19,2055.3,-774.23)
footprint.push([2069.5,-780.53])
bend(2074.8,-782.95,2079.6,-782.84)
footprint.push([2103,-782.15],[2112.92,-780.86],[2103.6,-776.77],[2107.1,-766.3],
  [2092,-765],[2073,-760.6],[2052,-751.8],[2031,-750.4],[2025,-754.3],
  [2000.66,-772.30],[1999.64,-773.30],[1999.21,-773.96])

// Piecewise fall from the saddle above the west passage to both low tips.
const ridge=2023.08
const top = (x: number) => 13.193+(x-ridge)*(x<ridge ? .127 : -.0398)
const metal=0x443b34, bronze=0x756353, pine=0xe0bb90, dark=0x302620
const edges = (ring: readonly XZ[]) => ring.map((a,i): [XZ,XZ]=>[a,ring[(i+1)%ring.length]])

export function createZoo(options:{ground?:Ground}={}) {
  return complete(zooSteps(options))
}

export function* zooSteps({ground=()=>5}:{ground?:Ground}={}) {
  // A tile can leave during construction. Sample both foundations together.
  const foundations=[hall,security].map(ring=>ring.map(point=>ground(...point)))
  const group=new THREE.Group()
  group.name='Paanu · Korkeasaari'
  group.position.set(2050,0,-770)
  let seed=73877
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const batches: Batch[]=[]
  function batch(options: THREE.MeshStandardMaterialParameters={}) {
    const b: Batch={p:[],uv:[],rgb:[],idx:[],mat:new THREE.MeshStandardMaterial({
      vertexColors:true,side:THREE.DoubleSide,roughness:.82,...options})}
    batches.push(b)
    return b
  }
  const interior=batch({emissive:0xffae56}), solid=batch(), glass=batch({transparent:true,opacity:.61,depthWrite:false,roughness:.19,
    metalness:.16,emissive:0x18272e}), lights=batch({emissive:0xffc178})
  const color=new THREE.Color()
  function face(b: Batch,points: readonly Point[],tint: THREE.ColorRepresentation,value=1,u=1,v=1){
    const n=b.p.length/3
    color.set(tint).multiplyScalar(value)
    for(const [x,y,z] of points){
      b.p.push(x-2050,y,z+770)
      b.rgb.push(color.r,color.g,color.b)
    }
    b.idx.push(n,n+1,n+2)
    b.uv.push(0,0,u,0,u,v)
    if(points.length===4){ b.idx.push(n,n+2,n+3);b.uv.push(0,v) }
  }
  // Local s increases along the edge, d is positive outwards.
  function edge([x,z]: XZ,[X,Z]: XZ){
    const L=Math.hypot(X-x,Z-z),a=(X-x)/L,b=(Z-z)/L
    const pt=(s: number,y: number,d=0): Point=>[x+a*s+b*d,y,z+b*s-a*d]
    const height=(s: number)=>top(x+a*s)
    function panel(s: number,t: number,y: number,Y: number,d: number,c: number,k=1,m=solid){
      face(m,[pt(s,y,d),pt(t,y,d),pt(t,Y,d),pt(s,Y,d)],c,k)
    }
    function box(s: number,t: number,y: number,Y: number,d: number,D: number,c: number,m=solid,k=1){
      panel(s,t,y,Y,D,c,k,m)
      panel(t,s,y,Y,d,c,k,m)
      for(const r of [s,t])face(m,[pt(r,y,d),pt(r,y,D),pt(r,Y,D),pt(r,Y,d)],c,k*.84)
      for(const h of [y,Y])face(m,[pt(s,h,d),pt(t,h,d),pt(t,h,D),pt(s,h,D)],c,k)
    }
    return {L,height,pt,panel,box}
  }

  // Text is drawn from system type. A single cutout atlas serves all elevations.
  const canvas=typeof document==='undefined'?null:document.createElement('canvas')
  const labels=['Korkeasaari ZOO','LIPUT   ·   BILJETTER   ·   TICKETS','KAHVILA   ·   KAFÉ   ·   CAFÉ',
    'KAUPPA   ·   BUTIK   ·   SHOP','WC','KAHVILA','VALVOMO','ULOSKÄYNTI   /   EXIT','TERVETULOA','KORKEASAARI']
  type Edge = ReturnType<typeof edge>
  let lettering: Batch | undefined,sedum=solid
  if(canvas){
    canvas.width=1024;canvas.height=128*labels.length
    const ctx=canvas.getContext('2d')
    if(!ctx)throw new TypeError('Canvas 2D context unavailable')
    ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle'
    labels.forEach((s,i)=>{
      ctx.font=i===0?'bold 112px Georgia, serif':'bold 100px Arial, sans-serif'
      ctx.fillText(s,512,128*i+65,995)
    })
    yield
    lettering=batch({map:new THREE.CanvasTexture(canvas),alphaTest:.39})
  }
  // A low-cost, original sky/treeline reflection, shared by every pane.
  // Keep the horizon continuous across the mullions and leave the room visible.
  if(canvas){
    // Subtle variations in the sedum mat, anchored to metre coordinates.
    const mat=document.createElement('canvas')
    mat.width=mat.height=256
    const garden=mat.getContext('2d')
    if(!garden)throw new TypeError('Canvas 2D context unavailable')
    garden.fillStyle='#ced29c';garden.fillRect(0,0,256,256)
    for(let i=0;i<6800;i++){
      if(i%512===0)yield
      garden.fillStyle=['#a69b71','#b7c087','#788358','#d6bf86'][i%4]
      garden.globalAlpha=.16+rand()*.41
      garden.fillRect(rand()*256,rand()*256,rand()*7,rand()*5)
    }
    const leaves=new THREE.CanvasTexture(mat)
    leaves.colorSpace=THREE.SRGBColorSpace
    leaves.wrapS=leaves.wrapT=THREE.RepeatWrapping
    sedum=batch({map:leaves})
    const sky=document.createElement('canvas')
    sky.width=1024;sky.height=256
    const c=sky.getContext('2d')
    if(!c)throw new TypeError('Canvas 2D context unavailable')
    const g=c.createLinearGradient(0,0,0,256)
    const stops: [number,string][]=[[0,'#556773'],[.46,'#cee5e9'],[.57,'#ffecbc'],
      [.64,'#697475'],[.75,'#879498'],[1,'#c6c1af']]
    for(const [p,t] of stops)g.addColorStop(p,t)
    c.fillStyle=g;c.fillRect(0,0,1024,256)
    for(let i=0;i<700;i++){
      if(i%128===0)yield
      const x=rand()*1024,h=19+Math.sin(x*.024)*6+rand()*22
      c.fillStyle=i%2?'#253c45aa':'#374d4faa'
      c.beginPath();c.moveTo(x-9,165);c.lineTo(x,165-h);c.lineTo(x+9,165);c.fill()
    }
    for(let i=0;i<1100;i++){
      if(i%256===0)yield
      c.fillStyle=i%3?'#fbdeac25':'#05293130'
      c.fillRect(rand()*1024,151+rand()*105,rand()*41,rand()*1.7)
    }
    const texture=new THREE.CanvasTexture(sky)
    texture.colorSpace=THREE.SRGBColorSpace
    texture.wrapS=THREE.RepeatWrapping
    glass.mat.map=texture
    glass.mat.emissiveMap=texture
    glass.mat.forceSinglePass=true
  }
  function sign(e: Edge,i: number,s: number,y: number,w: number,h: number,d: number){
    if(!lettering)return
    const {pt}=e
    face(lettering,[pt(s+w/2,y,d),pt(s-w/2,y,d),pt(s-w/2,y+h,d),pt(s+w/2,y+h,d)],0x502f22)
    const v=1-(i+1)/labels.length
    lettering.uv.splice(-8,8,0,v,1,v,1,v+1/labels.length,0,v+1/labels.length)
  }
  function boards(e: Edge,s: number,t: number,y: number,Y: number,d=0){
    const count=Math.ceil((t-s)/.167),w=(t-s)/count
    e.panel(s,t,y,Y,d-.012,bronze)
    for(let i=0;i<count;i++){
      const r=s+i*w
      e.panel(r,r+w-.006,y,Y,d+rand()*.007,pine,.81+rand()*.29)
    }
  }
  function windows(e: Edge,s: number,t: number,y: number,Y: number,d: number,door=false){
    const n=door?Math.max(2,Math.round((t-s)/1.12)):Math.ceil((t-s)/1.52)
    for(let j=0;j<=n;j++){
      const r=s+(t-s)*j/n
      e.box(r-.027,r+.027,y,Y,d-.095,d+.019,door?bronze:metal)
      if(j===n)break
      const end=r+(t-s)/n
      e.panel(r,end,y,Y,d,0xe8f5ff,.79+rand()*.26,glass)
      const u=r/30,U=end/30,v=(y-4.9)/6.7,V=(Y-4.9)/6.7
      glass.uv.splice(-8,8,u,v,U,v,U,V,u,V)
      // Fine bird markings and pale joints on the curtain wall.
      for(let u=r+.12;u<end;u+=.16)e.panel(u,u+.009,y,Y,d+.008,0xb6bab1,.8,glass)
    }
    for(const h of [y,Y-.074])e.box(s,t,h,h+.074,d-.1,d+.025,metal)
    if(door){
      e.box(s,t,Y-.16,Y,d-.08,d+.08,metal)
      e.box(s,t,y+.97,y+1.013,d+.02,d+.036,bronze)
      for(const r of [s+.02,t-.14,(s+t)/2-.048])
        e.box(r,r+.105,y,Y,d+.02,d+.071,metal)
    }
  }
  function portal(e: Edge,s: number,t: number,y: number,index: number){
    const mid=(s+t)/2,w=index===0?3.38:1.28,H=y+2.6
    boards(e,s,mid-w,y,H,.06);boards(e,mid+w,t,y,H,.06)
    boards(e,s,t,H,y+3.68,.06)
    windows(e,mid-w,mid+w,y,H,0,true)
    e.box(s,t,y+3.68,y+3.73,-.12,.1,bronze)
    sign(e,index,mid,H+.23,index===0?4.7:3.1,.55,.09)
    if(index===0){
      for(const r of [s+1.01,t-1.01]){
        e.box(r-.65,r+.65,y+.32,y+2.52,.066,.094,dark)
        e.panel(r-.59,r+.59,y+.39,y+2.45,.1,0xc0d576)
        sign(e,8,r,y+2.02,1.05,.14,.12)
        sign(e,9,r,y+1.8,1.05,.14,.12)
        for(let i=0;i<8;i++){
          const a=i*.785
          face(solid,[[0,0],[.28*Math.cos(a),.28*Math.sin(a)],[.44*Math.cos(a+.4),.44*Math.sin(a+.4)]]
            .map(([u,v])=>e.pt(r+u,y+1.2+v,.12)),i%2?0x355e45:0x688948)
        }
      }
      for(let i=1;i<=3;i++)sign(e,i,s+1.05,H+1-i*.292,1.72,.18,.094)
    }
  }
  function floor(ring: readonly XZ[],h: (x: number)=>number,c: number,b=solid){
    for(const tri of THREE.ShapeUtils.triangulateShape(ring.map(([x,z])=>new THREE.Vector2(x,z)),[])){
      face(b,tri.map((i): Point=>{const [x,z]=ring[i];return [x,h(x),z]}),c)
      if(b!==solid)b.uv.splice(-6,6,...tri.flatMap(i=>ring[i].map(v=>v/11)))
    }
  }
  for(const ring of [hall,security]){
    const main=ring===hall,y=main?foundation:5.05
    floor(ring,()=>y+.015,0xb4a28c)
    const heights=foundations[main?0:1]
    for(const [i,[a,b]] of edges(ring).entries()){
      yield
      const e=edge(a,b),{L,box,height,pt}=e
      const H=Math.min(height(0),height(L))-1.44
      const base=Math.min(y-.55,heights[i]-.1,heights[(i+1)%ring.length]-.1)
      const bottom=y+((main&&[2,6,15].includes(i))||(!main&&i<=1) ? .015 : .085)
      box(0,L,base,bottom,-.18,.012,0x938a7c)
      face(solid,[pt(0,H),pt(L,H),pt(L,height(L)-.12),pt(0,height(0)-.12)],dark)
      if(main&&[0,2,4,5,6].includes(i)){
        if(i===2){
          // Recessed lobby and low ticket counter beyond the sliding doors.
          e.panel(0,L,y,H,-7,0xa48d76,.68,interior)
          box(2,L-2,y,y+.86,-6.8,-5.95,0xab8063)
          box(1.91,L-1.91,y+.86,y+.95,-6.9,-5.85,pine)
          for(let u=2;u<L-1;u+=1.36){
            box(u,u+.06,y+3.26,H,-4.8,-4.74,bronze)
            box(u-.11,u+.17,y+3.08,y+3.27,-4.9,-4.62,pine,lights)
          }
          portal(e,0,L,bottom,0)
          windows(e,0,L,bottom+3.73,H,0)
        }else if(i===6){
          windows(e,0,3,bottom,H,0)
          portal(e,3,9,bottom,5)
          windows(e,3,9,bottom+3.73,H,0)
          windows(e,9,16,bottom,H,0)
          boards(e,16,L,bottom,H)
        }else windows(e,0,L,bottom,H,0)
        // Interior exhibits, counter, kick plates and pendant lamps.
        if(i===0||i===5||i===6){
          const end=i===6?16:L
          e.panel(0,end,bottom,H,-4.1,0x866448,1,interior)
          for(let u=.5;u<end;u+=1.25)box(u,u+.08,bottom,H,-4.12,-4,metal)
          for(let h=.3;h<2.1;h+=.46){
            box(0,end,bottom+h,bottom+h+.055,-4,-3.6,bronze)
            for(let u=.3;u<end-.3;u+=.42+rand()*.36)
              box(u,u+.2,bottom+h+.055,bottom+h+.12+.24*rand(),-3.98,-3.68,rand()>.5?0xc1834f:0x567976)
          }
          for(let s=1;s<end-.65;s+=2.35){
            box(s-.45,s+.45,bottom,bottom+.79,-2.6,-2,0xa5825e)
            box(s-.53,s+.53,bottom+.79,bottom+.86,-2.7,-1.9,pine)
            box(s-.018,s+.018,bottom+2.72,H,-2.32,-2.29,metal)
            box(s-.18,s+.18,bottom+2.61,bottom+2.75,-2.49,-2.12,0xffdc98,lights)
          }
        }
      }else if((main&&i===15)||(!main&&i===1)){
        portal(e,0,L,bottom,main?7:6)
        boards(e,0,L,bottom+3.73,H)
      }else if(!main&&i===0){
        boards(e,0,13,bottom,H)
        portal(e,13,L,bottom,6)
        boards(e,13,L,bottom+3.73,H)
      }else{
        boards(e,0,L,bottom,H)
        if(main&&i===1)for(let j=1;j<=4;j++)sign(e,j,L/2,y+3.4-j*.31,1,.17,.035)
      }
    }
  }
  // Clip the roof at the ridge before triangulation so it cannot sag across it.
  for(const side of [1,-1]){
    const ring: XZ[]=[]
    for(const [a,b] of edges(footprint)){
      if((a[0]-ridge)*side>0)ring.push(a)
      if((a[0]-ridge)*(b[0]-ridge)<0)
        ring.push([ridge,a[1]+(b[1]-a[1])*(ridge-a[0])/(b[0]-a[0])])
    }
    floor(ring,x=>top(x)-.105,0xc0c895,sedum)
    floor(ring,x=>top(x)-1.38,0x493728)
  }
  function* shakes(e: Edge,s: number,t: number,rows: number,full=false){
    const {pt,height}=e
    const n=Math.ceil((t-s)/.155),w=(t-s)/n
    for(let j=0;j<rows;j++){
      if(j%4===0)yield
      const high=j*.36,low=high+.394
      for(let i=0;i<n;i++){
        const a=s+i*w,b=a+w-.008
        if(full&&height(a)-high<4.86)continue
        const shade=.68+rand()*.41,l=low+.028*rand()
        const A=pt(a,Math.max(4.86,height(a)-l),.095),B=pt(b,Math.max(4.86,height(b)-l),.095)
        face(solid,[A,B,pt(b,height(b)-high,.024),pt(a,height(a)-high,.024)],0xe4c49e,shade)
        face(solid,[A,B,pt(b,height(b)-l,.012),pt(a,height(a)-l,.012)],bronze,.72)
      }
    }
  }
  for(const [i,[a,b]] of edges(footprint).entries()){
    const crosses=(a[0]-ridge)*(b[0]-ridge)<0
    const path: XZ[]=crosses?[a,[ridge,a[1]+(b[1]-a[1])*(ridge-a[0])/(b[0]-a[0])],b]:[a,b]
    for(let j=1;j<path.length;j++)yield* clad(path[j-1],path[j],i)
  }
  function* clad(a: XZ,b: XZ,i: number){
    const e=edge(a,b),{pt,height,L}=e
    function strip(lo: number,hi: number,d: number,c: number){
      face(solid,[pt(0,height(0)-lo,d),pt(L,height(L)-lo,d),
        pt(L,height(L)-hi,d),pt(0,height(0)-hi,d)],c)
    }
    strip(1.39,0,0,dark)
    strip(.04,-.015,.035,bronze)
    face(solid,[pt(0,height(0),0),pt(L,height(L),0),pt(L,height(L),-.25),pt(0,height(0),-.25)],0xafa38c)
    if(i===0||i===27||i===28||i>=37){
      const start=i===27?16:0
      face(solid,[pt(start,4.7),pt(L,4.7),pt(L,height(L)-1.3),pt(start,height(start)-1.3)],dark)
      if(start>0)yield* shakes(e,0,start,4)
      yield* shakes(e,start,L,24,true)
    }else yield* shakes(e,0,L,4)
    if(i<=28){
      // Staggered pendants fringing the soffit, individually lit by the scene.
      for(let r=0;r<4;r++)for(let s=.05;s<L;s+=.155){
        const d=-.12-r*.19,h=height(s)-1.365,lo=h-.18-rand()*.44
        face(solid,[pt(s,lo,d),pt(s,lo,d-.27),pt(s,h,d-.27),pt(s,h,d)],pine,.55+rand()*.4)
        e.panel(s,s+.035,lo,h,d,pine,.75)
      }
      for(let s=1.5;s<L;s+=3.1)e.box(s-.07,s+.07,height(s)-1.74,height(s)-1.68,-.58,-.44,pine,lights)
    }
  }
  // Covered passage between the security office and ticket hall.
  for(let x=2015;x<2024;x+=.21){
    const h=top(x)-1.36
    for(let z=-773;z<-762;z+=.69){
      const depth=.12+rand()*.31
      face(solid,[[x,h,z],[x,h,z+.66],[x,h-depth,z+.66],[x,h-depth,z]],pine,.64+rand()*.34)
    }
  }
  // Low roof safety rail at the planted hillside edge.
  for(let i=31;i<35;i++){
    const {L,height,box,pt}=edge(footprint[i],footprint[i+1])
    const n=Math.ceil(L/1.65)
    for(let j=0;j<n;j++){
      const s=j*L/n
      box(s,s+.035,height(s)-.12,height(s)+.74,-.45,-.412,metal)
    }
    for(const y of [.23,.7])face(solid,[pt(0,height(0)+y,-.43),pt(L,height(L)+y,-.43),
      pt(L,height(L)+y+.04,-.43),pt(0,height(0)+y+.04,-.43)],metal)
  }
  const gate=edge(security[1],hall[0])
  for(let i=0;i<=6;i++){
    const s=i*gate.L/6
    gate.box(s-.065,s+.065,4.87,top(gate.pt(s,0)[0])-1.34,-.13,.13,bronze)
    if(i<6){
      gate.panel(s,s+gate.L/6,5.08,7.92,0,0x627578,1,glass)
      glass.uv.splice(-8,8,0,0,.06,0,.06,.45,0,.45)
    }
  }
  const rail=edge([2016.2,-768.9],[2023.94,-768.05])
  for(let s=0;s<3;s+=1.29)rail.box(s-.045,s+.045,4.95,6.12,-.045,.045,metal)
  for(const y of [5.26,5.66,6.08])rail.box(0,2.64,y,y+.045,-.035,.035,bronze)
  for(const b of batches){
    yield
    const g=new THREE.BufferGeometry()
    const attrs: [string,number[],number][]=[['position',b.p,3],['color',b.rgb,3],['uv',b.uv,2]]
    for(const [name,array,size] of attrs)
      g.setAttribute(name,new THREE.Float32BufferAttribute(array,size))
    g.setIndex(b.idx)
    yield* normalSteps(g)
    const mesh=new THREE.Mesh(g,b.mat)
    mesh.castShadow=b===solid
    mesh.receiveShadow=true
    group.add(mesh)
    b.p=[];b.rgb=[];b.uv=[];b.idx=[]
  }
  function update({night=0}: {night?: number}={}){
    interior.mat.emissiveIntensity=.1+night*.49
    lights.mat.emissiveIntensity=1.5+night*2.3
    glass.mat.opacity=.62-night*.34
    glass.mat.emissive.set(0x778490).lerp(color.set(0x4b4846),night)
    if(lettering)lettering.mat.emissive.set(0x261307).multiplyScalar(night)
    solid.mat.emissive.set(0x120c08).multiplyScalar(night)
  }
  update()
  return {group,update,dispose(){
    for(const mesh of group.children){
      if(!(mesh instanceof THREE.Mesh))continue
      const geometry:unknown=mesh.geometry,material:unknown=mesh.material
      if(geometry instanceof THREE.BufferGeometry)geometry.dispose()
      if(material instanceof THREE.MeshStandardMaterial){
        material.map?.dispose()
        material.dispose()
      }
    }
    group.clear()
  }}
}
