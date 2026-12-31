import * as T from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Fn,If,Loop,abs,cos,dot,float,int,interleavedGradientNoise,ivec2,length,max,min,mix,renderGroup,screenCoordinate,select,sin,smoothstep,sqrt,step,uniformArray,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {Lamplight,WINDOW,underLamps} from '../gpu/lamplight.js'
import {colour,four,number} from '../gpu/nodes.js'
import {Pass,lightMap,pick,pictureNode,place} from '../gpu/passes.js'
import {beamOf,ofCar,taken} from '../gpu/beam.js'
import {POWER,lanternLight} from '../gpu/street-pool.js'
import type {SkyUniforms} from '../weather.js'
import {inOwnCar,type CinemaFrame,type CinemaUniforms} from './cinema.js'
import type {Casters} from './distance.js'
import type {Space} from './space.js'
import type {OpticsUniforms} from './steps.js'
import {bounds} from './velocity.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
/** A street lamp near the eye: where it hangs, its reach, its light and the way of its street. */
export type Post=readonly [x:number,y:number,z:number,reach:number,r:number,g:number,b:number,way:number]

/** Lamps that throw shadows, metres within which they do, and the share of the way to the first one without, from which a shadow fades. */
const LAMPS=8,REACH=60,LEAVES=.72
/** Texels to a side of the map of a lamp, and what it sees: from so many metres below the lamp to so many, and so far to the sides for each metre down. Its
 * own head and the end of its arm hang above that. On the ground 8 m below a texel is 8 cm wide. */
const TEXELS=1024,NEAR=1,FAR=45,WIDE=5
/** Half the width of a lantern, in metres, which makes shadows soft, and the widest edge. */
const HEAD=.4,SOFTEST=1.8
/** The post right below a lamp throws no shadow around its own foot. */
const FOOT=[.992,.965] as const
/** What moves throws its shadow as a box. Most boxes for one lamp, and how far from it they may stand. */
const BOXES=10,AROUND=28
/** Metres that a lamp may sway before its map is drawn anew, pictures after which a street that has changed is, and how fast a shadow comes in and goes. */
const SWAY=1.5,OLD=90,PACE=1.6
/** A place in the shadow keeps this share, as light finds its way around everything. */
const LEFT=.06

export interface Slot {x:number;y:number;z:number;taken:boolean}
/** Gives the nearest lamps a slot each. A lamp keeps its slot, and how much of its shadow shows falls to nothing before the next nearest takes over. */
export function share<S extends Slot>(posts:readonly Post[],eye:{x:number;y:number;z:number},slots:readonly S[]){
  const near=posts.map(post=>({post,far:Math.hypot(post[0]-eye.x,post[2]-eye.z)})).filter(({far})=>far<REACH).sort((a,b)=>a.far-b.far)
  const end=Math.min(REACH,near[slots.length]?.far??REACH),found=near.slice(0,slots.length),given:{slot:S;post:Post;much:number;fresh:boolean}[]=[]
  const free=new Set(slots),later:typeof found=[]
  const take=(slot:S,{post,far}:typeof found[number],fresh:boolean)=>{
    free.delete(slot)
    slot.taken=true
    given.push({slot,post,fresh,much:1-T.MathUtils.smoothstep(far/end,LEAVES,1)})
  }
  for(const one of found){
    const [x,y,z]=one.post,own=[...free].find(slot=>slot.taken&&Math.hypot(slot.x-x,slot.y-y,slot.z-z)<SWAY)
    if(own)take(own,one,false)
    else later.push(one)
  }
  for(const one of later){
    const [slot]=free
    Object.assign(slot,{x:one.post[0],y:one.post[1],z:one.post[2]})
    take(slot,one,true)
  }
  for(const slot of free)slot.taken=false
  return given
}

/** How much of a lamp a box hides: `o` is the place and `to` the way to the lamp, both as the box sees them from its middle, and `r` half its size. It goes by
 * how deep the light would pass through the box at most, or how far beside it, against how wide the lantern looks there. So an edge is sharp at the foot
 * of a thing and soft far behind it, and somebody thin and far away hides only a part of the lamp. */
