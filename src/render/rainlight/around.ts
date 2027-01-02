import {DataTexture,HalfFloatType,LinearFilter,LinearMipmapLinearFilter} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Break,Fn,If,Loop,abs,bool,clamp,cross,dFdx,dFdy,dot,exp2,float,int,length,log2,max,min,mix,screenCoordinate,select,smoothstep,sqrt,vec2,vec3} from 'three/tsl'
import {number,pair,triple} from '../gpu/nodes.js'
import {passPicture,pictureNode} from '../gpu/passes.js'
import {initialLevel,ultraShare} from '../levels.js'

type F=Node<'float'>
type V3=Node<'vec3'>
// Fog and the size of a pane hide the rest of the city beyond this.
export const FAR=420
/** Texels to a side of each of the six views. */
export const HIGH=1024
/** Each view holds a bit more than its sixth, as the eye has moved on since. */
export const MARGIN=1.12
export const WIDE=3*HIGH
/** How many of these the streaks and the last picture take across. */
export const LONG=2560
/** Rows of the sheet below the views for `streaks`, and where the last picture of the eye starts below them. */
export const ROWS=512,LAST=2*HIGH+ROWS
/** A corner of the sheet that no view needs, and how many texels it has each way. The tracks of tyres in the water lie there. */
export const SPARE=[LONG,2*HIGH] as const,SPARE_SIDE=512
const LOOKS=8,END=210
/** Stands in for the grid while nobody needs it. */
export const nothing=new DataTexture(new Uint16Array(4),1,1,undefined,HalfFloatType)
nothing.minFilter=nothing.magFilter=LinearFilter
nothing.needsUpdate=true
/** Six views in one picture, along x, y and z, and below them the other way. Alpha is one over the metres along the axis of each view:
 * that runs evenly over a flat surface, so it may be blended. Each was drawn at its own moment, from its own place in `eyes`. The eye is at `aroundEye` now. */
export const around=pictureNode(nothing),aroundEye=triple(),eyes=Array.from({length:6},()=>triple()),showing=number()
/** The same for shaders. Below Ultra nobody draws the views, and a plain zero takes all that asks for them out of the shaders. */
export const viewsShown:Node<'float'>=initialLevel.passes===3?showing:float(0)
/** 1 while one of the six views is drawn. Glass in there shows plain sky, as nobody can tell a mirror in a mirror. */
export const viewing=number()
/** The metres to a place by which a shader chooses its detail. A texel of a view is more than twice as wide as a pixel of the screen, and what mirrors it blurs it again. So
 * there everything is drawn as if it stood three times as far away. */
export const finelySeen=(metres:Node<'float'>):Node<'float'>=>initialLevel.passes===3?metres.mul(viewing.mul(2).add(1)):metres
around.mergeable=false
/** All that mirrors look into lies in one picture, as a shader has room for so few: the six views, the streaks, and the last picture of the eye. */
export const sheet=passPicture({generateMipmaps:true,minFilter:LinearMipmapLinearFilter}),texel=pair()
/** The sheet at a place counted in its texels from the upper left. */
export const smooth=(map:TextureNode,at:Node<'vec2'>,level:number|Node<'float'>=0)=>map.sample(at.mul(texel)).level(typeof level==='number'?float(level):level) as unknown as Node<'vec4'>

/** Which view holds a place in the world: the place in the grid counted from its upper left, and the distance along the axis of that view. */
export const viewOf=(p:V3,soft:number|Node<'float'>=.5)=>{
  const d=p.sub(aroundEye).toVar(),m=abs(d).toVar(),x=m.x.greaterThanEqual(m.y).and(m.x.greaterThanEqual(m.z)).toVar(),y=m.y.greaterThanEqual(m.z).toVar()
  const way=select(select(x,d.x,select(y,d.y,d.z)).lessThan(0),-1,1).toVar(),of=(from:number)=>select(x,eyes[from],select(y,eyes[from+1],eyes[from+2]))
  const q=p.sub(select(way.lessThan(0),of(3),of(0))).toVar(),reach=select(x,q.x,select(y,q.y,q.z)).mul(way).max(.02).toVar()
  const at=select(x,vec2(q.z.mul(way),q.y),select(y,vec2(q.x.mul(way),q.z),vec2(q.x.mul(way).negate(),q.y)))
  const own=clamp(at.div(reach.mul(MARGIN)).mul(vec2(.5,-.5)).add(.5).mul(HIGH),soft,float(HIGH).sub(soft))
  return vec3(own.add(vec2(select(x,0,select(y,1,2)),select(way.lessThan(0),1,0)).mul(HIGH)),reach).toVar()
}
/** Where a reflection that starts at `p` meets the street, in metres along `r`. It looks which way the ray would end, sees how far the street is
 * there, and turns to that place on the ray. As soon as it has one place in front of the street and one behind, it goes by the straight line
 * between them: over a flat front, or flat ground, the share of the way runs evenly along the ray, so that lands on it at once. Turning from
 * each look alone swung to and fro along a front seen at a slant, and was metres off after the last look. Every third look takes the middle, as
 * the straight line creeps where the street ends at an edge. The second number is how far the street still lies off the ray at the end, as a
 * share of the way from the eye. */
