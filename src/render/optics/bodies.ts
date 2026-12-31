import {Matrix4,Vector3,Vector4,type Object3D,type PerspectiveCamera} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,Loop,abs,acos,clamp,cross,dot,float,int,max,min,mix,normalize,pow,renderGroup,sign,smoothstep,uniformArray,vec2,vec3} from 'three/tsl'
import {BODIES as LIMIT,type Lamplight} from '../gpu/lamplight.js'
import {number} from '../gpu/nodes.js'
import {bounds,type MovingCar,type RoadBody} from './velocity.js'
import {CAR,TALL,lookOf,noPassers,passer} from '../rainlight/passers.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** A parked car: where it stands, and half its width and length in metres. */
export interface Parked {at:Matrix4;half:readonly [number,number]}
export interface Street {active:ReadonlyMap<string,{props?:Object3D|null}>;changed?:number}

/** How many metres away the last box may be. The nearest come first. */
const REACH=80
/** Metres between the ground and the underside, and the share of the height that a car fills with its cabin. */
const GAP=.24,CABIN=.8
/** What the wheels, the axles and the exhaust leave of the light on the road under a body. The gap itself is counted exactly, so this must stay
 * mild, or the road is a black hole up to the edge: by day one still sees its stones a hand's breadth in. */
const UNDER=.75
/** The road beside a body sends light under it, which its underside sends down again. So no road there is quite black. */
const BOUNCED=.045
/** A box is this much smaller than its body, so that no paint lies in its own shade. */
const SKIN=.05

type Axis='x'|'y'|'z'
/** The axis across each pair of faces, and the two along them. */
export const FACES:readonly (readonly [Axis,Axis,Axis])[]=[['x','y','z'],['y','z','x'],['z','x','y']]
/** What one face of a box takes from the light that comes from all around, for a surface that faces `m` at `q` from the middle
 * of a box with the half sizes `r`: the sum over its four edges, exact for a face that is wholly in front of the surface. */
export function faceShare(q:V3,m:V3,r:V3,[k,i,j]:readonly [Axis,Axis,Axis]){
  const s=sign(q[k]).toVar(),depth=s.mul(r[k]).sub(q[k]).toVar()
  const corner=(a:number,b:number)=>{
    const part:Record<Axis,F>={x:depth,y:depth,z:depth}
    part[i]=r[i].mul(a).sub(q[i])
    part[j]=r[j].mul(b).sub(q[j])
    return normalize(vec3(part.x,part.y,part.z)).toVar()
  }
  const v=[corner(1,1),corner(-1,1),corner(-1,-1),corner(1,-1)]
  const turns=v.map((a,e)=>{
    const b=v[(e+1)%4]
    return dot(m,normalize(cross(a,b))).mul(acos(clamp(dot(a,b),-1,1)))
  })
  return turns[0].add(turns[1]).add(turns[2]).add(turns[3]).mul(s).div(-2*Math.PI)
}

/** A grey-white panel returns about half the ambient light, plus the
 * sunlight on that side. Limit the return to the light it replaced. */
export function paintReturn(sun:F){
  return min(1,max(0,sun).add(1).mul(.52))
}

/** A roof is grey and dusty, and replaces what it hides of the street below only when it lies in the sun. The dark underside faces away from it. */
export function roofReturn(sun:F){
  return min(1,max(0,sun).mul(.35))
}

/** Below the sill the wheels and underside stay dark. Above it the
 * painted side replaces part of the obscured sky. Keep its share out
 * of the contrast curve for deep cavities. */
export function vehicleLight(hidden:F,returned:F,height:F){
  const side=smoothstep(.1,.85,height)
  return vec2(hidden.mul(side.oneMinus()),hidden.sub(returned).max(0).mul(side)).mul(.94).oneMinus()
}

/** The trams, cars and buses around the eye as boxes, moving or not. They hide the sky from the ground beside and below them,
 * also where the picture does not show them. The points of bounced light stand too far apart to know any of them. */
