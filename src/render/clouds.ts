import {HalfFloatType,LinearFilter,NoColorSpace,RGBAFormat,RepeatWrapping,Vector2,Vector3,type Data3DTexture} from 'three'
import {Storage3DTexture as Grid,type Node} from 'three/webgpu'
import {Break,Fn,If,Loop,abs,clamp,cos,dot,exp,float,floor,fract,globalId,hash,length,max,min,mix,normalize,pow,sin,smoothstep,sqrt,step,texture3D,textureStore,uint,uvec3,vec2,vec3,vec4} from 'three/tsl'
import {mix as between,smooth} from '../core/route.js'
import {ICE,createCirrus} from './cirrus.js'
import {createPlanes} from './planes.js'
import {apart as unlike,closing,type DaySky} from './days.js'
import type {Display} from './gpu/display.js'
import {number,pair,triple} from './gpu/nodes.js'
import type {Level} from './levels.js'
import {stormShade} from './storm.js'
import type {SkyUniforms} from './weather.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>

/** One picture on show and one to draw. */
const PICTURES=2
const GROUP=8,STEPS=200,RAYS=4
/** Each heap is made of so many balls. */
const BALLS=9
/** The radius of the largest ball, and how far a place can be sure that no heap begins which its plan does not know. */
const LARGEST=1240,SURE=400
/** The share of a turn of the pictures in which the new one fades in. */
const FADE=.25
/** A picture that has moved far shows clouds from the wrong side. So the clouds move no more than this many metres while one
 * is drawn. In a hurry each frame draws more of it, up to so many times as much. */
const HURRY=180,MOST=10
/** Another place, further than this from where the eye was, or clouds that have moved this far unseen: the sky is drawn at once. */
const JUMP=500,LOST=3000
/** The earth falls away under far clouds, a little more than the real one, so that they come down to the horizon sooner. */
const EARTH=2.6e6
/** Metres from the ground to flat bases in fair weather and to the rags under rain, and from there to the highest top and to
 * the middle of every ball. */
const FAIR=1050,RAGS=430,TOP=2300,HANGS=110
/** Metres that the clouds move for every step of their clock, and how far they turn over meanwhile. */
const PACE=9,RISE=.3
/** The way that they go: with the wind of the flags and the trees, from the south-west. */
export const ALONG=[-.913,.412] as const
/** The way to where fronts come from, and the way inland from the shore, east and south, one metre long. */
export const COMING=vec2(-.74,.673),INLAND=vec2(-.26,-.966)
/** Metres from the middle of the map to the shore, and from there to where heaps begin and stand in full size, inland and out at sea. */
const SHORE=2100,LANDWARDS=[2500,8500] as const,SEAWARDS=[8000,15000] as const
/** Metres to the small clouds half way up. */
const FLOCK=3400
/** Metres before a front that nobody sees yet. */
export const UNSEEN=60000
/** Metres after which the plan of all clouds repeats. The sizes of the lumps divide it. */
const REGION=24000
const FAR=42000
/** Metres that the map of cloud shadows covers. */
const WIDE=9000
/** Where the moon stands on a phone, which has no real one. */
export const MOON=[-.681,.564,-.468] as const
/** How far the sun has left the clouds, for the height of a unit vector to it: from the moment it touches the horizon until it is a degree below. */
export const afterglow=(y:number)=>smooth((.002-y)/.02)
/** The brightest edge against the sun, in shares of a plain lit side. */
const GLARE=4

/** Cloudiness moves this much at once only when the weather is another one. A slow turn moves far less in a frame. */
const LEAP=.02
/** Cloudiness of a sky without a heap, with nothing but thin ice high above. */
export const BARE=.05
/** The share of the sky with heaps in it, and how far a closed deck covers it. A few heaps stand in clear air by day. */
export const heapsOf=(cloud:number)=>cloud<.23?.34*smooth((cloud-BARE)/(.23-BARE)):cloud<.59?between(.34,.8,smooth((cloud-.23)/.36)):between(.8,0,smooth((cloud-.64)/.27))
export const deckOf=(cloud:number)=>smooth((cloud-.6)/.3)

const lift=(x:F)=>clamp(x,0,1)
/** How far along a view of this slope the clouds reach a height. */
const reach=(up:F,height:F|number)=>{
  const bend=float(1).sub(up.mul(up)).div(2*EARTH)
  return float(height as F).mul(2).div(up.add(sqrt(up.mul(up).add(bend.mul(4).mul(height)))))
}
/** The upper half of all directions, folded into a square with the horizon along its edges. */
const fold=(d:V3):V2=>{const p=d.xz.div(abs(d.x).add(abs(d.y)).add(abs(d.z))).toVar();return vec2(p.x.add(p.y),p.x.sub(p.y)).mul(.5).add(.5)}
const unfold=(uv:V2):V3=>{const q=uv.mul(2).sub(1),x=q.x.add(q.y).mul(.5),z=q.x.sub(q.y).mul(.5);return normalize(vec3(x,float(1).sub(abs(x)).sub(abs(z)),z))}