export const lookAround=(map:TextureNode)=>Fn(([p,r]:[V3,V3])=>{
  const t=float(14).toVar(),off=float(0).toVar(),from=p.sub(aroundEye).toVar()
  // The last places in front of the street and behind it, and the share of the way at each. Below 0 there is none yet.
  const front=float(0).toVar(),behind=float(END).toVar(),low=float(-1).toVar(),high=float(-1).toVar()
  Loop(LOOKS,({i}:{i:Node<'int'>})=>{
    const q=p.add(r.mul(t)).toVar(),v=viewOf(q),share=v.z.mul(smooth(map,v.xy).a).max(1e-4).toVar()
    // At the end of the ray there is only the sky, or a house that the haze has.
    off.assign(select(t.greaterThanEqual(END).and(share.lessThan(1)),0,abs(share.sub(1))))
    If(off.lessThan(.003).or(i.equal(int(LOOKS-1))),()=>{Break()})
    If(share.greaterThan(1),()=>{behind.assign(t);high.assign(share)}).Else(()=>{front.assign(t);low.assign(share)})
    const middle=front.add(behind).mul(.5).toVar()
    If(min(low,high).greaterThan(0),()=>{
      t.assign(select(i.mod(int(3)).equal(int(2)),middle,mix(front,behind,low.oneMinus().div(high.sub(low)))))
    }).Else(()=>{
      // Where the ray comes closest to what is seen that way.
      const aim=dot(q.sub(aroundEye).div(share).sub(from),r).min(END).toVar()
      t.assign(select(aim.greaterThan(front).and(aim.lessThan(behind).or(behind.equal(END))),aim,middle))
    })
  })
  return vec2(t,off)
})
/** Texels to a metre in a view, one metre away. */
const FINE=HIGH/2/MARGIN
/** How many texels of the views `wide` metres for each metre on the way from `p` to `q` cover there. */
export const spread=(q:V3,p:V3,wide:F)=>wide.mul(length(q.sub(p))).div(length(q.sub(aroundEye)).max(.3)).mul(FINE)
/** The light at a place `q`, spread over so many texels. */
const lightAt=(map:TextureNode,q:V3,texels:F)=>{
  const blur=log2(max(1,texels)).min(5).toVar()
  return smooth(map,viewOf(q,exp2(blur).mul(.5)).xy,blur).rgb
}
/** The same for glass close by, where a texel covers many pixels. Four looks blend sixteen texels along a curve, and slanted edges show no steps. */
export const curvedAt=(map:TextureNode,q:V3,texels:F):V3=>{
  const blur=log2(max(1,texels)).min(5).toVar(),size=exp2(blur).toVar(),at=viewOf(q,size.mul(1.5)).xy.div(size).sub(.5).toVar(),from=at.floor().toVar(),f=at.sub(from).toVar(),g=f.oneMinus().toVar()
  const first=g.mul(g).mul(g).div(6).toVar(),last=f.mul(f).mul(f).div(6).toVar(),second=f.mul(f).mul(f.sub(2)).mul(.5).add(2/3).toVar(),third=float(1).sub(first).sub(second).sub(last).toVar()
  const low=first.add(second).toVar(),high=third.add(last).toVar(),a=from.sub(.5).add(second.div(low)).toVar(),b=from.add(1.5).add(last.div(high)).toVar()
  const look=(x:F,y:F)=>smooth(map,vec2(x,y).mul(size),blur).rgb
  return look(a.x,a.y).mul(low.x).add(look(b.x,a.y).mul(high.x)).mul(low.y).add(look(a.x,b.y).mul(low.x).add(look(b.x,b.y).mul(high.x)).mul(high.y))
}
/** The light at a place `q` that a reflection from `p` meets, spread over `wide` metres for each metre of it. The further `off` the street
 * lies there, the softer it is: behind the edge of a thing nobody knows what the mirror sees, and its outline would come in loose dots. */
