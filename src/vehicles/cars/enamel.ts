import * as T from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,abs,attribute,atan,cameraViewMatrix,faceDirection,float,floor,fract,instanceColor,length,luminance,max,min,mix,normalGeometry,normalViewGeometry,normalize,
  positionGeometry,positionLocal,property,select,sin,smoothstep,step,vec2,vec3,vec4,varyingProperty,fwidth} from 'three/tsl'
import {GlossMaterial,SheenMaterial} from '../../render/gpu/lit.js'
import {grain,grain3,speckAt} from '../../render/gpu/grain.js'
import {steady,within} from '../../render/gpu/nodes.js'
import {streetLight} from '../../render/lamplight.js'
import {bodyPaint,both,stainedGlass} from '../../render/rainlight/lacquer.js'
import {tones} from '../../render/rainlight/shaders.js'
import {beaded,onWall} from '../artic/weather.js'
import {carRain,falling,grime,roadFilm,roofSnow,wiperClock} from './paintwork.js'
import {plateInk,registered} from './plates.js'
import {KIND} from './sculpted.js'

type F=Node<'float'>
type V3=Node<'vec3'>

/** How the paint of a crowd is used: on the road with lamps of its own, at the kerb, or on a part such as a wheel. */
export type Use='driving'|'parked'|'part'

const fading=(from:number,to:number,pixel:F)=>smoothstep(from,to,pixel).oneMinus()
/** Many of these layers count nothing in dry weather or from a few metres away, and noise in space is dear. `make` is only worked out where `share` is above 0. */
function where(share:F,make:()=>V3){
  const out=vec3(0).toVar()
  If(share.greaterThan(0),()=>{out.assign(make())})
  return out
}

const chipped=(pixel:F)=>fading(.0008,.0028,pixel)
/** Stones of the road take small bites out of the nose and the edge of the bonnet, and behind the wheels. Grey primer shows in them. */
function chips(p:V3,front:F,pixel:F){
  const nose=smoothstep(.55,.1,p.z.sub(front.sub(.85))).mul(smoothstep(.3,.55,p.y))
  const cells=p.mul(62).toVar(),cell=floor(cells).toVar(),luck=speckAt(cell).toVar(),other=speckAt(cell.zxy.add(7)).toVar()
  const away=length(fract(cells).sub(vec3(fract(luck.mul(31)),fract(luck.mul(57)),other).mul(.5).add(.25)))
  return smoothstep(.06,.14,away.sub(fract(other.mul(19)).mul(.1))).oneMinus().mul(step(luck,nose.mul(.13))).mul(chipped(pixel))
}

/** White salt that dried as the spray ran down: over the sills as a crust, and up to half the door as a mist with clean streaks in it. */
function salt(p:V3,along:F,own:F,rear:F){
  const streak=grain(vec2(along.mul(23),p.y.mul(1.6))).mul(.6).add(grain(vec2(along.mul(61),p.y.mul(3.1))).mul(.4)).toVar()
  const edge=grain(vec2(along.mul(2.6),1.7)).mul(.22).add(own.mul(.3)).add(.5)
  const mist=smoothstep(edge.add(.26),edge.sub(.34),p.y).toVar()
  // The air behind a car draws the spray up its tail, so the back is the whitest.
  const tail=smoothstep(.45,.8,p.z.sub(rear)).mul(smoothstep(1.25,.6,p.y.sub(streak.mul(.2)))).mul(.62)
  const crust=smoothstep(.52,.22,p.y.add(streak.mul(.12)))
  return max(max(mist.mul(streak.mul(.75).add(.32)),tail),crust).mul(own.mul(.55).add(.4)).mul(roofSnow).clamp(0,.92)
}

