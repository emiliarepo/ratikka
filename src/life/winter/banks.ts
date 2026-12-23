import * as T from 'three'
import type {Node} from 'three/webgpu'
import {Fn,attribute,cameraViewMatrix,cos,cross,dFdx,dFdy,float,floor,length,max,min,mix,normalGeometry,normalLocal,normalViewGeometry,normalize,
  positionGeometry,positionLocal,positionView,sin,smoothstep,texture,varyingProperty,vec2,vec3,vec4} from 'three/tsl'
import {LitMaterial} from '../../render/gpu/lit.js'
import {addLamplight} from '../../render/lamplight.js'
import {steady} from '../../render/gpu/nodes.js'
import {localSurface,type Tile} from '../../town/ground/spatial.js'
import type {Removed} from '../../town/flora/blades.js'

type Uniforms=Record<string,T.IUniform<unknown>>
interface Track {points:readonly (readonly number[])[];vehicle?:string}
const isTrack=(value:unknown):value is Track=>typeof value==='object'&&value!==null&&'points' in value&&Array.isArray(value.points)
interface Cell {mesh:T.Mesh<T.InstancedBufferGeometry>|null;x:number;z:number;count:number}
/** What lies over the ground at a point within a step of height y: a stop platform, a ramp or a low deck. */
export type Raised=(x:number,z:number,y:number)=>unknown
/** A point on the crest of a bank: `yaw` faces away from the plough, `next` is where the ridge runs on. */
export interface Heap {x:number;y:number;z:number;yaw:number;wide:number;high:number;next?:Heap}

export const CELL=24
/** The longest step along a ridge. Cells must agree on the snow three steps past their edge, and thinning looks a little further. */
const STEP=2.7,REST=STEP*3+2.4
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
    let row=map.get(key)
    if(!row)map.set(key,row=[])
    row.push(x,y,z,u,v,w,vehicle==='sm5'?TRAIN:TRAM)
  }
  return map
}

/**
 * Lay the banks a plough leaves in one cell. They follow the kerb and both
 * sides of the rails, and stay off crossings, platforms, paths and the rails.
 */
