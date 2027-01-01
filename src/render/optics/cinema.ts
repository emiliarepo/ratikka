import * as T from 'three'
import type {Texture} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,Loop,abs,acos,asin,atan,clamp,cos,dot,exp,float,floor,fract,length,max,min,mix,mod,pow,property,select,sign,sin,smoothstep,sqrt,step,texture,varying,vec2,vec3,vec4} from 'three/tsl'
import {Rounds} from '../../core/rounds.js'
import {blizzard} from '../blizzard.js'
import {frost} from '../frost.js'
import {four,matrix,number,pair,triple} from '../gpu/nodes.js'
import {look,pictureNode} from '../gpu/passes.js'
import {sunVeil} from './photographer.js'
import {initialLevel} from '../levels.js'
import {storm} from '../storm.js'
import type {Sky,SkyTime} from '../weather.js'
import {falling,rainfall} from '../wetness.js'
import type {Panes} from '../rain/panes.js'
import {carMotion,type MovingCar,type Passer,type RoadBody} from './velocity.js'
import {speckle,type Space} from './space.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>

// Where the glass of the player's vehicle is. The tangent and centre describe
// the car around the eye. A `wide` one is a train. Anything beside or ahead of that box is outside.
export interface Cabin {x:number;y:number;z:number;tx:number;tz:number;along:number;front:boolean;car:T.Object3D;wide?:boolean
  /** The camera hangs before the windscreen, with no glass around it. */
  outside?:boolean}
export interface CinemaFrame extends Pick<SkyTime,'weather'|'turning'> {time:number;night:number;cars?:readonly MovingCar[];tram?:MovingCar['train'];road?:readonly RoadBody[];people?:readonly Passer[];cabin?:Cabin|null;/** A car of the Metro that the eye sits in on Ultra. Its glass stays dry. */roofed?:number;/** The same, but 1 in the halls at the stairs of the Metro too. */sheltered?:number;/** How far the eye is inside the halls of a station, which work out their own daylight and lamps. */inHall?:number;below?:number;carriage?:Pick<Cabin,'x'|'y'|'z'|'tx'|'tz'|'along'>;tracking?:boolean;still?:boolean
  /** The hours pass by in this picture, far below the eye. */
  hours?:boolean
  /** Seconds that lie on each other in this picture, and since the one before. The camera has to stand still. */
  exposed?:{seconds:number;step:number}}

const SHUTTER=1/160
/** From a seat beside a window the eye is slower than a camera. What stands close by streaks as far as it moves in a sixtieth of a second, so the
 * bars of a railing become a veil. Drawn sharp in every picture they would flash. */
const GLANCE=1/60
export const TRAM_SIDE=1.33
/** Metres from the middle of a windscreen to the hubs of its two wipers. Close enough, the rubber of their blades meets and leaves no strip between them. */
export const hubs=()=>initialLevel.compact?.547:.457
/** The pair of upright wipers of a low-floor tram: metres of an arm, the middle of its swing from upright and how far it turns to each side,
 * how far above its joint a blade begins, and its length. In photographs the arm holds the blade in its middle, so that it clears the glass
 * down to the foot. Phones and Balanced keep short arms with the blade above them. */
export const pairOfBlades=()=>initialLevel.passes>1?{arm:.75,middle:0,turn:.652,foot:-.55,long:1.045}:{arm:.483,middle:.0508,turn:1.275,foot:-.095,long:.846}
/** Metres above the floor at which its arms turn. */
export const HUB=1.32
/** What the camera and the glass around it tell the last pass. */
export const cinemaUniforms=()=>({
  motion:carMotion(),sunLens:four(),carSide:four(0,0,0,99),carAhead:four(),carUp:triple(),carLocal:matrix(),
  // Blade: seconds into its round, seconds from side to side and back, middle angle, kind. Pane: foot, slope, half width, eye height.
  blade:four(),pane:four(),/** How far the end of its arm has to go back to the last picture, the distance of the blade from the middle, and 1 over the height of the arm. For a blade that turns, only the angle. */went:four(),bladeArm:four(),lastClip:matrix(),smear:number(),beside:number(),/** 1 in a car that works out all of its own light. */housed:number(),/** How far a roof covers a stop of the Metro at the eye. Its lamps are in its paint. */roofed:number(),/** The same, but 1 in the halls at its stairs too, where the eye stays open for the street. */sheltered:number(),/** The same as `roofed`, but nothing deep down, where the eye is used to lamps. */shallow:number(),wetGlass:number(),seconds:number(),aspect:number(1),
  // Seconds from one round of the blade to the next, and how many there have been.
  rounds:pair(1),
  // How far water has run down the windscreen and the windows, in steps of a runner, and how fast the car goes.
  run:pair(),pace:number(),
  // Where the pattern of this shower starts, so no two look alike, and how hard it snows.
  strewn:pair(),flaky:number()})
export type CinemaUniforms=ReturnType<typeof cinemaUniforms>&{/** The rivers on the windows of the saloon, where they are drawn. */rivers?:Panes}

const TURN=2*Math.PI,one=float(1)
/** Glass that no blade has crossed for this many seconds is as wet as it gets. */
const SOAKED=9
/** For the shader, seconds without a wiper end here. */
const LONG=99
/** Seconds of rain that fill the glass behind a blade. */
const FILL=2.9
/** Metres a second at which the air holds water still on a windscreen. Faster than that it creeps up. */
const stall=()=>initialLevel.compact?9.5:7
/** How much of a place on the glass is white with snow. Only computers on High have it. */
const flake=property('float','glassFlake'),ridge=property('float','glassRidge'),bow=property('float','glassBow')
/** How plainly a drop shows that is `size` from its middle to its rim, where `point` is a point of the picture. A whole street lies in it, so what one point
 * has of that is hardly another colour. To look at a single place of that street gave white and black specks all over the glass. */
