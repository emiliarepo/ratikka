import type {SkyTime} from '../../../render/weather.js'
import {boatAfloat} from '../../../core/calendar.js'
import {falling} from '../../../render/wetness.js'
export type MarineKind='ferry'|'launch'|'sloop'
export interface MarineMark {x:number;z:number;kind:string;lit:boolean}
type Cubic=readonly [number,number,number,number,number,number,number,number]
interface MarineRoute {id:string;kind:MarineKind;speed:number;segments:readonly Cubic[]}
export interface Pose {x:number;z:number;heading:number;phase:number}
export interface MarineFrame extends Pick<SkyTime,'weather'|'turning'|'day'> {time:number;clock?:number;hour:number;season:string;night?:number}
interface MarineData {sea:number;routes:MarineRoute[];marks:MarineMark[]}
function record(value:unknown):value is Record<string,unknown>{
  return !!value&&typeof value==='object'&&!Array.isArray(value)
}
function cubic(value:unknown):value is Cubic{
  return Array.isArray(value)&&value.length===8&&value.every(
    value=>typeof value==='number'&&Number.isFinite(value))&&value.slice(0,6).some(value=>value!==0)
}
function route(value:unknown):value is MarineRoute{
  return record(value)&&typeof value.id==='string'&&
    (value.kind==='ferry'||value.kind==='launch'||value.kind==='sloop')&&
    typeof value.speed==='number'&&Number.isFinite(value.speed)&&value.speed>0&&
    Array.isArray(value.segments)&&value.segments.length>=3&&value.segments.every(cubic)
}
function readMarine(data:unknown):MarineData|undefined{
  if(!data)return
  if(!record(data)||data.version!==1||typeof data.sea!=='number'||!Number.isFinite(data.sea)||!Array.isArray(data.routes))
    throw Error('Unsupported marine data')
  const routes:MarineRoute[]=[]
  for(const value of data.routes){
    if(!route(value))throw Error('Invalid marine route')
    routes.push(value)
  }
  const marks:MarineMark[]=[]
  if(Array.isArray(data.marks)){
    for(const item of data.marks){
      if(record(item)&&typeof item.x==='number'&&Number.isFinite(item.x)&&
         typeof item.z==='number'&&Number.isFinite(item.z)&&typeof item.kind==='string'){
        marks.push({x:item.x,z:item.z,kind:item.kind,lit:!!item.lit})
      }
    }
  }
  return {sea:data.sea,routes,marks}
}

import * as T from 'three'
import type {Node} from 'three/webgpu'
import {mix,modelWorldMatrix,normalize,positionGeometry,positionLocal,smoothstep,vec2,vec3,vec4} from 'three/tsl'
import {grain} from '../../../render/gpu/grain.js'
import {dress,painted} from '../../../render/dress.js'
import {APART,POINTS,WAKES,surround,wakes} from '../../../render/wakes.js'
import {vessel} from './models.js'

/** How high the waves lift something at a place that is `size` metres long. */
export type Lift=(at:Node<'vec2'>,size:number)=>Node<'float'>
/** Lets a hull rise, pitch and roll on the waves that the water shows. */
function afloat<M extends T.MeshLambertMaterial|T.MeshBasicMaterial>(material:M,lift:Lift|undefined,length:number,beam:number){
  if(!lift)return material
  const middle=modelWorldMatrix.mul(vec4(0,0,0,1)).xz,ahead=normalize(modelWorldMatrix.mul(vec4(1,0,0,0)).xz),right=vec2(ahead.y.negate(),ahead.x)
  const at=(way:Node<'vec2'>,metres:number)=>lift(middle.add(way.mul(metres)),length*.4).toVar(),x=length*.32,z=beam*.5
  const bow=at(ahead,x),stern=at(ahead,-x),starboard=at(right,z),port=at(right,-z)
  const up=bow.add(stern).add(starboard).add(port).mul(.25).add(bow.sub(stern).mul(positionLocal.x).div(2*x)).add(starboard.sub(port).mul(positionLocal.z).div(2*z))
  // The waves keep the planks above the water wet and dark, and a green film grows in patches at the line. Below it the paint of the bottom shows. It goes up and down with the hull.
  const ragged=grain(vec2(positionGeometry.x.mul(1.3),positionGeometry.z.mul(.9))).sub(.5),high=positionGeometry.y.add(ragged.mul(.16)).toVar()
  const wet=smoothstep(.34,.12,high),film=smoothstep(.16,.03,high).mul(smoothstep(-.3,-.06,high)).mul(smoothstep(.4,.64,grain(vec2(positionGeometry.x.mul(3.7),positionGeometry.y.mul(2.3).add(positionGeometry.z)))))
  const worn=mix(painted.mul(wet.mul(-.48).add(1)),painted.mul(.3).add(vec3(.03,.042,.016)),film.mul(.7))
  return dress(material,{positionNode:positionLocal.add(vec3(0,up,0)),...(material instanceof T.MeshLambertMaterial?{colorNode:worn}:{})})
}


