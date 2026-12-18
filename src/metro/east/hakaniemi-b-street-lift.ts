import {Batch,type Point} from '../stations/frame.js'
import {verticalLift,type LiftFloor} from '../access/vertical-lift.js'
import type {StationContact} from '../access/walk-surface.js'
import {Group} from 'three'

export const hakaBStreetLift='n11230259883'
const cx=220.1341,cz=-1278.9383,depth=1.05,width=.86,door=.554
export const hakaBLevels=[5.92,.660] as const
export const hakaBHead:readonly (readonly [number,number])[]=[
  [217.04,-1273.50],[219.10,-1274.08],[221.22,-1276.61],[221.22,cz+depth],
  [219.08,cz+depth],[219.08,-1277.03],[216.98,-1275.105],
]
export const hakaBSlot=[
  [cx-width-.072,cz-depth-.02],[cx+width+.072,cz-depth-.02],
  [cx+width+.072,cz+depth+.02],[cx-width-.072,cz+depth+.02],
] as const

// OSM change 192045177 shows opposite doors, from the south on the
// street landing and from the north on the +0.660 ticket-hall landing.
// 2020 plan and the January 2024 B photo establish the position beside
// the fixed stair and stainless finish. Dimensions are physical game
// fits within that plotted shaft, not a statement of certified car size.
export function createHakaniemiBStreetLift(){
  return createHakaniemiLiftCar({cx,cz,depth,width,door,levels:hakaBLevels,upperSide:1,travel:6.05,
    name:'Hakaniemi B · street to north ticket hall',cab:'Public B lift car',hint:'Lift · entrance B',
    destinations:['To Porthaninkatu','To ticket hall']})
}
type CarSpec={cx:number;cz:number;depth:number;width:number;door:number;levels:readonly[number,number];
  upperSide:-1|1;travel:number;name:string;cab:string;hint:string;destinations:readonly[string,string];
  atBottom?:boolean}