export function boxShade(o:V3,to:V3,r:V3){
  const turn=vec3(1).div(to.add(1e-5)),middle=o.mul(turn).negate(),deep=abs(turn).mul(r)
  const from=middle.sub(deep),until=middle.add(deep)
  const first=max(max(from.x,from.y),max(from.z,0)),last=min(min(until.x,until.y),min(until.z,1))
  const at=first.add(last).mul(.5).clamp(0,1).toVar(),inside=r.sub(abs(o.add(to.mul(at))))
  const near=min(first,last).clamp(0,1),edge=near.div(max(near.oneMinus(),.05)).mul(HEAD).add(.02).min(SOFTEST)
  // What stands in its own box is lit as before, or a coat and a door would flicker.
  const out=max(max(abs(o.x).sub(r.x),abs(o.y).sub(r.y)),abs(o.z).sub(r.z))
  return smoothstep(edge.negate(),edge,min(inside.x,min(inside.y,inside.z))).mul(smoothstep(.02,.12,out))
}

/** By night posts, bare trees, parked cars, people and trams stand before the street lamps, and their long shadows turn as one walks by. The nearest lamps
 * have a map each of what stands still around them, drawn once when a lamp comes near. What moves is a box that each place asks for. The light of all
 * lamps is in the picture already, so this takes out the share of one lamp where something hides it. */
