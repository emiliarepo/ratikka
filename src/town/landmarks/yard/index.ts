import {complete} from '../../../core/works.js'
import {centralWells,centralOpening,centralBelow} from '../../../stations/rail/central-passage.js'
import {lobbies,lobby} from '../asema/hall-plan.js'
import * as T from 'three'
import {initialLevel} from '../../../render/levels.js'
import {packCopies} from '../../../render/packed.js'
import type {Laid} from '../../../render/gpu/paving.js'
import {batch} from '../laiturikatos/frame.js'
import type {YardData} from './data.js'
type Finish = 'deck'|'bed'|'studs'
type Batch = ReturnType<typeof batch>

export const replacedIds=['b739969']
const c=Math.cos(.052),s=Math.sin(.052)
/** Worn concrete gives back a good third of the light. Cream, the platforms were one glaring sheet at noon. */
const CONCRETE=0xa5a098
const steel=0x5a4940, ink=0x303638, red=0xc03725

// The house along track 19 stands up to 0.7 m from the edge of the mapped platform. Its paving goes on to the wall.
const beside=['deck',19,-262,-412,-147.75,-147.4,-147,-147] as const

// Four metres across. Seeded aggregate, staggered paving joints and studs.
function* finish(kind: Finish){
  const n=512,pixels=new Uint8Array(n*n*4)
  let seed=771
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const chips=new Float64Array(128*128)
  for(let i=0;i<chips.length;i++)chips[i]=rand()
  for(let i=0;i<n*n;i++){
    if(i%8192===0)yield
    const x=i%n,y=i>>9
    let value=219+32*rand()
    if(kind==='bed'){
      const u=(x+Math.floor(rand()*3))>>2,v=(y+Math.floor(rand()*3))>>2
      value=99+120*chips[(u%128)+128*(v%128)]+35*rand()
    }else if(kind==='deck'){
      const u=x+((y>>6)%2)*64
      value+=15*chips[(u>>7)+8*(y>>6)]
      if(y%64<2||u%128<2)value-=76
    }else{
      const d=Math.hypot(x%8-4,y%8-4)
      if(d<3)value=y%8<4?255:154
    }
    value=Math.min(value,255)
    pixels[i*4]=pixels[i*4+1]=pixels[i*4+2]=value
    pixels[i*4+3]=255
  }
  const map=new T.DataTexture(pixels,n,n)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  if(kind==='deck')map.userData.laid={across:4,down:8,bond:true,metres:4} satisfies Laid
  return map
}

function buffer(g: Batch,x: number,z: number){
  const {box,tube}=g
  for(const d of [-1,1]){
    const u=x+d*.762
    box(u,3.63,z+1.53,.24,.17,3.56,ink)
    tube([u,3.66,z+2.94],[u,4.64,z+.16],.19,red)
    box(u,4.15,z+.16,.17,1.08,.24,red)
    for(let i=0;i<6;i++)box(u,3.64,z+.55+i*.43,.32,.23,.15,steel)
    tube([u,4.51,z],[u,4.51,z-.28],.27,ink,8)
    box(u,4.51,z-.31,.46,.39,.09,ink)
  }
  box(x,4.52,z+.05,2.77,.4,.27,red)
  for(let j=-3;j<=3;j++)box(x+j*.394,4.52,z-.09,.18,.29,.02,0xffeee0)
  box(x,4.94,z+.1,.065,.66,.08,ink)
  box(x,5.25,z+.1,.57,.45,.08,red)
  box(x,5.25,z+.05,.45,.1,.025,0xfff7df)
}

export function createYard(data:YardData,ring=false,laid=false){return complete(yardSteps(data,ring,laid))}