export function layBanks(tile:Tile,i:number,k:number,rails:ReadonlyMap<string,readonly number[]>,raised?:Raised,removed:ReturnType<Removed>=()=>false):Heap[]{
  const x0=i*CELL,z0=k*CELL,laid:Heap[]=[],near:number[]=[]
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)near.push(...rails.get((i+a)+'_'+(k+b))??[])
  const zebras=tile.props.filter(p=>p[0]==='zebra'&&Math.abs(Number(p[1])-x0-CELL/2)<CELL&&Math.abs(Number(p[3])-z0-CELL/2)<CELL)
  // Thousands of these run per cell, so read the ground alone and skip its height.
  const inside=(v:number)=>Math.floor(Math.min(192,Math.max(0,v))*tile.factor)+1
  const id=(x:number,z:number)=>tile.ground[inside(z-tile.z)*tile.dim+inside(x-tile.x)]
  function clear(x:number,z:number,wide:number){
    for(const p of zebras)if(Math.hypot(Number(p[1])-x,Number(p[3])-z)<Number(p[5])*.5+2.4)return false
    for(let s=0;s<near.length;s+=7){
      const dx=near[s+3]-near[s],dz=near[s+5]-near[s+2],l2=dx*dx+dz*dz||1,keep=near[s+6]+wide-.5
      const t=Math.min(1,Math.max(0,((x-near[s])*dx+(z-near[s+2])*dz)/l2))
      if((near[s]+t*dx-x)**2+(near[s+2]+t*dz-z)**2<keep*keep)return false
    }
    // A platform edge stays swept.
    return !ways.some(([u,v])=>id(x+u*1.1,z+v*1.1)===16)
  }
  // Stop platforms are slabs over the ground, so snow below one would poke through.
  const covered=(x:number,z:number,wide:number)=>!!raised&&[[0,0],[wide,0],[-wide,0],[0,wide],[0,-wide]].some(([u,v])=>
    raised(x+u,z+v,localSurface(tile,x+u,z+v).y))
  function add(x:number,z:number,yaw:number,high:number,wide:number,street?:{x:number;z:number}){
    const at=localSurface(tile,x,z)
    // Where a wall meets the street there is no ground to push the snow onto.
    if(street&&Math.abs(at.y-localSurface(tile,street.x,street.z).y)>.6)return
    if(!at.blocked&&clear(x,z,wide)&&!covered(x,z,wide)&&!removed(x,at.y,z))laid.push({x,y:at.y,z,yaw,wide,high})
  }
  // Half metres are exact, so two cells find the very same points.
  const edge=Math.ceil(REST)+.5
  for(let a=-edge;a<CELL+edge;a++)for(let b=-edge;b<CELL+edge;b++){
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
    const seed=drift(x*.7+7,z*.7),amount=drift(x*.055,z*.055+40)
    // Verges take the whole load. On a pavement only some stretches are heaped.
    if(!kind&&amount<.42)continue
    const high=kind?.26+.3*amount+.18*seed:.14+.26*amount*seed
    const wide=kind?.5+.34*seed:.32+.16*seed,set=d+(kind?.5:.3)
    add(x+u*set,z+v*set,Math.atan2(u,v),high,wide,{x,z})
  }
  for(let s=0;s<near.length;s+=7){
    const dx=near[s+3]-near[s],dz=near[s+5]-near[s+2],l=Math.hypot(dx,dz)
    if(l<.05||l>60)continue
    for(let t=.6;t<l;t+=1.25)for(const side of [-1,1]){
      const seed=drift((near[s]+dx/l*t)*.7,(near[s+2]+dz/l*t+side*9)*.7),wide=.42+.22*seed
      const out=near[s+6]+wide-.46,x=near[s]+dx/l*t-dz/l*out*side,z=near[s+2]+dz/l*t+dx/l*out*side
      if(x<tile.x||z<tile.z||x>=tile.x+192||z>=tile.z+192)continue
      if(x<x0-REST||z<z0-REST||x>x0+CELL+REST||z>z0+CELL+REST)continue
      const at=localSurface(tile,x,z)
      if(!soft.has(at.id)&&at.id!==20&&at.id!==9||Math.abs(at.y-near[s+1]-(near[s+4]-near[s+1])*t/l)>.6)continue
      add(x,z,Math.atan2(-dz*side,dx*side),.15+.22*drift(x*.09,z*.09)+.08*seed,wide)
    }
  }
  // Two street squares can find the same piece of kerb. The choice between
  // them must not depend on the cell. Only one that stays can push another
  // out, or a run of close points would leave a hole.
  const same=(h:Heap,o:Heap)=>Math.cos(h.yaw-o.yaw)>.3
  const rank=(h:Heap)=>drift(h.x*97,h.z*97)
  const ranked=laid.map(h=>({h,rank:rank(h)})).sort((a,b)=>b.rank-a.rank),crest:Heap[]=[]
  for(const {h} of ranked)if(!crest.some(o=>(o.x-h.x)**2+(o.z-h.z)**2<.49&&same(h,o)))crest.push(h)
  const behind=new Map<Heap,Heap>(),within=(h:Heap,reach:number)=>
    h.x>=x0-reach&&h.x<x0+CELL+reach&&h.z>=z0-reach&&h.z<z0+CELL+reach
  // Every heap the ridge could run on to, nearest first.
  const onward=new Map<Heap,Heap[]>(),after=new Set<Heap>()
  for(const h of crest)if(within(h,STEP*3)){
    const c=Math.cos(h.yaw),s=Math.sin(h.yaw),found:{o:Heap;cost:number}[]=[]
    for(const o of crest){
      const dx=o.x-h.x,dz=o.z-h.z
      if(Math.abs(dx)>STEP||Math.abs(dz)>STEP||!same(h,o))continue
      const along=dx*c-dz*s,across=Math.abs(dx*s+dz*c),long=Math.hypot(dx,dz)
      if(along<.3||long>STEP||across>along||Math.abs(o.y-h.y)>.6*long)continue
      // Between two good places the line may cut a little into a curve or the jagged edge of a kerb.
      const x=h.x+dx/2,z=h.z+dz/2
      if(long>1.8&&road.has(id(x,z))||!clear(x,z,Math.min(h.wide,o.wide)-.15))continue
      found.push({o,cost:along+2*across})
    }
    onward.set(h,found.sort((a,b)=>a.cost-b.cost).map(({o})=>o))
  }
  for(const h of crest)if(within(h,STEP*2)){
    const ways=onward.get(h)??[]
    for(const o of ways)after.add(o)
    // A corner can hold a heap that leads nowhere.
    h.next=ways.find(o=>onward.get(o)?.length)??ways[0]
    if(h.next)behind.set(h.next,h)
  }
  // The ridge follows its neighbours and runs out into the ground at its ends.
  const heaps:Heap[]=[],set=new Map<Heap,Heap>()
  function settle(h:Heap):Heap{
    const known=set.get(h)
    if(known)return known
    const a=behind.get(h)??h,b=h.next??h,dx=b.x-a.x,dz=b.z-a.z
    // The next tile carries on from its edge.
    const edge=Math.min(h.x-tile.x,h.z-tile.z,tile.x+192-h.x,tile.z+192-h.z)<1.3
    const end=!edge&&!(onward.get(h)?.length&&after.has(h))
    const out:Heap={...h,next:undefined,yaw:dx||dz?Math.atan2(-dz,dx):h.yaw,high:end?0:h.high,wide:end?h.wide*.45:h.wide}
    set.set(h,out)
    return out
  }
  for(const h of crest)if(within(h,0)&&(h.next||behind.has(h))){
    const from=settle(h)
    if(h.next)from.next=settle(h.next)
    heaps.push(from)
  }
  return heaps
}