/** What the sky and everything that mirrors it may ask of the clouds. */
export interface Clouds {
  /** Is the eye under the open sky, and how far? */
  on:F;shading:F
  /** The same where no last pass follows, so that walls and ground take the sun away themselves. */
  bare:F
  /** Light of the sun and of the sky that the clouds along a view send here, and the share of the view that they hide. */
  look(d:V3):{sunny:F;open:F;share:F}
  /** Metres to them along a view. */
  away(d:V3):F
  /** How much of the sky the ice clouds high above hide along a view, for `wide` radians to a pixel. */
  wisps(d:V3,wide:number,/** So many times as coarse. */coarse?:number):F
  /** The same for the trails of planes. */
  drawn(d:V3,wide:number):F
  /** Even grain from 0 to 1 that repeats after one unit. */
  grain(p:V3):F
  /** The lumps that all clouds are cut from, repeated after `size` metres. */
  shape(p:V3,size:number):V4
  /** The share of the sun that the clouds let through to a place in the city. */
  through(p:V2):F
  /** `open` is how far the eye is under the open sky, and `last` says whether a last pass follows. */
  update(eye:Vector3,open:number,last:boolean):void
  dispose():void
}

/** Clouds with a body. A walk through the air takes too long for every pixel of every frame, so a picture of the whole sky
 * is drawn bit by bit and then fades in. The sky moves each picture along with the wind and against the eye, so the drift is
 * steady at any speed of the clock. A picture holds no colours, only how much sun and sky each cloud gets. */
