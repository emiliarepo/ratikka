import type {Texture} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Fn,If,abs,clamp,dot,float,floor,int,ivec2,length,max,min,mix,select,smoothstep,sqrt,uv,vec2,vec3,vec4} from 'three/tsl'
import {number,pair} from '../gpu/nodes.js'
import {mayChange,paned,roomy,swapping} from '../gpu/marks.js'
import {look,pick,pictureNode,place} from '../gpu/passes.js'
import {inOwnCar,wiperAt,wiperBefore,type CinemaUniforms} from './cinema.js'
import type {Limbs} from './limbs.js'
import type {Space} from './space.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>

/** The city is drawn with fewer points than the screen has, each time a little beside the last. After this many pictures
 * the points have been everywhere between their neighbours. */
export const STEPS=18
const halton=(i:number,base:number)=>{
  let share=1,sum=0
  for(;i>0;i=Math.floor(i/base))sum+=(share/=base)*(i%base)
  return sum
}
/** How far beside its middle each point looks in picture `i`, in points, to the right and down. */
export const besideAt=(i:number)=>[halton(i%STEPS+1,2)-.5,halton(i%STEPS+1,3)-.5] as const

/** Light above this weighs less and less, or one bright lamp would outweigh all the pictures without it. */
const KNEE=6
/** Where paint and its model stand side by side as a mesh: what a new picture counts at most, and how much a point keeps of what sets it apart. */
const SWAP=.2,STAYS=.35
// Brightness and two differences of colour. The colours of a neighbourhood lie close together in them.
const pack=(c:V3)=>{
  const s=max(c,0).toVar(),y=dot(s,vec3(.25,.5,.25)).toVar()
  return vec3(y,s.r.sub(s.b).mul(.5),s.g.mul(.5).sub(s.r.add(s.b).mul(.25))).div(y.div(KNEE).add(1))
}
const unpack=(c:V3)=>{
  const k=float(1).sub(min(c.x.div(KNEE),.999))
  return max(vec3(c.x.add(c.y).sub(c.z),c.x.add(c.z),c.x.sub(c.y).sub(c.z)),0).div(k)
}
/** A point and the four at its corners. */
const CORNERS=[[0,0],[-1,-1],[1,-1],[-1,1],[1,1]] as const
const AROUND=[[0,0],[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]] as const
/** Which of them are a point and the four beside it. */
const CROSS=[0,2,4,5,7] as const
/** A point and those right beside it. */
const BESIDE=[[0,0],[-1,0],[1,0],[0,-1],[0,1]] as const
/** Metres from the side of a vehicle to the street that it mirrors. */
const ACROSS=12
/** So many points of the screen, along each side, does a drawn point stand for at most while the picture moves. */
const APART=1.4
/** A drawn picture has changed here when its points differ from what was seen there by more than this share of all contrast around. */
const ANEW=[.18,.4] as const

/** Puts the picture together at the size of the screen from what was drawn now and from the pictures before.
 * `depth` has the four samples of the city, `metres` turns it into metres, and `reversed` says that near is above far. */
