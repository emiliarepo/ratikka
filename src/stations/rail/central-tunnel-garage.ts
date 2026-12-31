import {BufferAttribute,InstancedMesh,Matrix4,type Group} from 'three'
import {initialLevel} from '../../render/levels.js'
import {Batch} from '../../render/mesh.js'
import type {SkyUniforms} from '../../render/weather.js'
import {bicycle} from '../../town/streets/clutter/bicycle.js'
import {tunnelPaint} from './central-tunnel-finish.js'
import type {Corner,Shell} from './central-tunnel-shell.js'
import {FLOOR,garage,garageFront as front,inCity} from './central-tunnel-plan.js'
import type {StationBatch} from './station-batch.js'
import type {Work} from './ground-cuts.js'

/** Where bicycles stand: place, height, and whether they look into the room. */
export type Parked=readonly (readonly [u:number,v:number,h:number,turn:0|1])[]
const grey=0x767b7d,yellow=0xd9a51c,white=0xe2e1dc,dark=0x33393c,CEILING=3.02,PITCH=.46,UPPER=1.32
const chance=(i:number)=>{const s=Math.sin(i*12.9898+4.1)*43758.5453;return s-Math.floor(s)}

/** The garage behind its windows: pale walls, a cream floor, white columns and racks on two levels. Nobody walks in yet. */
export function* bicycleGarage(shell:Shell,m:StationBatch):Work<Parked>{
  const {from,to,back,sill,head}=garage,bikes:[number,number,number,0|1][]=[],still=()=>[0,0] as const,n=12
  for(let i=0;i<n;i++){
    yield
    const a=from+(to-from)*i/n,b=from+(to-from)*(i+1)/n,p=front(a)+.24,q=front(b)+.24,rows=[0,.5,1]
    for(let k=1;k<rows.length;k++){
      const at=(u:number,start:number,t:number,h:number):Corner=>[u,start+(back-start)*t,h],t=rows[k-1],r=rows[k]
      shell.plain.face([at(a,p,t,FLOOR),at(b,q,t,FLOOR),at(b,q,r,FLOOR),at(a,p,r,FLOOR)],[0,0,1],still,[.6,.55,.44],[k===1?.86:.74,0])
      shell.plain.face([at(a,p,t,CEILING),at(b,q,t,CEILING),at(b,q,r,CEILING),at(a,p,r,CEILING)],[0,0,-1],still,[.8,.8,.77],[.66,0])
    }
    shell.plain.face([[a,back,FLOOR],[b,back,FLOOR],[b,back,CEILING],[a,back,CEILING]],[0,-1,0],still,[.74,.73,.69],[.72,0])
    // The inside of the wall below and above the glass.
    for(const [low,high] of [[FLOOR,FLOOR+sill],[FLOOR+head,CEILING]])
      shell.plain.face([[a,p,low],[b,q,low],[b,q,high],[a,p,high]],[0,1,0],still,[.74,.73,.69],[.6,0])
    // A deep sill, and steel frames with a wider post at every fourth pane.
    const l=inCity(a,p-.12,FLOOR+sill-.02),r=inCity(b,q-.12,FLOOR+sill-.02)
    m.beam(l,r,.28,.05,white)
    m.beam(inCity(a,p-.12,FLOOR+head+.03),inCity(b,q-.12,FLOOR+head+.03),.26,.07,dark)
    for(const t of [0,.5]){
      const u=a+(b-a)*t,v=front(u)+.1
      m.post(inCity(u,v,FLOOR+sill),t?.028:.05,head-sill,dark,t?.028:.05,4)
    }
    shell.glass.face([[a,p-.14,FLOOR+sill],[b,q-.14,FLOOR+sill],[b,q-.14,FLOOR+head],[a,p-.14,FLOOR+head]],[0,-1,0],still,[1,1,1],[1,0])
    // Two rails for hands before the windows.
    for(const h of [.62,.86])m.beam(inCity(a,front(a)-.08,FLOOR+h),inCity(b,front(b)-.08,FLOOR+h),.04,.04,0xb9b8b1)
  }
  for(const u of [from,to])shell.plain.face([[u,front(u)+.24,FLOOR],[u,back,FLOOR],[u,back,CEILING],[u,front(u)+.24,CEILING]],[u===from?1:-1,0,0],still,[.74,.73,.69],[.68,0])
  yield
  let serial=0
  for(const [r,deep] of [1.75,5.1].entries()){
    const start=from+1,end=to-1
    for(let bay=start;bay<end;bay+=6.4){
      yield
      const last=Math.min(end,bay+5.4),line=(u:number)=>front(u)+deep
      if(last-bay<2)continue
      for(const h of [FLOOR+.1,FLOOR+UPPER])for(const d of [-.62,.62])m.beam(inCity(bay,line(bay)+d,h),inCity(last,line(last)+d,h),.07,.07,grey)
      for(const u of [bay,last])for(const d of [-.62,.62])m.post(inCity(u,line(u)+d,FLOOR),.035,UPPER+.1,grey,.035,4)
      for(let u=bay+.3;u<last-.1;u+=PITCH){
        const v=line(u),i=serial++
        for(const h of [FLOOR+.08,FLOOR+UPPER+.05])m.beam(inCity(u,v-.85,h),inCity(u,v+.8,h),.075,.04,grey)
        m.beam(inCity(u,v-.92,FLOOR+UPPER+.02),inCity(u,v-.82,FLOOR+UPPER+.02),.2,.035,yellow)
        for(const [k,h] of [FLOOR+.1,FLOOR+UPPER+.07].entries())if(chance(i*2+k+r*991)<(k?.42:.8))bikes.push([u,v,h,chance(i+77*k)<.5?1:0])
      }
    }
  }
  for(let u=from+4;u<to;u+=8.2)m.post(inCity(u,front(u)+3.5,FLOOR),.21,CEILING-FLOOR,white,.21,14)
  return bikes
}