export function createClouds(display:Display,u:SkyUniforms,{across,frames,cells}:Exclude<Level['sky'],false>){
  const grid=(size:readonly [number,number,number],name:string)=>{
    const map=new Grid(...size)
    return Object.assign(map,{name,format:RGBAFormat,colorSpace:NoColorSpace,generateMipmaps:false,minFilter:LinearFilter,magFilter:LinearFilter})
  }
  const shapes=grid([cells,cells,cells],'Cloud shapes'),sky=grid([across,across,PICTURES],'Clouds')
  shapes.wrapS=shapes.wrapT=shapes.wrapR=RepeatWrapping
  const small=across<1000,plot=small?256:512,plan=Object.assign(grid([plot,plot,1],'Cloud plan'),{type:HalfFloatType,wrapS:RepeatWrapping,wrapT:RepeatWrapping})
  const shade=small?128:256
  const read=(map:Grid)=>texture3D(map as unknown as Data3DTexture) as unknown as {sample(at:V3):{level(l:F):V4}}
  const cut=read(shapes),planned=read(plan),kept=read(sky)
  const shape=(p:V3,size:number)=>cut.sample(p.div(size)).level(float(0))

  /** Round lumps: one in the middle of a cell and zero between cells. It repeats after `n` cells. */
  const lumps=(p:V3,n:number,seed:number)=>{
    const q=p.mul(n).toVar(),cell=floor(q).toVar(),least=float(9).toVar()
    for(let i=0;i<27;i++){
      const at=vec3(i%3-1,Math.floor(i/3)%3-1,Math.floor(i/9)-1),c=fract(cell.add(at).add(n).div(n)).mul(n).add(.5).floor().toVar()
      const id=uint(c.x.add(c.y.mul(n)).add(c.z.mul(n*n))).mul(uint(3)).add(uint(seed)),spot=vec3(hash(id),hash(id.add(uint(1))),hash(id.add(uint(2))))
      const gap=cell.add(at).add(spot).sub(q)
      least.assign(min(least,dot(gap,gap)))
    }
    return float(1).sub(min(sqrt(least),1))
  }
  /** Even grain without cells to see, which repeats after `n` of them. */
  const grain=(p:V3,n:number,seed:number)=>{
    const q=p.mul(n).toVar(),cell=floor(q).toVar(),f=fract(q).toVar(),s=f.mul(f).mul(vec3(3).sub(f.mul(2))).toVar(),sum=float(0).toVar()
    for(let i=0;i<8;i++){
      const at=vec3(i&1,i>>1&1,i>>2),c=fract(cell.add(at).div(n)).mul(n).add(.5).floor().toVar()
      const w=mix(vec3(1).sub(s),s,at)
      sum.addAssign(hash(uint(c.x.add(c.y.mul(n)).add(c.z.mul(n*n))).add(uint(seed))).mul(w.x).mul(w.y).mul(w.z))
    }
    return sum
  }
  const carve=Fn(()=>{
    const p=vec3(globalId).add(.5).div(cells).toVar()
    const a=lumps(p,4,11).toVar(),b=lumps(p,8,7013).toVar(),c=lumps(p,16,31337).toVar(),d=lumps(p,Math.round(cells*.29),90001).toVar()
    const soft=grain(p,4,501).mul(.53).add(grain(p,8,977).mul(.27)).add(grain(p,16,5003).mul(.2))
    textureStore(shapes,uvec3(globalId),vec4(a.mul(.62).add(b.mul(.27)).add(c.mul(.11)),b.mul(.5).add(c.mul(.32)).add(d.mul(.18)),soft,grain(p,4,40009))).toStack()
  })().compute([cells/GROUP,cells/GROUP,cells/4] as unknown as number,[GROUP,GROUP,4])
  carve.setName('Cloud shapes')

  // As they were when the picture that is being drawn was begun.
  const heaps=number(),deck=number(),calm=number(),fall=number(),low=number(),drift=pair(),clock=number(),sun=triple(),spent=number(),picture=number(),row=number()
  /** How torn, how tall and how wide they are, where they may stand, how far the wind has gone, the share of small clouds half way up, how far the deck lies in rolls,
   * and metres to the front. */
  const rag=number(),tall=number(1),broad=number(1),ashore=number(),gone=pair(),rows=number(),rolls=number(),puffs=number(2),seldom=number(.55),uneven=number(),full=number(),front=number(UNSEEN)
  const thick=tall.max(1).mul(TOP)

  /** The plan of the heaps, seen from above. Each is a handful of balls, and it swells and shrinks in its own time. Kept are
   * the square of the height of the ball above a place and its radius. All balls hang at one height and are equally tall, so
   * that the highest one can follow the next without a cliff. */
  const plant=Fn(()=>{
    const p=vec2(globalId.xy).add(.5).div(plot).toVar(),best=vec2(-9e6,300).toVar()
    const patch=shape(vec3(p.x,p.y,clock.div(REGION*3)),1).b
    // Where the air rises the heaps stand close, and between lie wide gaps.
    const share=heaps.add(smoothstep(.3,.7,patch).sub(.5).mul(min(1,heaps.mul(2)))).toVar()
    // Large heaps are rare, and none of them hangs as a rag under rain.
    for(const [n,seed,from,to,life,rare] of [[7,91,.15,.4,9000,fall.add(seldom)],[16,4801,.12,.38,5200,float(.02)],[29,9377,.14,.4,2700,puffs]] as const){
      const wide=REGION/n,q=p.mul(n).toVar(),cell=floor(q).toVar()
      for(let i=0;i<9;i++){
        const at=vec2(i%3-1,Math.floor(i/3)-1),c=fract(cell.add(at).add(n).div(n)).mul(n).add(.5).floor()
        const id=uint(c.x.add(c.y.mul(n))).mul(uint(32)).add(uint(seed)).toVar(),own=(k:number)=>hash(id.add(uint(k)))
        const age=fract(own(0).add(clock.div(life))).toVar(),born=own(1).toVar(),size=own(2).toVar(),turn=own(3).mul(6.2832).toVar()
        const grown=smoothstep(0,.3,age).mul(float(1).sub(smoothstep(.62,1,age))).mul(smoothstep(born,born.add(.16),share.sub(rare))).toVar()
        If(grown.greaterThan(.02),()=>{
          const r=mix(from,to,size.mul(mix(size,1,full))).mul(wide).mul(n>20?1:broad).mul(sqrt(grown)).mul(n===7?1:mix(1,own(15).mul(own(15)).mul(.8).add(.55),uneven)).toVar()
          const middle=cell.add(at).add(.5).add(vec2(own(4),own(5)).sub(.5).mul(.75)).sub(q).mul(wide).toVar()
          for(let k=0;k<BALLS;k++){
            const way=turn.add(k*2.4),far=Math.sqrt(k/BALLS)*1.15,ball=r.mul(between(.72,.3,k/(BALLS-1))).mul(own(6+k).mul(.5).add(.75)).toVar()
            const off=vec2(cos(way),sin(way)).mul(r).mul(far).mul(vec2(1.25,.85)),gap=middle.add(off)
            const square=ball.mul(ball).sub(dot(gap,gap)).toVar()
            If(square.greaterThan(best.x),()=>{best.assign(vec2(square,ball))})
          }
        })
      }
    }
    textureStore(plan,uvec3(globalId.x,globalId.y,uint(0)),vec4(best.x.div(1e6),best.y.div(1000),0,1)).toStack()
  })().compute([plot/GROUP,plot/GROUP,1] as unknown as number,[GROUP,GROUP,1])
  plant.setName('Cloud plan')

  /** Metres that a place lies inside a heap, below zero outside, before anything is cut from its balls. `p` moves with the wind
   * and its height counts from the bases. */
  const round=(p:V3,at:V4)=>{const y=p.y.div(tall).sub(HANGS).toVar();return at.y.mul(1000).sub(sqrt(max(0,at.y.mul(at.y).sub(at.x).mul(1e6).add(y.mul(y)))))}
  /** At least so many metres to the nearest ball. The plan keeps the highest ball over a place, which need not be the nearest, but
   * no ball can be nearer than the largest one of its height. */
  const apart=(p:V3,at:V4)=>{const y=p.y.div(tall).sub(HANGS).toVar();return sqrt(max(0,float(LARGEST**2).sub(at.x.mul(1e6)).add(y.mul(y)))).sub(LARGEST)}
  /** How thick the deck is over a place, from 0 to 1 and a little beyond. */
  const layer=(p:V3)=>{
    const wide=shape(vec3(p.x.add(p.z),clock.mul(.1),p.z.sub(p.x)),16000).b,mid=shape(vec3(p.x,clock.mul(.1).add(900),p.z),4800).toVar()
    // Wind that grows with the height lays the deck in rolls, which bend and run into each other.
    const roll=sin(p.x.mul(.83).sub(p.z.mul(.56)).add(wide.sub(.5).mul(1900)).add(mid.b.sub(.5).mul(900)).div(150)).mul(rolls).mul(smoothstep(.3,.65,mid.a)).mul(.3)
    return wide.sub(.5).mul(1.3).add(mid.r.sub(.4).mul(mix(1.3,.7,fall))).add(mid.b.sub(.5).mul(.7)).add(.5).add(roll)
  }
  /** Metres that a place lies behind the edge of the front, which has bays and noses. */
  const behind=(p:V3)=>dot(p.xz.sub(gone),COMING).sub(front).add(shape(vec3(p.x,2100,p.z),14000).b.sub(.5).mul(7000))
  /** How thick the small clouds half way up are over a place: round lumps that stand in rows across the wind and gather in flocks. */
  const flock=(q:V2)=>{
    const far=shape(vec3(q.x,700,q.y),19000).toVar(),bent=q.add(vec2(far.a,far.b).sub(.5).mul(3800)).toVar()
    const along=bent.x.mul(.83).sub(bent.y.mul(.56)).toVar(),across=bent.x.mul(.56).add(bent.y.mul(.83)).toVar()
    const lump=shape(vec3(along,clock.mul(.12).add(300),across.mul(.93)),1450).toVar(),row=sin(along.div(112)).mul(.5).add(.5)
    return lump.r.mul(1.15).add(row.mul(.15)).add(lump.g.sub(.45).mul(.35)).add(far.b.sub(.5).mul(2.3)).add(rows.mul(1.15)).sub(1.62)
  }
  /** How dense the cloud is in a place, from 0 to 1, and how many metres it lies inside. `fine` also cuts the smallest curls, which light on its way through can do without. */
  const density=(p:V3,fine?:F)=>{
    const rise=vec3(0,clock.mul(RISE),0),big=shape(p.sub(rise),1500).toVar(),torn4=shape(p.sub(rise.mul(.6)),4000).toVar()
    // Sideways too, or the outline of a ball stays a circle.
    const at=planned.sample(vec3(p.xz.add(vec2(torn4.b,torn4.a).sub(.5).mul(600)).div(REGION),.5)).level(float(0)).toVar()
    const size=min(at.y.mul(1000),700).toVar(),free=smoothstep(-30,260,p.y).mul(.7).add(.3)
    const inside=round(p,at).add(big.r.sub(.42).mul(1.35).add(torn4.b.sub(.52).mul(mix(1,2.2,rag))).mul(size).mul(free)).toVar(),torn=mix(lift(p.y.div(420)),0,rag).toVar(),thin=float(1).toVar()
    // Over land that the breeze from the sea keeps cool, or over the sea by day, nothing grows.
    If(abs(ashore).greaterThan(.01),()=>{
      const land=dot(p.xz.sub(gone),INLAND).add(SHORE).add(torn4.b.sub(.5).mul(6000)).toVar()
      inside.subAssign(mix(smoothstep(...SEAWARDS,land.negate()),smoothstep(...LANDWARDS,land),step(0,ashore)).oneMinus().mul(abs(ashore)).mul(1900))
    })
    if(fine){
      // What the small grain adds outside the body of a cloud has nothing to hang on. Left as dense as the rest it stood in the blue
      // as crumbs, so it grows thin and the edge frays.
      thin.assign(mix(1,smoothstep(-90,240,inside).pow2(),fine.mul(torn)))
      const drawn=rag.mul(fall.oneMinus()).toVar(),curls=(q:V3)=>vec2(shape(q.sub(rise.mul(1.5)),500).g,shape(q.sub(rise.mul(2)),170).g),curl=curls(p).toVar()
      // Wind after a front draws the shreds out along its way. By a fixed measure, since a growing one would drag them over the sky.
      If(drawn.greaterThan(.01),()=>{
        const gust=dot(p.xz,vec2(...ALONG)).mul(.55).toVar()
        curl.assign(mix(curl,curls(p.sub(vec3(gust.mul(ALONG[0]),0,gust.mul(ALONG[1])))),drawn))
      })
      const small=curl.x,tiny=curl.y
      // Lumps stand out on top. Below, the same grain hangs in shreds.
      const grain=small.sub(.42).mul(430).add(tiny.sub(.42).mul(110)).toVar()
      inside.addAssign(mix(grain.negate(),grain,torn).mul(fine).mul(drawn.mul(.7).add(1)).mul(smoothstep(-140,0,inside)))
    }
    // The rim is thin, so blue shows through it. Where a heap still boils up it is crisp. Low down, and where a part of it dries out, it frays.
    const frays=lift(smoothstep(700,60,p.y).mul(.45).add(smoothstep(.47,.62,torn4.a).mul(.75))).mul(deck.oneMinus()).toVar()
    const body=lift(inside.div(mix(mix(120,430,frays),300,rag))).toVar()
    return vec2(pow(body,1.6).mul(thin).mul(smoothstep(0,mix(210,120,fall),p.y.add(big.b.sub(.5).mul(170)))).mul(mix(1,.4,fall)),inside)
  }

  const phase=(c:F,g:number)=>float(1-g*g).div(pow(float(1+g*g).sub(c.mul(2*g)),1.5))
  const draw=Fn(()=>{
    const cell=vec2(float(globalId.x),float(globalId.y).add(row)).toVar(),d=unfold(cell.add(.5).div(across)).toVar()
    const noise=hash(uint(cell.x.add(cell.y.mul(across)))).toVar(),bend=float(1).sub(d.y.mul(d.y)).div(2*EARTH)
    const t=reach(d.y,low).toVar(),end=min(reach(d.y,low.add(thick)),FAR).toVar()
    const left=float(1).toVar(),sunny=float(0).toVar(),airy=float(0).toVar()
    const facing=dot(d,sun).toVar()
    // Light that goes on straight, light that has turned a few times and light that has forgotten where it came from.
    const under=float(1).sub(deck.mul(.86)).toVar(),once=phase(facing,.78).mul(.42).add(phase(facing,-.25).mul(.4)).toVar(),twice=phase(facing,.4).mul(.55).add(.35).toVar()
    // Small shapes far away are finer than a texel.
    const fine=float(1).sub(smoothstep(12000,34000,t)).toVar()
    const least=max(16,t.mul(3.2/across)).toVar()
    t.addAssign(noise.mul(least))
    // How far the last stride went through clear air, and the place up to which to feel the way.
    const stride=float(0).toVar(),slow=float(0).toVar()
    Loop(STEPS,()=>{
      If(t.greaterThan(end).or(left.lessThan(.015)),()=>{Break()})
      const high=d.y.mul(t).add(bend.mul(t).mul(t)).sub(low).toVar(),p=vec3(d.x.mul(t).add(drift.x),high,d.z.mul(t).add(drift.y)).toVar()
      const free=apart(p,planned.sample(vec3(p.xz.div(REGION),.5)).level(float(0))).toVar()
      // Far from every heap the next step can be as long as the way to it.
      If(free.greaterThan(760),()=>{
        stride.assign(max(least,min(free.sub(700).mul(.8),SURE)))
        t.addAssign(stride)
      }).Else(()=>{
        const found=density(p,fine).toVar(),here=found.x,step=max(least,24).toVar()
        // Lumps swell faster than the way to them tells. A stride that ends deep in a cloud finds it dark, each view ends elsewhere,
        // and the cloud got stripes. So halve such a stride until it ends outside, and feel the way from there.
        If(here.greaterThan(.01).and(stride.greaterThan(step.mul(1.5))),()=>{
          slow.assign(max(slow,t))
          stride.mulAssign(.5)
          t.subAssign(stride)
        }).ElseIf(here.greaterThan(.01),()=>{
          const depth=float(0).toVar()
          let before=0
          for(const far of [36,95,210,430,860]){
            const q=p.add(sun.mul((before+far)/2)).toVar()
            depth.addAssign(density(q,far<100?fine:undefined).x.mul(far-before))
            before=far
          }
          const lit=exp(depth.mul(-.05)).mul(once).mul(.55).add(exp(depth.mul(-.014)).mul(twice).mul(.4)).add(exp(depth.mul(-.0026)).mul(.2)).mul(under)
          const part=float(1).sub(exp(here.mul(step).mul(-.06))).mul(left).toVar()
          sunny.addAssign(part.mul(lit))
          // The sky lights it from above, so whatever lies over a place takes its share. The base darkens by and by from its edge inwards.
          const over=sqrt(max(planned.sample(vec3(p.xz.div(REGION),.5)).level(float(0)).x,0)).mul(1000).add(HANGS).mul(tall).sub(p.y),covered=lift(over.div(850)).toVar()
          airy.addAssign(part.mul(mix(1,.72,deck)).mul(lift(p.y.div(900).mul(.6).add(.4))).mul(mix(1,.2,covered)))
          left.subAssign(part)
          t.addAssign(step)
          stride.assign(0)
        }).Else(()=>{
          stride.assign(max(step,t.lessThan(slow).select(slow.sub(t).mul(.3),min(found.y.mul(-.45),max(160,t.mul(.012))))))
          t.addAssign(stride)
        })
      })
    })
    // The front stands behind the heaps, and rain hangs out of it down to the ground.
    const nearing=dot(d.xz,COMING).toVar()
    If(front.lessThan(UNSEEN*.9).and(left.greaterThan(.015)).and(nearing.greaterThan(.05)),()=>{
      const edge=max(front.sub(dot(drift.sub(gone),COMING)),0).toVar()
      // From afar it is a wall of towers. Their heads shine where they face the sun, and their feet are dark. Lower ones stand before the tallest, or it is one flat shape.
      for(const [back,size,aside,deep] of [[1200,.5,31000,.72],[3600,1,0,1]] as const){
        const wall=edge.add(back).div(nearing).toVar(),up=d.y.mul(wall).toVar()
        If(wall.lessThan(FAR*1.4).and(left.greaterThan(.015)),()=>{
          const along=d.x.mul(COMING.y).sub(d.z.mul(COMING.x)).mul(wall).add(dot(gone,vec2(COMING.y,COMING.x.negate()))).add(aside).toVar()
          // Heads of three sizes on each other. One size alone is a wall of balls.
          const head=(a:F|number,b:F|number)=>{
            const x=along.add(a),y=up.sub(clock.mul(.4)).add(b),large=shape(vec3(x,y.mul(.8),700),17000).toVar(),small=shape(vec3(x.add(large.b.mul(2600)),y.add(large.a.mul(1900)),2900),5600).toVar()
            return large.r.mul(.62).add(large.b.mul(.2)).add(small.r.mul(.2)).add(small.g.mul(.1)).toVar()
          }
          const lump=head(0,0),wide=shape(vec3(along,3300,0),23000).b.sub(.5).toVar()
          const top=wide.mul(9000).add(4300).mul(size).add(lump.sub(.5).mul(6500*(.4+.6*size))).toVar()
          const part=smoothstep(0,size<1?800:420,top.sub(up)).mul(smoothstep(low.mul(.75),low.mul(1.25),up)).mul(smoothstep(FAR*1.4,FAR*.7,wall)).mul(smoothstep(700,3200,edge)).mul(left).toVar()
          const next=head(sun.x.mul(COMING.y).sub(sun.z.mul(COMING.x)).mul(420),sun.y.mul(420)),slope=lump.sub(next).toVar()
          // With the sun behind it the rims of the tallest shine. On the low ones that was a white line. And what bulges out of the dark still gets light from above.
          const high=lift(up.div(max(top,1500))).toVar(),faced=lift(dot(sun.xz,COMING).mul(-.8).add(.3)).toVar(),rim=smoothstep(900,60,top.sub(up)).mul(size<1?.12:.5)
          sunny.addAssign(part.mul(lift(slope.mul(1.9).add(.45)).mul(high.mul(.75).add(.1)).mul(faced).add(rim.mul(rim).mul(1.5).mul(faced.oneMinus()))).mul(.75*deep))
          airy.addAssign(part.mul(high.mul(high).mul(.8).add(.05)).mul(lift(slope.mul(2.6).add(.55)).mul(.8).add(.35)).mul(lump.mul(2).sub(.15).max(0)).mul(deep))
          left.subAssign(part)
        })
      }
      const s=edge.add(3500).div(nearing).toVar(),q=vec3(d.x.mul(s).add(drift.x),0,d.z.mul(s).add(drift.y)).toVar()
      const streak=shape(vec3(q.x,900,q.z),5200).b.sub(.5).mul(1.5).add(shape(vec3(q.x,1500,q.z),1300).b.sub(.5).mul(.5)).add(1.05)
      const part=lift(streak).mul(smoothstep(FAR*1.2,FAR*.4,s)).mul(smoothstep(low.add(500),low.mul(.4),d.y.mul(s))).mul(.94).mul(left).toVar()
      airy.addAssign(part.mul(.16))
      left.subAssign(part)
    })
    // The deck lies behind the heaps and closes the sky. Its heavy parts hang down, and light comes through the thin ones.
    If(deck.greaterThan(.001).or(front.lessThan(UNSEEN*.9)).and(left.greaterThan(.015)),()=>{
      const floorAt=low.add(mix(260,560,fall)).toVar(),glow=twice.mul(.35).add(.65).toVar(),sum=vec3(0).toVar()
      // A far shred hides the next one with a hard edge, so take a few rays across the texel.
      Loop(RAYS,({i}:{i:Node<'int'>})=>{
        const k=float(i),d=unfold(cell.add(vec2(k.add(.5).div(RAYS),fract(k.mul(.5).add(floor(k.div(2)).mul(.25)).add(.625)))).div(across)).toVar()
        const s=float(0).toVar(),q=vec3(0).toVar(),depth=float(0).toVar()
        const meet=(hang:F)=>{
          s.assign(min(reach(d.y,floorAt.sub(hang.sub(.5).mul(mix(340,70,calm)))),FAR))
          q.assign(vec3(d.x.mul(s).add(drift.x),0,d.z.mul(s).add(drift.y)))
          depth.assign(layer(q))
        }
        // From the lowest shred up, until the view is inside. The way back to the surface lies between the last two.
        const inside=float(-1).toVar(),before=float(-1).toVar(),at=float(1).toVar()
        for(let i=0;i<7;i++)If(inside.lessThan(0),()=>{
          at.assign(1-i/6)
          before.assign(inside)
          meet(at)
          inside.assign(depth.sub(at))
        })
        meet(at.add(max(0,inside).div(max(inside.sub(before),.001)).div(6)))
        depth.addAssign(shape(vec3(q.x,clock.mul(.2),q.z),1000).g.sub(.38).mul(.34).mul(fine))
        const gale=smoothstep(0,5200,behind(q)).toVar(),part=smoothstep(0,.25,depth.add(max(deck,gale).mul(2.1)).sub(1.35)).toVar()
        // Even cloud has no dark undersides, only places that are a little thinner.
        const dark=max(gale.sub(deck),0).mul(.55).oneMinus()
        sum.addAssign(vec3(exp(depth.mul(-2.2)).mul(1.65).mul(dark.pow(4)),mix(lift(float(1.1).sub(depth)),mix(lift(float(.8).sub(depth.mul(.6))),exp(depth.mul(-1.6)).mul(1.2).min(1),rolls),calm).mul(dark),1).mul(part))
      })
      sum.mulAssign(left.div(RAYS))
      sunny.addAssign(sum.x.mul(glow))
      airy.addAssign(sum.y)
      left.subAssign(sum.z)
    })
    // Small clouds half way up stand behind everything that hangs lower.
    If(rows.greaterThan(.01).and(left.greaterThan(.015)),()=>{
      const s=min(reach(d.y,FLOCK),FAR*1.6).toVar(),q=vec2(d.x.mul(s).add(drift.x),d.z.mul(s).add(drift.y)).toVar(),deep=flock(q).toVar()
      // The side towards the sun is bright, and the light of a low sun runs along below them.
      const beside=sun.xz.div(max(length(sun.xz),.05)).mul(min(length(sun.xz).div(max(abs(sun.y),.2)).mul(90),260)).toVar(),slope=deep.sub(flock(q.add(beside))).mul(sun.y.lessThan(.03).select(-1,1))
      const part=smoothstep(0,.42,deep).mul(smoothstep(FAR*1.6,FAR*.7,s)).mul(.9).mul(left).toVar(),body=lift(deep)
      sunny.addAssign(part.mul(exp(body.mul(-2.6)).mul(.62).add(.05)).mul(lift(slope.mul(1.5).add(.6))).mul(twice.mul(.45).add(.3)).mul(smoothstep(.25,.02,sun.y).mul(1.1).add(1)))
      airy.addAssign(part.mul(body.mul(-.5).add(.95)))
      left.subAssign(part)
    })
    // One corner also holds the sun that gets through to the ground, seen from above. Walls on a phone have no room for another texture.
    const clear=float(1).toVar()
    If(cell.x.lessThan(shade).and(cell.y.lessThan(shade)),()=>{
      const ground=cell.add(.5).div(shade).sub(.5).mul(WIDE).add(drift).toVar(),deep=float(0).toVar(),down=max(sun.y,.12)
      Loop(14,({i}:{i:Node<'int'>})=>{
        const high=float(i).add(.5).div(14).mul(1500).toVar(),way=high.add(low).div(down)
        deep.addAssign(density(vec3(ground.x.add(sun.x.mul(way)),high,ground.y.add(sun.z.mul(way)))).x)
      })
      clear.assign(exp(deep.mul(1500/14).div(down).mul(-.02)))
      const higher=(metres:F|number)=>ground.add(sun.xz.mul(float(metres as number).div(down)))
      If(rows.greaterThan(.01),()=>{clear.mulAssign(smoothstep(0,.5,flock(higher(FLOCK))).mul(.62).oneMinus())})
      If(front.lessThan(UNSEEN*.9),()=>{const at=higher(low.add(400)).toVar();clear.mulAssign(smoothstep(500,6500,behind(vec3(at.x,0,at.y))).oneMinus())})
    })
    const grey=noise.sub(.5).div(255)
    textureStore(sky,uvec3(uint(cell.x),uint(cell.y),uint(picture)),vec4(sqrt(sunny.div(sunny.mul(spent).add(1)).div(GLARE)).add(grey),sqrt(airy).add(grey),clear,left.oneMinus().add(grey))).toStack()
  })().computeKernel([GROUP,GROUP,1])
  draw.setName('Clouds')

  const on=number(),old=pair(),young=pair(),oldAt=number(),youngAt=number(),blend=number(1),base=number(FAIR)
  const away=(d:V3)=>reach(d.y,base.add(350))
  const look=(d:V3)=>{
    const p=d.xz.mul(away(d)).toVar()
    const one=(shift:Node<'vec2'>,which:F)=>{
      const q=p.add(shift).toVar(),y=max(base.add(350).sub(dot(q,q).div(2*EARTH)),length(q).mul(.001))
      return kept.sample(vec3(fold(normalize(vec3(q.x,y,q.y))),which.add(.5).div(PICTURES))).level(float(0))
    }
    const seen=one(young,youngAt).toVar()
    If(blend.lessThan(1),()=>{seen.assign(mix(one(old,oldAt),seen,blend))})
    const share=max(seen.a,.001).toVar()
    return {sunny:seen.r.mul(seen.r).mul(GLARE).div(share),open:min(seen.g.mul(seen.g).div(share),1),share:seen.a as unknown as F}
  }

  const cirrus=createCirrus(display,small?512:1024),aloft=pair(),eyed=pair()
  let painted=false,of:DaySky|undefined
  const wisps=(d:V3,wide:number,coarse=1)=>{const t=reach(d.y,ICE).toVar();return cirrus.veil(d.xz.mul(t).add(aloft).div(coarse),t.mul(wide).div(max(d.y,.04)).div(coarse))}
  const trails=createPlanes(u.trails),drawn=(d:V3,wide:number)=>{const t=reach(d.y,ICE).toVar();return trails.look(d.xz.mul(t).add(eyed),t.mul(wide),shape)}

  const oldFrom=pair(),youngFrom=pair(),shading=number(),bare=number()
  const through=(p:V2)=>{
    const one=(from:Node<'vec2'>,which:F)=>{
      const uv=p.sub(from).div(WIDE).add(.5).toVar(),rim=min(uv,vec2(1).sub(uv)).toVar()
      return mix(1,kept.sample(vec3(clamp(uv,.5/shade,1-.5/shade).mul(shade/across),which.add(.5).div(PICTURES))).level(float(0)).b,smoothstep(0,.05,min(rim.x,rim.y)))
    }
    const share=one(youngFrom,youngAt).toVar()
    If(blend.lessThan(1),()=>{share.assign(mix(one(oldFrom,oldAt),share,blend))})
    return share.mul(stormShade(p)) as unknown as F
  }

  const places=[new Vector2(),new Vector2()],phases=[0,0],wind=new Vector2(...ALONG).multiplyScalar(PACE),fading=Math.max(1,Math.round(frames*FADE))
  const strips=across/GROUP,still=new Vector2()
  let carved=false,writing=1,frame=-1,was:number|undefined,now=0,turned=false,other=false
  function begin({x:east,z:south}:Vector3){
    const {x,y,z}=u.sunDir.value,cloud=u.cloud.value
    phases[writing]=now
    // From up there the sun is seen a little longer. It then lights the clouds from below. The moon takes over at night.
    if(y<-.13){
      const moon=u.moon.value
      if(moon.y>.05)sun.value.copy(moon)
      else sun.value.set(0,1,0)
    }
    else sun.value.set(x,Math.max(-.02,y+.02),z).normalize()
    // Within minutes of sunset no edge shines any more. The glow in the west still gives the clouds a dim side and a dark one.
    spent.value=y<-.13?0:afterglow(y)
    const day=u.day.value,closed=day?closing(day.from,cloud):1
    fall.value=u.deck.value
    rag.value=Math.max(fall.value,day?day.torn*(1-closed):0)
    tall.value=between(1,.6,fall.value)*(day?between(day.tall,1,closed):1)
    broad.value=day?between(day.wide,1,closed):1
    // Air that lets no heap grow wide has many small ones.
    puffs.value=day&&u.front.value>UNSEEN*.9?between(between(0,.6,smooth((day.wide-.4)/.4)),2,closed):2
    seldom.value=day?between(between(.5,.08,smooth((day.wide-.5)/.35)),.55,closed):.55
    full.value=day?day.heaps*(1-closed):0
    uneven.value=day?1-closed:0
    ashore.value=day?day.ashore*(1-closed):0
    rows.value=day?day.rows*(1-closed):0
    rolls.value=day?.rolls??0
    front.value=u.front.value
    deck.value=deckOf(cloud)
    // The front brings its own deck. The rest of the sky closes when it is overhead. What the light counts as closed has cloud in it, or it is blank white.
    if(front.value<UNSEEN*.9)deck.value*=1-smooth(front.value/3000)*(1-u.lid.value)
    calm.value=1-u.folds.value
    // Heaps of fair weather grow over warm ground, and few are left at night. Under rain hang rags.
    const sunned=between(1,between(.45,1,smooth((y+.03)/.22)),smooth((.5-cloud)/.2)),usual=heapsOf(cloud)*sunned
    heaps.value=Math.max(day?between(Math.min(1,1.45*day.heaps),usual,closed):usual,.85*fall.value)
    low.value=between(day?between(day.base,FAIR,closed):FAIR,RAGS,fall.value)
    clock.value=now*PACE
    places[writing].set(east,south)
    gone.value.copy(wind).multiplyScalar(now)
    // Another ride has another part of all clouds overhead.
    if(day){gone.value.x+=day.field*1733;gone.value.y+=day.field*977}
    drift.value.copy(gone.value).add(places[writing])
    picture.value=writing
    frame=0
    display.compute(plant)
  }
  function strip(from:number,to:number){
    if(to<=from)return
    row.value=from*GROUP
    display.compute(draw,[strips,to-from,1])
  }
  /** The picture that is done takes over. */
  function turn(){
    oldAt.value=youngAt.value
    youngAt.value=writing
    writing=1-writing
    base.value=low.value
  }
  function update(eye:Vector3,open:number,last:boolean){
    on.value=open>0?1:0
    shading.value=open
    bare.value=last?0:open
    if(!on.value)return
    if(!carved){carved=true;display.compute(carve)}
    // Another day has other ice. It takes its place with the leap below, or while there is none to see.
    const day=u.day.value,another=!!of!==!!day||!!of&&!!day&&unlike(of,day)>.12
    of=day
    if(!painted||another){cirrus.paint(day?.hooks);painted=true}
    // When the wind goes back, what is on show stays where it is. The next picture has other clouds, so it takes its time to fade in.
    const passed=u.cloudPhase.value-now,back=Math.min(0,passed),parts=Math.min(MOST,Math.max(1,Math.ceil(frames*passed*PACE/HURRY)))
    if(back)turned=true
    for(let i=0;i<PICTURES;i++)phases[i]+=back
    now=u.cloudPhase.value
    const cloud=u.cloud.value,shown=places[youngAt.value]
    const leap=another||was===undefined||Math.abs(cloud-was)>LEAP||Math.hypot(eye.x-shown.x,eye.z-shown.y)>JUMP||(now-phases[youngAt.value])*PACE>LOST
    was=cloud
    if(leap){
      // Another weather, another place or the first picture of all. A sky that turns slowly goes from picture to picture.
      begin(eye)
      strip(0,strips)
      turn()
      frame=-1
      blend.value=1
    }else if(frame<0){
      // The new one fades in, and only then is the old one free.
      blend.value=Math.min(1,blend.value+(other?.5:1)/fading)
      if(blend.value===1){other=turned;turned=false;begin(eye)}
    }else{
      const next=Math.min(frames,frame+parts)
      strip(Math.floor(strips*frame/frames),Math.floor(strips*next/frames))
      if((frame=next)===frames){
        turn()
        frame=-1
        blend.value=0
      }
    }
    eyed.value.set(eye.x,eye.z)
    trails.fly(u.cloudPhase.value,u.cloudField.value)
    // The wind is stronger up there. Another day has another patch of them.
    aloft.value.copy(wind).multiplyScalar(now*2.4).rotateAround(still,-.35)
    aloft.value.x+=eye.x+u.cloudField.value*9311
    aloft.value.y+=eye.z+u.cloudField.value*5743
    for(const [shift,from,at] of [[old,oldFrom,oldAt],[young,youngFrom,youngAt]] as const){
      const place=places[at.value],moved=now-phases[at.value]
      shift.value.copy(wind).multiplyScalar(moved)
      // A shadow goes with its cloud, against the shift by which the sky looks its cloud up.
      from.value.copy(place).sub(shift.value)
      shift.value.x+=eye.x-place.x
      shift.value.y+=eye.z-place.y
    }
  }
  return {on,shading,bare,look,away,wisps,drawn,through,update,shape,shapes,grain:(p:V3)=>shape(p,1).b,
    /** What is on show and what is being drawn. */
    now:{picture,oldAt,youngAt,blend,old,young,oldFrom,youngFrom},dispose(){for(const one of [shapes,plan,sky,carve,plant,draw,cirrus])one.dispose()}}
}
