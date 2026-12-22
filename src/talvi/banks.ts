import * as T from 'three'
import {localSurface,type Tile} from '../core/spatial.js'

type Uniforms=Record<string,T.IUniform<unknown>>
interface Track {points:readonly (readonly number[])[];vehicle?:string}
const isTrack=(value:unknown):value is Track=>typeof value==='object'&&value!==null&&'points' in value&&Array.isArray(value.points)
interface Cell {mesh:T.Mesh<T.InstancedBufferGeometry>|null;x:number;z:number;count:number}
/** Where a heap lies: centre, heading along the bank and its half sizes. */
export interface Heap {x:number;y:number;z:number;yaw:number;long:number;wide:number;high:number}

export const CELL=24
/** How far a heap looks for its neighbours. */
const REST=4
const road=new Set([7,22,25]),soft=new Set([0,1,2,3,14,15]),paved=new Set([6,10,11,12,19,23])
const ways=Array.from({length:8},(_,i)=>[Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)] as const)
const TRAM=2.45,TRAIN=2.95

/** Smooth value noise in 0–1, the same for every visit. */
export function drift(x:number,z:number){
  const at=(i:number,k:number)=>{
    let h=Math.imul(i,73856093)^Math.imul(k,19349663)
    h=Math.imul(h^h>>>13,1274126177)
    return ((h^h>>>16)>>>0)/4294967296
  }
  const i=Math.floor(x),k=Math.floor(z),u=x-i,v=z-k,a=u*u*(3-2*u),b=v*v*(3-2*v)
  return (at(i,k)*(1-a)+at(i+1,k)*a)*(1-b)+(at(i,k+1)*(1-a)+at(i+1,k+1)*a)*b
}

/** Rails in coarse buckets as x, y, z, x, y, z and the clearance a heap must keep. */
export function railMap(routes:Record<string,unknown>){
  const map=new Map<string,number[]>()
  for(const {points,vehicle} of Object.values(routes).filter(isTrack))for(let i=0;i+1<points.length;i++){
    const [x,y,z]=points[i],[u,v,w]=points[i+1],key=Math.floor(x/CELL)+'_'+Math.floor(z/CELL)
    const row=map.get(key),item=[x,y,z,u,v,w,vehicle==='sm5'?TRAIN:TRAM]
    if(row)row.push(...item)
      else map.set(key,item)
  }
  return map
}

/**
 * Lay the banks a plough leaves in one cell. They follow the kerb and both
 * sides of the rails, and stay off crossings, platforms, paths and the rails.
 */