export const lightAround=(map:TextureNode,q:V3,p:V3,off:F,wide:F)=>lightAt(map,q,spread(q,p,wide).max(off.sub(.03).mul(260)))
/** The same with smooth edges, for what is close to the eye. */
export const softAround=(map:TextureNode,q:V3,p:V3,off:F,wide:F)=>curvedAt(map,q,spread(q,p,wide).max(off.sub(.03).mul(260)).max(1.4))
/** The street along `r` as paint shows it: found as well as in glass, but never sharp, as a coat is not that flat. */
export const coatAround=(map:TextureNode)=>{
  const looked=lookAround(map)
  return (p:V3,r:V3,wide:F):V3=>{const found=looked(p,r).toVar();return lightAround(map,p.add(r.mul(found.x)).toVar(),p,found.y,wide.max(COAT))}
}
/** Metres that a coat of paint spreads a reflection for each metre on the way. */
const COAT=.012
/** Ways from the eye past a thing that hides the street, as the cosine and sine of a turn to either side, and what each counts. */
export const PAST=([[0,1],[.42,.5],[-.42,.5],[.95,.2],[-.95,.2]] as const).map(([turn,count])=>[Math.cos(turn),Math.sin(turn),count] as const)
/** The street along `r` where something close to the eye hides it. A street goes on to either side much as it is: paving below, then fronts,
 * then the sky. So this shows what stands left and right of that thing, as high and as far away. Whatever is much nearer than the rest
 * hides the street there too and hardly counts. */
const pastAround=(map:TextureNode)=>Fn(([p,r,wide]:[V3,V3,F])=>{
  const t=float(14).toVar(),from=p.sub(aroundEye).toVar(),light=vec3(0).toVar()
  /** The place at `t` metres as a share of the way to the street there. */
  const look=(level:F)=>{
    const d=from.add(r.mul(t)).toVar(),seen=PAST.map(([c,s])=>{
      const v=viewOf(vec3(d.x.mul(c).sub(d.z.mul(s)),d.y,d.x.mul(s).add(d.z.mul(c))).add(aroundEye),16)
      const {rgb,a}=smooth(map,v.xy,level).toVar()
      return {rgb,share:v.z.mul(a).max(1e-4).toVar()}
    })
    const least=seen.reduce<F>((so,{share})=>min(so,share),float(1e4)).max(.8).toVar(),share=float(0).toVar(),total=float(0).toVar()
    light.assign(vec3(0))
    seen.forEach((one,i)=>{
      const near=one.share.div(least).toVar(),square=near.mul(near).toVar(),counts=float(PAST[i][2]).div(square.mul(square).mul(square).add(1)).toVar()
      light.addAssign(one.rgb.mul(counts))
      share.addAssign(one.share.mul(counts))
      total.addAssign(counts)
    })
    light.divAssign(total)
    return share.div(total)
  }
  Loop(3,()=>{
    const share=look(float(5)).toVar()
    t.assign(mix(t,clamp(dot(from.add(r.mul(t)).div(share).sub(from),r),.3,END),.85))
  })
  const q=p.add(r.mul(t)).toVar()
  look(log2(spread(q,p,wide).max(16)).min(5)).toVar()
  return light
})
/** The most that the four pixels of a group hold. */
const shared=(own:F)=>{
  // On Ultra the slopes lead to the next point of the screen, not to the next pixel of the picture. See `readFiner`.
  const odd=screenCoordinate.xy.floor().mod(2).mul(-2).add(1).mul(initialLevel.passes===3?1/ultraShare:1).toVar(),row=own.max(own.add(dFdx(own).mul(odd.x))).toVar()
  return clamp(row.max(row.add(dFdy(row).mul(odd.y))),0,1)
}
/** Metres before a pane within which the mirror also finds people, posts and signs, and the steps to them. */
const REACH=10,STEPS=8
/** What stands close before a pane, in metres along `r`, and how sure that is. The steps are the same for all pixels, and each looks at a depth
 * as smooth as it is long. So a thin wire is missed by all of them, and does not leave a comb. Behind the first thing the search ends. */
const nearAround=(map:TextureNode)=>Fn(([p,r]:[V3,V3])=>{
  const out=vec2(0).toVar(),from=p.sub(aroundEye).toVar(),aside=length(cross(r,from)).toVar(),before=float(0).toVar(),front=bool(true).toVar()
  // The place at `t` metres as a share of the way to what is seen there, and the metres to it.
  const past=(t:F,level:F)=>{const v=viewOf(p.add(r.mul(t)),exp2(level).mul(.5));return {share:v.z.mul(smooth(map,v.xy,level).a).max(1e-4).toVar(),away:v.z}}
  Loop(STEPS,({i}:{i:Node<'int'>})=>{
    const part=float(i).add(1).div(STEPS).toVar(),t=part.mul(sqrt(part)).mul(REACH).toVar(),long=t.sub(before).toVar(),q=from.add(r.mul(t)).toVar()
    const level=log2(max(1,long.mul(aside).div(dot(q,q).max(.05)).mul(FINE/.8))).min(5).toVar(),{share,away}=past(t,level),now=share.lessThan(1).toVar()
    // Further behind it than the step is long, the ray passes behind something.
    If(front.and(now.not()).and(away.mul(share.reciprocal().oneMinus()).lessThan(long.add(.35))),()=>{
      const lo=before.toVar(),hi=t.toVar()
      Loop(4,({i:k}:{i:Node<'int'>})=>{
        const mid=lo.add(hi).mul(.5).toVar()
        If(past(mid,level.sub(float(k)).sub(1).max(0)).share.lessThan(1),()=>{lo.assign(mid)}).Else(()=>{hi.assign(mid)})
      })
      const end=past(hi,float(0))
      out.assign(vec2(hi,smoothstep(.12,.45,abs(end.away.mul(end.share.reciprocal().oneMinus()))).oneMinus()))
      Break()
    })
    front.assign(now)
    before.assign(t)
  })
  return out
})
/** How much the street that a person or a tram close to the eye hides is missed at a place `q` beside it, seen from `p`. It fills half a window, and
 * a texel of its outline is eight pixels there. So the picture begins to fade long before it. A thin post hides little, and has no such edge. */