/** Drops that gathered and ran, each in a path of its own. They stand still in the picture of a moment, as on a car in fine rain. */
function runs(p:V3,along:F,flat:F,pixel:F){
  const cell=along.div(.031).toVar(),id=vec3(floor(cell),3,11),luck=speckAt(id).toVar(),other=speckAt(id.zxy.add(5)).toVar()
  const bend=grain(vec2(luck.mul(90),p.y.mul(17))).sub(.5).mul(.5)
  const aside=abs(fract(cell).sub(.5).add(bend)),foot=other.mul(.6).add(.25)
  const long=smoothstep(foot,foot.add(.02),p.y).mul(smoothstep(foot.add(.3),foot.add(.12),p.y))
  return smoothstep(.13,.04,aside).mul(long).mul(step(luck,.22)).mul(flat).mul(carRain).mul(fading(.0012,.004,pixel))
}

/** Clear coat over flakes, with all that a road leaves on it. The points know their material, so that a car is one draw. */
function enamelled(use:Use){
  const coat=within('vec4','sculptCoat'),finish=within('vec4','sculptFinish'),kinds=within('vec4','sculptKind')
  const spot=varyingProperty('vec4','sculptSpot'),way=varyingProperty('vec3','sculptWay'),marks=varyingProperty('vec3','sculptMarks'),shine=within('vec3','sculptShine')
  const film=property('float','sculptFilm'),pixel=length(fwidth(spot.xyz)).toVar('sculptPixel')
  const enamel=kinds.x,bowl=kinds.y,cloth=kinds.z,plate=kinds.w,flake=max(coat.w,0),tyre=step(coat.w,-.5)
  const paint=new SheenMaterial(both(streetLight(),bodyPaint({pane:float(0),occupant:cloth,enamel,lamp:bowl,metal:step(.3,finish.y),flake,film,wet:carRain,open:finish.z})))
  // A thin sheet of the cabin shows both of its sides.
  paint.side=T.DoubleSide
  paint.positionNode=Fn(()=>{
    const ink=attribute<'vec4'>('ink','vec4'),made=attribute<'vec4'>('finish','vec4'),kind=floor(made.x.mul(255).add(.5)).toVar()
    const is=(...list:number[])=>list.map(k=>step(abs(kind.sub(k)),.5)).reduce((a,b)=>max(a,b))
    const code=floor(instanceColor.mul(.5)).toVar(),own=instanceColor.sub(code.mul(2)).toVar()
    // No white car in a street is as white as its chip, and no black one as black.
    const grey=luminance(own).toVar(),dye=max(mix(own,vec3(grey),.18).mul(grey.mul(-.3).add(1)),vec3(.026,.0265,.028)).toVar(),lacquer=is(KIND.enamel)
    const brightest=max(dye.r,max(dye.g,dye.b)),flakes=lacquer.mul(step(.012,brightest)).mul(step(brightest,.6))
    coat.assign(vec4(ink.rgb.mul(mix(vec3(1),dye,max(lacquer,is(KIND.shirt)))),flakes.sub(is(KIND.tyre))))
    finish.assign(vec4(made.y,made.z,ink.w,made.w))
    kinds.assign(vec4(lacquer,is(KIND.bowl,KIND.headlamp,KIND.daylight,KIND.tail,KIND.amber),is(KIND.cloth,KIND.shirt),is(KIND.plate)))
    spot.assign(vec4(positionGeometry,normalGeometry.y))
    way.assign(normalGeometry)
    marks.assign(code)
    if(use==='driving'){
      // Headlamps, tail lamps, brakes, and the side that signals: -1 is left, 1 is right, and between them its lamp glows or grows dark. From 2 on both flash.
      const lit=attribute<'vec4'>('lit','vec4'),side=select(lit.w.greaterThan(1.5),lit.w.sub(2),max(0,lit.w.mul(positionGeometry.x.sign())))
      shine.assign(vec3(1,.94,.82).mul(is(KIND.headlamp)).mul(lit.x.mul(14))
        .add(vec3(.86,.93,1).mul(is(KIND.daylight)).mul(lit.x.mul(7).add(1.5)))
        .add(vec3(1,.05,.025).mul(is(KIND.tail)).mul(lit.y.mul(2.6).add(lit.z.mul(6))))
        .add(vec3(1,.36,.02).mul(is(KIND.amber)).mul(side).mul(14)))
    }else shine.assign(vec3(0))
    instanceColor.assign(vec3(1))
    return positionLocal
  })()
  paint.colorNode=Fn(()=>{
    const p=spot.xyz.toVar(),{known,first,second,dirt,front,rear}=registered(marks),own=dirt.div(7).toVar(),bare=plate.oneMinus().toVar(),open=mix(finish.z,1,plate).toVar()
    const {flat,along}=onWall(way,p),c=coat.rgb.toVar(),outside=max(enamel,cloth.oneMinus().mul(bare)).mul(known).toVar()
    If(chipped(pixel).mul(enamel).mul(known).greaterThan(0),()=>{c.assign(mix(c,vec3(.21,.2,.19),chips(p,front,pixel).mul(enamel).mul(known)))})
    // Flakes glitter one by one from close by.
    c.mulAssign(speckAt(floor(p.mul(900))).sub(.5).mul(.55).mul(flake).mul(fading(.0005,.0022,pixel)).add(1))
    const cloud=grain3(p.mul(3.4)).toVar(),dust=grime(p,spot.w,marks).mul(cloud.mul(.7).add(.62)).toVar()
    // Wheels are as dull as the sills: they carry the dust of the road and of their own brakes.
    film.assign(mix(cloud.mul(.35).add(.38),dust,known).mul(mix(float(.7),1,enamel)).mul(cloth.oneMinus()))
    // Rain and the wind of driving keep the paint above the sills clean, or no black car would be black.
    film.mulAssign(mix(float(1),mix(1,.3,smoothstep(.3,.62,p.y)),enamel.mul(known)))
    // A thin even coat lies on all of it, most on what looks up.
    film.addAssign(cloud.mul(.6).add(.5).mul(own.mul(.09).add(smoothstep(.5,.95,spot.w).mul(.07)).add(.04)).mul(enamel).mul(known))
    // Dust settles where no wind reaches: in seams, round handles and under the edges of the glass.
    film.assign(max(film,open.oneMinus().mul(.4).mul(outside).mul(own.mul(.6).add(.4))))
    // Rain washes the panels, and what is left lies under the water.
    film.mulAssign(carRain.mul(enamel).mul(known).mul(-.65).add(1))
    c.assign(mix(c,roadFilm(),film.mul(.8)))
    If(roofSnow.greaterThan(0),()=>{
      const white=salt(p,along,own,rear).mul(outside).mul(flat.mul(.75).add(.25)).toVar()
      c.assign(mix(c,vec3(.43,.435,.44),white))
      film.assign(max(film,white))
    })
    // Water darkens dust and lies on the paint as drops.
    If(carRain.greaterThan(0),()=>{
      const run=runs(p,along,flat,pixel).mul(enamel).toVar()
      c.assign(mix(c,beaded(c,tones.horizon.mul(.5),p,along,max(flat,smoothstep(.5,.9,spot.w))),enamel.mul(known)))
      c.mulAssign(run.mul(-.3).add(1))
      film.mulAssign(run.oneMinus())
    })
    // The car itself keeps the sky from the road beside it, and what lies in a hollow sees little of anything.
    const low=smoothstep(.02,.5,p.y).mul(.26).add(smoothstep(.3,1.25,p.y).mul(.12)).add(.62)
    c.mulAssign(mix(float(1),mix(low,1,smoothstep(.45,.9,spot.w)),known).mul(mix(open.mul(open).mul(.8).add(.2),1,plate)))
    // Rubber is dark grey. The road has polished the blocks of the tread, dust stays on the wall near the rim. Red holds how far out a point lies.
    If(tyre.greaterThan(.5),()=>{
      const wall=smoothstep(.45,.8,abs(way.x)).toVar(),block=abs(fract(finish.w.mul(4)).sub(.5)).toVar(),near=fading(.002,.007,pixel)
      const cut=smoothstep(.36,.42,block).mul(wall.oneMinus()).mul(near),dusty=wall.mul(smoothstep(.75,.1,coat.r)).mul(cloud.mul(.6).add(.25)).add(.05).mul(own.mul(.3).add(.75)).clamp(0,.7).toVar()
      c.assign(mix(vec3(.04,.0405,.042),mix(roadFilm(),vec3(.11),.75),dusty).mul(cut.mul(-.6).add(1)).mul(open.mul(.6).add(.4)))
      film.assign(.7)
    })
    c.assign(mix(c,plateInk(vec2(finish.z,finish.w),first,second,true).mul(film.mul(-.3).add(1)),plate.mul(known)))
    return c
  })()
  paint.roughnessNode=mix(finish.x,.9,film.mul(.85))
  paint.metalnessNode=finish.y.mul(film.oneMinus())
  paint.emissiveNode=shine
  // Lacquer is never quite flat. Its mirror ripples like the skin of an orange, which only shows from beside the car.
  paint.normalNode=Fn(()=>{
    const p=spot.xyz,ripple=(s:number)=>vec3(grain3(p.mul(s)),grain3(p.mul(s).add(17.3)),grain3(p.mul(s).add(41.7))).sub(.5)
    const near=fading(.0008,.003,pixel).mul(enamel).toVar()
    const bend=where(near,()=>ripple(210).mul(.011).mul(near)).add(where(enamel,()=>ripple(9).mul(.0025).mul(enamel)))
    return normalize(normalViewGeometry.add(cameraViewMatrix.mul(vec4(bend,0)).xyz)).mul(faceDirection)
  })()
  return steady(paint,roofSnow,carRain)
}
const paints=new Map<Use,SheenMaterial>()
/** Each use has one lacquer for as long as the page lives. */
export function enamel(use:Use){
  let paint=paints.get(use)
  if(!paint)paints.set(use,paint=enamelled(use))
  return paint
}