/** The bicycles in the racks: a few builds in several colours, copied. A phone leaves the racks empty. */
export function* parkedBicycles(places:Parked,root:Group,night?:SkyUniforms['night']):Work<{dispose():void}|undefined>{
  if(initialLevel.compact||!places.length)return
  const paints=[0x24282b,0x7d1f1c,0x2f4d68,0xb9b6ab,0x3d5a43,0x54575a],parts:InstancedMesh[]=[],material=tunnelPaint(null,night),turn=new Matrix4(),spot=new Matrix4()
  for(const [i,paint] of paints.entries()){
    yield
    const batch=new Batch(),own=places.filter((_,k)=>Math.floor(chance(k*3+1)*paints.length)===i)
    bicycle(batch,(x,y,d=0)=>[x,y,d],[3,19,8,24,1,17][i],paint)
    if(!own.length)continue
    const mesh=batch.mesh(material,'Pyörät tallissa')
    if(!mesh)continue
    const given=new Float32Array(mesh.geometry.getAttribute('position').count*2).fill(0)
    for(let k=0;k<given.length;k+=2)given[k]=.62+.3*Math.min(1,mesh.geometry.getAttribute('position').getY(k/2))
    mesh.geometry.setAttribute('given',new BufferAttribute(given,2))
    const all=new InstancedMesh(mesh.geometry,material,own.length)
    all.name='Pyörät tallissa'
    for(const [k,[u,v,h,way]] of own.entries()){
      const [x,y,z]=inCity(u,v,h)
      // Along the racks, which stand across the room.
      turn.makeRotationY(.052+(way?Math.PI/2:-Math.PI/2)+(chance(k*7+i)-.5)*.05)
      all.setMatrixAt(k,spot.makeTranslation(x,y,z).multiply(turn))
    }
    all.computeBoundingSphere()
    root.add(all)
    parts.push(all)
  }
  return {dispose(){for(const p of parts){p.geometry.dispose();p.dispose()}material.dispose()}}
}
