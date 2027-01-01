import * as T from 'three'
import {mains,mainsAt} from '../mains.js'
import type {Node,TextureNode} from 'three/webgpu'
import {Break,Fn,bool,If,Loop,abs,cos,dot,exp2,float,floor,fract,globalId,instancedArray,int,inverseSqrt,ivec2,length,log2,max,min,mix,mod,normalize,pow,select,sin,smoothstep,sqrt,step,textureStore,uvec3,vec2,vec3,vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {Lamplight,MOVING,WINDOW} from '../gpu/lamplight.js'
import {lanternLight} from '../gpu/street-pool.js'
import {colour,matrix,number,triple} from '../gpu/nodes.js'
import {pick} from '../gpu/passes.js'
import {GAPS,HIGH,LAYER,WIDE} from '../gpu/surroundings.js'
import {brightOf,burntOf,comfortable,darkOf,exposure,metered,shielded} from './photographer.js'
import {initialLevel} from '../levels.js'
import {handedOn,whiteSky} from '../daylight.js'
import {LAMPS,WHITE,whiteIn,whiteOf} from '../film.js'
import {selfLit} from '../gpu/marks.js'
import {vaultAt} from '../overcast.js'
import {createAir} from '../sky.js'
import {storm} from '../storm.js'
import type {Sky,SkyUniforms} from '../weather.js'
import {createAbove} from './above.js'
import {LEAF} from './lumps.js'
import {eyeInRoom,roomLights} from './rooms.js'
import type {Rays} from './rays.js'
import type {Casters,CasterCity} from './distance.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
// A graphics card waits for the longest chain of steps, not for the number of points. So let many points take few rays each.
const RAYS=16,STEPS=26,GROUP=4
/** Pictures until every point of the near and of the far grid has had its turn. */
const TURNS=[8,16] as const
/** How many turns a point remembers, as a rule and just after the light or the city has changed. */
const CALM=28,HASTY=10
/** A point that has settled looks around only every so many turns. */
const REST=4
/** Looks around from every point after a jump, and pictures in which their light then comes in. */
const LOOKS=12,GROW=10
/** Settled pictures after which the eye has seen enough of a new place to begin a ride there. */
const SEEN=3
/** Seconds that the eye needs to get used to a darker or a brighter street. */
const ADAPT=1.6
/** Places of the picture that it measures on a clear day. */
const METER=[12,8] as const,PLACES=METER[0]*METER[1]
/** What is nearer than this many metres belongs to the own car and does not count. A dark desk would else wash out the street in front of it. */
const ABOARD=2.4
/** The share of a view with its light in its paint from which the eye begins to keep to that paint, and from which it does so fully. A ticket hall of the Metro turned
 * yellow in half a second by day when the blue shade before its door came near. */
const OWN_WHITE=[.3,.8] as const
/** How much less the eye gets used to the blue light below a thunderstorm. With its own white the blue-grey cloud came out brown over a street in the evening. */
const STORMY=.85
/** How much further the eye of Ultra opens at noon, and how much less of that where all it sees lies in the sun, or white cloth loses its folds. */
const WIDER=1.3,GLARE=.45
/** The light of a wall at night when somebody is behind every window that has a lamp, and that of the stairs and halls, which burn until the morning. */
const [HOMES,STAIRS]=initialLevel.passes===3?[.035,.006]:[.075,.012]
/** How far the eye opens at most, and in a street with lamps on Ultra. There it stays with what they light, and a corner that they miss may be dark. */
const OPEN=1.25,BY_LAMPS=initialLevel.passes===3?1.08:OPEN
/** In a street without lamps the eye of Ultra opens this many times further. It goes by the picture, in powers of two of its light: at the
 * first number there is no lamp, and at the second a street is lit. The light of the grid does not tell the two apart, as both have the same sky. */
const DARK_STREET=2,UNLIT=-7,LAMPLIT=-4.7
/** A lamp in the picture keeps it from that, however dark the rest is: how bright a place under a lamp is at least, and in what share of the places. */
const LIT_PLACE=[.02,.07] as const,LIT_SHARE=[.05,.18] as const
/** How far that eye opens below a bridge, before WIDER. The street outside stays in the picture, and a camera exposes for some of it. Fully
 * open, the sunlit road there was white and the underside of the deck pale grey. */
const BELOW=.68
/** Until how dark a day it goes by the whole picture, and what a place in the sky counts beside one in the street. */
const BY_DAY=.5,SKY_COUNTS=.35
/** The heights of the sun, as a sine, between which a street in the shade begins to be one of a low sun, those at which it no longer is, and those between which the camera of a noon takes over.
 * It is no such street when more than so many of its places lie in the sun. */
const RISEN=[-.03,.03] as const,LOW=[.25,.5] as const,NOON=[.215,.485] as const,IN_SUN=[.15,.45] as const
const luminance=(c:V3)=>dot(c,vec3(.2126,.7152,.0722))
/** What the eye finds in a place that is `drawn` so bright. The city is drawn in full sun, and only the light pass knows how much of it a cloud has
 * `hidden`. That pass leaves nothing before its first picture. */
export const measured=(drawn:F,lit:F,hidden:F)=>select(lit.greaterThan(0).and(lit.lessThan(drawn)),mix(drawn,lit,hidden),drawn)

/** What is left of the light in a place that gets the share `sunlit` of the sun when a cloud takes that. Most walls and paving face the sun by half. */
export const shadeOf=(sunlit:F,beam:F,sky:F)=>float(1).sub(sunlit.mul(beam.mul(.5).div(beam.mul(.5).add(sky).max(.001))))
/** What a pane sends back by day, as a share of the light of the sky: a little mirror and a dim room. */
const PANE=.12
/** Beyond so many metres lies the sky, or what no map of the sun knows. */
const FAR_AWAY=900

/** Fills the grids of `Surroundings`. Each point looks along some rays over the maps of `above.ts`, and gathers the sky, the
 * sun and the lamps on what they meet, and what that got from around it the turn before. Only a share of the points has its
 * turn in each picture. New points at the edge of a grid, where they do not count yet, are filled at once. */
export function createBounce(display:Display,sky:Sky,city:CasterCity|undefined,casters:Casters,maps:{sun:TextureNode;distantSun:TextureNode;distant:T.Matrix4;picture:TextureNode;lit:TextureNode;range:TextureNode;
  /** Where in the world the point of the last picture lies that is `z` metres away. */
  seat(at:V2,z:F):V3}){
  const {surroundings,lamps}=display
  if(!surroundings||!city)return
  const {grid,corners}=surroundings,above=createAbove(display,city,casters,city.palette)
  const {groundAt,deckAt,colourAt,decks,middle}=above
  const reversed=!!display.reversedDepthBuffer,{snow,night,rain}=sky.u
  const turn=matrix(),beam=colour(),towards=triple(),skyFill=colour(),day=number(),sunClip=matrix(),distantClip=matrix()
  /** Does the light of the sky come from its picture? */
  const painted=number()
  const far=number(),start=triple(),span=triple(),stride=number(1),memory=number(CALM),forget=number()
  /** Which of the settled blocks look around in this turn, or below zero for all. */
  const awake=number(-1)
  /** The light of each point in RGB. W counts its turns so far, and is 0 inside a wall. */
  const points=instancedArray(WIDE*WIDE*HIGH*12,'vec4')
  const inside=(q:V3)=>{const e=min(q,vec3(1).sub(q)).toVar();return min(e.x,min(e.y,e.z))}
  const wrap=(cell:V3)=>cell.sub(floor(cell.div(vec3(WIDE,HIGH,WIDE))).mul(vec3(WIDE,HIGH,WIDE)))
  const lit=(from:TextureNode,at:V3)=>{
    const size=vec2(from.size(int(0) as unknown as Node) as unknown as V2)
    const d=(from.load(ivec2(vec2(at.x,float(1).sub(at.y)).mul(size))) as unknown as V4).r
    return reversed?step(d,at.z):step(at.z,d)
  }
  const sunlit=(p:V3)=>{
    const share=float(1).toVar(),q=sunClip.mul(vec4(p,1)).xyz.toVar()
    If(inside(q).greaterThan(0),()=>{share.assign(lit(maps.sun,q))}).Else(()=>{
      const s=distantClip.mul(vec4(p,1)).xyz.toVar()
      If(inside(s).greaterThan(0),()=>{share.assign(lit(maps.distantSun,s))})
    })
    return share
  }
  const lamplit=(p:V3,n:V3)=>{
    const sum=vec3(0).toVar(),air=lamps?.air,share=air?.share(p).toVar()
    lamps?.around(p,(place,light,size)=>{
      const pane=light.w.greaterThan(WINDOW)
      // Trams and cars pass faster than the points can follow, and would leave a trail.
      If(select(pane,light.w.lessThan(WINDOW+MOVING),light.w.lessThanEqual(0)),()=>{
        const delta=place.xyz.sub(p).toVar(),d=dot(delta,delta).toVar(),reach=floor(place.w).div(16),left=max(0,float(1).sub(d.div(reach.mul(reach)))).toVar()
        const l=delta.mul(inverseSqrt(max(d,.0001))).toVar(),shape=smoothstep(-.2,.52,l.y).mul(.9).add(.1).toVar()
        const sent=left.mul(left).mul(shape).div(d.add(30)).mul(4.1).toVar()
        If(light.w.lessThan(0),()=>{sent.assign(lanternLight(l,d,left,light.w))})
        sent.mulAssign(max(0,dot(n,l)))
        // The paving before a shop throws its light back at the wall around the window.
        if(initialLevel.passes===3)If(pane,()=>{sent.assign(Lamplight.fromPane(place,light.w.sub(4+WINDOW),size(),p,n,share))})
        sum.addAssign(light.rgb.mul(sent))
      })
    })
    if(air&&share)If(share.greaterThan(0),()=>{sum.addAssign(air.at(p,n).mul(share))})
    // A spot right by a lamp must not outshine the whole street. On Ultra the lit foot of a wall lights the road before it, as it is all that a shadow there gets.
    return sum.div(max(sum.r,max(sum.g,sum.b)).mul(initialLevel.passes===3?.2:.5).add(1))
  }
  // By day `sky.fill` is as blue as the sky should be. At night the city keeps it dark blue, so that the lamps read as warm.
  const {sunDir,sunside,horizon,raking,sunlight}=sky.u,air=createAir(sky.u,sky.u.grains.value)
  const skyAt=(d:V3)=>{
    // Only the rays that reach the bright horizon carry its warmth back to a wall.
    const facing=max(0,dot(d.xz,sunDir.xz)).toVar()
    const rim=sunside.sub(horizon).max(0).mul(facing.mul(facing).mul(facing)).mul(night).mul(float(1).sub(d.y.mul(2)).clamp(0,1))
    const west=sunlight.mul(raking).mul(facing.pow(4)).mul(smoothstep(.03,.46,d.y).oneMinus()).mul(2.1)
    return west.add(skyFill.mul(mix(mix(1.3,.7,night),1,max(d.y,0))).mul(mix(vec3(1),vec3(1.6,1.45,1.4),night))).add(rim)
  }

  /** The sky as it is painted, without the sun itself: a clear one pale low down and deep blue overhead, where a street sees it, and a
   * closed one brightest there. Its light on a surface is pi times what the eye sees of it. */
  const domeAt=(d:V3)=>{
    const seen=skyAt(d).toVar()
    If(sky.u.lid.greaterThan(0),()=>{seen.assign(seen.mul(sky.u.lid.oneMinus()).add(vaultAt(sky.u,d).mul(Math.PI)))})
    if(initialLevel.passes===3)If(painted.greaterThan(0),()=>{
      seen.assign(mix(seen,air.gradient(d).add(air.glow(float(1).sub(dot(d,sunDir)).max(0))).mul(Math.PI),sky.u.daylit.mul(painted)))
    })
    return seen
  }
  /** Does a ray go through a house on its `far` metres? The front of a shop is a hole in the walls that rays know. The sky shone through it onto the
   * pavement, and so did a sunny wall in the yard behind. The first metres do not count and the ray starts a step in front of its wall, as the edge of
   * a house lies between two points of the heights from above. Whoever stands below a roof sees out from there. */
  const through=(p:V3,n:V3,d:V3,far:F)=>{
    const from=p.add(n).toVar(),met=bool(false).toVar(),t=float(3).toVar()
    If(groundAt(from.xz).lessThan(from.y.add(1.5)),()=>{
      Loop(9,()=>{
        If(t.greaterThan(far),()=>{Break()})
        const q=from.add(d.mul(t)).toVar()
        If(groundAt(q.xz).greaterThan(q.y.add(1.5)),()=>{met.assign(true);Break()})
        t.mulAssign(1.5)
      })
    })
    return met
  }
  /** What comes to a place `p` from the way `d`, found among the triangles of the city. */
  const arriving=(p:V3,d:V3,luck:F,rays:Rays,reach:number,indoors?:(q:V3,n:V3,light:V3)=>F,lost?:{inside:Node<'bool'>;light:V3},street?:{n:V3;beside:(q:V3,n:V3)=>V3})=>{
    // The grid knows only coarse walls and takes a little off their paint. Cells keep as much as the traced picture, for what is lost adds up from wall to wall.
    const keeps=street?.9:.8
    const {metres,found}=rays.strike(p,d,float(reach),luck),seen=domeAt(d).toVar(),holes=street?through(p,street.n,d,select(found.lessThan(0),1e4,metres.sub(3))):bool(false)
    If(holes,()=>{seen.assign(skyFill.mul(PANE))}).ElseIf(found.greaterThanEqual(0),()=>{
      const {normal:n,paint}=rays.shapeAt(found,d),q=p.add(d.mul(metres)).toVar(),albedo=paint.rgb.mul(keeps).toVar()
      If(paint.w.lessThan(LEAF+.5),()=>{albedo.assign(vec3(.055,.085,.03))}).ElseIf(paint.w.lessThan(0),()=>{albedo.assign(colourAt(q.xz,abs(n.y).lessThan(.5),q.y))})
      const dry=indoors?albedo.toVar():albedo
      albedo.mulAssign(float(1).sub(rain.mul(max(n.y,0)).mul(.45)))
      albedo.assign(mix(albedo,vec3(.78,.80,.84),snow.mul(max(n.y,0))))
      const off=q.add(n.mul(.12)).toVar(),light=beam.mul(max(0,dot(n,towards))).toVar()
      // A room has no sky, and no map of the street knows its walls. There `indoors` finds the light and says so.
      const housed=indoors?indoors(q,n,light):float(0)
      // Neither snow nor rain falls in there, and its paint is clean. What is lost from wall to wall adds up.
      if(indoors)albedo.assign(mix(albedo,select(paint.w.lessThan(LEAF+.5),dry,dry.mul(.9/keeps)),housed))
      If(housed.lessThan(.5),()=>{
      If(day.greaterThan(.01).and(dot(n,towards).greaterThan(0)),()=>{light.mulAssign(sunlit(off))})
      // Without the lamps on the wall across, the shadow of a tram was black.
      If(night.greaterThan(.01),()=>{light.addAssign(lamplit(off,n))})
      if(street)light.addAssign(street.beside(q,n))
      else{
        const around=surroundings.at(q.add(n.mul(.6)),n)
        light.addAssign(around.rgb.add(skyFill.mul(around.w.oneMinus().mul(.4))))
      }
      })
      seen.assign(light.mul(albedo))
    // No way out of a room leads to the roofs of the city. Its windows are among its lamps.
    }).ElseIf(lost?lost.inside:bool(false),()=>{if(lost)seen.assign(lost.light)}).ElseIf(d.y.lessThan(.35),()=>{
      // Beyond the triangles only the heights from above are known.
      const t=float(reach).toVar()
      Loop(10,()=>{
        const q=p.add(d.mul(t)).toVar()
        If(q.y.lessThan(groundAt(q.xz)),()=>{
          seen.assign(colourAt(q.xz,abs(d.y).lessThan(.35),q.y).mul(skyFill.mul(.55).add(beam.mul(.2))))
          Break()
        })
        t.mulAssign(1.17)
      })
    })
    return seen
  }

  /** The points of this order: a block of the grid, or every few layers of it. */
  const each=(work:(cell:V3,at:V3,id:V3)=>void)=>Fn(()=>{
    const id=vec3(globalId).toVar()
    If(id.x.lessThan(span.x).and(id.y.lessThan(span.y)).and(id.z.lessThan(span.z)),()=>{
      const cell=start.add(id.mul(vec3(1,1,stride))).toVar()
      work(cell,wrap(cell).toVar(),id)
    })
  })().computeKernel([GROUP,GROUP,GROUP])
  const first=(at:V3)=>int(at.x.add(at.y.add(far.mul(HIGH)).mul(WIDE).add(at.z).mul(WIDE))).mul(6)

  /** Whether a point leaves this turn out. A block that shares a group on the card rests together, or the card would wait for the one that looks. */
  const resting=(id:V3,turns:F)=>{
    const block=floor(id.div(GROUP)).toVar()
    return awake.greaterThanEqual(0).and(turns.greaterThanEqual(memory)).and(mod(block.x.add(block.y).add(block.z).add(awake),REST).greaterThan(.5))
  }

  const gather=each((cell,at,id)=>{
    const p=cell.add(.5).mul(select(far.greaterThan(.5),GAPS[1],GAPS[0])).toVar()
    const faces=Array.from({length:6},()=>vec4(0).toVar())
    const free=p.y.greaterThan(groundAt(p.xz).add(.15)).toVar()
    const sheltered=decks.greaterThan(.5).and(deckAt(p.xz).greaterThan(p.y)).toVar()
    const o=first(at).toVar(),turns=points.element(o).w.mul(forget.oneMinus()).toVar(),rests=free.and(resting(id,turns)).toVar()
    If(free.and(rests.not()),()=>{
      const own=fract(sin(dot(at,vec3(12.99,78.23,37.72))).mul(43758.5)).mul(6.2832).toVar()
      Loop(RAYS,({i}:{i:Node<'int'>})=>{
        const h=float(i).add(.5).div(RAYS).mul(2).sub(1).toVar(),a=float(i).mul(2.399963).add(own),w=sqrt(max(0,float(1).sub(h.mul(h))))
        const d=turn.mul(vec4(cos(a).mul(w),h,sin(a).mul(w),0)).xyz.toVar()
        const t=float(0).toVar(),before=float(0).toVar(),hit=float(0).toVar()
        Loop(STEPS,()=>{
          before.assign(t)
          t.addAssign(max(.9,t.mul(.19)))
          const q=p.add(d.mul(t)).toVar()
          If(decks.greaterThan(.5),()=>{
            const deck=deckAt(q.xz).toVar()
            If(q.y.sub(deck).mul(p.y.add(d.y.mul(before)).sub(deck)).lessThan(0),()=>{
              hit.assign(2)
              t.assign(clampTo(deck.sub(p.y).div(d.y),before,t))
              Break()
            })
          })
          If(q.y.lessThan(groundAt(q.xz)),()=>{hit.assign(1);Break()})
          If(q.y.greaterThan(middle.y),()=>{Break()})
        })
        const seen=domeAt(d).toVar()
        If(hit.greaterThan(.5),()=>{
          const n=vec3(0,1,0).toVar(),albedo=vec3(.3).toVar(),wall=float(0).toVar(),q=p.add(d.mul(t)).toVar()
          If(hit.greaterThan(1.5),()=>{
            // The top or the underside of a bridge.
            n.y.assign(select(d.y.greaterThan(0),-1,1))
          }).Else(()=>{
            for(let k=0;k<4;k++){
              const half=before.add(t).mul(.5).toVar(),m=p.add(d.mul(half)).toVar(),under=m.y.lessThan(groundAt(m.xz))
              t.assign(select(under,half,t))
              before.assign(select(under,before,half))
            }
            q.assign(p.add(d.mul(before)))
            const met=p.add(d.mul(t)).xz.toVar()
            wall.assign(step(.8,groundAt(met).sub(q.y)))
            If(wall.greaterThan(.5),()=>{
              const e=1.6,slope=vec2(groundAt(q.xz.sub(vec2(e,0))).sub(groundAt(q.xz.add(vec2(e,0)))),groundAt(q.xz.sub(vec2(0,e))).sub(groundAt(q.xz.add(vec2(0,e))))).clamp(-12,12).toVar()
              n.assign(select(length(slope).greaterThan(.5),vec3(slope.x,0,slope.y).div(max(length(slope),.01)),d.negate()))
              If(dot(n,d).greaterThan(0),()=>{n.assign(vec3(d.x,0,d.z).negate().div(max(length(d.xz),.01)))})
            })
            albedo.assign(colourAt(met,wall.greaterThan(.5),groundAt(met)))
          })
          // Wet stone swallows much of the light that it gives back when dry.
          albedo.mulAssign(float(1).sub(rain.mul(max(n.y,0)).mul(.45)))
          albedo.assign(mix(albedo,vec3(.78,.80,.84),snow.mul(max(n.y,0))))
          const off=q.add(n.mul(.6)).toVar(),light=beam.mul(max(0,dot(n,towards))).toVar()
          If(day.greaterThan(.01).and(dot(n,towards).greaterThan(0)),()=>{light.mulAssign(sunlit(off))})
          light.addAssign(lamplit(off,n))
          const around=surroundings.at(off,n)
          light.addAssign(around.rgb.add(skyFill.mul(around.w.oneMinus().mul(.4))))
          // The windows of homes shine by themselves, so a dark wall gives as much of it as a pale one, and less as people go to bed.
          seen.assign(light.mul(albedo).add(vec3(1,.68,.38).mul(night.mul(sky.u.shutter).mul(sky.u.awake.x.mul(HOMES).add(STAIRS)).mul(wall).mul(mainsAt(q.xz)))))
        })
        const parts=[d.x,d.x.negate(),d.y,d.y.negate(),d.z,d.z.negate()]
        parts.forEach((v,k)=>faces[k].addAssign(vec4(seen,1).mul(max(0,v))))
      })
    })
    const next=min(turns.add(1),memory).toVar()
    If(rests.not(),()=>{
      faces.forEach((sum,k)=>{
        const held=points.element(o.add(k)),now=sum.rgb.div(max(sum.w,.001)).toVar()
        // A long covered stretch has service lighting even where no ray reaches daylight.
        If(sheltered,()=>{now.assign(max(now,vec3(.30,.28,.245)))})
        held.assign(select(free,vec4(mix(held.rgb,now,next.reciprocal()),next),vec4(0)))
      })
    })
  })
  gather.setName('Surroundings')
  const keep=each((_,at,id)=>{
    const o=first(at).toVar()
    If(resting(id,points.element(o).w).not(),()=>{
      for(let k=0;k<6;k++){
        const held=points.element(o.add(k)),light=vec4(held.rgb,min(held.w,1)).toVar(),row=at.y.add(far.mul(6).add(k).mul(LAYER)).add(1).toVar()
        const put=(y:F)=>textureStore(grid,uvec3(vec3(at.x,y,at.z)),light).toStack()
        put(row)
        If(at.y.lessThan(.5),()=>{put(row.add(HIGH))}).ElseIf(at.y.greaterThan(HIGH-1.5),()=>{put(row.sub(HIGH))})
      }
    })
  })
  keep.setName('Surroundings, kept')
  // Each block uses one set of uniforms. Publish its light after gathering it,
  // before the next block changes the grid coordinates and ray directions.
  const gatherAndKeep=[gather,keep]

  // The eye opens up in a dark street and closes in an open square, slowly and only a little.
  // On a clear day it measures the last picture as a camera does. White stone in the sun gives far more light than the grid knows.
  /** How far it is open in X, and in YZW the powers of two of its white. Then all the light that comes in, on average, for the camera of a noon. */
  // What each place of the picture gives and whether it counts, as how dark it is depends on how far the eye opens for them all.
  const kept=initialLevel.passes===3?instancedArray(PLACES,'vec2'):undefined
  const eye=instancedArray(2,'vec4'),eyeAt=triple(),eyeWay=triple(),pace=number(1)
  const adapt=Fn(()=>{
    const ahead=eyeWay.mul(7).add(eyeAt).toVar(),seen=surroundings.at(ahead,vec3(0,1,0)).add(surroundings.at(ahead,normalize(eyeWay.negate()))).mul(.5).toVar()
    const level=max(luminance(seen.rgb.div(max(seen.w,.05))),.02)
    const wanted=mix(1,pow(mix(1.42,.40,night).div(level),.35).clamp(.78,mix(OPEN,BY_LAMPS,night)),smoothstep(.1,.6,seen.w)).mul(sky.u.traced.mul(sky.u.noon).mul(sky.u.lid.oneMinus()).mul(.55).add(1)).toVar(),white=vec3(0).toVar(),wider=float(WIDER).toVar(),all=vec3(0).toVar(),fourth=float(0).toVar()
    If(sky.u.daylit.greaterThan(0),()=>{
      // The stops of the city in x, the number of its places in y, and on Ultra in z and w how many the sun could reach and how many it does.
      const {clouds}=sky,hidden=clouds?clouds.through(eyeWay.mul(30).add(eyeAt).xz).oneMinus().mul(clouds.shading).toVar():float(0)
      const sum=vec4(0).toVar(),own=float(0).toVar(),size=vec2(maps.picture.size(int(0) as unknown as Node) as unknown as V2).toVar()
      Loop(PLACES,({i}:{i:Node<'int'>})=>{
        const at=vec2(mod(float(i),METER[0]),floor(float(i).div(METER[0]))).add(.5).div(vec2(...METER)).toVar()
        const seenHere=pick(maps.picture,at,size).rgb.toVar(),drawn=luminance(seenHere).toVar(),lit=drawn.toVar(),z=pick(maps.range,at,size).r.toVar(),reached=vec2(0).toVar()
        const inSun=()=>sunlit(maps.seat(at,z.sub(z.mul(.004).add(.3))))
        if(initialLevel.passes===3){
          lit.assign(luminance(pick(maps.lit,at,size).rgb))
          If(z.lessThan(FAR_AWAY),()=>{reached.assign(vec2(1,inSun()))})
        // On High the light and the film are one pass, so ask the maps of the sun what the cloud takes from here.
        }else If(hidden.greaterThan(0).and(z.lessThan(FAR_AWAY)),()=>{lit.mulAssign(shadeOf(inSun(),luminance(beam),luminance(skyFill)))})
        const stops=log2(measured(drawn,lit,hidden).clamp(.1,16)).toVar(),counts=step(ABOARD,z).toVar()
        sum.addAssign(vec4(stops,1,reached).mul(counts))
        if(kept){
          // The camera reads the finished light. `picture` lacks what the rays find in the shade, and an underside of 100 of 255 counted as dark.
          const done=pick(maps.lit,at,size).rgb.toVar(),whole=select(lit.greaterThan(0),done,seenHere).toVar(),light=luminance(whole).toVar()
          kept.element(i).assign(vec2(light,counts))
          fourth.addAssign(brightOf(light).mul(counts))
          own.addAssign(select(selfLit(pick(maps.picture,at,size).a),counts,0))
          all.addAssign(min(whole,8).div(PLACES))
        }
      })
      if(initialLevel.passes===3){
        // White is what looks white in the light that fills the view. Dusk keeps its blue, a low sun its gold and snow the colour of its shade.
        const lies=sum.w.div(max(sum.z,1)).mul(hidden.oneMinus()).toVar()
        white.assign(whiteIn(seen.rgb.div(max(seen.w,.05)),mix(...WHITE,lies).mul(sky.u.daylit).mul(sky.u.traced).mul(smoothstep(.16,.28,sunDir.y)).mul(snow.oneMinus()).mul(storm.grown.mul(storm.on).mul(STORMY).oneMinus())).mul(smoothstep(...OWN_WHITE,own.div(max(sum.y,1))).oneMinus()))
        wider.subAssign(lies.mul(GLARE))
      }
      const taken=pow(exp2(sum.x.div(max(sum.y,1))).div(.13),-.6).clamp(.26,mix(1.1,BELOW,sky.u.decked)).mul(mix(1,wider,sky.u.traced.mul(sky.u.noon))).toVar()
      if(kept){
        const dark=float(0).toVar(),shown=taken.mul(exposure).toVar()
        Loop(PLACES,({i}:{i:Node<'int'>})=>{dark.addAssign(darkOf(kept.element(i).x.mul(shown)).mul(kept.element(i).y))})
        taken.mulAssign(metered(fourth.div(max(sum.y,1)),dark.div(max(sum.y,1)),shown))
      }
      wanted.assign(mix(wanted,taken,sky.u.daylit.mul(step(1,sum.y))))
    })
    if(initialLevel.passes===3)If(night.greaterThan(0).and(sky.u.daylit.lessThanEqual(0)),()=>{
      const sum=vec3(0).toVar(),size=vec2(maps.picture.size(int(0) as unknown as Node) as unknown as V2).toVar()
      Loop(METER[0]*METER[1],({i}:{i:Node<'int'>})=>{
        const at=vec2(mod(float(i),METER[0]),floor(float(i).div(METER[0]))).add(.5).div(vec2(...METER)).toVar()
        const light=luminance(pick(maps.picture,at,size).rgb).toVar(),z=pick(maps.range,at,size).r.toVar()
        sum.addAssign(vec3(log2(light.clamp(.0005,1)),1,smoothstep(...LIT_PLACE,light).mul(step(z,FAR_AWAY))).mul(step(ABOARD,z)))
      })
      const seen=smoothstep(UNLIT,LAMPLIT,sum.x.div(max(sum.y,1))).oneMinus().mul(step(1,sum.y)).mul(smoothstep(...LIT_SHARE,sum.z.div(max(sum.y,1))).oneMinus())
      // Without current the plan of that night opens the eye, and both together made a blue dusk of it.
      wanted.mulAssign(mix(1,DARK_STREET,seen.mul(mains.gone.oneMinus()).mul(night).mul(smoothstep(.5,1,sky.u.shutter))))
    })
    // No street lies in the dark around somebody in a lit room, so by night the eye begins there as it does by day.
    if(initialLevel.passes===3)wanted.assign(mix(wanted,1,eyeInRoom.mul(night)))
    // A grey day has no light of its own to go by: a narrow street in the rain was black under a white sky. So whatever the weather, the eye of Ultra brings a
    // view that drowns or glares back into the range that a film can show. The sky counts for less than the street.
    if(initialLevel.passes===3)If(night.lessThan(BY_DAY).or(eyeInRoom.greaterThan(0)),()=>{
      const sum=vec2(0).toVar(),size=vec2(maps.lit.size(int(0) as unknown as Node) as unknown as V2).toVar(),shown=wanted.mul(exposure).toVar()
      // Below seven degrees there is no `daylit`, and that is where this counts most.
      const risen=smoothstep(...RISEN,sunDir.y).mul(sky.u.sunBright).mul(sky.u.outdoors).toVar(),low=risen.mul(smoothstep(...LOW,sunDir.y).oneMinus()).toVar(),reached=vec2(0).toVar(),burnt=float(0).toVar()
      Loop(PLACES,({i}:{i:Node<'int'>})=>{
        const at=vec2(mod(float(i),METER[0]),floor(float(i).div(METER[0]))).add(.5).div(vec2(...METER)).toVar()
        const light=luminance(pick(maps.lit,at,size).rgb).toVar(),z=pick(maps.range,at,size).r.toVar()
        const counts=step(ABOARD,z).mul(step(1e-5,light)).mul(mix(1,SKY_COUNTS,step(FAR_AWAY,z)))
        sum.addAssign(vec2(log2(light.mul(shown).clamp(.004,1.5)),1).mul(counts))
        burnt.addAssign(burntOf(light.mul(shown)).mul(step(ABOARD,z)))
        If(low.greaterThan(0).and(z.lessThan(FAR_AWAY)),()=>{reached.addAssign(vec2(1,sunlit(maps.seat(at,z.sub(z.mul(.004).add(.3))))).mul(step(ABOARD,z)))})
      })
      const mean=exp2(sum.x.div(max(sum.y,1))),lid=sky.u.lid
      low.mulAssign(smoothstep(...IN_SUN,reached.y.div(max(reached.x,1))).oneMinus().mul(lid.oneMinus()))
      wanted.mulAssign(mix(1,comfortable(mean,lid,max(snow,lid),eyeInRoom,low),max(smoothstep(0,BY_DAY,night).oneMinus(),eyeInRoom).mul(step(PLACES/6,sum.y))))
      wanted.mulAssign(mix(1,shielded(burnt.div(PLACES)),risen.mul(smoothstep(...NOON,sunDir.y).oneMinus())))
    })
    // In a room the eye gets used to the colour of its lamps as well, though not all the way: white plaster stays a little warm.
    if(initialLevel.passes===3)If(eyeInRoom.greaterThan(0),()=>{
      const rooms=roomLights(),room=rooms.of(eyeAt).toVar()
      If(room.greaterThanEqual(int(0)),()=>{white.assign(mix(white,whiteOf(rooms.mean(room,dome(vec3(0,1,0))),LAMPS),eyeInRoom))})
    })
    const held=eye.element(int(0))
    held.assign(mix(held,vec4(wanted,white),pace))
    if(initialLevel.passes===3){
      const stray=eye.element(int(1))
      stray.assign(mix(stray,vec4(all,0),pace))
    }
  })().compute(1)
  adapt.setName('Eye')
  /** How far the eye is open: 1 as a rule. */
  const opened=number(),open=mix(1,eye.element(int(0)).x,opened),white=exp2(eye.element(int(0)).yzw.mul(opened))

  let drawn=0,changed=-1,picture=0,hasty=0,filled=[false,false],then=0,since=0
  /** How often the light has changed, and how often by so much that somebody must have moved the clock. */
  const moved={times:0,jumps:0}
  /** Looks around that each grid still has to take after a jump, and how far its light is in the picture since. */
  const looks=[0,0]
  let placed=false,grown=0
  /** The city from above is still being drawn. */
  let waiting=false
  const spin=new T.Quaternion(),low=new T.Vector3(),old=new T.Vector3(),light=new T.Vector3(),was=new T.Vector3(),clock=new T.Vector3(),before=new T.Vector3()
  /** Look around from a block of points, given in points of the grid `k`. */
  function fill(k:number,from:T.Vector3,x:number,y:number,z:number,step:number,fresh:boolean){
    far.value=k
    start.value.copy(from)
    span.value.set(x,y,z)
    stride.value=step
    forget.value=fresh?1:0
    spin.random()
    turn.value.makeRotationFromQuaternion(spin)
    const size=[x,y,z].map(n=>Math.ceil(n/GROUP))
    display.compute(gatherAndKeep,size)
  }
  /** Bring a grid to the eye. */
  function follow(k:number,{x,y,z}:T.Vector3){
    const gap=GAPS[k],corner=corners[k].value,size=[WIDE,HIGH,WIDE]
    old.copy(corner)
    low.set(Math.round(x/gap)-WIDE/2,Math.round((y-(k?30:9))/gap),Math.round(z/gap)-WIDE/2)
    const moved=low.toArray().map((v,i)=>v-old.getComponent(i))
    corner.copy(low)
    if(!filled[k]||moved.some(v=>Math.abs(v)>3)){
      // Elsewhere: no ride moves this far in one picture. A few looks on everything, one in each picture, and some hasty turns to follow.
      filled[k]=true
      looks[k]=LOOKS
    }else moved.forEach((v,i)=>{
      if(!v)return
      const from=low.clone(),block=[...size]
      if(v>0)from.setComponent(i,low.getComponent(i)+size[i]-v)
      block[i]=Math.abs(v)
      fill(k,from,block[0],block[1],block[2],1,true)
    })
    if(looks[k]){
      fill(k,low,WIDE,HIGH,WIDE,1,looks[k]===LOOKS)
      looks[k]--
      hasty=TURNS[1]*8
      return
    }
    const turns=TURNS[k]
    awake.value=hasty>0?-1:Math.floor(picture/turns)%REST
    low.z+=T.MathUtils.euclideanModulo(picture-low.z,turns)
    fill(k,low,WIDE,HIGH,WIDE/turns,turns,false)
  }
  /** How wide the eye opens for what it sees. */
  function meter(camera:T.Camera,fine:boolean,steady:boolean,passed?:number){
    const now=performance.now()
    pace.value=since<40&&!steady?1:1-Math.exp(-Math.min(passed??now-then,250)/1000/ADAPT)
    then=now
    eyeAt.value.copy(camera.position)
    camera.getWorldDirection(eyeWay.value)
    if(fine)display.compute(adapt)
  }
  /** `share` is how far the eye is under the open sky, and `fine` asks for the near grid too. An eye that flies up or down is `lifted` so far, from 0 to 1.
   * It outruns the grid, which would come and go at once, and the whole picture would be a sixth darker from one moment to the next. `passed` are the milliseconds
   * of the game since the last picture, while it runs. A film draws slower than it plays, and by the clock on the wall its eye got used to the light seven times too fast. */
  function update(camera:T.Camera,share:number,fine:boolean,traced=false,lifted?:number,passed?:number){
    const goal=fine?share:share*.5,flies=lifted!==undefined
    if(flies)share*=1-lifted
    painted.value=traced?1:0
    // The plain curve of Balanced turns deep shade into navy, so it keeps half of the even light.
    const show=()=>{
      const near=surroundings!.share.value=(fine?share:share*.5)*grown
      opened.value=flies?opened.value+Math.max(-.025,Math.min(.025,goal-opened.value)):near
    }
    if(!fine)filled[0]=false
    if(!share){filled=[false,false];grown=0;waiting=false;show();if(flies)meter(camera,fine,true,passed);return}
    const {position}=camera,{unseen}=display,ahead=above.next()??middle.value,far=Math.hypot(position.x-ahead.x,position.z-ahead.z)
    const {sun,fill:even}=sky,built=city!.changed!==changed&&++drawn>30
    // The maps end 384 m away. Beyond half of that they are of no use at the new place.
    if(far>190)placed=false
    if(!above.next()&&(!placed||far>40||built||Math.abs(position.y+160-ahead.y)>25)||far>190){
      drawn=0
      changed=city!.changed??0
      above.start(position)
    }else if(above.step()){
      placed=true
      hasty=Math.max(hasty,TURNS[1]*4)
    }
    // After a jump the plain light from above stands in until there are maps and a first look.
    if(!placed){filled=[false,false];grown=0;waiting=true;show();if(flies)meter(camera,fine,true,passed);return}
    beam.value.copy(sun.color).multiplyScalar(sun.intensity)
    day.value=sun.intensity
    towards.value.copy(sun.position).sub(sun.target.position).normalize()
    whiteSky(even,sky.u,skyFill.value)
    handedOn(beam.value,skyFill.value,sunDir.value.y,sky.u.raking.value,sky.u.raking.value*(1-sky.u.clearDay.value))
    sunClip.value.copy(sun.shadow.matrix)
    distantClip.value.copy(maps.distant)
    // Another time of day or weather.
    light.set(sun.intensity,even.intensity,night.value*3+snow.value*3).addScaledVector(towards.value,2)
    if(light.distanceTo(was)>.25){
      was.copy(light)
      hasty=TURNS[1]*6
      moved.times++
    }
    // Day light must not linger after a jump into the night. The clock shows in what the sky gives by itself: a rocket, a strike and the moon take the place of
    // the sun from one picture to the next, and when that counted as a jump, all light went from the shade and the eye opened at once.
    clock.set(sky.own.sun,sky.own.fill,night.value*3+snow.value*3).addScaledVector(sunDir.value,2)
    if(clock.distanceTo(before)>1){
      filled=[false,false]
      moved.jumps++
    }
    before.copy(clock)
    memory.value=hasty>0?HASTY:CALM
    hasty--
    picture++
    const early=looks[1]>0||!filled[1]
    /** Behind the cover all looks fit into one picture. */
    const look=(k:number)=>{do follow(k,position);while(unseen&&looks[k])}
    look(1)
    // One grid at a time has all of its points look around.
    const settled=unseen||!early&&!looks[1]
    if(fine&&settled)look(0)
    surroundings!.fine.value=fine?1:0
    grown=!settled||fine&&looks[0]?0:unseen?1:Math.min(1,grown+1/GROW)
    show()
    // Right after a jump the light still settles, and the eye with it.
    since=grown<1?0:since+1
    waiting=since<SEEN
    meter(camera,fine,flies,passed)
  }
  /** Look at the city from above anew, as after a jump. */
  function again(){placed=false;above.stop()}
  /** The light that a window with this sky before it sends in from the way `d`. */
  const dome=(d:V3)=>domeAt(vec3(d.x,max(d.y,.02),d.z)).mul(mix(.35,1,smoothstep(-.12,.06,d.y)))
  return {update,again,dome,/** How much of the way to new light the eye went in the last picture. */pace:()=>pace.value,waiting:()=>waiting,ground:above.ground,arriving,open,white,all:eye.element(int(1)).xyz,moved,light:(p:V3,n:V3,even:V3)=>surroundings.light(p,n,even),share:surroundings.share,dispose(){
    above.dispose()
    for(const work of [gather,keep,adapt])work.dispose()
    for(const store of [points,eye,...kept?[kept]:[]])(store.value as unknown as {dispose?():void}).dispose?.()
  }}
}
export type Bounce=NonNullable<ReturnType<typeof createBounce>>
const clampTo=(v:F,low:F,high:F)=>min(max(v,low),high)