export function createLampShade(display:Display,space:Space,sky:SkyUniforms,u:OpticsUniforms,cinema:CinemaUniforms,bounce:{light(p:V3,n:V3,even:V3):V3},casters:Casters,lamps:Lamplight,/** The city as it was drawn. */picture:TextureNode,
                                still:()=>readonly unknown[],/** Whether a lamp hangs inside a house. */indoors:(x:number,y:number,z:number)=>boolean){
  const slots=Array.from({length:LAMPS},()=>{
    const map=lightMap(display),{depthTexture:depth}=map
    // Places read single texels, as eight maps to compare with need more than a shader may have.
    depth.compareFunction=null
    depth.minFilter=depth.magFilter=T.NearestFilter
    const read=pictureNode(depth)
    read.mergeable=false
    return {map,read,at:four(),light:colour(),way:number(-1),/** How much of its shadow shows, and the number of its boxes. */much:number(),boxes:number(),x:0,y:0,z:0,taken:false,/** Whether its map was drawn, and with all its shapes. */drawn:false,ready:false,changed:-1,age:0}
  })
  const rows=Array.from({length:LAMPS*BOXES*2},()=>new T.Vector4())
  const boxes=uniformArray(rows,'vec4').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):V4}
  const eye=new T.PerspectiveCamera(2*Math.atan(WIDE)*180/Math.PI,1,NEAR,FAR),reversed=!!display.reversedDepthBuffer
  eye.up.set(0,0,-1)

  /** Metres below the lamp of what the map holds there. */
  const below=(slot:typeof slots[number],at:V2)=>{
    const d=(slot.read.load(ivec2(at.mul(TEXELS).clamp(0,TEXELS-1))) as unknown as V4).r
    return float(NEAR*FAR).div(reversed?d.mul(FAR-NEAR).add(NEAR):float(FAR).sub(d.mul(FAR-NEAR)))
  }
  const factor=Fn(()=>{
    const z=space.rangeAt(place).toVar(),left=float(1).toVar(),eyeAt=space.ray(place).mul(z).toVar()
    If(z.greaterThan(.4).and(z.lessThan(REACH*1.5)).and(inOwnCar(eyeAt,z,cinema).not()),()=>{
      const n=u.world.mul(vec4(space.normalAt(eyeAt,place),0)).xyz.normalize().toVar(),p=u.world.mul(vec4(eyeAt,1)).xyz.toVar(),hidden=vec3(0).toVar()
      const angle=(interleavedGradientNoise as unknown as (at:Node)=>F)(screenCoordinate.xy).mul(Math.PI*2).toVar()
      for(const [i,slot] of slots.entries())If(slot.much.greaterThan(.002),()=>{
        const to=slot.at.xyz.sub(p).toVar(),d=dot(to,to).toVar(),free=float(1).sub(d.div(slot.at.w.mul(slot.at.w))).toVar()
        const l=to.div(sqrt(max(d,.0001))).toVar(),facing=dot(n,l).toVar()
        If(free.greaterThan(0).and(facing.greaterThan(.01)).and(l.y.greaterThan(.05)),()=>{
          const sent=lanternLight(l,d,free,slot.way).mul(facing).toVar(),dark=float(0).toVar()
          If(sent.greaterThan(0),()=>{
            // What stands still. The place moves out of its own surface first.
            const high=to.y.toVar(),texel=high.mul(2*WIDE/TEXELS).toVar(),q=p.add(n.mul(texel.mul(1.6).add(.03))).toVar(),h=slot.at.y.sub(q.y).sub(.05).toVar()
            const seat=(off:V2)=>q.xz.add(off).sub(slot.at.xz).div(h.mul(2*WIDE)).add(.5)
            // Along a wall, and never into it.
            const beside=(k:number,of:number,ring:F|number)=>{
              const a=angle.add(k*2.399963),off=vec2(cos(a),sin(a)).mul(Math.sqrt((k+.5)/of)).mul(ring).toVar()
              return off.sub(n.xz.mul(dot(off,n.xz)))
            }
            If(h.greaterThan(NEAR),()=>{
              const sum=vec2(0).toVar()
              for(let k=0;k<5;k++){
                const found=below(slot,seat(k?beside(k-1,4,texel.mul(2).add(.5)):vec2(0))).toVar()
                sum.addAssign(vec2(found,1).mul(step(found,h)))
              }
              If(sum.y.greaterThan(0),()=>{
                const front=sum.x.div(sum.y).toVar(),ring=h.sub(front).div(front).mul(HEAD).clamp(0,SOFTEST).max(texel.mul(.9)).toVar()
                for(let k=0;k<9;k++)dark.addAssign(step(below(slot,seat(beside(k,9,ring))),h).div(9))
              })
              dark.mulAssign(smoothstep(FOOT[1],FOOT[0],l.y).oneMinus())
            })
            // What moves.
            Loop({start:int(0),end:int(slot.boxes),type:'int'},({i:k}:{i:Node<'int'>})=>{
              const j=k.add(i*BOXES).mul(2).toVar(),at=boxes.element(j).toVar(),body=boxes.element(j.add(1)).toVar(),off=p.sub(at.xyz).toVar()
              const own=(v:V3)=>vec3(v.x.mul(body.y).sub(v.z.mul(body.x)),v.y,v.x.mul(body.x).add(v.z.mul(body.y)))
              dark.assign(max(dark,boxShade(own(off).toVar(),own(to).toVar(),vec3(body.z,at.w,body.w))))
            })
            hidden.addAssign(slot.light.mul(sent.mul(dark).mul(slot.much)))
          })
        })
      })
      const bright=(c:V3)=>dot(c,vec3(.2126,.7152,.0722)),lost=bright(hidden).toVar()
      If(lost.greaterThan(.0005),()=>{
        const all=bright(bounce.light(p,n,mix(u.groundFill,u.skyFill,n.y.mul(.5).add(.5)))).toVar()
        lamps.around(p,(at,light,size)=>{
          const to=at.xyz.sub(p).toVar(),d=dot(to,to).toVar(),reach=at.w.floor().div(16),free=max(float(1).sub(d.div(reach.mul(reach))),0).toVar(),l=to.div(sqrt(max(d,.0001))).toVar()
          const sent=float(0).toVar()
          If(light.w.lessThan(0),()=>{sent.assign(lanternLight(l,d,free,light.w).mul(max(0,dot(n,l))))})
            .ElseIf(light.w.greaterThan(WINDOW),()=>{sent.assign(Lamplight.fromPane(at,light.w.sub(4+WINDOW),size(),p,n))})
            .ElseIf(light.w.greaterThan(0),()=>{
              const facing=max(0,dot(n,l)).toVar()
              sent.assign(free.mul(free).mul(beamOf(l,light.w,reach,to.y)).mul(POWER).div(d.add(8)).mul(facing).mul(select(ofCar(reach),taken(facing),1)))
            })
            .Else(()=>{
              // Small lamps, as roughly as the light around knows them.
              sent.assign(free.mul(free).mul(4.1).div(d.add(30)).mul(max(0,dot(n,l))))
            })
          all.addAssign(bright(light.rgb).mul(sent))
        })
        // Wet stone lives on what it mirrors, and a tram takes none of that away.
        // A lit window, a sign or a line of light in a puddle does not live on this lamp: it is brighter than anything the lamp could light.
        const seen=bright(pick(picture,place,vec2(picture.size(int(0) as unknown as Node) as unknown as V2)).rgb),most=mix(mix(.45,.08,underLamps.wet.mul(smoothstep(.7,.95,n.y))),.9,sky.snow).div(Math.PI)
        left.assign(float(1).sub(min(lost.div(max(all,lost)),lost.mul(most).div(max(seen,.0001))).mul(1-LEFT)))
      })
    })
    return vec4(vec3(left),1)
  })
  const pass=new Pass('Shadows under lamps',factor(),T.CustomBlending)
  Object.assign(pass.material,{transparent:true,blendSrc:T.ZeroFactor,blendDst:T.SrcColorFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor})

  const last=new T.Vector3(Infinity)
  const near:{far:number;x:number;y:number;z:number;high:number;u:number;v:number;wide:number;long:number}[]=[]
  /** What moves around the eye, as boxes that stand on the ground. */
  function gather({cars,tram,road,people}:Pick<CinemaFrame,'cars'|'tram'|'road'|'people'>,p:T.Vector3){
    near.length=0
    const add=(x:number,y:number,z:number,low:number,top:number,u:number,v:number,wide:number,long:number)=>{
      const far=Math.hypot(x-p.x,z-p.z)
      if(far<REACH+AROUND)near.push({far,x,y:y+(low+top)/2,z,high:(top-low)/2,u,v,wide,long})
    }
    for(const {train} of tram?[{train:tram},...cars??[]]:cars??[])for(const {group,length} of train.sections){
      const e=new T.Vector3(0,0,1).applyQuaternion(group.quaternion),long=Math.hypot(e.x,e.z)||1
      add(group.position.x,group.position.y,group.position.z,.24,3.3,e.x/long,e.z/long,train.halfWidth-.06,length/2-.05)
    }
    for(const {type,x,y,z,yaw} of road??[])if(type){
      const [long,wide,top]=bounds[type]
      add(x,y,z,.24,type==='car'?top*.85:top,Math.sin(yaw),Math.cos(yaw),wide-.06,long-.05)
    }
    for(const {x,y,z,pose,aboard} of people??[])if(!aboard)add(x,y,z,.02,pose==='sit'?1.25:1.68,0,1,.17,.17)
  }
  /** Draws what stands still around a lamp, as the lamp sees it from above. */
  function record(slot:typeof slots[number]){
    eye.position.set(slot.x,slot.y,slot.z)
    eye.lookAt(slot.x,slot.y-1,slot.z)
    eye.updateMatrixWorld()
    display.adopt(eye)
    slot.map.setSize(TEXELS,TEXELS)
    casters.draw(slot.map,eye,[...casters.all(),...still()])
    slot.changed=casters.changed
    slot.age=0
    slot.drawn=true
    slot.ready=casters.complete(slot.map)
  }
  let shown=false,drawn=false
  return {
    slots,
    /** Choose the lamps, and draw the map of one of them if it lacks one. */
    update(p:T.Vector3,posts:readonly Post[],seconds:number,ctx:Pick<CinemaFrame,'cars'|'tram'|'road'|'people'>,on:boolean){
      const given=on?share(posts.filter(([x,y,z])=>!indoors(x,y,z)),p,slots):[],cut=last.distanceTo(p)>40
      last.copy(p)
      shown=given.length>0
      if(!shown){
        for(const slot of slots){slot.much.value=0;slot.taken=slot.ready=slot.drawn=false}
        return
      }
      gather(ctx,p)
      for(const slot of slots)if(!slot.taken){slot.much.value=0;slot.ready=slot.drawn=false}
      for(const {slot,post:[x,y,z,reach,r,g,b,way],much,fresh} of given){
        if(fresh){slot.ready=slot.drawn=false;slot.much.value=0}
        slot.age++
        slot.at.value.set(slot.x,slot.y,slot.z,reach)
        slot.light.value.setRGB(r,g,b)
        slot.way.value=way
        const goal=slot.ready?much:0
        slot.much.value=cut?goal:Math.min(goal,slot.much.value+seconds*PACE)
        const own=near.filter(one=>Math.hypot(one.x-x,one.z-z)<AROUND+one.long).sort((a,b)=>a.far-b.far).slice(0,BOXES),from=slots.indexOf(slot)*BOXES*2
        slot.boxes.value=own.length
        own.forEach(({x,y,z,high,u,v,wide,long},k)=>{
          rows[from+k*2].set(x,y,z,high)
          rows[from+k*2+1].set(u,v,wide,long)
        })
      }
      // One map in a picture, the nearest first.
      const next=given.find(({slot})=>!slot.drawn)??given.find(({slot})=>slot.age>OLD&&slot.changed!==casters.changed||casters.due(slot.map))
      if(next)record(next.slot)
    },
    /** Take the shadows out of the picture in `target`. Once in the first picture too, or its shader would be built during a ride. */
    draw(target:T.RenderTarget){
      if(drawn&&!(shown&&slots.some(slot=>slot.much.value>.002)))return
      const {autoClear,missed}=display
      display.autoClear=false
      try{
        pass.draw(display,target)
        drawn=display.missed===missed
      }finally{display.autoClear=autoClear}
    },
    release(){for(const slot of slots){slot.map.dispose();slot.ready=slot.drawn=slot.taken=false;slot.much.value=0}},
    dispose(){for(const {map} of slots)map.dispose();pass.dispose()},
  }
}