const besideGap=(map:TextureNode,q:V3,p:V3)=>{
  const d=q.sub(aroundEye).toVar(),far=length(d).toVar(),flat=vec3(d.z.negate(),0,d.x).toVar(),aside=flat.mul(far.div(max(length(flat),1e-3))).toVar(),up=cross(aside,d).div(far.max(.01)).toVar()
  // Turned that way and as far the other way. Over any flat surface the two together are as near as its middle.
  const way=(x:number,y:number,level:number)=>{
    const turn=aside.mul(x).add(up.mul(y)).toVar(),near=(at:V3)=>{const v=viewOf(at,2**(level-1));return v.z.mul(smooth(map,v.xy,level).a)}
    return near(q.add(turn)).add(near(q.sub(turn))).sub(2).max(0)
  }
  const close=way(.07,0,5).add(way(0,.07,5)),wide=way(.16,0,6).add(way(0,.16,6)).toVar()
  // How near that thing is cancels out, so the fade runs evenly.
  return smoothstep(0,.9,close.div(wide.max(1e-3))).mul(smoothstep(15,60,wide.div(far.max(.3)).mul(length(p.sub(aroundEye))).mul(FINE/4)))
}
/** The street along `r` as a pane shows it, spread over `wide` metres for each metre on the way. Where the ray ends off the street, or by an
 * outline, nobody knows what the mirror sees, and it fades into the street to either side. Pixels that lie together share that doubt: when
 * each judged for itself, panes fell apart into dots. `close` is how much of what stands near before the pane is wanted. */
export const glassAround=(map:TextureNode,met?:(p:V3,r:V3,wide:F)=>Node<'vec4'>)=>{
  const looked=lookAround(map),past=pastAround(map),near=nearAround(map)
  return (p:V3,r:V3,close:F,wide:F=float(0)):V3=>{
    const image=vec3(0).toVar(),search=()=>{
      const found=looked(p,r).toVar(),q=p.add(r.mul(found.x)).toVar()
      // Beyond 45 m a window texel is already smaller than a screen pixel; skip bicubic filtering, besideGap and pastAround.
      If(length(p.sub(aroundEye)).lessThan(45),()=>{
        const at=viewOf(q),own=smooth(map,at.xy).a.toVar(),about=smooth(map,at.xy,2).a
        const outline=smoothstep(.03,.2,abs(about.sub(own)).div(min(about,own).max(1e-4)))
        const doubt=shared(max(max(smoothstep(.004,.05,found.y),outline),besideGap(map,q,p))).toVar()
        image.assign(curvedAt(map,q,spread(q,p,wide).max(1.4)))
        If(doubt.greaterThan(0),()=>{image.assign(mix(image,past(p,r,wide),doubt))})
      }).Else(()=>{
        image.assign(lightAround(map,q,p,found.y,wide))
      })
    }
    if(met){
      const street=met(p,r,wide).toVar()
      If(street.w.lessThan(1),search)
      image.assign(mix(image,street.rgb,street.w))
    }else search()
    const hit=vec2(0).toVar(),there=p.toVar()
    If(close.greaterThan(0),()=>{
      hit.assign(near(p,r))
      there.assign(p.add(r.mul(hit.x)))
      // Its outline is soft too, over as many texels as the smaller copy blends.
      const place=viewOf(there),body=smooth(map,place.xy).a.toVar(),rim=body.sub(smooth(map,place.xy,2).a).div(body.max(1e-4))
      hit.y.mulAssign(smoothstep(.03,.3,rim).oneMinus())
    })
    const sure=shared(hit.y.oneMinus()).oneMinus().mul(close).toVar()
    If(sure.greaterThan(0),()=>{image.assign(mix(image,curvedAt(map,there,spread(there,p,wide).max(1.4)),sure))})
    return image
  }
}