/** One step of the ridge: x runs along it, y is the height and z the way across, plough side first. */
function ridge(steps:number,profile:readonly (readonly [number,number])[]){
  const position:number[]=[],normal:number[]=[],index:number[]=[],m=profile.length
  for(let i=0;i<=steps;i++)for(const [j,[z,y]] of profile.entries()){
    const [a,b]=profile[Math.max(0,j-1)],[c,d]=profile[Math.min(m-1,j+1)]
    position.push(i/steps,y,z);normal.push(0,c-a,b-d)
    const p=i*m+j
    if(i<steps&&j+1<m)index.push(p,p+1,p+m,p+1,p+m+1,p+m)
  }
  return {position:new Float32Array(position),normal:new Float32Array(normal),index}
}
// Steep where the blade cut it, slumped on the far side.
const nearby:readonly (readonly [number,number])[]=[[-1,0],[-.92,.5],[-.74,.94],[-.42,1],[0,.78],[.5,.46],[1.1,.2],[1.9,0]]
const far:readonly (readonly [number,number])[]=[[-1,0],[-.76,.94],[-.1,.82],[.8,.32],[1.9,0]]

type V2=Node<'vec2'>
type V3=Node<'vec3'>
/** The snow used by the banks and the roof edges. */
export function snowMaterial(shared:Uniforms,heaped:boolean){
  const one=float(1),grains=texture(shared.grains.value as T.Texture)
  const sample=(uv:V2)=>(grains.sample(uv) as unknown as Node<'vec4'>).xyz
  const at=varyingProperty('vec3','snowAt'),rise=varyingProperty('float','snowRise')
  // On phones the snow takes the light of the street lamps as the ground beside it does.
  const material=new LitMaterial(light=>addLamplight(light,at,vec3(0,1,0)))
  material.side=heaped?T.FrontSide:T.DoubleSide
  material.positionNode=heaped?Fn(()=>{
    const from=attribute<'vec4'>('ridgeFrom','vec4'),to=attribute<'vec4'>('ridgeTo','vec4'),form=attribute<'vec4'>('ridgeForm','vec4')
    const clods=(p:V2,size:number)=>(grains.sample(p.div(256*size)).level(float(0)) as unknown as Node<'vec4'>).xyz.sub(.5)
    const p=positionGeometry,n=normalGeometry
    const side=mix(vec2(sin(form.x),cos(form.x)),vec2(sin(form.y),cos(form.y)),p.x).toVar()
    const wide=mix(form.z,form.w,p.x).toVar(),crest=mix(from,to,p.x).toVar(),high=crest.w.add(.12).toVar()
    normalLocal.assign(normalize(vec3(side.x.mul(n.z).mul(high),n.y.mul(wide),side.y.mul(n.z).mul(high))))
    // Noise comes from the place, so neighbouring steps meet without a seam.
    const place=crest.xyz.add(vec3(side.x,0,side.y).mul(p.z).mul(wide)).toVar()
    const slab=clods(place.xz,.8).toVar(),chunk=clods(floor(place.xz.div(.27)).add(.5),1)
    // A cross-section shifts as one, or a low bank would fold into spikes.
    const shift=clods(floor(crest.xz.div(.27)).add(.5),1).y
    const crust=min(1,crest.w.mul(4)).toVar(),upper=smoothstep(.1,.7,p.y).toVar()
    // The foot sinks in, so no edge floats over a slope or a kerb.
    place.y.addAssign(p.y.mul(high).mul(crust.mul(slab.x.mul(.8).add(upper.mul(.75).mul(chunk.x))).add(1)).sub(.12))
    place.xz.addAssign(side.mul(crust).mul(slab.y.mul(.3).add(shift.mul(.3).mul(upper))))
    at.assign(place)
    rise.assign(p.y)
    return place
  })():Fn(()=>{
    at.assign(positionLocal)
    rise.assign(attribute<'float'>('rise','float'))
    return positionLocal
  })()
  material.colorNode=Fn(()=>{
    const coarse=sample(at.xz.mul(2.3/256*8)).x.toVar(),fine=sample(at.xz.add(at.y).mul(19/256*4)).y
    const tone=vec3(.80,.835,.89).mul(coarse.mul(.17).add(.88).add(fine.mul(.08))).toVar()
    if(!heaped)return tone
    // Slush and grit from the street collect at the foot and between the clods.
    const grit=sample(at.xz.add(at.y.mul(.7)).mul(3.1/256)).z
    const pit=sample(at.xz.add(at.y.mul(vec2(.7,-.9))).mul(46/256)).x.mul(.5).add(sample(at.xz.sub(at.y.mul(vec2(.5,.8))).mul(17/256)).y.mul(.5))
    tone.mulAssign(mix(.74,1.06,smoothstep(.25,.6,pit)))
    return mix(tone,vec3(.36,.345,.33),max(one.sub(smoothstep(.2,.95,rise.add(coarse.sub(.5).mul(.8)))).mul(.75),smoothstep(.56,.8,grit).mul(.5)))
  })()
  if(heaped)material.normalNode=Fn(()=>{
    // Broken crust: flat faces, with smaller crumbs close by.
    const facet=normalize(cross(dFdx(positionView),dFdy(positionView)))
    const crumb=sample(at.xz.add(at.y.mul(vec2(.6,-.8))).mul(14/256)).add(sample(at.xz.sub(at.y.mul(vec2(.8,.5))).mul(5/256))).sub(1) as V3
    return normalize(mix(normalize(normalViewGeometry),facet,.5)
      .add(cameraViewMatrix.mul(vec4(crumb,0)).xyz.mul(1.5).div(length(positionView).mul(.12).add(1))))
  })()
  return steady(material)
}