export const plainly=(size:F,point:F)=>smoothstep(.4,1.5,size.div(max(point,1e-5)))
/** Water on the glass of the own car, and the wiper that clears it. Without the `small` drops for a phone, where they are finer than a pixel. */
export function dropNodes({blade,bladeArm,rounds,run,pace,seconds,wetGlass,strewn,flaky,rivers}:CinemaUniforms,grains:Texture,small=true){
  const plain=initialLevel.compact,rich=small&&!plain,fine=rich&&initialLevel.passes===3,STALL=stall(),flowing=rivers?.at(grains)
  const grain=(at:V2)=>texture(grains,at).level(float(0)) as unknown as Node<'vec4'>
  /** How much the air at speed stretches the drops. */
  const blown=property('float','glassBlown')
  const chance=(cell:V2)=>grain((rich?floor(cell).add(strewn):floor(cell)).add(.5).div(256))
  // Seconds since a blade last crossed this part of the windscreen, the number of that crossing, and the metres along the blade.
  const wiped=Fn(([p]:[V2])=>{
    const out=vec3(SOAKED,0,0).toVar(),turn=float(-1).toVar(),span=float(0).toVar()
    if(fine)bow.assign(9)
    // What a blade pushes along stays where it turns back.
    const heap=(beyond:F,long:number)=>{if(rich)ridge.assign(select(out.z.greaterThan(fine?-.12:0).and(out.z.lessThan(long)),beyond,9))}
    if(rich)ridge.assign(9)
    If(blade.w.lessThan(.5),()=>{}).ElseIf(blade.w.lessThan(1.5),()=>{
      // Two upright blades on parallel arms.
      const {arm,middle,turn:swing,foot,long}=pairOfBlades(),inner=Math.sin(middle-swing),outer=Math.sin(middle+swing)
      const from=abs(p.x).sub(hubs()).div(arm),c=(plain?from:max(from,inner)).toVar(),angle=asin(clamp(c,-1,1)).toVar()
      out.z.assign(p.y.sub(cos(angle).mul(arm).add(HUB+foot)))
      heap(c.sub(outer).mul(arm),long)
      If(c.greaterThanEqual(inner).and(c.lessThanEqual(outer)).and(out.z.greaterThanEqual(0)).and(out.z.lessThanEqual(long)),()=>{
        turn.assign(acos(clamp(angle.sub(middle).div(swing),-1,1)))
        span.assign((outer-inner)/2*arm)
      })
    }).ElseIf(blade.w.lessThan(2.5),()=>{
      // One upright blade on a parallel arm.
      const s=p.x.div(.96).toVar(),foot=sqrt(max(0,one.sub(s.mul(s)))).mul(.96).add(.755).toVar()
      out.z.assign(p.y.sub(foot))
      heap(abs(s).sub(.688).mul(.96),.91)
      If(abs(s).lessThanEqual(.688).and(out.z.greaterThanEqual(0)).and(out.z.lessThanEqual(.91)),()=>{
        turn.assign(acos(clamp(asin(clamp(s,-1,1)).div(.76),-1,1)))
        span.assign(.66)
      })
    }).ElseIf(blade.w.greaterThan(3.5),()=>{
      // One upright blade of 60 cm on a parallel arm, held at its middle. X and Y are the pivot, Z the turn and W the length of the arm.
      const s=p.x.sub(bladeArm.x).div(bladeArm.w).toVar(),c=asin(clamp(s,-1,1)).div(bladeArm.z).toVar()
      out.z.assign(p.y.sub(bladeArm.y).sub(sqrt(max(0,one.sub(s.mul(s)))).mul(bladeArm.w)).add(.3))
      heap(abs(c).sub(1).mul(bladeArm.z).mul(bladeArm.w),.6)
      If(abs(c).lessThanEqual(1).and(out.z.greaterThanEqual(0)).and(out.z.lessThanEqual(.6)),()=>{
        turn.assign(acos(c))
        span.assign(sin(bladeArm.z).mul(bladeArm.w))
      })
    }).Else(()=>{
      const d=p.sub(bladeArm.xy).toVar(),reach=length(d).toVar()
      const c=blade.z.sub(atan(d.x.negate(),d.y)).div(bladeArm.z).toVar()
      out.z.assign(reach.sub(bladeArm.w).add(.72))
      heap(abs(c).sub(1).mul(abs(bladeArm.z)).mul(reach),.72)
      If(abs(c).lessThanEqual(1).and(out.z.greaterThanEqual(0)).and(reach.lessThanEqual(bladeArm.w)),()=>{
        turn.assign(acos(c))
        span.assign(abs(bladeArm.z).mul(reach))
      })
    })
    If(turn.greaterThanEqual(0),()=>{
      const there=turn.div(TURN).mul(blade.y).toVar(),back=blade.y.sub(there),now=blade.x
      out.x.assign(min(mod(now.sub(there),rounds.x),mod(now.sub(back),rounds.x)))
      out.y.assign(rounds.y.mul(2).add(step(there,now)).add(step(back,now)))
      // How many metres of glass lie between here and a blade on its way.
      if(fine)bow.assign(select(now.lessThan(back),select(now.lessThan(there),there,back).sub(now).mul(sin(turn)).mul(span).mul(TURN).div(blade.y),9))
    })
    return out
  })

  // Drops settle, swell and run into their neighbours. A sum over the cells around a place joins those that touch.
  // XY is the place inside the drop and Z its cover. `eaten` is where a runner has taken them along. A passenger may sit
  // 40 cm from the glass, so no drop on a side window is wider than 2 cm. A driver looks past those on the windscreen from afar.
  const beads=(p:V2,cells:number,share:number,wipe:V3,eaten:F,texel:F,side:F,joined=small,misted?:F)=>{
    const grid=p.mul(cells).toVar(),first=floor(joined?grid.sub(.5):grid).toVar(),sum=float(0).toVar(),lens=vec3(0).toVar(),wet=smoothstep(SOAKED-3,SOAKED-.5,wipe.x),near=abs(side)
    for(const [i,j] of joined?[[0,0],[1,0],[0,1],[1,1]]:[[0,0]]){
      const id=first.add(vec2(i,j)).toVar(),h=chance(id.add(cells*3).add(vec2(37,11).mul(wipe.y))).toVar()
      // On High a drop stays for some seconds. The next one lands elsewhere and is another size.
      const beat=seconds.mul(rich?h.z.mul(.13).add(.06):h.z.mul(.05).add(.025)).add(h.w),again=rich?floor(beat).mul(step(.5,wet)).toVar():undefined
      const own=fract(again?h.w.mul(9.7).add(h.x.mul(3.1)).add(again.mul(.732)):h.w.mul(9.7).add(h.x.mul(3.1))).toVar(),place=again?fract(h.xy.add(again.mul(vec2(.618,.414)))):h.xy
      // Behind a blade every drop has its own moment to land. It splashes wide and draws together.
      const since=wipe.x.sub(h.w.mul(FILL)),land=smoothstep(0,.05,since).mul(exp(since.max(0).mul(-15)).mul(.55).add(1)).toVar()
      const life=fract(beat).toVar(),grow=smoothstep(0,.6,life).mul(.75).add(.25).mul(one.sub(smoothstep(.96,1,life)))
      // Fine beads are all that the film leaves. A drop that has just landed is small, and grows until the blade is back.
      if(fine&&!misted)land.mulAssign(mix(smoothstep(0,FILL,since).mul(.65).add(.35),1,near))
      const film=misted?smoothstep(0,.12,wipe.x.sub(h.w.mul(.3).add(.12))).mul(smoothstep(.75,1.9,wipe.x.add(h.x.mul(.4))).oneMinus()).mul(.13):undefined
      const size=own.mul(own).mul(own).mul(mix(mix(.24,.5,wet),.25,near)).add(mix(mix(.13,.17,wet),.125,near)).mul(mix(land,grow,wet)).mul(step(h.z,wetGlass.mul(share))).mul(eaten).mul(joined?1:.8).toVar()
      if(film)size.assign(max(size,film.mul(own.mul(.6).add(.7)).mul(step(h.y,wetGlass.mul(.9))).mul(wet.oneMinus()).mul(eaten)))
      const d=grid.sub(id).sub(.5).sub(place.sub(.5).mul(joined?.7:.45)).toVar()
      // Gravity pulls a heavy drop out of the round.
      d.x.addAssign(d.y.mul(h.z.sub(.5)).mul(.7))
      d.y.mulAssign(rich?mix(1,.72,own).mul(blown.mul(near.oneMinus()).mul(-.4).add(1)):mix(1,.72,own))
      const q=d.div(max(size,.001)).toVar(),w=max(0,one.sub(dot(q,q))).toVar()
      sum.addAssign(rich?w.mul(plainly(size,texel.mul(cells))):w)
      lens.addAssign(vec3(q,1).mul(w.mul(w)))
    }
    return vec3(lens.xy.div(max(lens.z,.0001)),smoothstep(.02,texel.mul(cells*7).clamp(.12,.7).add(.02),sum)).toVar()
  }
  /** Flakes stick where they hit the glass, melt from their edge, and a wiper heaps them up where it turns back. */
  const flakes=(p:V2,wipe:V3,texel:F)=>{
    const wet=step(SOAKED-1,wipe.x),frayed=grain(p.mul(1.6)).x.sub(.5).toVar(),white=float(0).toVar()
    for(const [cells,shift] of [[23,7],[39,83]] as const){
      const grid=p.mul(cells).toVar(),h=chance(grid.add(shift).add(vec2(23,41).mul(wipe.y))).toVar(),beat=seconds.mul(h.z.mul(.1).add(.09)).add(h.w).toVar()
      const age=mix(wipe.x.sub(h.w.mul(FILL)).div(h.z.mul(5).add(2.5)),fract(beat),wet).toVar(),place=fract(h.xy.add(floor(beat).mul(wet).mul(vec2(.618,.414))))
      const d=length(fract(grid).sub(place.mul(.56).add(.22))).add(frayed.mul(.16)),size=one.sub(age).max(0).sqrt().mul(h.y.mul(.1).add(.1)).mul(blizzard.hard.mul(.45).add(1)).mul(step(0,age)).toVar()
      white.assign(max(white,smoothstep(size.add(texel.mul(cells)),size.mul(.45),d).mul(step(.001,size)).mul(step(h.x,flaky.mul(.7).mul(mix(1,mix(smoothstep(.2,2.2,wipe.x).mul(.42),1.3,wet),blizzard.on)))).mul(one.sub(age.mul(.55)))))
    }
    // The heap is a string of wet lumps with gaps between them.
    const lumps=grain(p.mul(.3)).y.toVar(),deep=grain(vec2(p.y.mul(.09),.61)).x.mul(.75).add(grain(vec2(p.y.mul(.31),.27)).x.mul(.55)).sub(.42).max(0).mul(.045).toVar()
    // A storm packs it up from the edge of the arc into every corner that no blade reaches.
    deep.addAssign(smoothstep(0,.12,blizzard.deep).mul(blizzard.on).mul(lumps.mul(.09).add(.03)))
    const heaped=smoothstep(-.004,.004,ridge.add(frayed.mul(.008))).mul(smoothstep(deep.add(.001),deep.mul(.4),ridge.add(lumps.sub(.5).mul(.02)).add(frayed.mul(.01))))
    // What melts goes flat and clear. The packed rim is thick and nearly closed.
    return max(white.mul(blizzard.on.mul(-.35).add(1)),heaped.mul(flaky).mul(mix(lumps.mul(.4).add(.55),lumps.mul(.12).add(.88),blizzard.on)))
  }
  /** Flakes on a window of the saloon, on Ultra. One hits the glass, sticks, draws together as it melts and hangs there as a drop, which slips down at last.
   * XY is the place inside that drop, Z its cover and W the white of the flake. */
  const thaws=(p:V2,texel:F)=>{
    const frayed=grain(p.mul(2.3)).x.sub(.5).add(grain(p.mul(7.1)).y.sub(.5).mul(.6)).toVar(),out=vec4(0).toVar()
    for(const [cells,shift] of [[19,7],[43,83]] as const){
      const grid=p.mul(cells).toVar(),h=chance(floor(grid).add(shift)).toVar(),beat=seconds.mul(h.z.mul(.06).add(.05)).add(h.w).toVar(),age=fract(beat).toVar()
      const lot=fract(h.x.add(floor(beat).mul(.618))).toVar(),place=fract(h.xy.add(floor(beat).mul(vec2(.37,.71)))).mul(.5).add(.25).toVar(),here=step(lot,flaky.mul(.42))
      const slip=smoothstep(.72,1,age).pow2().mul(.22),q=fract(grid).sub(place).add(vec2(0,slip)).toVar(),far=length(q).toVar()
      const wide=h.y.mul(.09).add(.07).toVar(),melt=smoothstep(.12,.55,age).toVar()
      const flake=smoothstep(0,.012,age).mul(melt.oneMinus()).mul(here).mul(smoothstep(wide.add(texel.mul(cells)),wide.mul(.5),far.add(frayed.mul(wide).mul(.9))))
      const ball=wide.mul(.52),lens=q.div(ball).toVar(),drop=smoothstep(1,.72,length(lens)).mul(smoothstep(.35,.6,age)).mul(smoothstep(.93,1,age).oneMinus()).mul(here)
      out.assign(vec4(select(drop.greaterThan(out.z),vec3(lens,drop),out.xyz),max(out.w,flake)))
    }
    return out
  }
  /** Z is the cover of the drop or of its trail, and W is where it has swept the others up. */
  const runner=(p:V2,side:F,wipe:V3)=>{
    // On a window the water leans back with the wind. The lean changes while the runners are gone for a moment.
    const lean=step(3.5,pace).mul(.7).add(step(8,pace).mul(.9)).mul(abs(side)),settled=mix(rich?smoothstep(0,.5,abs(pace.sub(STALL))):one,smoothstep(0,.6,abs(pace.sub(3.5))).mul(smoothstep(0,.8,abs(pace.sub(8)))),abs(side))
    // Over a windscreen it fans out from the middle.
    const from=rich?p.x.div(step(STALL,pace).mul(abs(side).oneMinus()).mul(.5).mul(p.y.sub(1.1)).add(1)):p.x
    const grid=vec2(from.sub(p.y.mul(lean).mul(side)),p.y).mul(vec2(17,3.1)).toVar(),column=floor(grid.x).toVar(),h=chance(vec2(column,17)).toVar()
    const gone=mix(run.x,run.y,abs(side)).mul(h.y.mul(.9).add(.55)).add(h.z.mul(9)).toVar()
    // Drops stick, then let go.
    gone.addAssign(sin(gone.mul(TURN)).mul(.13))
    grid.y.addAssign(gone)
    const k=chance(vec2(column,floor(grid.y)).add(61)).toVar(),at=fract(grid).sub(.5).toVar()
    at.x.subAssign(k.x.sub(.5).mul(.5).add(sin(grid.y.mul(5).add(k.y.mul(6))).mul(.05)).add(sin(grid.y.mul(14).add(k.x.mul(9))).mul(.018)))
    // Above the speed at which the wind wins, the head is on top and the trail below.
    const up=step(STALL,pace).mul(one.sub(abs(side))),y=at.y.mul(mix(1,-1,up)).toVar(),here=step(one.sub(wetGlass.mul(.55)),k.z).mul(smoothstep(SOAKED-3,SOAKED-.5,wipe.x)).mul(settled).toVar()
    const d=vec2(at.x,y.add(.32).mul(5.5)).toVar(),size=k.y.mul(.045).add(.075).mul(here).toVar()
    // The head hangs heavy in front and thins out behind.
    d.x.mulAssign(smoothstep(-.05,.3,d.y).mul(.7).add(1))
    const head=one.sub(smoothstep(.78,1,length(d.mul(vec2(1,.8))).div(max(size,.001)))).toVar()
    const path=smoothstep(-.32,-.27,y).mul(one.sub(smoothstep(.1,.5,y))).mul(here)
    // Small beads stay behind in the trail.
    const left=fract(grid.y.mul(9).add(k.z.mul(5))).sub(.5),pearl=length(vec2(at.x,left.mul(.62))).div(k.x.mul(.02).add(.018)).toVar()
    const trail=one.sub(smoothstep(0,.03,abs(at.x))).mul(path).mul(.32),bead=one.sub(smoothstep(.75,1,pearl)).mul(path).mul(step(.0,y))
    const lens=select(head.greaterThan(.02),vec3(d.div(max(size,.001)),head),select(bead.greaterThan(trail),vec3(at.x.mul(30),left.mul(20),bead),vec3(at.x.mul(12),0,trail)))
    return vec4(lens,max(head,one.sub(smoothstep(.07,.15,abs(at.x))).mul(path))).toVar()
  }
  /** `width` is what a pixel spans on the pane, and `side` is 0 on the windscreen, else 1 or -1. W is the film that the blade leaves. */
  const raindrops=Fn(([p,width,side]:[V2,V2,F])=>{
    const texel=max(width.x,width.y).toVar(),wipe=wiped(p).toVar()
    // Under a wall of water the glass is full again before the blade is back.
    if(rich)wipe.x.mulAssign(storm.pour.mul(4).add(1))
    if(rich)blown.assign(smoothstep(STALL,STALL*2,pace))
    const c=vec4(0).toVar(),eaten=one.sub(c.w)
    if(flowing&&rivers)If(rivers.live.mul(abs(side)).greaterThan(.5),()=>{
      c.assign(flowing(p,side))
      c.z.mulAssign(smoothstep(.0045,.009,texel).oneMinus())
    }).Else(()=>{c.assign(runner(p,side,wipe))})
    else c.assign(runner(p,side,wipe))
    // Drop out layers whose drops would be smaller than a pixel.
    const a=beads(p,36,.66,wipe,eaten.mul(one.sub(smoothstep(.003,.008,texel))),texel,side)
    const drop=select(c.z.greaterThan(a.z),c.xyz,a).toVar()
    if(small)If(drop.z.lessThan(.5).and(texel.lessThan(.0030)),()=>{
      // The finest are too small for anybody to see them join.
      const b=beads(p.add(.37),104,.62,wipe,eaten.mul(one.sub(smoothstep(.0012,.0030,texel))),texel,side,false,fine?wipe.x:undefined)
      drop.assign(select(b.z.greaterThan(drop.z),b,drop))
    })
    // A thin film in fine lines, gone within half a second. Where the rubber is worn a line of water stays longer.
    const film=float(0).toVar()
    If(wipe.x.lessThan(SOAKED-.5),()=>{
      const lines=grain(vec2(wipe.z.mul(.66),wipe.y.mul(.137).add(p.x.mul(.02)))).x.toVar(),worn=smoothstep(.86,1,grain(vec2(wipe.z.mul(.21),.37)).y)
      film.assign(exp(wipe.x.mul(fine?-4:-5)).mul(lines.mul(.75).add(.3)).add(exp(wipe.x.mul(-1.1)).mul(worn).mul(lines.mul(.5).add(.4))).mul(wetGlass))
    })
    if(fine){
      // A blade pushes a bow of water before it. What it carries stays in a line where it turns back, and runs down there in drops.
      const lumps=grain(vec2(wipe.z.mul(.23).add(seconds.mul(.011)),wipe.y.mul(.171))).y.toVar(),wide=lumps.mul(.022).add(.008).toVar()
      const pushed=bow.div(wide).toVar(),swell=smoothstep(0,.25,pushed).mul(smoothstep(.55,1,pushed).oneMinus()).mul(wetGlass).mul(.9)
      drop.assign(select(swell.greaterThan(drop.z),vec3(pushed.mul(2).sub(1).mul(sign(p.x)).mul(.55),lumps.sub(.5),swell),drop))
      const fall=grain(vec2(p.y.mul(.19).add(seconds.mul(.013)),.83)).x.toVar(),line=ridge.add(.003).div(fall.mul(.013).add(.0035)).toVar()
      const left=smoothstep(0,.3,line).mul(smoothstep(.6,1,line).oneMinus()).mul(wetGlass).mul(smoothstep(.22,.5,fall)).mul(flaky.oneMinus()).mul(abs(side).oneMinus()).mul(.85)
      drop.assign(select(left.greaterThan(drop.z),vec3(line.mul(2).sub(1).mul(sign(p.x)).mul(.7),fall.sub(.5),left),drop))
    }
    if(rich){
      // So much of it that it runs down the glass as one sheet, whose folds bend the street.
      If(storm.pour.greaterThan(0),()=>{
        const down=seconds.mul(.9),fold=(q:V2)=>grain(vec2(q.x.mul(.05),q.y.mul(.014).add(down.mul(.016)))).x.add(grain(vec2(q.x.mul(.13).add(.4),q.y.mul(.04).add(down.mul(.043)))).y.mul(.5)),here=fold(p).toVar()
        const bent=vec2(fold(p.add(vec2(.02,0))).sub(here),fold(p.add(vec2(0,.05))).sub(here)).mul(2.6).toVar(),sheet=storm.pour.mul(smoothstep(.3,3,wipe.x)).mul(smoothstep(.5,1.15,here)).mul(.4)
        drop.assign(select(drop.z.greaterThan(sheet),drop,vec3(clamp(bent,-1,1),sheet)))
      })
      flake.assign(0)
      If(flaky.greaterThan(0),()=>{
        if(fine)If(abs(side).greaterThan(.5),()=>{
          const own=thaws(p,texel).toVar(),clear=smoothstep(.003,.008,texel).oneMinus()
          flake.assign(own.w.mul(.9))
          drop.assign(select(own.z.mul(clear).greaterThan(drop.z),vec3(own.xy,own.z.mul(clear)),drop))
        }).Else(()=>{flake.assign(flakes(p,wipe,texel))})
        else flake.assign(flakes(p,wipe,texel))
        drop.z.mulAssign(flake.oneMinus().mul(blizzard.on.mul(-.94).add(1)))
      })
    }
    return vec4(drop,film)
  })
  return raindrops
}

