import {DynamicDrawUsage,Group,InstancedMesh,Matrix4,Quaternion,Vector3,type BufferGeometry,type Material} from 'three'
import {clamp} from '../../core/route.js'
import {Batch} from '../../render/mesh.js'
import {blowAt,wind} from '../../render/wind.js'
import {swaying,type Lamp} from '../../render/optics/lamps.js'
import {liftAt} from '../track/wires/lift.js'

/** A lamp under a wire, or under an arm from a wall. `x`, `y` and `z` are where it hangs from. */
export interface Hung {x:number;y:number;z:number;wire:boolean}
/** Seconds of one swing. The wire gives way with the lamp, so it takes longer than a lamp of 40 cm on a hook would. */
const SWING=2.3,OMEGA=Math.PI*2/SWING
/** The share of the critical damping: after a push some four swings are left. */
const DAMP=.06
/** Radians that a wind of 1 leans it, and the most that any wind does. A light air moves nothing. */
const LEAN=.085,MOST=.38,AIR=.16
/** An arm from a wall holds its lamp shorter than a wire does. */
const ARM=.4
/** The wires of the lamps hang some two metres above those of the trams, from the same walls. How a contact wire that jumps below a lamp pushes it,
 * in radians a second for a metre a second. */
const PUSH=1.6
/** Metres below the hook to the light, and to where its pool on the road seems to hang from, as a lamp that leans also shines aside. */
const LIGHT=.4,THROWS=1.5
/** Metres from the eye within which they swing, and how many of them there is room for. */
const NEAR=150,ROOM=512

interface Swinging extends Hung {east:number;south:number;fast:number;slide:number;up:number;lamp?:Lamp}
export interface Row {lights?:readonly Lamp[];props?:{visible:boolean;userData:{hung?:readonly Hung[]}}|null}

/** One step of a lamp in a wind of `blows` that blows towards `way`, while the wire below it moves up by `jolt` metres a second. */
export function swing(one:Pick<Swinging,'east'|'south'|'fast'|'slide'|'wire'>,dt:number,blows:number,way:{x:number;y:number},jolt=0){
  const share=one.wire?1:ARM,lean=MOST*Math.tanh(LEAN*Math.max(0,blows-AIR)*(1+blows)/MOST)*share,push=jolt*PUSH*share*OMEGA
  one.fast+=(OMEGA*OMEGA*(lean*way.x-one.east)-2*DAMP*OMEGA*one.fast+push*way.y)*dt
  one.slide+=(OMEGA*OMEGA*(lean*way.y-one.south)-2*DAMP*OMEGA*one.slide-push*way.x)*dt
  one.east=clamp(one.east+one.fast*dt,-.6,.6)
  one.south=clamp(one.south+one.slide*dt,-.6,.6)
}

/** All lamps that hang near the eye, in one draw for their hoods and one for their glass. */
export function createSwinging(body:(props:Batch,lanterns:Batch,at:[number,number,number])=>void,hood:Material,glass:Material){
  const group=new Group(),props=new Batch(),lanterns=new Batch(),known=new WeakMap<readonly Hung[],Swinging[]>()
  group.name='Hanging lamps'
  body(props,lanterns,[0,0,0])
  const meshes=([[props,hood],[lanterns,glass]] as const).map(([batch,material])=>{
    const {geometry}=batch.mesh(material,'hanging lamp') as unknown as {geometry:BufferGeometry}
    const mesh=new InstancedMesh(geometry,material,ROOM)
    mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    // They follow the eye through the city.
    mesh.frustumCulled=false
    mesh.count=0
    group.add(mesh)
    return mesh
  })
  meshes[0].castShadow=meshes[0].receiveShadow=true
  const turn=new Quaternion(),down=new Vector3(0,-1,0),to=new Vector3(),place=new Vector3(),size=new Vector3(1,1,1),matrix=new Matrix4()
  function rowsOf({lights}:Row,hung:readonly Hung[]){
    let own=known.get(hung)
    if(!own)known.set(hung,own=hung.map(one=>({...one,east:0,south:0,fast:0,slide:0,up:0,
      lamp:lights?.find(([x,y,z])=>x===one.x&&z===one.z&&Math.abs(y-one.y)<1)})))
    return own
  }
  return {group,
    /** Once a picture, after the trams have moved. `still` is for those who asked for less motion. */
    update(step:number,eye:{x:number;z:number},tiles:Iterable<Row>,still=false){
      const dt=clamp(step,0,.1),steps=Math.ceil(dt*60)
      let n=0
      for(const row of tiles){
        const hung=row.props?.visible?row.props.userData.hung:undefined
        if(hung)for(const one of rowsOf(row,hung)){
          if(n===ROOM)break
          if(!still&&Math.abs(one.x-eye.x)<NEAR&&Math.abs(one.z-eye.z)<NEAR){
            const up=one.wire?liftAt(one.x,undefined,one.z):0,jolt=dt?clamp((up-one.up)/dt,-.4,.4):0,blows=blowAt(one.x,one.z)
            for(let i=0;i<steps;i++)swing(one,dt/steps,blows,wind.way.value,jolt)
            one.up=up
          }else Object.assign(one,{east:0,south:0,fast:0,slide:0,up:0})
          matrix.compose(place.set(one.x,one.y,one.z),turn.setFromUnitVectors(down,to.set(one.east,-1,one.south).normalize()),size)
          for(const mesh of meshes)mesh.setMatrixAt(n,matrix)
          n++
          if(!one.lamp)continue
          const far=LIGHT+THROWS*Math.min(1,.12/Math.max(.001,Math.hypot(one.east,one.south)))
          swaying.set(one.lamp,{x:one.east*far,z:one.south*far})
        }
      }
      for(const mesh of meshes){
        mesh.count=n
        mesh.visible=n>0
        mesh.instanceMatrix.needsUpdate=n>0
      }
    },
    dispose(){for(const mesh of meshes){mesh.geometry.dispose();mesh.dispose()}}}
}