/** How far the blades of a wiper turn, and which share of its time each of the two ways takes. */
const SWEEP=1.93,WAY=.27
/** The windscreen under its wipers. `x` runs to the right of the car and `up` along the glass, and `own` differs from car to car. Gives the share that they
 * keep clean, how far a point lies from a blade that moves, in metres, and which share of the time has passed since it was wiped. */
function wiped(x:F,up:F,own:F){
  const beat=fract(wiperClock.div(own.mul(.8).add(1.15)).add(own.mul(17))).toVar()
  const ease=(t:F)=>t.mul(t).mul(t.mul(-2).add(3)),at=ease(min(beat,beat.negate().add(2*WAY)).div(WAY).clamp(0,1)).mul(SWEEP).toVar()
  const sweep=(pivot:number)=>{
    const across=x.sub(pivot).toVar(),far=length(vec2(across,up.add(.03))).toVar(),turn=atan(up.add(.03),across).toVar()
    const share=turn.div(SWEEP).clamp(0,1).mul(WAY),out=share,back=share.negate().add(2*WAY)
    const since=select(beat.lessThan(out),beat.add(1).sub(back),select(beat.lessThan(back),beat.sub(out),beat.sub(back)))
    return {clean:smoothstep(.1,.13,far).mul(smoothstep(.62,.595,far)).mul(smoothstep(SWEEP+.05,SWEEP,turn)).toVar(),
      blade:select(far.greaterThan(.1).and(far.lessThan(.61)),abs(sin(turn.sub(at))).mul(far),1),since}
  }
  const right=sweep(-.02),left=sweep(-.6),near=right.clean.greaterThan(left.clean)
  return {clean:max(right.clean,left.clean).toVar(),since:select(near,right.since,left.since).toVar(),
    // At rest they lie in their tray, where the body has them.
    blade:select(beat.lessThan(2*WAY),min(right.blade,left.blade),1).toVar()}
}