/** The angle of the arms at so many seconds into a round, for a blade that stays upright. */
export const swing=(kind:number,now:number)=>{
  if(kind===2)return .76*Math.cos(Math.min(1,now/1.6)*TURN)
  const {middle,turn}=pairOfBlades()
  return middle+turn*Math.cos(Math.min(1,now/1.52)*TURN)
}
/** Where this place on a wiper was in the last picture, as seen from the eye now. The car stands still in this, and only the wiper has moved. */
export const wiperBefore=(p:V3,{blade,pane,bladeArm,went,carLocal}:CinemaUniforms)=>{
  const q=carLocal.mul(vec4(p,1)).xyz.toVar(),back=vec3(0).toVar()
  If(blade.w.greaterThan(2.5).and(blade.w.lessThan(3.5)),()=>{
    const d=q.xy.sub(bladeArm.xy).toVar(),c=cos(went.x),s=sin(went.x)
    back.assign(vec3(d.x.mul(c).sub(d.y.mul(s)).sub(d.x),d.x.mul(s).add(d.y.mul(c)).sub(d.y),0))
  }).Else(()=>{
    const pair=blade.w.lessThan(1.5),single=blade.w.lessThan(2.5),side=select(pair,sign(q.x),1).toVar(),bulge=select(pair,.196,select(single,.156,0))
    // The whole blade goes as far as the end of its arm, and the foot of the arm stays. In mid-swing the hub and the frame lie right under the blade, and
    // with its step they took a white spike from the street of the last picture.
    const up=q.y.sub(select(pair,HUB+.02,select(single,1.375,bladeArm.y))).toVar(),below=select(pair,-pairOfBlades().foot+.02,select(single,.62,.3))
    const share=select(abs(q.x.mul(side).sub(went.z)).lessThan(.02).and(up.greaterThan(went.w.reciprocal().sub(below))),1,clamp(up.mul(went.w),0,1)).toVar()
    const x=went.x.mul(side).mul(share).toVar(),y=went.y.mul(share).toVar()
    back.assign(vec3(x,y,pane.y.mul(y).add(bulge.mul(x).mul(q.x.mul(2).add(x)))))
  })
  // A row before the matrix turns it the other way round, from the car to the eye.
  return p.add((vec4(back,0).mul(carLocal) as unknown as Node<'vec4'>).xyz)
}
/** Is this the wiper before the driver? `p` is seen from the eye. It lies close before the glass, which bulges towards the street, and between the pillars. */
export const wiperAt=(p:V3,{blade,pane,carLocal}:CinemaUniforms)=>{
  const q=carLocal.mul(vec4(p,1)).xyz.toVar(),before=pane.x.add(pane.y.mul(q.y.sub(.97))).sub(q.z).toVar()
  return blade.w.greaterThan(.5).and(p.z.greaterThan(-3)).and(abs(q.x).lessThan(1)).and(before.lessThan(.09)).and(before.greaterThan(q.x.mul(q.x).mul(-.22).sub(.01)))
}