const {sin,cos,PI}=Math
const wrap=(v:number,n:number)=>v-n*Math.floor(v/n)

// Invert distance with a small monotonic table, then evaluate the actual
// checked cubic and its analytic tangent. No tile-local clocks or integrators.
export function navigation({segments,speed}:Pick<MarineRoute,'segments'|'speed'>) {
  const count=segments.length*128
  const distance=new Float64Array(count+1)
  function sample(t:number,out:Pose) {
    const [a,b,c,d,e,f,g,h]=segments[Math.floor(t)%segments.length]
    const u=t%1
    out.x=((a*u+c)*u+e)*u+g
    out.z=((b*u+d)*u+f)*u+h
    out.heading=-Math.atan2((3*b*u+2*d)*u+f,(3*a*u+2*c)*u+e)
  }
  const p={x:0,z:0,heading:0,phase:0}
  sample(0,p)
  for(let i=1;i<=count;i++) {
    const {x,z}=p
    sample(i/128,p)
    distance[i]=distance[i-1]+Math.hypot(p.x-x,p.z-z)
  }
  const length=distance[count]
  // Whole circuits per day so wrapped simulation clocks join at midnight.
  const rate=length*Math.round(86400*speed/length)/86400
  return (clock:number,out:Pose)=>{
    const t=wrap(clock,86400), tide=2*PI*t/43200
    const s=wrap(rate*t+11*sin(tide*9)+3*sin(tide*43),length)
    let i=0,j=count
    while(j-i>1) {
      const m=(i+j)>>1
      if(distance[m]<=s)i=m
      else j=m
    }
    sample((i+(s-distance[i])/(distance[j]-distance[i]))/128,out)
    const drift=.55*sin(tide*7+out.x*.007+out.z*.002)
    out.x+=sin(out.heading)*drift
    out.z+=cos(out.heading)*drift
    out.phase=t*2*PI/86400
  }
}