export function layBanks(tile:Tile,i:number,k:number,rails:ReadonlyMap<string,readonly number[]>):Heap[]{
  const x0=i*CELL,z0=k*CELL,laid:Heap[]=[],near:number[]=[]
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)near.push(...rails.get((i+a)+'_'+(k+b))??[])
  const zebras=tile.props.filter(p=>p[0]==='zebra'&&Math.abs(Number(p[1])-x0-CELL/2)<CELL&&Math.abs(Number(p[3])-z0-CELL/2)<CELL)
  const id=(x:number,z:number)=>localSurface(tile,x,z).id
  function clear(x:number,z:number,wide:number){
    for(const p of zebras)if(Math.hypot(Number(p[1])-x,Number(p[3])-z)<Number(p[5])*.5+2.4)return false
    for(let s=0;s<near.length;s+=7){
      const dx=near[s+3]-near[s],dz=near[s+5]-near[s+2],l2=dx*dx+dz*dz||1
      const t=Math.min(1,Math.max(0,((x-near[s])*dx+(z-near[s+2])*dz)/l2))
      if(Math.hypot(near[s]+t*dx-x,near[s+2]+t*dz-z)<near[s+6]+wide-.5)return false
    }
    // A platform edge stays swept.
    return !ways.some(([u,v])=>id(x+u*1.1,z+v*1.1)===16)
  }
  function add(x:number,z:number,yaw:number,high:number,wide:number,seed:number){
    const at=localSurface(tile,x,z)
    if(at.blocked||!clear(x,z,wide))return
    laid.push({x,y:at.y,z,yaw:yaw+(seed-.5)*.24,long:.95+.55*seed,wide,high})
  }
  for(let a=-REST-.5;a<CELL+REST+1;a++)for(let b=-REST-.5;b<CELL+REST+1;b++){
    const x=x0+a,z=z0+b
    if(x<tile.x||z<tile.z||x>=tile.x+192||z>=tile.z+192||!road.has(id(x,z)))continue
    let u=0,v=0,out=0
    for(const [c,s] of ways)if(!road.has(id(x+c*1.2,z+s*1.2))){u+=c;v+=s;out++}
    const l=Math.hypot(u,v)
    if(!out||out>5||l<.8)continue
    u/=l;v/=l
    let d=0
    while(d<1.6&&road.has(id(x+u*d,z+v*d)))d+=.12
    // Skip a thin kerb to see what lies behind it.
    const behind=id(x+u*(d+.55),z+v*(d+.55)),kind=soft.has(behind)?1:paved.has(behind)?0:-1
    if(kind<0||d>=1.6)continue
    const seed=drift(x*3.1+7,z*3.1),amount=drift(x*.055,z*.055+40)
    // Verges take the whole load. On a pavement only some stretches are heaped.
    if(!kind&&amount<.42)continue
    const high=kind?.3+.3*amount+.1*seed:.12+.24*amount*seed+.05
    const wide=kind?.52+.3*seed:.3+.12*seed,set=d+(kind?.5:.3)
    add(x+u*set,z+v*set,Math.atan2(u,v),high,wide,seed)
  }
  for(let s=0;s<near.length;s+=7){
    const dx=near[s+3]-near[s],dz=near[s+5]-near[s+2],l=Math.hypot(dx,dz)
    if(l<.05||l>60)continue
    for(let t=.6;t<l;t+=1.25)for(const side of [-1,1]){
      const seed=drift((near[s]+t)*2.7,(near[s+2]+side*9)*2.7),wide=.42+.22*seed
      const out=near[s+6]+wide-.46,x=near[s]+dx/l*t-dz/l*out*side,z=near[s+2]+dz/l*t+dx/l*out*side
      if(x<tile.x||z<tile.z||x>=tile.x+192||z>=tile.z+192)continue
      if(x<x0-REST||z<z0-REST||x>x0+CELL+REST||z>z0+CELL+REST)continue
      const at=localSurface(tile,x,z)
      if(!soft.has(at.id)&&at.id!==20&&at.id!==9||Math.abs(at.y-near[s+1]-(near[s+4]-near[s+1])*t/l)>.6)continue
      add(x,z,Math.atan2(-dz*side,dx*side),.17+.22*drift(x*.09,z*.09),wide,seed)
    }
  }
  // Neighbours decide the height: a bank runs out at its ends, and a plough
  // never leaves one mound on its own.
  const heaps:Heap[]=[]
  for(const h of laid){
    if(h.x<x0||h.x>=x0+CELL||h.z<z0||h.z>=z0+CELL)continue
    let n=0
    for(const o of laid)if(Math.abs(o.x-h.x)<REST&&Math.abs(o.z-h.z)<REST&&Math.hypot(o.x-h.x,o.z-h.z)<REST)n++
    // The next tile is out of sight from here, so its share is assumed.
    const edge=Math.min(h.x-tile.x,h.z-tile.z,tile.x+192-h.x,tile.z+192-h.z)
    if(edge<REST)n=n*2
    if(n<5)continue
    const full=Math.min(1,(n-3)/5)
    heaps.push({...h,high:h.high*(.35+.65*full),wide:h.wide*(.6+.4*full)})
  }
  return heaps
}

function dome(rings:number,segments:number){
  const position:number[]=[],index:number[]=[]
  for(let r=0;r<=rings;r++){
    const a=r/rings*Math.PI/2
    for(let s=0;s<segments;s++){
      const b=s/segments*Math.PI*2
      position.push(Math.cos(a)*Math.cos(b),Math.sin(a),Math.cos(a)*Math.sin(b))
      const p=r*segments+s,q=r*segments+(s+1)%segments
      if(r<rings)index.push(p,p+segments,q)
      if(r<rings-1)index.push(q,p+segments,q+segments)
    }
  }
  return {position:new Float32Array(position),index}
}

/** The snow used by the banks and the roof edges. */
export function snowMaterial(shared:Uniforms,heaped:boolean){
  const material=new T.MeshLambertMaterial({side:heaped?T.FrontSide:T.DoubleSide})
  material.customProgramCacheKey=()=>'talvi-'+heaped
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{grains:shared.grains})
    const head='uniform sampler2D grains;\nvarying vec3 snowAt;varying float snowRise;\n'
    shader.vertexShader=head+(heaped?'attribute vec4 heapAt,heapSize;\n':'attribute float rise;\n')+shader.vertexShader
      .replace('#include <beginnormal_vertex>',heaped?`
        float hc=cos(heapSize.w),hs=sin(heapSize.w);
        mat3 heapTurn=mat3(hc,0.,-hs,0.,1.,0.,hs,0.,hc);
        vec3 objectNormal=normalize(heapTurn*vec3(position.x/heapSize.x,position.y/heapSize.y*.8+.35,position.z/heapSize.z));
      `:'#include <beginnormal_vertex>')
      .replace('#include <begin_vertex>',heaped?`
        vec3 transformed=heapTurn*(position*heapSize.xyz)+heapAt.xyz;
        float lump=textureLod(grains,transformed.xz*1.7/256.*8.,0.).x-.5;
        transformed+=vec3(lump*.16,lump*.12*position.y,-lump*.16);
        // The foot sinks in, so no edge floats over a slope or a kerb.
        transformed.y-=.14*(1.-position.y);
        snowAt=transformed;snowRise=position.y;
      `:'#include <begin_vertex>\nsnowAt=transformed;snowRise=rise;')
    shader.fragmentShader=head+shader.fragmentShader.replace('#include <color_fragment>',`
      float coarse=texture2D(grains,snowAt.xz*2.3/256.*8.).x,fine=texture2D(grains,(snowAt.xz+snowAt.y)*19./256.*4.).y;
      vec3 snowTone=vec3(.80,.835,.89)*(.88+.17*coarse+.08*fine);
      ${heaped?`// Slush and grit from the street collect at the foot.
      snowTone=mix(snowTone,vec3(.36,.345,.33),(1.-smoothstep(.05,.62,snowRise+.35*(coarse-.5)))*.55);`:''}
      diffuseColor.rgb=snowTone;`)
  }
  return material
}