/** Is a place part of the tram that the eye rides in? `away` is how far it is. The driver only sees the cab. */
export const inOwnCar=(p:V3,away:F,{carSide,carUp,pane,blade}:CinemaUniforms)=>{
  const height=dot(p,carUp).add(pane.w)
  return carSide.w.lessThan(50).and(away.lessThan(2.4).or(blade.w.lessThan(.5).and(away.lessThan(16)).and(abs(dot(p,carSide.xyz).add(carSide.w)).lessThan(pane.z)).and(height.greaterThan(.25)).and(height.lessThan(3.9))))
}

export function sidePane(p:V3,{carSide,carAhead,carUp,pane}:CinemaUniforms){
  const across=dot(p,carSide.xyz).toVar(),away=abs(carSide.w).toVar(),out=away.greaterThan(pane.z).and(away.lessThan(50)).toVar()
  // An eye that flies beside the car looks in through the near pane. Only what lies deeper than the wall is behind glass.
  const near=sign(select(out,carSide.w,across)).toVar(),t=pane.z.mul(near).sub(carSide.w).div(across).toVar(),height=dot(p,carUp).add(pane.w)
  const within=abs(across.add(carSide.w)).lessThan(pane.z.sub(.2)).and(height.greaterThan(.25)).and(height.lessThan(3.9))
  return vec4(near.negate().mul(dot(p,carAhead.xyz).mul(t).add(carAhead.w)),dot(p,carUp).mul(t).add(pane.w),select(out,select(within,float(1),float(0)),step(t,.985)),near.negate())
}