export function createBodies(city?:Street,lamps?:Pick<Lamplight,'body'>){
  const rows=Array.from({length:LIMIT*3},()=>new Vector4()),count=number()
  const boxes=uniformArray(rows,'vec4').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):Node<'vec4'>}
  const near:{far:number;at:Matrix4;w:number;l:number;low:number;top:number;look:number;own:number}[]=[]
  const spare:Matrix4[]=[],spot=new Vector3(),along=new Vector3(),side=new Vector3(),one=new Vector3(1,1,1)
  let used=0,parked:Parked[]=[],from:Vector3|undefined,changed=-1
  const matrix=()=>spare[used++]??(spare[used-1]=new Matrix4())

  function add(eye:Vector3,at:Matrix4,w:number,l:number,top:number,look:number,own=0){
    const far=spot.setFromMatrixPosition(at).distanceTo(eye)-l
    if(far<REACH)near.push({far,at,w,l,low:GAP,top,look,own})
  }
  function gather(eye:Vector3){
    const now=city?.changed??0
    if(from&&from.distanceTo(eye)<8&&changed===now)return
    from=(from??new Vector3()).copy(eye)
    changed=now
    parked=[]
    for(const {props} of city?.active.values()??[]){
      const cars=props?.userData.parked as readonly Parked[]|undefined
      for(const car of cars??[])if(spot.setFromMatrixPosition(car.at).distanceTo(eye)<REACH+10)parked.push(car)
    }
  }
  function update(camera:PerspectiveCamera,cars:readonly MovingCar[]|undefined,road:readonly RoadBody[]|undefined,own?:MovingCar['train']){
    const eye=camera.position
    near.length=used=0
    gather(eye)
    for(const {train,dist} of cars??[])if(dist<(REACH+40)**2)for(const {group,length} of train.sections)
      add(eye,matrix().compose(group.position,group.quaternion,one),train.halfWidth,length/2,3.3,lookOf(train.stock))
    for(const {id,type,x,y,z,yaw,pitch} of road??[])if(type){
      const [l,w,top]=bounds[type],at=matrix().makeRotationY(yaw)
      if(pitch)at.multiply(matrix().makeRotationX(pitch))
      add(eye,at.setPosition(x,y,z),w,l,type==='car'?top*CABIN:top,type==='car'?CAR:TALL,id)
    }
    for(const {at,half:[w,l]} of parked)add(eye,at,w,l,1.32,CAR,Math.abs(at.elements[12]))
    near.sort((a,b)=>a.far-b.far)
    count.value=Math.min(near.length,LIMIT)
    // Panes also show the tram around the eye, which lies in no picture of the street.
    noPassers()
    for(const {group,length} of own?.sections??[])passer(matrix().compose(group.position,group.quaternion,one),own!.halfWidth,length/2,GAP,3.3,lookOf(own!.stock))
    for(const {at,w,l,low,top,look,own} of near)passer(at,w,l,low,top,look,own)
    for(let i=0;i<count.value;i++){
      const {at,w,l,low,top}=near[i],view=camera.matrixWorldInverse
      spot.set(0,(low+top)/2,0).applyMatrix4(at).applyMatrix4(view)
      along.setFromMatrixColumn(at,2).transformDirection(view)
      side.setFromMatrixColumn(at,0).transformDirection(view)
      rows[i*3].set(spot.x,spot.y,spot.z,l-SKIN)
      rows[i*3+1].set(along.x,along.y,along.z,w-SKIN)
      rows[i*3+2].set(side.x,side.y,side.z,(top-low)/2)
      // Between a lamp and the water in the road its wheels and sills count too.
      const {elements:e}=at,long=Math.hypot(e[8],e[10])||1
      lamps?.body(i,e[12],e[13]+top/2,e[14],l-SKIN,e[8]/long,e[10]/long,w-SKIN,top/2)
    }
    if(count.value<LIMIT)lamps?.body(count.value,0,0,0,0,0,0,0,0)
  }

  /** How open the sky and the street are to a surface at `p` that faces `n`, both as the camera sees them. */
  const open=Fn(([p,n,sun,contrast]:[V3,V3,V3,F])=>{
    const left=vec2(1).toVar()
    Loop({start:int(0),end:int(count),type:'int'},({i}:{i:Node<'int'>})=>{
      const j=i.mul(3),at=boxes.element(j).toVar(),d=p.sub(at.xyz).toVar(),up=boxes.element(j.add(2)).toVar(),reach=at.w.add(up.w.mul(4.5)).toVar()
      If(dot(d,d).lessThan(reach.mul(reach)),()=>{
        const ahead=boxes.element(j.add(1)).toVar(),rise=cross(ahead.xyz,up.xyz).toVar(),r=vec3(ahead.w,up.w,at.w).toVar()
        const q=vec3(dot(d,up.xyz),dot(d,rise),dot(d,ahead.xyz)).toVar(),m=vec3(dot(n,up.xyz),dot(n,rise),dot(n,ahead.xyz)).toVar()
        const hidden=float(0).toVar(),returned=float(0).toVar(),away=abs(q).sub(r).toVar()
        const axes={x:up.xyz,y:rise,z:ahead.xyz}
        for(const face of FACES){
          const k=face[0]
          If(away[k].greaterThan(0),()=>{
            const share=faceShare(q,m,r,face).toVar()
            hidden.addAssign(share)
            const towards=dot(axes[k],sun).mul(sign(q[k]))
            // What hangs over a roof gets the sun back from it, as the underside of a bridge does from a tram.
            returned.addAssign(share.mul(k==='y'?roofReturn(towards):paintReturn(towards)))
          })
        }
        left.mulAssign(vehicleLight(clamp(hidden,0,1),max(0,returned),q.y.add(r.y)))
        // The underside, the wheels and the frame get only what the dark ground below them sends up.
        const within=max(abs(q.x).sub(r.x),abs(q.z).sub(r.z)).negate(),low=smoothstep(.1,.45,q.y.add(r.y)).oneMinus()
        // Under the sills and behind the tyres the road is dark, and light again a hand's breadth outside. The corners are round.
        const round=max(vec2(away.x,away.z).add(.35),0).length().sub(.35)
        left.x.mulAssign(mix(1,UNDER,smoothstep(.17,-.03,round).mul(smoothstep(.02,.16,q.y.add(r.y).add(GAP)).oneMinus()).mul(smoothstep(.6,.9,m.y))))
        left.x.mulAssign(mix(1,.24,smoothstep(.02,.4,within).mul(low).mul(smoothstep(.5,.95,m.y).oneMinus())))
      })
    })
    // The contrast stands for what a picture misses. Deep under a body the box misses nothing, and there it would only make a black hole.
    return max(pow(left.x,contrast),left.x.mul(.5)).mul(left.y).max(BOUNCED)
  })
  return {update,open,count}
}
export type Bodies=ReturnType<typeof createBodies>