/** `laid` says that the railway draws the tracks here too, over the gravel that shows from far away. */
export function* yardSteps(data:YardData,ring=false,laid=false){
  const group=new T.Group()
  group.name='Helsinki Central • Raiteet 1–19'
  group.position.set(-200,0,-100)
  group.rotation.y=.052
  const make=(map:T.Texture|null=null)=>batch(group,new T.MeshPhongMaterial({
    vertexColors:true,side:T.DoubleSide,map,shininess:5
  }))
  const g=make(),deck=make(yield* finish('deck')),bed=make(yield* finish('bed')),studs=make(yield* finish('studs'))
  function strip(target: Batch,a: number,b: number,l: number,m: number,r: number,t: number,y: number,color: number){
    target.quad([l,y,a],[r,y,a],[t,y,b],[m,y,b],color,
      [l,a,r,a,t,b,m,b].map(n=>n/4))
  }
  for(const [kind,,a,b,l,m,r,t] of [...data.spans,...data.tracks.some(({track})=>track===19)?[beside]:[]]){
    if(kind==='deck'){
      const wells=ring?centralWells.filter(w=>w.n<a&&w.b>b&&w.l>=Math.max(l,m)&&w.r<=Math.min(r,t)):[]
      if(!wells.length)strip(deck,a,b,l,m,r,t,4.1,CONCRETE)
      const left=(z:number)=>l+(m-l)*(a-z)/(a-b)
      const right=(z:number)=>r+(t-r)*(a-z)/(a-b)
      let start=a
      for(const w of wells.sort((u,v)=>v.b-u.b)){
        const end=Math.min(a,w.b),next=Math.max(w.n,b)
        if(start>end)strip(deck,start,end,left(start),left(end),right(start),right(end),4.1,CONCRETE)
        strip(deck,end,next,left(end),left(next),w.l,w.l,4.1,CONCRETE)
        strip(deck,end,next,w.r,w.r,right(end),right(next),4.1,CONCRETE)
        start=next
      }
      if(wells.length&&start>b)strip(deck,start,b,left(start),left(b),right(start),right(b),4.1,CONCRETE)
      for(const [x,u] of [[l,m],[r,t]])
        g.quad([x,3,a],[u,3,b],[u,4.1,b],[x,4.1,a],0x746e64)
    }else strip(bed,a,b,l,m,r,t,3.26,0x817469)
  }
  const sleeperTop=3.4,footTop=sleeperTop+.008,headBase=3.525,headTop=3.55
  const sleepers: [x: number,z: number,yaw: number][]=[]
  for(const tr of [...data.tracks,...data.branches]){
    yield
    let next=.24
    for(let i=1;i<tr.points.length;i++){
      const [x,a]=tr.points[i-1],[u,b]=tr.points[i]
      const line=(lo: number,hi: number,y: number,color: number,target=g)=>strip(target,a,b,x+lo,u+lo,x+hi,u+hi,y,color)
      if(!laid)for(const d of [-.762,.762]){
        line(d-.092,d+.092,footTop,steel)
        for(const [width,low,high] of [[.092,sleeperTop,footTop],[.028,footTop,headBase],[.038,headBase,headTop]]){
          for(const e of [d-width,d+width])
            g.quad([x+e,low,a],[u+e,low,b],[u+e,high,b],[x+e,high,a],steel)
        }
        line(d-.038,d+.038,headTop,0xd1cdc4)
      }
      if(!tr.track)continue
      if(!laid)for(;next<a-b;next+=.61)
        sleepers.push([x+(u-x)*next/(a-b),a-next,Math.atan2(x-u,a-b)])
      next-=a-b
      if(a<=tr.end)continue
      const end=Math.max(b,tr.end),v=x+(u-x)*(a-end)/(a-b)
      const band=(l: number,r: number,h: number,col: number,target=g)=>{
        const d=tr.side
        strip(target,a,end,x+l*d,v+l*d,x+r*d,v+r*d,h,col)
      }
      band(1.8,2.24,4.108,0xd0ccc2)
      band(2.24,2.57,4.112,0xedc657,studs)
      band(2.57,2.62,4.109,0x777165)
      band(2.64,2.72,4.11,0xfdf7e6)
      const d=tr.side*1.798
      g.quad([x+d,3.94,a],[v+d,3.94,end],[v+d,4.108,end],[x+d,4.108,a],0xcbc5b7)
    }
    if(tr.track){
      buffer(g,...tr.stop)
      const [x,z]=tr.points[0]
      // Close the entire end wall, including the space between paired roads.
      const other=tr.track>1?data.tracks[tr.track-1+tr.side].points[0]:null
      const inner=other?(other[0]+x)/2:x-tr.side*1.8
      const outer=x+tr.side*1.8
      g.box((inner+outer)/2,3.65,z+.005,Math.abs(outer-inner),.9,.03,0x827b71)
      g.box((inner+outer)/2,4.105,z+.14,Math.abs(outer-inner),.022,.27,0xd7cebd)
    }
  }
  // Ten thousand sleepers are 100,000 triangles. In rows of 60 m only those in view are drawn.
  const tie=new T.BoxGeometry(2.58,.15,.245),wood=new T.MeshLambertMaterial({color:0x938e84}),matrix=new T.Matrix4()
  // They lie on the gravel, so nobody sees them from below. The fourth of the six sides is the bottom.
  tie.clearGroups()
  tie.setIndex([...tie.index!.array].filter((_,i)=>i<18||i>=24))
  const rows=new Map<number,typeof sleepers>()
  for(const at of sleepers){
    const k=Math.floor(at[1]/60),row=rows.get(k)
    if(row)row.push(at)
    else rows.set(k,[at])
  }
  for(const row of rows.values()){
    yield
    const ties=new T.InstancedMesh(tie,wood,row.length)
    for(const [i,[x,z,yaw]] of row.entries())ties.setMatrixAt(i,matrix.makeRotationY(yaw).setPosition(x,sleeperTop-.075,z))
    if(initialLevel.compact)packCopies(ties)
    ties.name='sleepers'
    ties.receiveShadow=true
    ties.userData.still=true
    group.add(ties)
  }
  for(const target of [deck,bed,studs,g]){
    const mesh=yield* target.finishing()
    // The white edge and the plain lip are in the same batch as the rails.
    mesh.material.userData.platformLight=true
  }

  function surface(x: number,z: number,y?: number){
    const u=(x+200)*c-(z+100)*s,v=(x+200)*s+(z+100)*c
    if(ring&&(y!==undefined&&centralBelow(x,z,y)||centralOpening(u,v)))return null
    if(u< -147||u>8.6||v< -500||v> -53.3)return null
    // The halls of the station own the floor of the lobbies. Shops stand between those.
    if(ring&&v>lobby.front-.06&&lobbies.some(p=>Math.abs(u-p)<=lobby.half))return null
    if(v>lobby.front-.3&&(!ring||lobbies.every(p=>Math.abs(u-p)>lobby.half-.24)))return {x,y:4.1,z,blocked:true,id:'yard-shops',kind:'wall'}
    for(const [kind,n,a,b,l,m,r,t] of data.spans){
      if(v>a||v<b)continue
      const f=(a-v)/(a-b)
      if(u<l+(m-l)*f||u>r+(t-r)*f)continue
      const post=data.supports.some(([p,q,r])=>Math.abs(u-p)<r+.27&&Math.abs(v-q)<r+.27)
      return {x,y:kind==='deck'?4.1:3.55,z,blocked:post||kind==='bed',
        id:'yard-'+n,kind:post?'support':kind==='bed'?'track':'platform'}
    }
    return null
  }
  function dispose(){
    for(const mesh of group.children){
      if(mesh instanceof T.InstancedMesh)mesh.dispose()
      if(!(mesh instanceof T.Mesh))continue
      const geometry:unknown=mesh.geometry,material:unknown=mesh.material
      if(geometry instanceof T.BufferGeometry)geometry.dispose()
      if(material instanceof T.Material){
        if('map' in material && material.map instanceof T.Texture)material.map.dispose()
        material.dispose()
      }
    }
    group.clear()
  }
  return {group,update(){},surface,dispose}
}