/** So many places in the disc of the sun tell how much of it is seen. They are all for one point, so they cost next to nothing. */
const LOOKS=64
export function cinemaNodes(u:CinemaUniforms&{airTint:V3;sunlight:V3},grains:Texture,{image,rangeAt,eyeAt,pixel,beside:turned,outside}:Space,disc:Texture){
  const {blade,pane,carLocal,sunLens,aspect,smear}=u,raindrops=dropNodes(u,grains)
  const grain=(at:V2)=>texture(grains,at).level(float(0)) as unknown as Node<'vec4'>

  // Where a view ray meets the glass, in metres across and up the pane.
  // Z is 1 when the surface behind it lies outside the car, and W is 0 on the windscreen.
  const paneAt=Fn(([p]:[V3])=>{
    const out=sidePane(p,u).toVar()
    If(blade.w.greaterThan(.5),()=>{
      const eye=carLocal.mul(vec4(0,0,0,1)).xyz.toVar(),ray=carLocal.mul(vec4(p,1)).xyz.sub(eye).toVar()
      // The windscreen leans back from its foot.
      const s=pane.x.add(pane.y.mul(eye.y.sub(.97))).sub(eye.z).div(ray.z.sub(pane.y.mul(ray.y))).toVar()
      If(s.greaterThan(0).and(abs(eye.x.add(ray.x.mul(s))).lessThan(1.16)),()=>{out.assign(vec4(eye.add(ray.mul(s)).xy,step(s,.985),0))})
    })
    return out
  })
  // A drop is a tiny wide lens that turns the street over: bright sky in its foot, dark ground in its crown, and a dark rim.
  const beaded=(c:V3,drop:Node<'vec4'>,lamps:V3)=>{
    const r=min(1,length(drop.xy)),foot=smoothstep(.75,-.85,drop.y),rim=smoothstep(.5,1,r)
    const body=c.mul(mix(.62,1.2,foot)).add(u.airTint.mul(foot.mul(foot)).mul(.42)).mul(mix(1,.38,rim)).add(lamps.mul(one.sub(rim.mul(.6))))
    const wet=mix(c,body,drop.z)
    // Snow on the glass is lit from behind: the street shimmers through.
    if(initialLevel.compact)return wet
    const white=mix(vec3(dot(u.airTint,vec3(.21,.72,.07))),u.airTint,.35).mul(.8).add(c.mul(.24)).add(lamps.mul(.8)).toVar()
    // Before a bright street in the headlamps a flake is soft and pale, never a dark dot.
    white.assign(mix(white,max(white,c.mul(.86).add(u.airTint.mul(.08))),blizzard.on))
    return mix(wet,white,flake)
  }

  // Measure the visible share of the sun once, then blend it over the previous frame.
  const visibility=Fn(()=>{
    const seen=float(0).toVar()
    If(sunLens.z.greaterThan(0),()=>{
      // The turn of the lens comes back every third picture. Left in, a sun behind masts flickers with it.
      const middle=sunLens.xy.sub(turned).toVar()
      Loop(LOOKS,({i})=>{
        const a=float(i).mul(2.39996).toVar(),r=sqrt(float(i).add(.5).div(LOOKS)).mul(.011)
        const q=middle.add(vec2(cos(a).div(aspect),sin(a)).mul(r)).toVar(),edge=min(q,vec2(1).sub(q))
        // The sky leaves the depth buffer clear.
        If(min(edge.x,edge.y).greaterThanEqual(0).and(rangeAt(q).greaterThan(outside)),()=>{
          seen.addAssign(min(1,dot(look(image,q).rgb,vec3(.3,.6,.1)).mul(.42)))
        })
      })
      const edge=min(sunLens.xy,vec2(1).sub(sunLens.xy))
      seen.mulAssign(sunLens.z.div(LOOKS).mul(smoothstep(-.005,.05,min(edge.x,edge.y))))
    })
    return vec4(vec3(seen),sunLens.w)
  })()
  const sunSeen=varying(look(pictureNode(disc),vec2(.5)).r)
  // Scatter in the eye and the glass, a few coated-lens ghosts and a thin star.
  const glare=Fn(([uv,glass]:[V2,F])=>{
    const c=vec3(0).toVar()
    If(sunLens.z.greaterThan(0).and(sunSeen.greaterThanEqual(.004)),()=>{
      const d=uv.sub(sunLens.xy).mul(vec2(aspect,1)).toVar(),r=length(d).toVar(),angle=atan(d.y,d.x).toVar()
      // A few broad, faint rays that end at their own lengths. Many fine ones look ruled.
      const needles=grain(vec2(angle.mul(.043),.31)).x.mul(grain(vec2(angle.mul(.19),.73)).y).mul(exp(r.mul(grain(vec2(angle.mul(.071),.57)).x.mul(-13).sub(4))))
      const star=pow(abs(cos(angle.mul(3).add(.5))),90).mul(exp(r.mul(-9))).mul(.22)
      const veil=(initialLevel.passes===3?sunVeil(r):exp(r.mul(-2.6)).mul(.13).add(float(.009).div(r.mul(r).add(.012)))).add(needles.mul(.3)).add(star)
      c.assign(u.sunlight.mul(veil))
      c.addAssign(vec3(1,.72,.45).mul(.085).mul(exp(abs(d.y).mul(-150))).mul(exp(abs(d.x).mul(-2.4))))
      const axis=vec2(.5).sub(sunLens.xy).mul(vec2(aspect,1)).toVar()
      for(let i=0;i<5;i++){
        const at=length(d.sub(axis.mul(.55+i*.41))).div(.022+.030*((i*.618+.2)%1)).toVar()
        const disc=one.sub(smoothstep(.86,1,at)).mul(at.mul(at).mul(.65).add(.35))
        const [x,y,z]=[0,.33,.62].map(k=>.5+.5*Math.cos(TURN*(i*.23+k)))
        c.addAssign(vec3(x,y,z).mul(disc).mul(.030))
      }
      const ring=length(d).sub(.43).toVar()
      c.addAssign(cos(ring.mul(70).add(vec3(0,2.1,4.2))).mul(.5).add(.5).mul(exp(ring.mul(ring).mul(-900))).mul(.020))
      // Dust and smears on a windscreen light up around the sun.
      const dust=grain(uv.mul(vec2(aspect.mul(.013),.004))).z.mul(grain(uv.mul(vec2(.05,.019))).x)
      const specks=smoothstep(.93,1,grain(uv.mul(vec2(aspect,1)).mul(.9)).y)
      c.addAssign(glass.mul(u.sunlight).mul(dust.mul(.75).add(specks.mul(.22))).mul(exp(r.mul(-2.1))).mul(frost.mul(.7).oneMinus()))
      // The halo is far dimmer than the sun. Hardly any glare lies over it.
      c.mulAssign(sunSeen.mul(frost.mul(.55).oneMinus()))
    })
    return c
  })

  // Ultra also follows the movement of each passing car.
  /** `crisp` gives back the contrast between neighbours that a picture put together from several loses. */
  const exposed=(samples:number,moving:boolean,crisp=false)=>Fn(([at,uv,p,z,moves]:[V2,V2,V3,F,Node<'bool'>])=>{
    // Raw HDR and settled history both reserve alpha above one for
    // lettering. It stays sharp even beyond the dashboard depth cutoff.
    const centre=look(image,uv).toVar(),c=centre.rgb.toVar()
    if(crisp){
      const lo=c.toVar(),hi=c.toVar(),sum=vec3(0).toVar()
      for(const [x,y] of [[-1,0],[1,0],[0,-1],[0,1]]){
        const beside=look(image,uv.add(pixel.mul(vec2(x,y)))).rgb.toVar()
        sum.addAssign(beside)
        lo.assign(min(lo,beside))
        hi.assign(max(hi,beside))
      }
      // The edge of a bright rail or a wire has all its contrast, and would only get steps.
      const more=smoothstep(.6,1,hi.g.sub(lo.g).div(hi.g.add(.05))).oneMinus()
      c.assign(clamp(c.add(c.sub(sum.mul(.25)).mul(more).mul(.8)),lo,hi))
    }
    if(moving)If(u.beside.greaterThan(0).and(moves).and(centre.a.lessThanEqual(1.05)),()=>{
      /** How far a point has moved in the picture meanwhile, as long as the eye does not follow it. */
      const way=(q:V3)=>{
        const last=u.lastClip.mul(vec4(u.motion.before(q),1)).toVar()
        return at.sub(last.xy.div(last.w).mul(.5).add(.5)).mul(u.beside)
      }
      const beyond=(q:V3)=>step(pane.z.add(.06),abs(dot(q,u.carSide.xyz).add(u.carSide.w)))
      const noise=speckle().toVar(),near=z.toVar(),reach=way(p.mul(min(1,float(1.9).div(z)))).toVar()
      // Between two bars the sea lies far away, but the next bar will pass here.
      If(length(reach.mul(vec2(aspect,1))).greaterThan(pixel.y.mul(4)),()=>{
        reach.mulAssign(min(1,float(.16).div(length(reach.mul(vec2(aspect,1))))))
        Loop({start:0,end:8},({i})=>{
          const q=eyeAt(uv.add(reach.mul(float(i as unknown as Node<'int'>).add(noise).div(8).sub(.5)))).toVar()
          near.assign(min(near,mix(z,q.z.negate(),beyond(q))))
        })
        const path=way(p.mul(near.div(z))).mul(smoothstep(2.6,7,near).oneMinus()).toVar(),extent=length(path.mul(vec2(aspect,1))).toVar()
        If(extent.greaterThanEqual(pixel.y.mul(1.25)),()=>{
          path.mulAssign(min(1,float(.16).div(extent)))
          const far=near.mul(1.6).toVar(),n=float(1).toVar()
          Loop({start:0,end:samples},({i})=>{
            const s=uv.add(path.mul(float(i as unknown as Node<'int'>).add(noise).div(samples).sub(.5))).toVar(),q=eyeAt(s).toVar(),sample=look(image,s).toVar()
            const w=beyond(q).mul(step(sample.a,1.05)).mul(step(0,min(s.x,s.y))).mul(step(max(s.x,s.y),1)).toVar()
            // What lies behind stays where it is.
            c.addAssign(mix(sample.rgb,centre.rgb,step(far,q.z.negate()).mul(step(far,z))).mul(w))
            n.addAssign(w)
          })
          c.divAssign(n)
        })
      })
    })
    If(smear.greaterThan(0).and(z.greaterThanEqual(1.2)).and(z.lessThan(45)).and(moves).and(centre.a.lessThanEqual(1.05)),()=>{
      const q=u.lastClip.mul(vec4(moving?u.motion.before(p):p,1)).toVar()
      const path=at.sub(q.xy.div(q.w).mul(.5).add(.5)).mul(smear).mul(one.sub(smoothstep(12,45,z))).toVar(),extent=length(path.mul(vec2(aspect,1))).toVar()
      If(q.w.greaterThan(0).and(extent.greaterThanEqual(pixel.y.mul(1.25))),()=>{
        path.mulAssign(min(1,float(.009).div(extent)))
        const jitter=speckle().sub(.5).toVar(),n=float(1).toVar()
        Loop({start:1,end:samples,condition:'<='},({i})=>{
          const s=uv.add(path.mul(float(i as unknown as Node<'int'>).add(jitter).div(samples).sub(.58))).toVar()
          // Do not drag window frames and the dashboard into the street.
          const w=step(z.mul(.4),rangeAt(s)).mul(step(0,min(s.x,s.y))).mul(step(max(s.x,s.y),1)).toVar()
          const sample=look(image,s).toVar(),weight=w.mul(step(sample.a,1.05))
          c.addAssign(sample.rgb.mul(weight))
          n.addAssign(weight)
        })
        c.divAssign(n)
      })
    })
    return c
  })
  return {paneAt,raindrops,flake,beaded,glare,exposed,visibility}
}