// Flat translucent foam just above the mirror. Vertex alpha fades to zero
// at both edges and at the tail. No displacement, depth writes or shadow.
function wash(length:number,beam:number,material:T.Material) {
  const xyz=[],rgba=[],index=[]
  for(const side of [-2,-1,0,1,2]) {
    const crest=Math.abs(side)===2
    const base=xyz.length/3
    for(let i=0;i<=12;i++) {
      const u=i/12
      const x=length*(crest?.445-.68*u:(side?.28:-.46)-u*(side?1.32:.83))
      const z=crest?Math.sign(side)*beam*(.13+.44*(1-(1-u)**4)+.015*sin(i*3)):
        side*beam*(.39+.72*u+.024*sin(i*7))
      const width=beam*(crest?.038+.055*u:side?.04+.14*u:.14+.19*u)
      for(let j=-1;j<=1;j++) {
        xyz.push(x,crest?.045*(1-u):0,z+j*width)
        rgba.push(.73,.88,.84,j?0:Math.min(1,6*u)*(1-u)*(crest?.96:.64+.2*cos(i*4)))
      }
      if(i)for(let k=0;k<2;k++) {
        const a=base+(i-1)*3+k
        index.push(a,a+1,a+3,a+1,a+4,a+3)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('color',new T.Float32BufferAttribute(rgba,4))
  g.setIndex(index)
  const mesh=new T.Mesh(g,material)
  mesh.renderOrder=5001
  return mesh
}

/** `lift` comes with the real waves of Ultra. There the water itself carries the waves and the foam behind a boat. */
export function createMarine(data?:unknown,lift?:Lift) {
  const packed=readMarine(data)
  const group=new T.Group()
  group.name='Vesiliikenne'
  const finish=(length:number,beam:number)=>({
    paint:afloat(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),lift,length,beam),
    light:afloat(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),lift,length,beam)
  })
  const small=finish(8,2.7),large=lift?finish(23,6):small,finishes=new Set([small,large])
  const foam=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide})
  foam.forceSinglePass=true
  const sea=packed?.sea??0
  const boats=(packed?.routes??[]).map((route,i)=>{
    const {paint,light}=route.kind==='ferry'?large:small,{hull,length,beam,detail}=vessel(route.kind,i,paint,light)
    const trail=wash(length,beam,foam)
    const root=new T.Group()
    root.name=route.id
    root.add(hull,trail)
    group.add(root)
    trail.position.y=.045
    return {root,hull,trail,detail,route,length,beam,away:0,locate:navigation(route),pose:{x:0,z:0,heading:0,phase:0},before:{x:0,z:0,heading:0,phase:0}}
  })
  const markList=packed?.marks??[]
  const markColor=(kind:string)=>
    kind==='port'?0xc82828:kind==='starboard'?0x1e8c45:kind.startsWith('cardinal')?0xe5b81e:
    kind==='danger'?0xd43b2f:kind==='leading'||kind==='beacon'||kind==='cairn'?0xebe8e0:0x3070a8
  const markMat=new T.MeshStandardMaterial({roughness:.62,metalness:.1})
  const lanternMat=new T.MeshBasicMaterial({color:0xffffff})
  let sparMesh:T.InstancedMesh|null=null
  let lanternMesh:T.InstancedMesh|null=null
  const litMarks=markList.filter(m=>m.lit)
  const dummy=new T.Object3D(), tint=new T.Color()
  if(markList.length){
    const sparGeo=new T.CylinderGeometry(.14,.22,3.4,7)
    sparMesh=new T.InstancedMesh(sparGeo,markMat,markList.length)
    sparMesh.name='merimerkit'
    markList.forEach((m,i)=>{
      const tall=m.kind==='beacon'||m.kind==='leading'||m.kind==='cairn'
      dummy.position.set(m.x,sea+(tall?2.1:1.2),m.z)
      dummy.scale.set(tall?1.6:1,tall?1.35:1,tall?1.6:1)
      dummy.rotation.set(0,0,0)
      dummy.updateMatrix()
      sparMesh!.setMatrixAt(i,dummy.matrix)
      sparMesh!.setColorAt(i,tint.setHex(markColor(m.kind)))
    })
    sparMesh.instanceMatrix.needsUpdate=true
    if(sparMesh.instanceColor)sparMesh.instanceColor.needsUpdate=true
    group.add(sparMesh)
  }
  if(litMarks.length){
    const lampGeo=new T.SphereGeometry(.26,7,6)
    lanternMesh=new T.InstancedMesh(lampGeo,lanternMat,litMarks.length)
    lanternMesh.name='loistot'
    litMarks.forEach((m,i)=>{
      const tall=m.kind==='beacon'||m.kind==='leading'||m.kind==='cairn'
      dummy.position.set(m.x,sea+(tall?4.6:3.0),m.z)
      dummy.scale.setScalar(1)
      dummy.updateMatrix()
      lanternMesh!.setMatrixAt(i,dummy.matrix)
      const col=m.kind==='port'?0xff4433:m.kind==='starboard'?0x33ff77:0xffe490
      lanternMesh!.setColorAt(i,tint.setHex(col))
    })
    lanternMesh.instanceMatrix.needsUpdate=true
    if(lanternMesh.instanceColor)lanternMesh.instanceColor.needsUpdate=true
    group.add(lanternMesh)
  }
  function update(ctx:MarineFrame,eye:{x:number;z:number}) {
    const winter=ctx.season==='winter'
    group.visible=!winter||markList.length>0
    if(!group.visible){if(lift)wakes.live.value=0;return}
    const night=ctx.night??0
    // Pleasure boats stay home on a day of rain, but not for one shower.
    const rough=falling(ctx)
    foam.opacity=(.55*rough+.82*(1-rough))*(1-.9*night)
    for(const {light} of finishes)light.color.setRGB(.018+night*1.6,.062+night*1.54,.12+night*1.42)
    if(lanternMesh){
      const blink=night>.15?(.35+.65*(.5+.5*sin((ctx.clock??ctx.time)*2.4))):0
      lanternMesh.visible=night>.15
      lanternMat.color.setScalar(1+blink*1.4)
    }
    for(const boat of boats) {
      const {root,hull,trail,detail,route,locate,pose}=boat
      if(winter){root.visible=false;continue}
      locate(ctx.clock??ctx.time,pose)
      const d2=(pose.x-eye.x)**2+(pose.z-eye.z)**2
      const sail=route.kind==='sloop', ferry=route.kind==='ferry'
      root.visible=d2<(ferry?2100:1250)**2 && !(!ferry&&ctx.day?.known&&!boatAfloat(ctx.day,.6)) && !(sail&&(rough&&!ctx.turning||ctx.hour<6||ctx.hour>=22))
      if(!root.visible)continue
      boat.away=d2
      detail(d2<(ferry?340:170)**2)
      root.position.set(pose.x,sea,pose.z)
      root.rotation.y=pose.heading
      const phase=pose.phase*17441+pose.x*.019+pose.z*.01
      const chop=(1+.48*rough)*(ferry?.57:1)
      hull.position.y=.038*chop*sin(phase)
      hull.rotation.x=.021*chop*sin(pose.phase*13711+pose.z*.02)+(sail?.074:0)
      hull.rotation.z=.008*chop*cos(phase)
      trail.visible=!lift&&d2<640**2
      trail.scale.z=1+.037*sin(phase)
    }
    if(lift)draw(ctx.clock??ctx.time)
  }
  /** Writes the nearest boats down for the water. */
  function draw(clock:number) {
    const near=boats.filter(boat=>boat.root.visible).sort((a,b)=>a.away-b.away).slice(0,WAKES)
    wakes.live.value=near.length
    for(let i=0;i<WAKES;i++) {
      const boat=near[i]
      if(!boat){wakes.hulls[i].set(1,1,0,0);continue}
      const {before,route,length,beam}=boat
      wakes.hulls[i].set(length,beam,route.speed,0)
      for(let j=0;j<POINTS;j++) {
        boat.locate(clock-j*APART,before)
        wakes.course[i*POINTS+j].set(before.x,before.z,cos(before.heading),-sin(before.heading))
      }
      surround(i)
    }
  }
  function dispose() {
    group.removeFromParent()
    group.traverse(object=>{if(object instanceof T.Mesh)object.geometry.dispose()})
    group.clear()
    for(const {paint,light} of finishes){paint.dispose();light.dispose()}
    foam.dispose()
    if(lift)wakes.live.value=0
    markMat.dispose()
    lanternMat.dispose()
  }
  /** The boats that go in every weather, wherever they are, with half their length. From high above only their lights are seen. */
  function ferries({clock,time,season}:Pick<MarineFrame,'clock'|'time'|'season'>,take:(pose:Readonly<Pose>,half:number)=>void) {
    if(season==='winter')return
    for(const {route,locate,before,length} of boats)if(route.kind==='ferry'){
      locate(clock??time,before)
      take(before,length/2)
    }
  }
  return {group,sea,update,ferries,dispose}
}