/** Ploughed snow around the eye. A few cells are filled per frame, like the grass. */
export function createBanks(shared:Uniforms,routes:Record<string,unknown>){
  const group=new T.Group(),cells=new Map<string,Cell>()
  group.name='Lumivallit'
  const shapes=[dome(3,9),dome(2,6)].map(({position,index})=>({position:new T.BufferAttribute(position,3),index:new T.BufferAttribute(new Uint16Array(index),1)}))
  let rails:Map<string,number[]>|undefined,material:T.MeshLambertMaterial|undefined,plain=-1
  function fill(i:number,k:number,tile:Tile):Cell{
    rails??=railMap(routes)
    const heaps=layBanks(tile,i,k,rails),cell:Cell={mesh:null,x:(i+.5)*CELL,z:(k+.5)*CELL,count:heaps.length}
    if(!heaps.length)return cell
    const at=new Float32Array(heaps.length*4),size=new Float32Array(heaps.length*4)
    let low=Infinity,high=-Infinity
    for(const [n,h] of heaps.entries()){
      at.set([h.x,h.y,h.z,0],n*4)
      size.set([h.long,h.high+.14,h.wide,h.yaw],n*4)
      low=Math.min(low,h.y);high=Math.max(high,h.y+h.high)
    }
    const g=new T.InstancedBufferGeometry(),shape=shapes[plain]
    g.setAttribute('position',shape.position)
    g.setAttribute('normal',shape.position)
    g.setIndex(shape.index)
    g.setAttribute('heapAt',new T.InstancedBufferAttribute(at,4))
    g.setAttribute('heapSize',new T.InstancedBufferAttribute(size,4))
    g.instanceCount=heaps.length
    g.boundingSphere=new T.Sphere(new T.Vector3(cell.x,(low+high)/2,cell.z),CELL*.75+(high-low)/2+1)
    const mesh=cell.mesh=new T.Mesh(g,material??=snowMaterial(shared,true))
    mesh.receiveShadow=true
    mesh.matrixAutoUpdate=false
    group.add(mesh)
    return cell
  }
  function drop(key:string,cell:Cell){
    cell.mesh?.removeFromParent()
    cell.mesh?.geometry.dispose()
    cells.delete(key)
  }
  return {
    group,
    get heaps(){let n=0;for(const c of cells.values())n+=c.count;return n},
    update(eye:{x:number;z:number},active:ReadonlyMap<string,{tile:Tile}>,on:boolean,simple:boolean){
      group.visible=on
      if(plain!==Number(simple)||!on){
        for(const [key,cell] of cells)drop(key,cell)
        plain=Number(simple)
        if(!on)return
      }
      const reach=simple?62:112,ci=Math.floor(eye.x/CELL),ck=Math.floor(eye.z/CELL),n=Math.ceil(reach/CELL)
      const distance=(i:number,k:number)=>Math.hypot(Math.max(0,Math.abs((i+.5)*CELL-eye.x)-CELL/2),Math.max(0,Math.abs((k+.5)*CELL-eye.z)-CELL/2))
      let best:readonly [number,number,number]|undefined
      const wanted:(readonly [number,number,number])[]=[]
      for(let i=ci-n;i<=ci+n;i++)for(let k=ck-n;k<=ck+n;k++){
        const d=distance(i,k)
        if(d<reach&&!cells.has(i+'_'+k)&&active.has(Math.floor((i+.5)*CELL/192)+'_'+Math.floor((k+.5)*CELL/192))){
          const item=[d,i,k] as const
          wanted.push(item)
          if(!best||d<best[0])best=item
        }
      }
      // Fill everything at once after a jump, then one cell per frame.
      const next=cells.size?best?[best]:[]:wanted
      for(const [,i,k] of next){
        const tile=active.get(Math.floor((i+.5)*CELL/192)+'_'+Math.floor((k+.5)*CELL/192))
        if(tile)cells.set(i+'_'+k,fill(i,k,tile.tile))
      }
      for(const [key,cell] of cells)if(Math.hypot(cell.x-eye.x,cell.z-eye.z)>reach+CELL*1.8)drop(key,cell)
    },
    dispose(){
      for(const [key,cell] of cells)drop(key,cell)
      material?.dispose()
    }
  }
}