export function rebuildNodes(source:TextureNode,past:TextureNode,moves:Texture,depth:TextureNode,metres:V2,reversed:boolean,space:Space,cinema:CinemaUniforms,movers?:Limbs){
  const inner=space.size,screen=pair(1,1),beside=pair(),keep=number(),redrawn=number(),moved=pictureNode(moves)
  /** Where a place before the eye was in the last picture. */
  const then=(q:V3)=>cinema.lastClip.mul(vec4(cinema.motion.before(q),1)).toVar()
  const seenAt=(clip:Node<'vec4'>)=>clip.xy.div(max(clip.w,.001)).mul(.5).add(.5)
  moved.mergeable=depth.mergeable=false
  const read=(map:TextureNode,at:V2)=>map.load(ivec2(at.clamp(vec2(0),inner.sub(1)))) as unknown as Node<'vec4'>

  const samples=(at:V2)=>[0,1,2,3].map(i=>depth.load(ivec2(at)).level(int(i)).r as unknown as F)
  /** Metres to what a sample of the depth shows. */
  const reach=(d:F)=>min(metres.x.div(d.add(metres.y)),6e4)

  /** Where the nearest surface around each point was in the last picture, seen from here. Z and W are the metres to it and to
   * the farthest one, at that time. An edge moves with what stands in front. W is below 0 on a vehicle, whose coat is a mirror. */
  const motion=Fn(()=>{
    const at=floor(uv().mul(inner)).toVar(),near=float(reversed?-1:2).toVar(),far=float(reversed?2:-1).toVar(),where=at.toVar(),own=float(0).toVar(),spread=float(0).toVar()
    for(const [x,y] of CORNERS){
      const q=at.add(vec2(x,y)).clamp(vec2(0),inner.sub(1)).toVar()
      // A wire may lie between the points, but one of the four samples of a point meets it.
      const [a,b,c,d]=samples(q)
      const hi=max(max(a,b),max(c,d)).toVar(),lo=min(min(a,b),min(c,d)).toVar(),[front,back]=reversed?[hi,lo]:[lo,hi]
      if(!x&&!y){
        own.assign(a.add(b).add(c).add(d).mul(.25))
        spread.assign(hi.sub(lo))
      }
      If(reversed?front.greaterThan(near):front.lessThan(near),()=>{
        near.assign(front)
        where.assign(q)
      })
      far.assign(reversed?min(far,back):max(far,back))
    }
    // On one slanted wall the nearest of these places is only another place of the same wall. To take its way for this one laid the past
    // up to .6 of a point too far out, on every front the tram passes. Depth is even across a plane, so there the middle lies half way.
    const all=abs(near.sub(far)).toVar(),tiny=abs(own).mul(.002).toVar(),nearest=reach(near).toVar()
    If(abs(near.add(far).mul(.5).sub(own)).lessThan(all.mul(.2).add(tiny)).and(spread.lessThan(all.mul(.5).add(tiny))),()=>{
      near.assign(own)
      where.assign(at)
    })
    const z=reach(near).toVar(),here=where.add(.5).div(inner).toVar(),seen=vec2(here.x,here.y.oneMinus()).toVar()
    const p=space.ray(seen).mul(z).toVar()
    // A wiper moves by itself. Without its own past a fast blade was as coarse as the smaller picture, and torn.
    If(wiperAt(p,cinema),()=>{p.assign(wiperBefore(p,cinema))})
    const passed=cinema.motion.passed(p).toVar(),old=cinema.lastClip.mul(vec4(passed.xyz,1)).toVar()
    // What moves by itself was drawn once more with the way each of its points has come: a leg, a spoke. Next to an edge that point may lie a little aside.
    if(movers){
      movers.map.mergeable=false
      const found=movers.some.oneMinus().toVar()
      for(const [x,y] of BESIDE)If(found.equal(0),()=>{
        const way=read(movers.map,where.add(vec2(x,y))).toVar()
        If(way.w.greaterThan(0).and(abs(way.w.sub(z)).lessThan(z.mul(.01).add(.05))),()=>{
          found.assign(1)
          old.assign(cinema.lastClip.mul(vec4(p.add(way.xyz),1)))
        })
      })
    }
    const to=old.xy.div(max(old.w,.001)).mul(.5).add(.5).sub(seen.add(beside.mul(vec2(1,-1)).div(inner)))
    const back=reach(far).add(old.w.sub(z))
    return vec4(select(old.w.greaterThan(0),to,vec2(9)),old.w.add(nearest.sub(z)),select(passed.w.greaterThan(.5).and(inOwnCar(p,length(p),cinema).not()),back.negate(),back))
  })()

  /** A smooth look at the last picture that keeps its edges, in five reads. In motion each picture is a look at the one before.
   * Below -.5 every look sharpens a little more, until the limits around it cut the rim off and leave dark teeth along windows and bricks. */
  const before=(at:V2)=>{
    const p=at.mul(screen).toVar(),base=floor(p.sub(.5)).add(.5).toVar(),f=p.sub(base).toVar(),g=f.oneMinus().toVar(),CRISP=-.5
    const w0=f.mul(g).mul(g).mul(CRISP).toVar(),w3=f.mul(f).mul(g).mul(CRISP).toVar()
    const w1=f.mul(f).mul(f.mul(CRISP+2).sub(CRISP+3)).add(1).toVar(),w2=float(1).sub(w0).sub(w1).sub(w3).toVar(),w12=w1.add(w2).toVar()
    const a=base.sub(1).div(screen).toVar(),b=base.add(w2.div(w12)).div(screen).toVar(),c=base.add(2).div(screen).toVar()
    const sum=vec3(0).toVar(),total=float(0).toVar()
    for(const [x,y,w] of [[b.x,b.y,w12.x.mul(w12.y)],[a.x,b.y,w0.x.mul(w12.y)],[c.x,b.y,w3.x.mul(w12.y)],[b.x,a.y,w12.x.mul(w0.y)],[b.x,c.y,w12.x.mul(w3.y)]] as const){
      const k=w.toVar()
      sum.addAssign(pack(look(past,vec2(x,y)).rgb).mul(k))
      total.addAssign(k)
    }
    return sum.div(total)
  }

  const rebuild=Fn(()=>{
    const at=uv().mul(inner).toVar(),tap=floor(at.sub(beside)).toVar(),m=read(moved,tap).toVar(),way=m.xy.toVar(),shiny=m.w.lessThan(0).toVar()
    m.w.assign(abs(m.w))
    // The way was found for the middle of a drawn point, and a point of the screen lies beside it. Where the ways around agree, read between them.
    const even=look(moved,place.sub(beside.mul(vec2(1,-1)).div(inner))).xy.toVar()
    If(length(even.sub(way).mul(screen)).lessThan(1),()=>{way.assign(even)})
    const from=place.add(way).toVar()
    const rim=min(from,from.oneMinus()),z=space.rangeAt(vec2(tap.x.add(.5),inner.y.sub(tap.y).sub(.5)).div(inner)).toVar()
    // What was seen there has to lie between the nearest and the farthest surface around this point. A wall that a tram has
    // just uncovered starts anew, and so does whatever comes into the way.
    const seen=abs(pick(past,from,screen).a).toVar()
    const known=keep.greaterThan(0).and(min(rim.x,rim.y).greaterThan(0))
      .and(seen.greaterThan(m.z.mul(.97).sub(.06))).and(seen.lessThan(m.w.mul(1.03).add(.06))).toVar()
    const mean=vec3(0).toVar(),square=vec3(0).toVar(),lo=vec3(1e4).toVar(),hi=vec3(-1e4).toVar(),speed=length(way.mul(screen)).toVar()
    const raws=AROUND.map(([x,y])=>read(source,tap.add(vec2(x,y))).toVar()),around=raws.map(raw=>pack(raw.rgb).toVar())
    // Half of a house that comes nearer may still be paint. The points of its model and of its paint each have a mean here. Both move
    // to what lies between them by its share. Little of what differs from point to point stays, or a bright edge that only one of them has breaks into dots.
    const model=vec4(0).toVar(),paint=vec4(0).toVar(),part=float(0).toVar()
    const plain=(mark:F)=>mark.greaterThan(.99).and(mark.lessThan(1.3)).or(paned(mark)).or(roomy(mark))
    for(const [i,{a}] of raws.entries()){
      model.addAssign(select(swapping(a),vec4(around[i],1),vec4(0)))
      paint.addAssign(select(plain(a),vec4(around[i],1),vec4(0)))
      part.assign(max(part,a.sub(4)))
    }
    const mesh=model.w.mul(paint.w).greaterThan(0).toVar()
    If(mesh,()=>{
      const m=model.rgb.div(model.w).toVar(),p=paint.rgb.div(paint.w).toVar(),both=mix(p,m,part).toVar()
      for(const [i,{a}] of raws.entries()){
        const own=around[i]
        own.assign(select(swapping(a),both.add(own.sub(m).mul(STAYS)),select(plain(a),both.add(own.sub(p).mul(STAYS)),own)))
      }
    })
    for(const c of around){
      lo.assign(min(lo,c))
      hi.assign(max(hi,c))
      mean.addAssign(c)
      square.addAssign(c.mul(c))
    }
    // A point drawn now speaks for the points of the screen close to it. At the strong edge of a rail or a wire that moves it speaks for all
    // around: read more sharply, that edge would show the steps of the smaller picture. Without a past every edge would, so look wider still.
    const share=min(screen.x.div(inner.x),select(known,select(mesh,1,1.99),.65)).toVar()
    // With half of the points a new one took the whole place of one point of the screen and left nothing for the next. In motion that stood as a web of
    // dots along every edge, so there it is read wider and counts as much as with three quarters.
    share.assign(mix(share,min(share,APART),clamp(speed.div(.4),0,1)))
    const strong=smoothstep(.5,.9,hi.x.sub(lo.x).div(hi.x.add(.05))).mul(clamp(speed.div(2),0,1)),narrow=mix(share,min(share,1),strong).toVar()
    const sum=vec3(0).toVar(),weight=float(0).toVar()
    for(const [i,[x,y]] of AROUND.entries()){
      const d=at.sub(tap).sub(vec2(x+.5,y+.5)).sub(beside).mul(narrow).toVar(),d2=dot(d,d).toVar(),taper=max(0,d2.mul(.25).oneMinus()).toVar()
      const w=d2.oneMinus().mul(taper.mul(taper)).mul(taper).toVar()
      sum.addAssign(around[i].mul(w))
      weight.addAssign(w)
    }
    mean.divAssign(9)
    const now=select(weight.greaterThan(.02),clamp(sum.div(max(weight,.02)),lo,hi),around[0]).toVar(),print=raws[0].a.greaterThan(1.3).and(raws[0].a.lessThan(2.3))
    If(known,()=>{
      const old=before(from).toVar()
      // The street in the coat of a vehicle stands still while the vehicle goes, so its past is not where the vehicle was. Taken from there every
      // window in it was double. A mirror image lies as far behind the coat as the street before it.
      If(shiny,()=>{
        const ray=space.ray(place.sub(beside.mul(vec2(1,-1)).div(inner))).toVar(),there=seenAt(cinema.lastClip.mul(vec4(ray.mul(z).add(ray.div(length(ray)).mul(ACROSS)),1))).toVar()
        If(abs(abs(pick(past,there,screen).a).sub(z)).lessThan(z.mul(.3)),()=>{
          const image=before(there).toVar()
          old.assign(select(length(image.sub(now)).lessThan(length(old.sub(now))),image,old))
        })
      })
      // All around a wire has its motion. The window frame behind it has not, and got a notch.
      const apart=m.w.greaterThan(m.z.mul(1.2)).toVar(),passing=float(0).toVar()
      If(apart,()=>{
        // A point that holds a piece of what stands in front goes with it. To pick the past of the street behind for it, only because the
        // new picture happens to show the street there, would throw away the settled edge and leave steps.
        const [p,q,r,s]=samples(tap.clamp(vec2(0),inner.sub(1))),nearest=reach(reversed?max(max(p,q),max(r,s)):min(min(p,q),min(r,s)))
        apart.assign(nearest.greaterThan(m.z.mul(1.1).add(.03)))
      })
      If(apart,()=>{
        const front=space.ray(place.sub(beside.mul(vec2(1,-1)).div(inner))).mul(m.z).toVar()
        passing.assign(smoothstep(.0005,.002,length(cinema.motion.before(front).sub(front)).div(m.z)))
        const far=then(space.ray(place.sub(beside.mul(vec2(1,-1)).div(inner))).mul(m.w)),there=far.xy.div(max(far.w,.001)).mul(.5).add(.5).toVar()
        If(abs(abs(pick(past,there,screen).a).sub(m.w)).lessThan(m.w.mul(.03).add(.06)),()=>{
          const behind=before(there).toVar()
          old.assign(select(length(behind.sub(now)).lessThan(length(old.sub(now))),behind,old))
        })
      })
      // Only colours that are still around here may stay.
      const wide=sqrt(max(square.div(9).sub(mean.mul(mean)),0)).mul(1.35).add(.002)
      const off=old.sub(mean).toVar(),out=abs(off).div(wide).toVar(),beyond=max(out.x,max(out.y,out.z)).toVar()
      // The smooth look goes past an edge on both sides, which would lay a black line along a rail.
      old.assign(clamp(mean.add(off.div(max(beyond,1))),lo,hi))
      // A still picture takes its time. In motion each look back costs sharpness, so there the new points count more.
      const fresh=max(weight,0).mul(share).mul(share).mul(clamp(speed.div(.4),0,1).mul(.13).add(.1)).add(clamp(speed.div(40),0,1).mul(.05)).add(clamp(beyond.sub(1).mul(.2),0,1).mul(.22)).toVar()
      // Who walks past uncovers a strip that is still taken for theirs. Neither past fits it, so take the new picture. At the edge of a
      // pole or a house a new picture differs only because it looks a little to the side, and taking it would leave every edge in steps.
      If(apart,()=>{fresh.addAssign(smoothstep(.35,.8,length(old.sub(now)).div(length(hi.sub(lo)).add(.02))).mul(.7).mul(passing))})
      // A display has a new number, and nothing here has moved. Each point drawn now lies somewhere between the points of the screen, and what
      // was seen right there tells the old number from an edge that stays: at such an edge both are nearly the same.
      If(redrawn.greaterThan(0).and(mayChange(raws[0].a)),()=>{
        const middle=at.sub(tap).sub(.5).sub(beside).toVar(),low=lo.toVar(),high=hi.toVar(),miss=float(0).toVar()
        for(const i of CROSS){
          const was=pack(look(past,from.add(vec2(...AROUND[i]).sub(middle).div(inner).mul(vec2(1,-1)))).rgb).toVar()
          miss.addAssign(length(around[i].sub(was)))
          low.assign(min(low,was))
          high.assign(max(high,was))
        }
        fresh.assign(max(fresh,smoothstep(...ANEW,miss.div(CROSS.length).div(length(high.sub(low)).add(.02)))))
      })
      now.assign(mix(old,now,clamp(fresh,.02,select(mesh,SWAP,1))))
    })
    return vec4(unpack(now),select(print,max(z,1.1),z.negate()))
  })()
  return {motion,rebuild,screen,beside,keep,redrawn}
}
