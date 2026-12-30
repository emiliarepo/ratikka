import * as T from 'three'
import {NodeMaterial} from 'three/webgpu'
import {Fn,attribute,cameraProjectionMatrix,cameraViewMatrix,dot,exp,normalize,positionGeometry,varyingProperty,vec3,vec4} from 'three/tsl'
import {rime} from '../../render/frost.js'
import type {Trackbed} from '../../core/trackbed.js'
import type {Lamp} from '../../render/optics/lamps.js'
import type {Puffs} from './puffs.js'

interface Tram {group:T.Object3D}
/** A tram that is drawn, where on its route its middle is and how fast it goes. */
export interface Runner {uid:number|string;train:Tram;key:string;s:number;speed:number}
interface Arc {uid:Runner['uid'];from:number;until:number;seed:number;strong:number;/** Whether it lights up the street. */bright:boolean;x:number;y:number;z:number}
interface Parts {puffs:Puffs;bed(key:string):Pick<Trackbed,'visit'>;happen(type:'arc',at:Readonly<{x:number;y:number;z:number}>,strong:number,how:{long:number;own:boolean}):void}

/** Arcs that burn at once, and the metres from which one can be seen. */
const MOST=8,SIGHT=900
/** A tram every few minutes keeps the wire clean, so an arc needs a place where the shoe goes from one wire to another: over points and crossings.
 * This share of them strikes one in deep frost. */
const STRIKES=.07
/** The first trams of the morning meet a wire that has grown white all night. They strike so many times more, and this share of theirs lights up the
 * street. */
const FIRST=3,BRIGHTER=.2
/** Metres that a tram goes after an arc before it can strike another. On the longest line that leaves five at most. */
const CLEAN=2100
/** So many times in a second the spark itself flickers. What it lights only swells once, as a whole street that flickers can set off a seizure. */
const FLICKER=75
/** For the same reason, seconds between two arcs that light up what one sees, and the metres from which they do. */
const APART=2,BRIGHT=300
/** A crackle without a light sounds like a broken loudspeaker. So one hears an arc in the picture from so many metres, and one behind the back only
 * where its light falls all around. */
const HEARD=160,AROUND=40
/** The light of one, next to the 20 or 30 of a street lamp, and how far it reaches. */
const WATT=560,REACH=75
const shoes=new WeakMap<T.Object3D,T.Object3D|null>()

/** How white the wire still is after the pause of the night, from 0 to 1. */
export const uncombed=(hour:number)=>T.MathUtils.smoothstep(hour,1.5,4)*(1-T.MathUtils.smoothstep(hour,5.3,6.5))
/** Frost on the wire lifts the shoe of a pantograph off the copper, and the current jumps the gap: a small blue spark with a snap. On the first tram
 * of the morning it can be an arc that lights the whole street for a blink. What the shoe scrapes off falls behind the tram as powder. */