/** The windows and the covers of the lamps. Nobody keeps the windows of a parked car clean, and in winter they are white with frost. */
function glazed(parked:boolean){
  const stain=within('vec4','paneStain'),spot=varyingProperty('vec4','paneSpot'),marks=varyingProperty('vec3','paneMarks'),kinds=within('vec4','paneKind')
  const film=property('float','paneFilm'),through=property('float','paneThrough'),sky=property('float','paneSky'),pixel=length(fwidth(spot.xyz)).toVar('panePixel')
  const glass=new GlossMaterial(both(streetLight(),stainedGlass({through,film,sky})))
  Object.assign(glass,{transparent:true,depthWrite:false,shininess:2600})
  glass.specular.setHex(0x263039)
  glass.positionNode=Fn(()=>{
    const made=attribute<'vec4'>('finish','vec4'),kind=floor(made.x.mul(255).add(.5)).toVar(),is=(k:number)=>step(abs(kind.sub(k)),.5)
    stain.assign(attribute<'vec4'>('ink','vec4'))
    spot.assign(vec4(positionGeometry,made.w.mul(1.2)))
    kinds.assign(vec4(is(KIND.windscreen),is(KIND.rear),is(KIND.cover),is(KIND.red)))
    marks.assign(floor(instanceColor.mul(.5)))
    instanceColor.assign(vec3(1))
    return positionLocal
  })()
  glass.colorNode=Fn(()=>{
    const p=spot.xyz.toVar(),{dirt}=registered(marks),own=dirt.div(7).toVar(),cover=kinds.z,red=kinds.w,screen=kinds.x
    // One sees the seats and what lies in the car. The front lets in more light than the back, whose panes are tinted.
    const front=smoothstep(.35,-.25,p.z)
    through.assign(mix(mix(mix(float(.4),.62,front),.8,screen),.93,cover).mul(mix(1,.8,red)))
    // The upper half of a windscreen shows the sky over the roofs, and below their line one sees the seats.
    const roofs=sin(p.x.mul(4.1).add(marks.x)).mul(.03).add(sin(p.x.mul(11.3).sub(marks.x)).mul(.014))
    sky.assign(smoothstep(.3,.4,spot.w.add(roofs)).mul(screen.add(kinds.y.mul(.6))))
    const cloud=grain3(p.mul(4.3)).mul(.6).add(grain3(p.mul(vec3(17,6,17))).mul(.4)).toVar()
    const luckOf=fract(sin(marks.x.mul(12.9).add(marks.y.mul(4.1))).mul(43.7)),wipers=wiped(p.x,spot.w,luckOf),clean=screen.mul(wipers.clean).toVar(),low=smoothstep(1.35,.75,p.y).toVar()
    const dust=cloud.mul(.2).add(low.mul(.16)).mul(own.mul(.7).add(.35)).mul(clean.mul(-.92).add(1)).toVar()
    // Salt and slush lie thicker, and rain washes most of it off.
    dust.mulAssign(roofSnow.mul(1.7).add(1))
    dust.mulAssign(carRain.mul(-.65).add(1))
    film.assign(dust.clamp(0,.8))
    const c=roadFilm().toVar()
    if(parked){
      If(roofSnow.greaterThan(0),()=>{
        // Frost grows in ferns from the edges in, and a few have scraped a hole to look through.
        const fern=grain(vec2(p.x.add(p.z).mul(38).add(p.y.mul(21)),p.y.mul(9))).mul(.5).add(grain3(p.mul(70)).mul(.5)).toVar()
        // Not every car stood out all night. The glass of the others is dark, with a breath of frost.
        const cold=smoothstep(.4,.6,fract(sin(marks.x.mul(12.9)).mul(43.7))).mul(.86).add(.14)
        const rime=smoothstep(.22,.7,fern.add(cloud.mul(.4))).mul(.5).add(.42).mul(cold).mul(cover.add(red).oneMinus()).mul(roofSnow).toVar()
        c.assign(mix(c,vec3(.55,.6,.65),rime))
        film.assign(max(film,rime))
      })
    }
    // Drops on the pane bend the street behind them, dark above and light below.
    const cells=vec2(p.x.add(p.z),p.y).mul(74).toVar(),cell=floor(cells).toVar(),luck=speckAt(vec3(cell,9)).toVar(),inside=smoothstep(.42,.24,length(fract(cells).sub(.5))).mul(step(luck,.3))
      .mul(carRain).mul(clean.mul(parked?-.75:mix(-.75,wipers.since.mul(.8).sub(.97),falling)).add(1)).mul(fading(.001,.004,pixel)).toVar()
    c.assign(mix(c,tones.horizon.mul(smoothstep(.75,.2,fract(cells.y)).mul(.5).add(.08)),inside))
    film.assign(max(film,inside.mul(.42)))
    c.assign(mix(c,stain.rgb,red))
    film.assign(max(film,red.mul(.5)))
    if(!parked){
      // Snow sticks where it falls until a blade takes it along.
      const flake=smoothstep(.5,.2,length(fract(cells.mul(.8)).sub(.5))).mul(step(speckAt(vec3(floor(cells.mul(.8)),4)),wipers.since.mul(.55))).mul(clean).mul(roofSnow).mul(falling).mul(fading(.001,.006,pixel)).toVar()
      c.assign(mix(c,vec3(.62,.66,.7),flake))
      film.assign(max(film,flake.mul(.6)))
      const blade=smoothstep(pixel.mul(.5).add(.011),max(float(.011).sub(pixel.mul(.5)),0),wipers.blade).mul(screen).mul(falling).toVar()
      c.assign(mix(c,vec3(.012),blade))
      film.assign(max(film,blade.mul(.96)))
    }
    return c
  })()
  return steady(glass,roofSnow,carRain,falling)
}
let moving:GlossMaterial|undefined,still:GlossMaterial|undefined
export const pane=(parked=false)=>parked?(still??=glazed(true)):(moving??=glazed(false))

