import {snowIn,type Year} from '../../../render/year.js'
import {mainsAt} from '../../../render/mains.js'
import * as T from 'three'
import {MeshBasicNodeMaterial,MeshLambertNodeMaterial,type UniformNode} from 'three/webgpu'
import {Fn,float,instanceColor,mix,normalGeometry,positionLocal,smoothstep,uv,varyingProperty,vec3,positionWorld} from 'three/tsl'
import {number,steady} from '../../../render/gpu/nodes.js'
import {initialLevel} from '../../../render/levels.js'
import {SOAKS,deepened,rainedOn,streetWet} from '../../../render/soak.js'
import {finite} from '../../../core/rc.js'
import {frame,type Instance} from '../residential/place.js'
import {frosts} from '../../../render/rime.js'
import {roofTone} from '../index.js'
import {DORMER,roofPlan,type RoofPlan} from './plan.js'
import {createSteam} from './steam.js'
import type {Building,Tile} from '../../ground/spatial.js'

type House=Building & {base:number;top:number;seed:number;kind:string}

const brick=0x7d5546,render=0xb9ae9c,sheet=0x5d6264,cap=0x34383a,frames=0xd9d4c6
/** Lamps behind the panes, as in the windows below. Black is a dark room. */
const lamps=[0x000000,0xffb765,0x000000,0xffc988,0x000000,0x000000,0xffa552]

// Surveyed houses with storeys to live in. Halls, sheds and landmarks have roofs of their own.
const housed=(b:Building):b is House=>!!b.mesh&&!b.landmark&&!b.sompa&&typeof b.kind==='string'&&
  !['small','works','campus','garage','station','hall','mall'].includes(b.kind)&&
  finite(b.base)&&finite(b.top)&&finite(b.seed)&&b.top-b.base>7

/** A pane that mirrors the sky by day and shows its lamp at night. */
function glazing(night:UniformNode<'float',number>){
  const mat=new MeshBasicNodeMaterial(),lamp=varyingProperty('vec3','dormerLamp')
  mat.positionNode=Fn(()=>{
    // Three would tint the pane with its lamp.
    lamp.assign(instanceColor)
    instanceColor.assign(vec3(1))
    return positionLocal
  })()
  const sky=mix(vec3(.05,.075,.085),vec3(.20,.28,.33),smoothstep(.1,.95,uv().y))
  mat.colorNode=mix(sky,sky.mul(.06).add(lamp.mul(float(.62).add(uv().y.mul(.3))).mul(mainsAt(positionWorld.xz))),night)
  return steady(mat)
}

/** Painted metal and brick. In winter snow lies on top, as on the roof below. */
function painted(snow:UniformNode<'float',number>){
  const mat=new MeshLambertNodeMaterial(),tint=varyingProperty('vec3','roofTint')
  mat.positionNode=Fn(()=>{
    // Three would tint the snow too.
    tint.assign(instanceColor)
    instanceColor.assign(vec3(1))
    return positionLocal
  })()
  const coat=initialLevel.compact?tint:deepened(tint,streetWet.mul(rainedOn(normalGeometry)).mul(SOAKS.sheet))
  mat.colorNode=mix(coat,vec3(.744,.81,.865),smoothstep(.47,.78,normalGeometry.y).mul(snow).mul(.91))
  return steady(mat)
}