export function createArcs({puffs,bed,happen}:Parts,random:()=>number=Math.random){
  const g=new T.InstancedBufferGeometry(),rows=new T.InstancedBufferAttribute(new Float32Array(MOST*4),4).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
  g.setIndex([0,1,2,2,1,3])
  g.setAttribute('arc',rows)
  const lit=varyingProperty('float','arcLit'),material=new NodeMaterial()
  material.vertexNode=Fn(()=>{
    const arc=attribute<'vec4'>('arc','vec4'),view=cameraViewMatrix.mul(vec4(arc.xyz,1)).toVar()
    lit.assign(arc.w)
    // In front of the shoe that it burns on.
    view.xyz.subAssign(normalize(view.xyz).mul(.35))
    return cameraProjectionMatrix.mul(vec4(view.xy.add(positionGeometry.xy.mul(1.5)),view.z,1))
  })()
  const glow=Fn(()=>{
    const at=positionGeometry.xy.toVarying(),r=dot(at,at)
    return vec4(vec3(.55,.76,1.35).mul(exp(r.mul(-9)).mul(1.6)).add(vec3(1,1.05,1.2).mul(exp(r.mul(-700)).mul(90))).mul(lit).mul(r.oneMinus().max(0)),1)
  })
  Object.assign(material,{name:'Arcs',fragmentNode:glow(),transparent:true,depthWrite:false,fog:false,lights:false,blending:T.AdditiveBlending,premultipliedAlpha:true})
  const mesh=new T.Mesh(g,material)
  mesh.name='Valokaaret'
  mesh.frustumCulled=false
  mesh.renderOrder=21
  mesh.visible=false
  const lamps:Lamp[]=[],at=new T.Vector3(),seen=new T.Vector3()
  let burning:Arc[]=[],last=-1,before=new Map<Runner['uid'],{key:string;s:number;rest:number}>()
  function shoeOf({group}:Tram){
    let shoe=shoes.get(group)
    if(shoe===undefined){
      shoe=null
      group.traverse(o=>{if(!shoe&&typeof o.userData.shoe==='number')shoe=o})
      shoes.set(group,shoe)
    }
    if(!shoe)return group.getWorldPosition(at).setY(at.y+5.5)
    return shoe.localToWorld(at.set(0,shoe.userData.height as number,shoe.userData.shoe as number))
  }
  function inPicture(x:number,y:number,z:number,{matrixWorldInverse,projectionMatrix:{elements}}:T.Camera){
    seen.set(x,y,z).applyMatrix4(matrixWorldInverse)
    return Math.max(Math.abs(seen.x*elements[0]),Math.abs(seen.y*elements[5]))<-seen.z
  }
  return {mesh,
    /** What the arcs of this picture add to the light of the street. */
    lamps,
    /** One frame, after the trams have moved. */
    update(now:number,step:number,hour:number,camera:T.Camera,runners:Iterable<Runner>){
      const eye=camera.position,here=new Map<Runner['uid'],{key:string;s:number;rest:number}>()
      lamps.length=0
      burning=burning.filter(arc=>now<arc.until&&now>=arc.from)
      const share=rime.value,white=uncombed(hour)
      if(step>0&&step<1&&share>.02)for(const {uid,train,key,s,speed} of runners){
        const was=before.get(uid),fast=Math.abs(speed),one={key,s,rest:Math.max(0,(was?.rest??0)-fast*step)}
        here.set(uid,one)
        if(fast<1.5)continue
        const {x,y,z}=shoeOf(train),far=Math.hypot(x-eye.x,z-eye.z)
        if(far>SIGHT)continue
        for(const arc of burning)if(arc.uid===uid)Object.assign(arc,{x,y,z})
        // Hoarfrost comes off in flakes, and hangs in the light of whoever drives behind.
        if(far<150)for(let n=Math.floor(step*fast*share*(.15+1.35*white)+random());n>0;n--)
          puffs.add('spray',now-step*random(),x+(random()-.5)*.8,y-.05,z+(random()-.5)*.8,(random()-.5)*.5,-.35,(random()-.5)*.5,1.5+random(),.05,.34,.3)
        // A jump is not a ride.
        if(was?.key!==key||Math.abs(s-was.s)>12)continue
        let strikes=false
        bed(key).visit(Math.min(s,was.s),Math.max(s,was.s),({kind})=>{
          if(kind==='points'||kind==='crossing')strikes||=random()<STRIKES*share*(1+(FIRST-1)*white)
        })
        if(!strikes||one.rest||burning.length>=MOST)continue
        one.rest=CLEAN
        const bright=random()<BRIGHTER*white&&!(far<BRIGHT&&now>=last&&now<last+APART)
        const seconds=bright?.2+random()**2*.42:.05+random()*.09
        const arc:Arc={uid,from:now,until:now+seconds,seed:random()*97,strong:bright?.45+random()*.75:.12+random()*.16,bright,x,y,z}
        burning.push(arc)
        if(bright&&far<BRIGHT)last=now
        if(far<AROUND||far<HEARD&&inPicture(x,y,z,camera))happen('arc',arc,Math.min(1,arc.strong),{long:seconds,own:uid==='own'})
      }
      before=here
      let n=0
      for(const {from,until,seed,strong,bright,x,y,z} of burning){
        const beat=Math.sin(Math.floor((now-from)*FLICKER)*12.9898+seed)*43758.5453,pulse=beat-Math.floor(beat),long=until-from
        const light=strong*T.MathUtils.smoothstep(now-from,-.01,.035)*(1-T.MathUtils.smoothstep(now-from,long*.3,long))
        rows.setXYZW(n++,x,y,z,light*(.4+.8*pulse))
        if(bright&&light>.002)lamps.push([x,y-.3,z,REACH,light*WATT,.5,.72,1.5])
        if(random()<step*(bright?50:18))puffs.add('spark',now,x,y-.05,z,(random()-.5)*2.6,random()*1.2,(random()-.5)*2.6,.35+random()*.4,.035,.015,1)
      }
      g.instanceCount=n
      rows.needsUpdate=n>0
      mesh.visible=n>0
    },
    clear(){burning=[];before.clear();lamps.length=0;mesh.visible=false},
    dispose(){g.dispose();material.dispose();mesh.removeFromParent()}}
}