let blanket:SheenMaterial|undefined
/** Snow that nobody has brushed off a car since it stopped. */
export function snowCap(){
  if(blanket)return blanket
  const snow=new SheenMaterial(streetLight()),spot=varyingProperty('vec4','capSpot'),pixel=length(fwidth(spot.xyz)).toVar('capPixel')
  snow.side=T.DoubleSide
  snow.positionNode=Fn(()=>{
    const p=positionGeometry,open=attribute<'vec4'>('ink','vec4').w
    // No two lie alike: the wind took more from some, and it settled in others.
    const code=floor(instanceColor.mul(.5)),less=fract(sin(code.x.mul(12.9)).mul(43.7)).mul(.022)
    spot.assign(vec4(p,open))
    instanceColor.assign(vec3(1))
    return positionLocal.sub(vec3(0,less,0))
  })()
  snow.colorNode=Fn(()=>{
    const p=spot.xyz,near=fading(.004,.02,pixel).toVar(),glint=step(.988,speckAt(floor(p.mul(420)))).mul(fading(.0008,.003,pixel))
    const crumbs=where(near,()=>vec3(grain3(p.mul(46)).mul(.6).add(grain3(p.mul(150)).mul(.4)).sub(.5).mul(.14).mul(near))).x
    return vec3(.79,.82,.86).mul(crumbs.add(1)).mul(spot.w.mul(.4).add(.6)).add(glint.mul(.12))
  })()
  snow.normalNode=Fn(()=>{
    const p=spot.xyz,bump=(s:number)=>vec3(grain3(p.mul(s)),grain3(p.mul(s).add(17.3)),grain3(p.mul(s).add(41.7))).sub(.5)
    const near=fading(.003,.014,pixel).toVar(),fine=where(near,()=>bump(58).mul(.4).mul(near))
    return normalize(normalViewGeometry.add(cameraViewMatrix.mul(vec4(bump(11).mul(.35).add(fine),0)).xyz)).mul(faceDirection)
  })()
  snow.roughness=.92
  return blanket=steady(snow)
}