export function createCinema(sky:Sky,u:CinemaUniforms){
  const [sunLens,carSide,carAhead,carUp,carLocal,blade,pane,bladeArm,lastClip,rounds,run]=
    [u.sunLens.value,u.carSide.value,u.carAhead.value,u.carUp.value,u.carLocal.value,u.blade.value,u.pane.value,u.bladeArm.value,u.lastClip.value,u.rounds.value,u.run.value]
  const eye=new T.Vector3(),before=new T.Vector3(),v=new T.Vector3(),clip=new T.Matrix4(),old=new T.Matrix4()
  const cameraWorld=new T.Matrix4(),previousView=new T.Quaternion(),projection=new T.Matrix4()
  const orientation=new T.Quaternion()
  let clock=NaN,car:T.Object3D|undefined,arm:T.Object3D|undefined
  const seat=new T.Vector2()

  /** Water runs down by its weight, and the air at speed holds it back, or drives it over the windscreen. */
  function flow(c:Pick<Cabin,'x'|'z'|'tx'|'tz'>,dt:number){
    const speed=Math.abs((c.x-seat.x)*c.tx+(c.z-seat.y)*c.tz)/dt
    seat.set(c.x,c.z)
    if(!(dt>0&&dt<.25&&speed<45)){u.pace.value=0;return}
    const pace=u.pace.value+=(speed-u.pace.value)*(1-Math.exp(-dt/.4))
    // Small numbers keep the runners smooth. They start over once in some ten minutes.
    const STALL=stall(),push=1-(pace/STALL)**2
    // Water never stands still for long: a gust or a jolt moves it.
    run.x=(run.x+dt*.34*(initialLevel.compact?Math.max(-1.8,push):Math.sign(push||1)*T.MathUtils.clamp(Math.abs(push),.3,2.4))+256)%256
    run.y=(run.y+dt*.34*(1+pace/STALL))%256
  }

  /** The blade before the driver is on its way over the glass. */
  let wipes=false
  /** Where its arm stood in the last picture. */
  let stood=0,whose:T.Object3D|undefined
  // Follow the wiper the vehicle already draws.
  function follow(c:Cabin){
    if(c.car!==car){
      car=c.car
      arm=['Wipers','Wiper','Valmet wiper arm','wiper'].map(name=>c.car.getObjectByName(name)).find(Boolean)
    }
    blade.w=0
    const turns:unknown=arm?.userData.rounds
    if(!arm?.parent||!(turns instanceof Rounds))return
    // The car may have moved since the last picture.
    arm.parent.updateWorldMatrix(true,false)
    carLocal.copy(arm.parent.matrixWorld).invert().multiply(cameraWorld)
    const {since,every,gap,count}=turns,blades=arm
    /** `sweep` is how many seconds of a round the blade moves. */
    const round=(sweep:number,middle:number,kind:number)=>{
      // A blade at rest crossed the glass in its last round, a moving one also in the round before.
      const now=Math.min(since,LONG)
      blade.set(now,sweep,middle,kind)
      const angle=kind===3?blades.rotation.z:swing(kind,now),old=whose===blades?stood:angle,long=kind===2?.96:pairOfBlades().arm
      stood=angle
      whose=blades
      const upright:unknown=blades.userData.upright
      if(typeof upright==='number')u.went.value.set(upright*(Math.sin(angle)-Math.sin(old)),upright*(Math.cos(old)-Math.cos(angle)),blades.position.x-upright*Math.sin(angle),1/(upright*Math.cos(angle)))
      else if(kind===3)u.went.value.set(old-angle,0,0,0)
      else u.went.value.set(long*(Math.sin(old)-Math.sin(angle)),long*(Math.cos(old)-Math.cos(angle)),(kind===2?0:hubs())+long*Math.sin(angle),1/(long*Math.cos(angle)))
      wipes=since<sweep
      rounds.set(since<sweep?Math.min(gap,LONG):now+1,count%128)
    }
    if(arm.name==='Wipers'){
      round(1.52,0,1)
      pane.set(arm.userData.tip,.345,0,0)
      return
    }
    if(arm.name==='Wiper'){
      round(1.6,0,2)
      pane.set(arm.userData.tip,.107,0,0)
      return
    }
    const valmet=arm.name==='Valmet wiper arm'
    // The Valmet's glass leans back like its arm, whose rubber runs 2.5 cm behind the foot of the arm.
    const lean=Math.tan(arm.rotation.x)
    if(valmet)pane.set(arm.position.z+.025+(.97-arm.position.y)*lean,lean,0,0)
    else pane.set(arm.position.z-.02,0,0,0)
    bladeArm.set(arm.position.x,arm.position.y,valmet?.77:-1.07,valmet?1.064:.94)
    round(every,valmet?-.1:0,3)
    const upright:unknown=arm.userData.upright
    if(typeof upright!=='number')return
    bladeArm.set(arm.position.x,arm.position.y,arm.userData.turn,upright)
    blade.w=4
  }
  function update(ctx:CinemaFrame,camera:T.PerspectiveCamera,on:boolean,blur:boolean){
    u.aspect.value=camera.aspect
    const dt=ctx.time-clock
    clock=ctx.time
    u.seconds.value=ctx.time%3600
    eye.setFromMatrixPosition(camera.matrixWorld)
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    // Hold the shutter open for a fixed time so 15 and 60 Hz streak alike.
    // A view change can pivot about the same eye or move the lens without
    // translating the camera. Never reproject the old view across a cut.
    orientation.setFromRotationMatrix(camera.matrixWorld)
    const travel=eye.distanceToSquared(before)
    // A slow zoom is no cut, such as the wider view of a cyclist who speeds up: the last picture is found through its own lens.
    const lens=camera.projectionMatrix.elements,last=projection.elements
    const cut=!(dt>0&&dt<.25)||travel>9||Math.abs(orientation.dot(previousView))<.9994||(initialLevel.compact?!projection.equals(camera.projectionMatrix):
      Math.abs(lens[5]/last[5]-1)>.03||Math.abs(lens[0]*last[5]/lens[5]/last[0]-1)>1e-4||Math.hypot(lens[8]-last[8],lens[9]-last[9])>.03)
    projection.copy(camera.projectionMatrix)
    previousView.copy(orientation)
    u.smear.value=on&&blur&&!cut&&!ctx.tracking&&travel>dt*dt?Math.min(1,SHUTTER/dt):0
    u.beside.value=u.smear.value&&initialLevel.passes===3&&ctx.cabin&&!ctx.cabin.front&&!ctx.cabin.outside?Math.min(1,GLANCE/dt):0
    if(u.beside.value)u.smear.value=0
    u.motion.update(camera,ctx.cars,cut?0:dt,ctx.road,ctx.tram,ctx.people)
    if(!cut)lastClip.multiplyMatrices(old,camera.matrixWorld)
    old.copy(clip)
    before.copy(eye)

    v.copy(sky.u.sunDir.value).transformDirection(camera.matrixWorldInverse)
    const facing=-v.z,p=camera.projectionMatrix.elements
    if(on&&facing>.1&&sky.u.sunBright.value>.02){
      const x=(p[0]*v.x/facing-p[8])*.5+.5,y=(p[5]*v.y/facing-p[9])*.5+.5
      const reset=cut||!sunLens.z||Math.hypot(x-sunLens.x,y-sunLens.y)>.08
      // A mast crosses the disc in a few frames. A cut or a quick turn must leave no ghost.
      sunLens.set(x,y,sky.u.sunBright.value*(1-sky.u.mist.value),reset?1:Math.min(.3,1-Math.exp(-dt/.055)))
    }else sunLens.set(0,0,0,1)

    const cab=ctx.cabin,c=cab??ctx.carriage
    const wet=on&&cab&&!cab.outside?rainfall(ctx)||(cab.front?.45:initialLevel.passes===3?.2:0)*falling(ctx):0
    const flaky=wet&&ctx.weather==='snow'?falling(ctx):0
    // Another shower, another ride: the drops lie elsewhere.
    if(wet&&(!u.wetGlass.value||!flaky!==!u.flaky.value||!(dt>=0&&dt<5))){
      const n=Math.floor(ctx.time)+(flaky?97:0)
      u.strewn.value.set(n*37%251,n*101%241)
    }
    u.wetGlass.value=wet
    u.flaky.value=flaky
    u.housed.value=Number(!cab&&!!c)
    // The few rays of the street find next to nothing between the walls of a hall, and left blotches on its plaster.
    u.roofed.value=Math.max(ctx.roofed??0,ctx.inHall??0)
    u.sheltered.value=Math.max(ctx.sheltered??0,u.roofed.value)
    u.shallow.value=(ctx.roofed??0)*(1-(ctx.below??0))
    carSide.set(0,0,0,99)
    blade.w=0
    if(c){
      v.set(-c.tz,0,c.tx).transformDirection(camera.matrixWorldInverse)
      carSide.set(v.x,v.y,v.z,(eye.x-c.x)*-c.tz+(eye.z-c.z)*c.tx)
      v.set(c.tx,0,c.tz).transformDirection(camera.matrixWorldInverse)
      carAhead.set(v.x,v.y,v.z,c.along)
      carUp.set(0,1,0).transformDirection(camera.matrixWorldInverse)
      cameraWorld.copy(camera.matrixWorld)
      flow(c,dt)
      if(cab?.front)follow(cab)
      pane.z=!cab||cab.wide?1.6:TRAM_SIDE
      pane.w=eye.y-c.y
    }
    return !cut
  }
  return {
    update,
    /** The blade before the driver, if it moves. */
    get wiper(){return blade.w&&wipes?{at:blade.x,sweep:blade.y}:undefined}
  }
}