export function createHakaniemiLiftCar(spec:CarSpec){
  const {cx,cz,depth,width,door,levels}=spec,body=.215
  const group=new Group(),cab=new Group(),release:(()=>void)[]=[]
  group.name=spec.name;cab.name=spec.cab
  group.add(cab)
  const world=([x,y,z]:Point):Point=>[cx+x,y,cz+z]
  const steel=0x989d9b,trim=0xb0b5b4,bodywork=0x51585b,paper=0xf2e8ce
  const motion=verticalLift(levels,spec.atBottom?1:0,spec.travel),mesh=new Batch(world),fixed=new Batch(world)
  mesh.box(0,-.045,0,2*width-.01,.045,2*depth+.01,0xa9aaa3)
  mesh.box(0,2.24,0,2*width+.03,.062,2*depth+.03,steel)
  for(const s of [-1,1]){
    mesh.box(s*(width-.019),0,0,.04,2.27,2*depth+.04,steel)
    mesh.box(s*(width-.048),.875,0,.063,.048,2*depth-.47,trim)
    mesh.box(s*(width-.05),1.905,0,.05,.038,2*depth,0xb3b8b3)
    fixed.box(s*(width+.049),levels[1]-.18,0,.08,levels[0]-levels[1]+2.61,2*depth+.18,bodywork)
  }
  for(const z of [-.54,.54])
    mesh.box(0,2.208,z,1.35,.022,.116,0xffefd3)
  mesh.box(-width+.049,.85,.48,.058,.39,.12,bodywork)
  for(const h of [.97,1.07])mesh.box(-width+.086,h,.48,.014,.044,.052,0x86acb5)
  release.push(mesh.finish(cab))
  function side(i:LiftFloor){return i===0?spec.upperSide:-spec.upperSide}
  function plane(i:LiftFloor){return depth*side(i)}
  for(const f of [0,1] as const){
    const y= levels[f],z=plane(f)
    const b=new Batch(world)
    for(const s of [-1,1]){
      b.box(s*(door+.155),y,z,.31,2.253,.108,steel)
      b.box(s*(door+.015),y,z+side(f)*.036,.028,2.2,.078,trim)
      b.box(s*(width-.033),y,z+side(f)*.045,.019,2.253,.07,0x41474a)
    }
    b.box(0,y+2.197,z,2*width+.003,.257,.10,steel)
    b.box(0,y-.032,z+side(f)*.061,2*width-.016,.032,.286,trim)
    // The real B lift has its destination panel over the door and
    // flush call plate to the left of the street landing, not a gate.
    b.box(0,y+2.322,z+side(f)*.077,1.207,.408,.044,bodywork)
    b.box(0,y+2.516,z+side(f)*.105,1.17,.18,.018,0xc62c2a)
    b.box(-.27*side(f),y+2.364,z+side(f)*.106,.55,.135,.018,0x237496)
    b.box(-.760*side(f),y+.889,z+side(f)*.077,.12,.27,.044,trim)
    b.box(-.760*side(f),y+1.010,z+side(f)*.105,.038,.049,.025,0x5190a6)
    for(const s of [-1,1])
      b.box(s*(width+.03),y+2.721,z+.42*side(f),.16,.027,.48,paper)
    release.push(b.finish(group))
    const other=-z,yClose=f===0?y-.145:y-.185
    fixed.box(0,yClose,other,2*width,2.47,.068,bodywork)
  }
  fixed.box(0,levels[1]+.50,plane(0),2*width+.005,levels[0]-levels[1]-.66,.059,bodywork)
  fixed.box(0,levels[1]+2.46,plane(1),2*width+.005,levels[0]-levels[1]-.21,.059,bodywork)
  release.push(fixed.finish(group))
  function leaves(f:LiftFloor,moving:boolean){
    const z=plane(f)-side(f)*(moving?.058:-.011),y=moving?0:levels[f]
    const slices=([-1,1] as const).map(s=>{
      const g=new Group(),m=new Batch(world)
      g.name=moving?'Car door leaf':'Landing door leaf'
      m.box(s*door/2,y+.021,z+s*.0025,door+.012,2.169,.046,moving?steel:0x7b8284)
      m.box(s*(door-.031),y+.028,z+.024*side(f),.024,2.151,.019,trim)
      release.push(m.finish(g));(moving?cab:group).add(g)
      return {g,s}
    })
    return (clear:number)=>{
      for(const {g,s} of slices){g.position.x=s*clear*door;g.visible=clear<.995}
    }
  }
  const outer=[leaves(0,false),leaves(1,false)],inner=[leaves(0,true),leaves(1,true)]
  function update(){
    const state=motion.state()
    cab.position.y=state.y
    for(const f of [0,1] as const){outer[f](state.doors[f]);inner[f](state.doors[f])}
    group.updateMatrixWorld(true)
  }
  update()
  const inPlan=([x,,z]:Point,pad=0)=>Math.abs(x-cx)<width+pad&&Math.abs(z-cz)<depth+pad
  const levelAt=(y:number):LiftFloor|undefined=>Math.abs(y-levels[0])<.14?0:Math.abs(y-levels[1])<.14?1:undefined
  const onCar=(at:Point)=>inPlan(at,.006)&&Math.abs(at[1]-motion.state().y)<.14
  const cmp=(p:Point,g:LiftFloor)=>(p[2]-cz-plane(g))*side(g)
  const contact:StationContact={
    floor(from,x,z){
      const p:Point=[x,from[1],z],r=motion.state(),f=levelAt(from[1])
      if(onCar(p))return r.y
      if(f!==undefined&&cmp(p,f)>-.009&&cmp(p,f)<.255&&Math.abs(x-cx)<door-.04)return levels[f]
    },
    obstructed(from,to){
      const a=inPlan(from),b=inPlan(to),f=levelAt(from[1]),r=motion.state()
      if(!a&&!b)return false
      if(Math.abs(r.y-from[1])>.145)return true
      if(a&&b){
        if(Math.abs(to[0]-cx)>width-body)return true
        for(const i of [0,1] as const)
          if(cmp(to,i)>-body&&(r.doors[i]<.96||Math.abs(to[0]-cx)>door-body))return true
        return false
      }
      const outside=a?to:from
      return f===undefined||cmp(outside,f)<-.015||cmp(outside,f)>.26||r.doors[f]<.96||
        Math.abs(from[0]-cx)>door-body+.08||Math.abs(to[0]-cx)>door-body
    },
    advanceSupport(at,dt){
      const riding=onCar(at)
      const state=motion.step(dt)
      return riding?state.y:undefined
    },
    interaction(at,apply){
      const r=motion.state(),f=levelAt(at[1])
      if(onCar(at)){
        if(r.phase!=='ready')return {hint:r.phase==='travelling'?'Lift moving':'Lift doors'}
        if(Math.abs(at[0]-cx)>width-body||Math.abs(at[2]-cz)>depth-.28)return {hint:'Step inside the lift'}
        const to=r.level===0?1:0
        return {label:spec.destinations[to],hint:spec.hint,handled:apply?motion.request(to):undefined}
      }
      if(f===undefined||Math.abs(at[0]-cx)>.77||cmp(at,f)<0||cmp(at,f)>1.18)return
      if(r.phase!=='ready')return {hint:'Lift · wait for doors'}
      if(r.level===f)return {hint:'Lift · enter the cabin'}
      return {label:'Call lift',hint:spec.hint,handled:apply?motion.request(f):undefined}
    },
    canSave(at){return !inPlan(at,.11)},
    ownsFloor:at=>onCar(at),
  }
  return {group,contact,contains:(at:Point)=>onCar(at),state:motion.state,update,
    dispose(){group.removeFromParent();release.forEach(f=>f());group.clear()}}
}