/** Ploughed snow around the eye. A few cells are filled per frame, like the grass. */
export function createBanks(shared:Uniforms,routes:Record<string,unknown>,removed:Removed,raised?:Raised){
  const group=new T.Group(),cells=new Map<string,Cell>()
  group.name='Lumivallit'
  const shapes=[ridge(5,nearby),ridge(2,far)].map(({position,normal,index})=>({position:new T.BufferAttribute(position,3),normal:new T.BufferAttribute(normal,3),index:new T.BufferAttribute(new Uint16Array(index),1)}))
  let rails:Map<string,number[]>|undefined,material:LitMaterial|undefined,plain=-1
  function fill(i:number,k:number,tile:Tile):Cell{
    rails??=railMap(routes)
    const steps=layBanks(tile,i,k,rails,raised,removed(tile)).flatMap(({next,...from})=>next&&(from.high||next.high)?[[from,next] as const]:[])
    const cell:Cell={mesh:null,x:(i+.5)*CELL,z:(k+.5)*CELL,count:steps.length}
    if(!steps.length)return cell
    const from=new Float32Array(steps.length*4),to=new Float32Array(steps.length*4),form=new Float32Array(steps.length*4)
    let low=Infinity,high=-Infinity
    for(const [n,[a,b]] of steps.entries()){
      from.set([a.x,a.y,a.z,a.high],n*4)
      to.set([b.x,b.y,b.z,b.high],n*4)
      form.set([a.yaw,b.yaw,a.wide,b.wide],n*4)
      low=Math.min(low,a.y,b.y);high=Math.max(high,a.y+a.high,b.y+b.high)
    }
    const g=new T.InstancedBufferGeometry(),shape=shapes[plain]
    g.setAttribute('position',shape.position)
    g.setAttribute('normal',shape.normal)
    g.setIndex(shape.index)
    for(const [name,row] of [['ridgeFrom',from],['ridgeTo',to],['ridgeForm',form]] as const)
      g.setAttribute(name,new T.InstancedBufferAttribute(row,4))
    g.instanceCount=steps.length
    g.boundingSphere=new T.Sphere(new T.Vector3(cell.x,(low+high)/2,cell.z),CELL*.75+(high-low)/2+STEP)
    const mesh=cell.mesh=new T.Mesh(g,material??=snowMaterial(shared,true))
    mesh.receiveShadow=true
    mesh.matrixAutoUpdate=false
    group.add(mesh)
    return cell
  }
  function drop(key:string,cell:Cell){
    cell.mesh?.removeFromParent()
    const g=cell.mesh?.geometry
    if(g){
      // All banks share one shape. Disposing of it here would take it from the others too.
      g.deleteAttribute('position').deleteAttribute('normal').setIndex(null)
      g.dispose()
    }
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