function build({chimneys,rails,dormers}:RoofPlan,b:House,cx:number,cz:number,near:boolean,solids:Instance[],panes:Instance[]){
  const metal=roofTone(b),stack=b.facade==='brick'||b.seed%3===0?brick:b.seed%3===1?render:sheet
  for(const {x,y,z,dx,dz,width} of chimneys){
    const box=frame(solids,x+cx,z+cz,dx,dz)
    // Keep the pots in silhouette as a single coping beyond the near tile.
    const extra=near?0:.18
    box(0,y+.05,0,width,2.1,.62,stack)
    box(0,y+1.13+extra/2,0,width+.14,.1+extra,.76,cap)
    if(near)for(let i=0,n=Math.max(2,Math.round(width/.45));i<n;i++)box(((i+.5)/n-.5)*(width-.1),y+1.28,0,.2,.26,.24,stack===brick?0x8f6350:cap)
  }
  dormers.forEach(({x,y,z,dx,dz,width,depth},i)=>{
    const box=frame(solids,x+cx,z+cz,dx,dz),h=DORMER.height
    // The sides run back into the slope, and the roof folds over them.
    box(0,y+h/2-.05,.06-depth/2,width,h+.1,depth+.02,metal)
    box(0,y+h+.05,.06-depth/2+.08,width+.24,.09,depth+.2,metal)
    box(0,y+h/2,.075,width-.12,h-.16,.05,frames)
    const lamp=new T.Color(lamps[(b.seed+i*5)%lamps.length])
    const glass=frame(panes,x+cx,z+cz,dx,dz)
    for(const side of [-1,1])glass(side*(width-.26)/4,y+h/2,.108,(width-.26)/2-.03,h-.3,1,lamp)
    if(near)box(0,y+h*.7,.1,width-.2,.05,.03,frames)
  })
  if(near)for(const rail of rails){
    const {x,y,z,dx,dz,width,slope}=rail
    const box=frame(solids,x+cx,z+cz,dx,dz)
    const lip=y-.45*slope
    box(0,lip-.066,.49,width+.24,.139,.194,cap)
    box(0,lip+.007,.574,width+.24,.033,.052,metal)
    for(const up of [.14,.3])box(0,y+up,0,width,.035,.035,cap)
    for(let i=0,n=Math.max(2,Math.round(width/2));i<=n;i++)box((i/n-.5)*(width-.04),y+.15,-.02,.035,.34,.05,cap)
  }
  if(!near)return
  const access=rails.find(r=>r.run>2.4&&!dormers.some(d=>Math.abs((d.x-r.x)*r.dx+(d.z-r.z)*r.dz)<1.25))
  if(access){
    const {x,y,z,dx,dz,run,slope}=access
    const box=frame(solids,x+cx,z+cz,dx,dz)
    for(const side of [-.24,.24]){
      // Local Z runs down the roof. Shear the long stiles with its pitch.
      box(side,y+.17+slope*run/2,-run/2,.055,.061,run,cap)
      solids[solids.length-1][0].elements[9]=-run*slope
    }
    for(let d=0;d<run;d+=.34/Math.hypot(1,slope))box(0,y+.19+d*slope,-d,.54,.041,.046,cap)
  }
}

/** Chimneys, dormers and snow rails for the surveyed houses. Close and middle tiles have them, the skyline does not.
 * Phones go without. The city learns that it is on one after the kits are made, so each tile asks. */
export function createRoofs(city:{readonly mobile?:boolean}={}){
  const cube=new T.BoxGeometry(),plane=new T.PlaneGeometry(),night=number(),snow=number()
  const solid=painted(snow),glass=glazing(night),color=new T.Color()
  const plans=new WeakMap<object,RoofPlan>()
  let steam:ReturnType<typeof createSteam>|undefined
  function makeTile(tile:Tile,level:number){
    if(level>1||city.mobile)return null
    const solids:Instance[]=[],panes:Instance[]=[],flues:number[]=[]
    for(const b of tile.buildings){
      if(!housed(b))continue
      let plan=plans.get(b.tri)
      if(!plan)plans.set(b.tri,plan=roofPlan(b))
      build(plan,b,tile.x+96,tile.z+96,level===0,solids,panes)
      plan.chimneys.forEach(({x,y,z},i)=>flues.push(x+tile.x+96,y+1.25,z+tile.z+96,(b.seed*.618034+i*.377)%1))
    }
    if(!solids.length)return null
    const group=new T.Group(),meshes:T.InstancedMesh[]=[]
    group.name='Katot '+tile.key
    for(const batch of [solids,panes]){
      if(!batch.length)continue
      const opaque=batch===solids,mesh=new T.InstancedMesh(opaque?cube:plane,opaque?solid:glass,batch.length)
      batch.forEach(([matrix,tint],i)=>{
        mesh.setMatrixAt(i,matrix)
        mesh.setColorAt(i,typeof tint==='number'?color.setHex(tint):tint)
      })
      mesh.castShadow=opaque&&level===0
      mesh.receiveShadow=opaque
      meshes.push(mesh)
      group.add(mesh)
    }
    const smoking=flues.length&&frosts()?(steam??=createSteam()).over(flues):undefined
    if(smoking)group.add(smoking)
    group.userData.dispose=()=>{
      meshes.forEach(m=>m.dispose())
      smoking?.userData.dispose()
    }
    return group
  }
  return {makeTile,update(ctx:{night?:number;season?:string;time?:number;year?:Year}){
    night.value=ctx.night??0
    snow.value=snowIn(ctx)
    steam?.update(ctx.time??0)
  },
    dispose(){for(const item of [cube,plane,solid,glass,...steam?[steam]:[]])item.dispose()}}
}
