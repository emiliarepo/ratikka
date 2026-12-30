import type {P} from './arm.js'

/** A round piece of flesh from one place to another, thicker at one end. It melts into its neighbours over `blend`. */
export type Flesh=readonly [a:P,b:P,ra:number,rb:number,blend:number]
export function away(a:P,b:P,x:number,y:number,z:number,ra:number,rb:number){
  const ax=a[0],ay=a[1],az=a[2],bx=b[0],by=b[1],bz=b[2]
  const ux=bx-ax,uy=by-ay,uz=bz-az,t=Math.min(1,Math.max(0,((x-ax)*ux+(y-ay)*uy+(z-az)*uz)/(ux*ux+uy*uy+uz*uz)))
  const dx=x-ax-ux*t,dy=y-ay-uy*t,dz=z-az-uz*t
  // Asked millions of times while a hand is drawn, and Math.hypot is slow.
  return Math.sqrt(dx*dx+dy*dy+dz*dz)-ra-(rb-ra)*t
}
/** Metres from the skin over all the pieces, negative inside. */
export function melted(pieces:readonly Flesh[],x:number,y:number,z:number){
  let d=1
  for(let i=0;i<pieces.length;i++){
    const piece=pieces[i],a=piece[0],b=piece[1],ra=piece[2],rb=piece[3],k=piece[4]
    const e=away(a,b,x,y,z,ra,rb),h=Math.max(0,k-Math.abs(d-e))/k
    d=Math.min(d,e)-h*h*k*.25
  }
  return d
}
/** Metres from a skin with hollows pressed into it. */
export function hollowed(d:number,hollows:readonly Flesh[],x:number,y:number,z:number){
  for(let i=0;i<hollows.length;i++){
    const piece=hollows[i],a=piece[0],b=piece[1],ra=piece[2],rb=piece[3],k=piece[4]
    const e=-away(a,b,x,y,z,ra,rb),h=Math.max(0,k-Math.abs(d-e))/k
    d=Math.max(d,e)+h*h*k*.25
  }
  return d
}

interface Bone {head:{x:number;y:number;z:number};tip:{x:number;y:number;z:number}}
/** What lies under the skin of a hand that is seen from near: bones that show at the joints, tendons and veins on the back, the web of the thumb and
 * the pads of the fingers. The four fingers come first in `digits`, and then the thumb. `plain` is the hand without them. */
export function anatomy(digits:readonly (readonly Bone[])[],thick:readonly number[],plain:readonly Flesh[]):{more:Flesh[];hollows:Flesh[]}{
  const more:Flesh[]=[],hollows:Flesh[]=[]
  /** The height of the back of the hand. */
  const top=(x:number,y:number)=>{
    let z=.07
    for(let i=0;i<24;i++)z-=Math.max(.0001,melted(plain,x,y,z)*.8)
    return z
  }
  /** A cord under the skin through places on the back, of which `out` metres show. */
  const cord=(way:readonly (readonly [x:number,y:number])[],r:number,out:number,blend:number)=>{
    const path=way.slice(1).flatMap(([x,y],i)=>[0,1,2].map(k=>[way[i][0]+(x-way[i][0])*k/3,way[i][1]+(y-way[i][1])*k/3] as const)).concat([[...way[way.length-1]]]).map(([x,y]):P=>[x,y,top(x,y)-r+out])
    for(let i=1;i<path.length;i++)more.push([path[i-1],path[i],r,r,blend])
  }
  for(const [f,[first,second,end]] of digits.slice(0,4).entries()){
    const k=thick[f],{x,y,z}=first.head,from=(f-1.35)*-.0068
    // The knuckle, and the tendon that runs to it from the wrist.
    more.push([[x-.0016,y-.003,z+.0032*k],[x+.0016,y+.002,z+.0026*k],.0098*k,.0092*k,.0075])
    cord([[from,-.082],[x*.72+from*.28,-.036],[x,y-.006]],.0023,.0009,.005)
    // The middle joint is wider than the bones on both sides of it, the last one only a little.
    for(const [at,wide,r] of [[second.head,.0024,.0091],[end.head,.0016,.0079]] as const)more.push([[at.x-wide,at.y,at.z+.0007],[at.x+wide,at.y,at.z+.0007],r*k,r*k,.0042])
    // The pads below the first two bones and the fingertip.
    more.push([[first.head.x*.6+first.tip.x*.4,first.head.y*.6+first.tip.y*.4,first.head.z*.6+first.tip.z*.4-.0026],[first.head.x*.25+first.tip.x*.75,first.head.y*.25+first.tip.y*.75,first.head.z*.25+first.tip.z*.75-.0024],.0086*k,.0078*k,.005])
    more.push([[end.head.x*.55+end.tip.x*.45,end.head.y*.55+end.tip.y*.45,end.head.z*.55+end.tip.z*.45-.002],[end.tip.x,end.tip.y-.001,end.tip.z-.0014],.0074*k,.0066*k,.004])
    if(f>2)continue
    // Between two knuckles the back of the hand sinks in.
    const next=digits[f+1][0].head,mx=(x+next.x)/2,my=(y+next.y)/2,sunk=(x:number,y:number,by:number):P=>[x,y,top(x,y)+.0085-by]
    hollows.push([sunk(mx,my+.001,.0021),sunk(mx*.84,my-.03,.0006),.0085,.0085,.009])
  }
  const [root,middle,last]=digits[4]
  more.push([[middle.head.x-.001,middle.head.y-.001,middle.head.z+.0012],[middle.head.x+.001,middle.head.y+.001,middle.head.z+.0012],.0124,.0124,.006])
  more.push([[last.head.x-.0008,last.head.y,last.head.z+.0006],[last.head.x+.0012,last.head.y,last.head.z+.0006],.0109,.0109,.005])
  more.push([[last.head.x*.5+last.tip.x*.5,last.head.y*.5+last.tip.y*.5,last.head.z*.5+last.tip.z*.5-.0016],[last.tip.x,last.tip.y-.001,last.tip.z-.001],.0098,.0082,.004])
  // The web between the thumb and the first finger, the muscle in it, and the ball of the thumb.
  more.push([[middle.head.x-.009,middle.head.y-.012,middle.head.z+.004],[.027,-.013,.0245],.0072,.0082,.017],[[.012,-.052,.024],[.03,-.02,.0205],.011,.0088,.014],[[root.head.x-.003,root.head.y+.004,root.head.z-.004],[root.tip.x-.006,root.tip.y-.004,root.tip.z-.003],.0165,.0125,.012])
  // The knob of the bone on the outer side of the wrist.
  more.push([[-.0195,-.112,.0262],[-.0185,-.118,.0258],.0102,.0098,.009])
  // Veins wander over the back. They lie in the skin and hardly rise from it.
  for(const vein of [[[-.004,-.074],[-.0085,-.053],[-.0045,-.035],[-.0012,-.016]],[[-.0085,-.053],[-.0165,-.038],[-.0205,-.017]],[[.0105,-.071],[.0165,-.05],[.0145,-.033],[.0195,-.016]],[[.0165,-.05],[.0045,-.043],[-.0045,-.035]]] as const)cord(vein,.0014,.0006,.0024)
  return {more,hollows}
}
