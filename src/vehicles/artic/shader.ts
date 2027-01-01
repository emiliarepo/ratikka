import {vehicleView} from '../../render/rainlight/fronts.js'
import {initialLevel} from '../../render/levels.js'
import {ceiling,heater,moulded,moulding,scratched,pile,pixel,scuffs,tread,tramRibs,brushing} from '../saloon/wear.js'
import {DoubleSide,Vector3,type Color,type MeshStandardMaterial,type Texture} from 'three'
import {Fn,If,abs,attribute,cameraWorldMatrix,clamp,cos,cross,dFdx,dFdy,diffuseColor,dot,exp,faceDirection,float,floor,fract,frontFacing,fwidth,length,max,min,mix,modelWorldMatrix,normalLocal,normalView,normalWorld,normalWorldGeometry,
  normalize,positionGeometry,positionView,positionViewDirection,positionWorld,pow,reflect,select,sign,sin,smoothstep,step,varying,vec2,vec3,vec4} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {surroundings,truly} from '../../render/rainlight/lacquer.js'
import {viewsShown} from '../../render/rainlight/around.js'
import {lacquerMirror} from '../../render/rainlight/trace.js'
import {SheenMaterial,mirroredSky,openSky,seen,shelter,tunnelled,type Light} from '../../render/gpu/lit.js'
import {streetSun,tones,windowSun,glazing,pane,skyAt} from '../../render/rainlight/shaders.js'
import {BLACK,METAL,PANE,WINDSCREEN,fromInside,lintel,mirror,place,backs,saloonBehind,saloonReflection,sight,sill,wall,type Room} from '../saloon/glass.js'
import {cabGlass,glazed} from '../saloon/cab-glass.js'
import {windowFrom} from '../saloon/window.js'
import {HIDE,TWILL,cover,leather,piping,routes,stitched} from '../saloon/fabric.js'
import {sidePane,through} from '../saloon/beams.js'
import {WARM,LIT,dim,indoors,lampsAlong,roofed,sunBeam,toSun,underLamps} from '../saloon/sunlight.js'
import {artic,ceilingAt,facing as normalFacing,followed,follows,glancing,gleaming,lampsByDay,mirrored,nestled,roomLight,ruling,sheet,streaking,toDoor,toEntry} from '../saloon/daylit.js'
import {carriedIn,fingered,grease,handled,satOn,trodden} from '../saloon/lived.js'
import {TAPER,headrest,places} from './seat.js'
import {beaded,carRain,crusted,hanging,onWall,roofSnow,streaked} from './weather.js'
import {PANEL,bentRay,deepened,dragged,glossy,heading,lines,sunIn,vivid,wetNight} from './polish.js'
import {modelled} from '../../render/models.js'
import {lying} from '../../render/materials.js'
import {flowing,rivulets} from '../../render/rain/walls.js'
import {grain} from '../../render/gpu/grain.js'
import {blankDrawing,ownNumber,ownTexture,ownTriple,steady} from '../../render/gpu/nodes.js'

/** What one vehicle has of its own. All vehicles share the shaders. */
interface Coat {daylight:{value:number};/** How far the wind of the ride drags the rain back, in metres for each metre that it falls. */drag:{value:number};/** 1 while the eye is outside the vehicle. */outdoors:{value:number};atlas:Texture;mark:Vector3;stable:boolean;room:Room}
type Sum=Parameters<Parameters<typeof seen>[0]>[0]
class TramMaterial extends SheenMaterial {
  constructor(readonly coat:Coat,shape:ConstructorParameters<typeof SheenMaterial>[0]){super(shape)}
  through=0
  get room(){return this.coat.room}
}
const atlas=ownTexture<TramMaterial>(blankDrawing(),m=>m.coat.atlas),mark=ownTriple<TramMaterial>(m=>m.coat.mark)
const windows=ownTriple<TramMaterial>(m=>m.room.heights),row=ownTriple<TramMaterial>(m=>m.room.row)
const daylight=ownNumber<TramMaterial>(m=>m.coat.daylight.value)
/** The gain of a lit saloon at night, seen from outside. Seats and walls keep their colours in it. */
const GLOW=3
/** How much brighter the lit saloon is to eyes that are used to the street at dusk. */
export const glowing=({daylight,outdoors}:Pick<Coat,'daylight'|'outdoors'>)=>1+GLOW*outdoors.value*(1-daylight.value)
export const aglow=ownNumber<{coat:Pick<Coat,'daylight'|'outdoors'>}>(({coat})=>glowing(coat))
const valmet=ownNumber<TramMaterial>(m=>Number(!!m.userData.valmet))
const viewInside=ownNumber<TramMaterial>(m=>m.through)
const outdoorsNow=ownNumber<TramMaterial>(m=>m.coat.outdoors.value)
const calm=ownNumber<TramMaterial>(m=>Number(m.coat.stable))
/** What the house fronts of a street give back of the light that falls on them. */
const one=float(1),coded=varying(attribute<'float'>('surfaceId','float'))
/** The number of a panel, which a model brings on top of the code of its surface. */
const numbered=floor(coded.add(.5).div(PANEL)),surface=modelled()?coded.sub(numbered.mul(PANEL)):coded
const drag=ownNumber<TramMaterial>(m=>m.coat.drag.value).mul(heading)

// A small fixed pitch error per pane, independent of the camera.
const paneRay=()=>{
  const ray=cameraWorldMatrix.mul(vec4(reflect(positionViewDirection.negate(),normalView),0)).xyz
  return normalize(ray.add(vec3(0,sin(floor(place.z.mul(.61)).mul(31.7)).mul(.008),0))).toVar()
}
const sideView=(ray:Node<'vec3'>)=>initialLevel.detail===2?glazing(ray,positionWorld):vehicleView(positionWorld,ray,skyAt(tones,ray),tones.sunDir)
/** What Ultra reads a second time. A phone has no use for it. */
const twice=(c:Node<'vec3'>)=>initialLevel.compact?c:c.toVar()
const outer=(sum:Sum,stable:boolean,ray=paneRay(),street=(ray:Node<'vec3'>)=>glazing(ray,positionWorld))=>{
  const facing=abs(dot(normalView,positionViewDirection)).toVar()
  const {a}=diffuseColor
  If(frontFacing.not(),()=>{
    fromInside(sum)
  }).Else(()=>{
    const rim=pow(one.sub(clamp(facing,0,1)),3).toVar()
    if(stable&&!modelled()){
      // The X34's long panes made a view-dependent Phong contribution
      // switch visibly on a small camera move. Keep the wash in reflection
      // space and leave transmission stable as the camera moves.
      const reflected=sideView(ray).mul(vec3(.78,.89,1))
      sum.assign(vec3(.009,.016,.024).add(reflected.mul(openSky).mul(rim.mul(.59).add(.35))))
      return
    }
    // The street beside the nearest vehicle, or the sky.
    const reflected=twice(mix(vec3(.058,.055,.048),street(ray),openSky).mul(vec3(.82,.92,1))),lit=twice(min(sum,vec3(1.1)))
    sum.assign(lit.mul(.16).add(reflected.mul(rim.mul(.38).add(.68))))
    a.assign(min(.89,rim.mul(.27).add(mix(.50,.70,pane.live))))
    if(!initialLevel.compact)If(viewsShown.greaterThan(0),()=>{
      // A true mirror needs the share that glass has: little of what falls straight on it, and most along the side.
      const share=pow(one.sub(facing.clamp(0,1)),5).mul(.8).add(mix(.12,.19,daylight)).toVar()
      // By day the street stands in far more light than the saloon, and a picture shows both alike.
      reflected.assign(mix(reflected.mul(daylight.mul(.5).add(1)),vivid(reflected,one),daylight.oneMinus().mul(.45)))
      a.assign(share.mul(.62).add(.38))
      sum.assign(lit.mul(.05).add(reflected.mul(share)).div(a))
      // Rain on the outside of the pane: round drops and rivers before the lit saloon.
      if(modelled())If(carRain.greaterThan(.02).and(length(positionView).lessThan(18)),()=>{
        const {flat,along,side}=onWall(normalLocal,place),at=dragged(along,place.y,side,drag).toVar(),sky=skyAt(tones,vec3(0,1,0)).mul(openSky).toVar(),bare=sum.toVar(),run=rivulets(at,place.y,pixel)
        If(length(positionView).lessThan(9),()=>{sum.assign(beaded(sum,sky,place,at,flat))})
        sum.assign(flowing(sum,sky,{...run,cover:run.cover.mul(flat)}))
        // Water holds back a little of what lies behind it.
        a.assign(max(a,smoothstep(.01,.12,length(sum.sub(bare))).mul(.62)))
      })
    })
  })
}
/** The light that falls on a pane, and the lamps of the saloon as eyes used to the dark see them from the street. */
const falling=({indirectDiffuse}:Light)=>indirectDiffuse.div(max(diffuseColor.rgb,vec3(.001)))
const lampsAt=()=>{
  const shining=vec3(.64,.60,.52).mul(one.sub(daylight)),far=smoothstep(6,14,length(positionView)).mul(1.9).add(1)
  return shining.mul(modelled()?select(aglow.greaterThan(1.001),1,far):far)
}
const glass=(stable:boolean)=>seen((sum,light)=>{
  const cab=()=>{
    // On Ultra the driver sits behind this pane for as long as the tram carries passengers.
    if(modelled()){outer(sum,stable);return}
    sum.assign(cabGlass(falling(light),lampsAt()))
    diffuseColor.a.assign(1)
  }
  const street=()=>{
    glazed(cab,()=>outer(sum,stable))
    If(frontFacing.not().and(abs(place.x).greaterThan(1)),()=>{
      const dark=one.sub(smoothstep(.04,.58,daylight))
      const film=windowFrom({...mirror,place,sight,sill,lintel,wall,dark,clear:vec4(sum.mul(diffuseColor.a),diffuseColor.a),seats:backs}).toVar()
      sum.assign(film.xyz)
      diffuseColor.a.assign(film.w)
    })
  }
  if(!modelled()||stable&&!follows())street()
  else If(max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)).lessThan(.001),()=>{
    const clear=vec4(vec3(.1,.115,.125).mul(daylight.mul(.8).add(.2)),.08)
    if(follows()){
      // From the saloon the wall of the cab is black glass, which mirrors the room and shows the driver as a dark shape. From the street it stays clear.
      const dark=one.sub(ruling(daylight)).toVar(),way=reflect(normalize(sight),normalFacing).toVar()
      // Straight on the ray runs the length of the car, where seats and people hide the corners. Sharp ones would draw a black triangle of floor.
      const room=backs(mirrored(mix(.004,.12,smoothstep(.86,.98,abs(way.z))),dark),place,way.add(1e-4),mix(vec3(.3,.29,.27),vec3(.34,.27,.19),dark)).toVar()
      // Its frame, the band above the door and the posts beside it are black right through.
      const aside=abs(place.x),post=smoothstep(.03,.034,abs(aside.sub(.41))).oneMinus(),flat=max(max(step(2.27,place.y),step(1.0,aside)),post),frame=stable?step(2.3,place.y):flat
      const share=glancing(.045,1).toVar(),hidden=mix(.5,.985,frame).toVar(),inside=vec4(room.mul(share).div(hidden),hidden)
      const own=mix(inside,clear,outdoorsNow).toVar()
      sum.assign(own.xyz)
      diffuseColor.a.assign(own.w)
    }else{
      sum.assign(clear.xyz)
      diffuseColor.a.assign(clear.w)
    }
  }).Else(street)
})
const liveGlass=tunnelled(glass(false)),stableGlass=tunnelled(glass(true))

// Apply the original at its native aspect ratio, before decals receive
// lighting and shadows. Both sides read left to right from outside.
const coat=Fn(()=>{
  const colour=attribute<'vec3'>('color','vec3').toVar()
  const graphic=vec2(float(.641).sub(place.z).mul(sign(place.x)),place.y.sub(.8305)).toVar()
  const at=graphic.mul(vec2(.5/.728,.375/.273)).add(vec2(712/1024,233/512)).toVar(),dx=vec2(0).toVar(),dy=vec2(0).toVar()
  // Three writes a variable that only `grad` reads inside the branch, unless it is assigned.
  dx.assign(dFdx(at))
  dy.assign(dFdy(at))
  If(surface.greaterThan(.5).and(surface.lessThan(1.5)).and(abs(graphic.x).lessThan(.364)).and(abs(graphic.y).lessThan(.1365)),()=>{
    colour.assign(mix(colour,mark,atlas.sample(at).grad(dx,dy).a))
  })
  return colour
})()

/** How far a point of a pad is from its round edge. */
const rim=(at:Node<'vec2'>,half:Node<'vec2'>,corner:number)=>{
  const out=abs(at).sub(half).add(corner)
  return float(corner).sub(length(max(out,0))).sub(min(max(out.x,out.y),0))
}
const SEAM=.03
/** What satin plastic and leather cloth mirror softly: the windows by day and the lamps along the ceiling. */
const gleam=Fn(()=>{
  const ray=reflect(normalize(sight),normalize(normalLocal).mul(faceDirection)).toVar(),aside=abs(ray.x)
  const window=smoothstep(.2,.85,aside).mul(smoothstep(-.35,.15,ray.y)).mul(one.sub(smoothstep(.45,.8,ray.y)))
  const lamp=smoothstep(.5,.95,ray.y).mul(smoothstep(.02,.3,aside).mul(.6).add(.4))
  return vec3(.66,.76,.88).mul(window).mul(daylight).add(vec3(1,.86,.66).mul(lamp).mul(.34))
})

const inside=step(1.5,surface).mul(step(surface,PANE-.5))
// A phone lets the sun in through an even row of windows, one after another along the car.
const evenSun=Fn(()=>{
  const side=abs(toSun.x).max(.06)
  const travel=float(1.13).sub(place.x.mul(sign(toSun.x))).div(side).toVar()
  const at=place.yz.add(toSun.yz.mul(travel))
  const reach=smoothstep(3,6,travel).oneMinus().mul(smoothstep(.06,.32,side))
  const facing=dot(normalWorldGeometry,tones.sunDir).clamp(0,1)
  return vec3(2.9,2.38,1.64).mul(sidePane(at,windows).mul(reach).mul(facing).mul(windowSun).mul(openSky))
})
// Two diffusers run parallel to the aisle. Integrate their spread across
// the seats and the arch of the ceiling in the car's own frame.
const coachLight=Fn(()=>{
  const p=place,n=vec4(normalWorldGeometry,0).mul(modelWorldMatrix).xyz.mul(faceDirection)
  const side=abs(p.x),height=windows.z.add(.28).sub(p.y)
  const direction=vec2(sign(p.x).mul(.565).sub(p.x),height)
  const direct=dot(n.xy,normalize(direction)).max(0)
  // Between two covers there is less of it.
  const tube=underLamps(direct,dot(direction,direction)).mul(cos(p.z.mul(6.2832).div(mirror.strip.z)).mul(.11).add(.94))
  const outside=smoothstep(windows.y.sub(.5),windows.y.add(.23),p.y)
    .mul(smoothstep(windows.z.sub(.13),windows.z.add(.28),p.y).oneMinus())
  const sky=abs(n.x).mul(.71).add(.22).mul(side.mul(.63).add(.34)).mul(daylight).mul(outside)
  // On Ultra the lamps shape the room at night: what looks up at them is bright, and what looks down or away lies in the shade.
  const night=modelled()?mix(1.09,LIT,daylight.oneMinus()).sub(daylight.mul(.87)):daylight.mul(-.87).add(1.09)
  return vec3(.6,.79,1).mul(sky).add(lampsAlong(WARM,p.z,mirror.strip.z).mul(tube).mul(night))
})
/** Where a point of a seat lies on its cover, in metres: across the seat and along the cloth. A face takes the cloth by the way it looks.
 * With one way for all, the grain of the others is drawn out into lines, as in wood. */
const laid=(near:Node<'float'>)=>{
  const {x,y,z}=place
  // A phone hands on no normal of the shape. It draws flat facets, so theirs will do.
  if(initialLevel.compact){
    const flat=cross(dFdx(place),dFdy(place)).toVar()
    return select(abs(flat.x).greaterThan(length(flat.yz)),vec2(z,y),vec2(near,y.add(z)))
  }
  // The cloth goes over the edges of a seat. Where height and depth cancel out, it takes their difference.
  return select(abs(normalLocal.x).greaterThan(.72),vec2(z,y),vec2(near,y.add(z.mul(select(normalLocal.y.mul(normalLocal.z).greaterThan(.3),-1,1)))))
}
/** The leather of the seats: its grain and creases, its seams, and the stitches beside them. */
const hide=Fn(()=>{
  const p=place,aside=abs(p.x).toVar(),inner=abs(aside.sub(row.x)).lessThan(abs(aside.sub(row.y))).toVar(),near=select(inner,aside.sub(row.x),aside.sub(row.y)).toVar()
  const sewn=laid(near).toVar(),half=select(inner,places[0][1],places[1][1])
  const back=near.div(one.sub(p.y.sub(TAPER.from).div(TAPER.to-TAPER.from).clamp(0,1).mul(TAPER.by)))
  // One more seam runs across the back below the shoulders.
  const edge=select(p.y.lessThan(.875),min(half.sub(abs(near)),abs(p.y.sub(.836)).add(SEAM)),select(p.y.greaterThan(1.42),
    rim(vec2(near,p.y.sub(headrest.y)),vec2(.15,headrest.along),headrest.corner),min(rim(vec2(back,p.y.sub(1.1025)),vec2(half,.3025),.07),abs(p.y.sub(1.285).add(near.mul(near).mul(.7))).add(SEAM))))
  // Whoever sits here draws folds across the leather, most where the cushion meets the back. The cover ends in a dark gap before the shell.
  const seat=p.y.lessThan(.875),fold=grain(vec2(near.mul(4.3).add(floor(p.z.mul(1.24)).mul(3.7)),sewn.y.mul(31).add(near.mul(near).mul(60)))).toVar()
  const where=select(seat,.8,smoothstep(1.2,.92,p.y)).mul(one.sub(smoothstep(half.mul(.45),half.mul(.95),abs(near)))).mul(one.sub(smoothstep(.002,.011,pixel)))
  const creases=smoothstep(.0,.075,abs(fold.sub(.5))).oneMinus().mul(-.2).add(smoothstep(.05,.16,abs(fold.sub(.42))).oneMinus().mul(.07)).mul(where)
  const gap=smoothstep(.0,.0075,edge).mul(.35).add(.65)
  return mix(1,leather(sewn,pixel,.05),.8).add(creases).mul(gap).mul(stitched(edge,abs(near).sub(abs(p.y.sub(select(p.y.greaterThan(1.42),headrest.y,1.1025)))).add(p.z),SEAM,pixel.mul(.55)))
    // From farther away the seam is still a soft line.
    .mul(smoothstep(.001,.007,abs(edge.sub(SEAM))).oneMinus().mul(smoothstep(.0015,.004,pixel)).mul(-.15).add(1))
})
/** The woven covers of the X34 and the Valmet: their shade, and their colour with the red lines on it. */
const woven=()=>{
  const {rgb}=diffuseColor,p=place,aside=abs(p.x).toVar(),near=select(abs(aside.sub(row.x)).lessThan(abs(aside.sub(row.y))),aside.sub(row.x),aside.sub(row.y)).toVar()
  const sewn=laid(near).toVar(),red=calm.mul(step(rgb.g.mul(3),rgb.r)).toVar()
  // The red is woven too, and turns dark where it is drawn round the edge of a pad.
  const edge=one.sub(smoothstep(.135,.182,abs(near)).mul(.42).mul(red))
  return {tone:cover(sewn,mix(row.z,TWILL,red),pixel).mul(edge),ink:mix(vec3(1),vec3(2.6,.34,.3),routes(sewn,pixel).mul(calm).mul(one.sub(red)))}
}
/** The displays, as smooth panels mirror them. */
const board=(u:Node<'float'>,v:Node<'float'>)=>(atlas.sample(vec2(u,v.mul(.25))) as unknown as {level(l:Node<'float'>):Node<'vec4'>}).level(float(2)).rgb.mul(1.6)
const WORN=vec3(.58,.71,1.5)
/** The same leather under the lamps, which are warmer and nearer than the windows. */
const EVENING_WORN=vec3(.46,.6,1.6)
/** The panels below the windows are a darker grey than those above. */
const shady=(floor:Node<'float'>)=>select(floor.greaterThan(.5),1,smoothstep(1.1,2,place.y).mul(.36).add(.64))
/** The sun on a worn grey floor lights the seats and panels above it from below. */
const floorLight=()=>vec3(1,.96,.9).mul(windowSun).mul(openSky).mul(exp(place.y.sub(.36).max(0).mul(-1.1))).mul(normalFacing.y.mul(-.5).add(.55)).mul(.34)
/** The saloon, by day and under its lamps: every face throws back the light that reaches it, and mirrors the room as smoothly as it is. */
const lived=(floor:Node<'float'>,brought:Node<'vec4'>,dark:Node<'float'>)=>Fn(()=>{
  const {rgb}=diffuseColor,p=place,close=nestled().toVar(),light=roomLight(dark).add(lampsByDay(dark)).add(floorLight()).mul(close).toVar(),tone=float(1).toVar(),shine=vec3(0).toVar(),worn=vec3(1).toVar(),matt=float(1).toVar()
  const foot=windows.y.sub(.81),dirt=vec4(0).toVar()
  If(surface.lessThan(2.5),()=>{
    const sat=satOn().toVar()
    If(row.z.lessThan(HIDE+.5),()=>{
      tone.assign(hide())
      worn.assign(mix(WORN,EVENING_WORN,dark))
    }).Else(()=>{
      const {tone:own,ink}=woven()
      tone.assign(own)
      worn.assign(ink)
    })
    tone.mulAssign(sat.x)
    worn.assign(mix(worn,vec3(dot(worn.mul(rgb),vec3(.2126,.7152,.0722)).mul(1.25)).div(max(rgb,vec3(.02))),sat.z))
    shine.assign(mirrored(.3,dark).mul(glancing(.045,.5)).mul(tone).mul(sat.y))
  }).ElseIf(surface.lessThan(3.5),()=>{
    tone.assign(moulding.sub(1).mul(.08).add(1).mul(fingered(rgb)))
    shine.assign(mirrored(.22,dark).mul(glancing(.04,.5)))
  }).ElseIf(surface.lessThan(4.5),()=>{
    // Brushed steel spreads what it mirrors, so its dark side is grey and not black.
    matt.assign(valmet.mul(.3).add(dark.mul(.12)).add(.24))
    // The sheets of the old tram are dull, and thirty years have scratched them.
    shine.assign(handled(mirrored(.27,dark).add(gleaming(dark)),foot,valmet.mul(.7).add(.3)).mul(rgb).mul(brushing.add(scratched.mul(valmet).mul(.7))).mul(vec3(1,.96,.9)))
  }).Else(()=>{
    const smooth=smoothstep(ceilingAt.sub(.29),ceilingAt.sub(.19),p.y).toVar(),side=float(1).toVar(),greasy=grease(toDoor(),foot).toVar()
    If(abs(p.x).greaterThan(1.05).and(abs(p.x).lessThan(1.08)).and(p.y.lessThan(windows.y.sub(.03))).and(abs(normalLocal.y).lessThan(.1)),()=>{
      side.assign(select(valmet.greaterThan(.5),heater(.91,.85,1.48),heater(.36,.77,1.53)))
    })
    // Between its lamps the ceiling is a light grey, so that their edges show.
    tone.assign(side.mul(mix(1,mix(artic.mul(-.35).add(.85),.6,dark),smooth)).mul(greasy.mul(-.24).add(1)).mul(ceiling(windows.z,1.5)).mul(scuffs(windows.y.sub(.81),.55)).mul(moulded(windows.y)).mul(mix(1,shady(floor),artic.mul(.6).add(.4))))
    // The ceiling is lacquered and the walls are satin. The rubber on the floor shines only against the light.
    const seen=mirrored(mix(.2,max(valmet.mul(.3).add(.012),dark.mul(calm).mul(.55)),smooth),dark,board).toVar()
    // The lacquer over the aisle also shows the seats below it.
    If(smooth.mul(artic).greaterThan(.5),()=>{seen.assign(backs(seen,p,normalize(reflect(normalize(sight),normalFacing)).add(1e-4),mix(vec3(.3,.29,.27),vec3(.42,.36,.27),dark)))})
    shine.assign(seen.mul(mix(glancing(.035,.45).mul(greasy.mul(2.2).add(1)),glancing(.3,.95).mul(valmet.mul(-.88).add(1)),smooth)))
    If(floor.greaterThan(.5),()=>{
      const rubber=select(rgb.r.greaterThan(.5),one,tread.mul(tramRibs.mul(.54).add(1))).toVar()
      // The rubber of the aisle has ribs along the car. The Valmet has them all over, but on its steps.
      const steps=smoothstep(.5,.52,p.y).mul(one.sub(smoothstep(.87,.89,p.y))),aisle=mix(one.sub(smoothstep(.279,.283,abs(p.x))),one.sub(steps),valmet),rib=smoothstep(.2,.8,abs(fract(p.x.div(.0145)).sub(.5)).mul(2)),near=one.sub(smoothstep(.0035,.0105,pixel))
      rubber.mulAssign(mix(1,mix(.72,rib.mul(.95).add(.24),near),aisle))
      tone.assign(rubber.mul(mix(1.4,1,dark)))
      const {x:water,y:salt,z:slush,w:sand}=brought,filmed=grain(p.xz.mul(vec2(11,19))).mul(.8).add(grain(p.xz.mul(67)).mul(.5)).add(.25)
      tone.mulAssign(water.mul(-.68).add(1))
      // Water fills the ribs. Its film is thin and uneven, so it shines and shows no picture of the windows.
      shine.assign(mirrored(mix(.16,.22,water),dark).mul(mix(1,filmed,water)).mul(mix(glancing(.03,.32),glancing(.07,.9),water)).mul(mix(rubber,1.35,water)))
      dirt.assign(vec4(mix(vec3(.21,.205,.19),vec3(.36,.27,.17),sand.div(max(sand.add(salt).add(slush),.001))),max(salt.mul(.42),max(slush.mul(.85),sand))))
      shine.mulAssign(dirt.w.mul(-.8).add(1))
    })
  })
  // The foot of a wall gets the least of the lamps.
  light.mulAssign(mix(mix(.58,1,smoothstep(.02,.75,p.y.sub(foot))),1,floor))
  const shown=mix(rgb.mul(tone).mul(worn),dirt.xyz,dirt.w).toVar(),beams=shown.mul(sunBeam).toVar()
  // Dust and grease gather where no cloth gets to.
  const grime=one.sub(close).mul(grain(vec2(p.x.add(p.z),p.y).mul(vec2(9,13))).mul(.75).add(.3)).mul(step(2.5,surface)).mul(.34)
  shown.mulAssign(mix(vec3(1),vec3(.62,.55,.44),grime))
  return shown.mul(light).mul(matt).add(shine.mul(close.mul(.7).add(.3))).add(beams.div(beams.mul(.3).add(1)))
})()
/** The share of even light that is left between the lamps at night. */
const EVEN=.38
const saloon=seen((sum,light)=>{
  const {rgb}=diffuseColor,p=place
  // Keep the furnished saloon readable after dusk without adding per-car lights.
  const cabin=one.sub(smoothstep(2.55,2.65,abs(p.z))).mul(one.sub(smoothstep(1.09,1.165,abs(p.x)))).mul(step(.351,p.y)).mul(one.sub(step(2.72,p.y)))
  const lamps=lampsAt().toVar()
  sum.addAssign(rgb.mul(lamps).mul(modelled()?cabin.mul(mix(EVEN,1,daylight)):cabin))
  // Interior surface codes travel in the same byte as the exterior print mask.
  // Anchor grain to the car and fade the weave before it aliases at distance.
  If(surface.greaterThan(PANE-.5),()=>glazed(()=>{sum.assign(cabGlass(falling(light),lamps))},()=>{
    // The low-detail panes share the shader of every cab surface.
    // Keep the live side reflection on the separate close-up glass.
    const ray=paneRay(),street=vec3(0).toVar(),still=calm.greaterThan(.5)
    If(frontFacing.or(still),()=>{street.assign(truly(ray,()=>vehicleView(positionWorld,ray,skyAt(tones,ray),tones.sunDir),one))})
    const outside=falling(light).toVar()
    const room=vec3(.014,.021,.027).toVar(),{a}=diffuseColor
    If(surface.lessThan(WINDSCREEN-.5),()=>{room.assign(saloonBehind(outside,modelled()?lamps.mul(aglow):lamps))}).Else(()=>{
      // Behind the windscreen, the top of the desk catches the light.
      const lit=one.sub(smoothstep(1.48,1.63,p.y)),desk=modelled()?lit.mul(step(surface,BLACK-.5)):lit
      room.addAssign(outside.mul(vec3(.084,.093,.092)).mul(desk))
    })
    a.assign(.7)
    If(still,()=>{
      // The X34 has a continuous, slightly tinted glass wall. Keep its
      // reflection independent of the specular lighting on its body.
      sum.assign(street.mul(vec3(.65,.77,.84)).mul(openSky))
    }).Else(()=>outer(sum,false,ray,()=>street))
    const rim=pow(one.sub(abs(dot(normalView,positionViewDirection)).clamp(0,1)),3)
    const reflection=select(surface.lessThan(WINDSCREEN-.5),saloonReflection(rim),a.mul(.78))
    // On the nearest light cars only the side panes have their own
    // transparent draw. Replace the painted room, keeping the reflection.
    if(initialLevel.deep){
      const cover=one.sub(viewInside.mul(one.sub(reflection))).toVar()
      sum.assign(mix(room,sum,reflection.div(cover)))
      a.assign(cover)
    }else{
      sum.assign(mix(room,sum,reflection))
      a.assign(1)
    }
    if(modelled())If(surface.greaterThan(BLACK-.5),()=>{
      // Nothing shows behind black glass, so it gives back only what glass does: little straight on, and most along the side.
      const away=one.sub(abs(dot(normalView,positionViewDirection)).clamp(0,1)).toVar(),black=pow(away,5).mul(.9).add(.05)
      const inked=vec3(.0055,.0065,.0085).add(outside.mul(rgb).mul(.35)).add(street.mul(black))
      const bare=street.mul(vec3(.6,.62,.64)).add(outside.mul(rgb).mul(.16))
      sum.assign(mix(inked,bare,step(METAL-.5,surface)).mul(openSky.mul(.5).add(.5)))
    })
  },modelled()?surface.lessThan(BLACK-.5):undefined)).ElseIf(surface.greaterThan(1.5),()=>{
    const floor=step(4.5,surface).mul(step(.8,normalWorld.y)).mul(step(p.y,windows.y.sub(.1).min(1.15))).toVar()
    const wash=cos(p.z.mul(4.1).add(p.x.mul(1.7))).mul(.5).add(.5)
    const fill=wash.mul(.12).add(smoothstep(.72,1.58,p.y).mul(.12)).add(.19)
    const grazing=one.sub(abs(dot(normalView,positionViewDirection))).toVar()
    sum.addAssign(rgb.mul(fill).mul(vec3(1,.96,.89)))
    // Its own map of shadows is too coarse for a window. The sun comes in below, through the panes.
    if(!initialLevel.compact)sum.subAssign(light.directDiffuse.add(light.directSpecular).add(light.indirectDiffuse.sub(indoors(light.indirectDiffuse))).mul(roofed))
    // The sun map covers 74 mm per texel, wider than a key. Model
    // diffuse cabin light on the desk and controls, retaining a soft direct accent.
    If(surface.greaterThan(2.5).and(surface.lessThan(3.5)),()=>{
      sum.subAssign(light.directDiffuse.add(light.directSpecular).mul(initialLevel.compact?.36:roofed.oneMinus().mul(.36)))
      sum.addAssign(rgb.mul(.088).mul(daylight))
    })
    // What a surface is made of also shows in the light that is added to it further down.
    const skin=float(1).toVar(),shown=initialLevel.compact?rgb:rgb.mul(skin)
    If(surface.lessThan(3.5),()=>{
      const clarity=resolved
      If(surface.lessThan(2.5),()=>{
        const aside=abs(p.x).toVar(),near=select(abs(aside.sub(row.x)).lessThan(abs(aside.sub(row.y))),aside.sub(row.x),aside.sub(row.y)).toVar()
        const compact=initialLevel.compact,hide=row.z.lessThan(HIDE+.5),sewn=laid(near).toVar()
        const covered=()=>{
          // The red parts of the X34 are smooth, and to a phone all leather cloth is.
          const red=calm.mul(step(rgb.g.mul(3),rgb.r)),smooth=(compact?max(red,float(hide)):red).toVar(),hem=calm.add(valmet).min(1)
          const seamed=mix(1,piping(float(.206).sub(abs(near)),sewn.y,pixel),hem)
          if(follows()){
            const {tone,ink}=woven()
            sum.mulAssign(ink.mul(tone).mul(seamed))
          }else sum.mulAssign(mix(cover(sewn,row.z,pixel),leather(sewn,pixel,compact?0:.03),smooth).mul(seamed))
          sum.addAssign(follows()?pile:pile.mul(one.sub(smooth)))
          // Double-stitched side panels, measured from the nearest seat centre.
          const old=valmet.greaterThan(.5)
          const u=min(abs(aside.sub(select(old,.427,places[0][0]))),abs(aside.sub(select(old,.857,places[1][0])))).toVar()
          const a=abs(u.sub(select(old,.17,.131))).toVar()
          const seam=one.sub(smoothstep(.001,.0035,a))
          const stitch=one.sub(smoothstep(.0006,.0017,abs(a.sub(.004)))).mul(smoothstep(-.4,.15,sin(sewn.y.mul(619))))
          const edge=smoothstep(.13,.144,u).mul(one.sub(valmet))
          sum.mulAssign(max(valmet,one.sub(smoothstep(1.39,1.43,p.y))).mul(edge.mul(-.13).add(clarity.mul(stitch.mul(.32).sub(seam.mul(.36))))).add(1))
        }
        if(compact)covered()
        else If(hide,()=>{
          const half=select(abs(aside.sub(row.x)).lessThan(abs(aside.sub(row.y))),places[0][1],places[1][1])
          const edge=select(p.y.lessThan(.875),min(half.sub(abs(near)),abs(p.y.sub(.836)).add(SEAM)),select(p.y.greaterThan(1.42),
            rim(vec2(near,p.y.sub(1.535)),vec2(.15,.1),.084),rim(vec2(near,p.y.sub(1.1025)),vec2(half,.3025),.07)))
          skin.assign(leather(sewn,pixel,.012).mul(stitched(edge,abs(near).sub(abs(p.y.sub(select(p.y.greaterThan(1.42),1.535,1.1025)))).add(p.z),SEAM,pixel)))
          sum.mulAssign(skin)
          sum.addAssign(gleam().mul(grazing.mul(grazing).mul(.2).add(.05)))
        }).Else(covered)
      }).Else(()=>{
        // A broad ceiling reflection follows the moulding around each bend.
        const highlight=smoothstep(.35,.91,reflect(positionViewDirection.negate(),normalView).y)
        sum.addAssign(vec3(.045,.054,.058).mul(highlight).mul(grazing.add(.32)))
      })
      sum.addAssign(rgb.mul(grazing.mul(grazing).mul(.25)))
    }).ElseIf(surface.lessThan(4.5),()=>{
      // A long reflection of the window and a narrower one of the ceiling strip in brushed steel.
      const ray=reflect(positionViewDirection.negate(),normalView)
      const band=abs(ray.x.add(ray.y.mul(.18))).toVar()
      const strip=one.sub(smoothstep(.035,.18,abs(band.sub(.42))))
      const window=smoothstep(.28,.92,band)
      // Compress the sun glint before adding the window and strip so their contours survive.
      const glint=sum.div(sum.add(.45)).mul(.21)
      const reflection=vec3(.055,.065,.078).add(vec3(.21,.24,.27).mul(window)).add(vec3(.32,.30,.25).mul(strip))
      // Many hands have polished the rail and the middle of the poles.
      const held=max(one.sub(smoothstep(.1,.42,abs(p.y.sub(windows.y.add(.16))))),one.sub(smoothstep(.02,.06,abs(p.y.sub(mirror.rail.y)))))
      sum.assign(glint.add(reflection.mul(mix(brushing.mul(.93),1,held)).mul(held.mul(strip.add(.35)).mul(.55).add(1))))
    }).Else(()=>{
      const up=normalWorld.y
      If(abs(p.x).greaterThan(1.05).and(abs(p.x).lessThan(1.08)).and(p.y.lessThan(1.76)).and(abs(up).lessThan(.1)),()=>{
        sum.mulAssign(select(valmet.greaterThan(.5),heater(.91,.85,1.48),heater(.36,.77,1.53)))
      })
      sum.mulAssign(ceiling(windows.z,1.5).mul(scuffs(windows.y.sub(.81),.55)))
      if(!initialLevel.compact)If(floor.lessThan(.5),()=>{
        skin.assign(moulded(windows.y))
        sum.mulAssign(skin)
        sum.addAssign(gleam().mul(skin.sub(1).mul(3).add(1)).mul(grazing.mul(.16).add(.03)))
      })
      // Matte flooring reflects a broad patch below each ceiling strip, never the outdoor panorama.
      const wash=one.sub(smoothstep(.04,.44,abs(abs(p.x).sub(.56))))
      const rubber=select(rgb.r.greaterThan(.5),one,tread.mul(tramRibs.mul(.54).add(1)))
      sum.assign(mix(sum,rgb.mul(.62).mul(rubber).add(vec3(.045,.044,.04).mul(wash).mul(grazing)),floor))
    })
    if(!initialLevel.compact){
      const cushion=smoothstep(windows.x.sub(.87),windows.x.sub(.45),p.y)
      // The windows reach low enough to light the floor by day.
      sum.mulAssign(mix(cushion.mul(.26).add(.29).mul(daylight.mul(.54).add(.46)),1.5,floor.mul(daylight)))
      sum.addAssign(shown.mul(coachLight()))
      if(initialLevel.passes===3)sum.mulAssign(dim)
    }
    // Seats occlude the sides of
    // the floor while the aisle keeps the overhead light at dusk.
    If(surface.lessThan(2.5).or(surface.greaterThan(4.5)),()=>{
      const below=smoothstep(windows.y.sub(.73),windows.y.sub(.21),p.y).oneMinus()
      const under=below.mul(smoothstep(.32,.68,abs(p.x)))
      sum.mulAssign(under.mul(.56).oneMinus().mul(.79))
      const beams=shown.mul((initialLevel.compact?evenSun():sunBeam).add(vec3(.45,.35,.24).mul(through(1.13,windows)))).mul(under.oneMinus()).toVar()
      // White panels keep their joints in the sun. A street lamp only brushes a room that has its own lamps on.
      sum.addAssign(beams.div(beams.mul(.3).add(1)))
      const aisle=smoothstep(.19,1.11,abs(p.x)).oneMinus()
      sum.addAssign(shown.mul(vec3(.48,.4,.29)).mul(aisle).mul(one.sub(daylight)))
    })
    if(follows()){
      const brought=vec4(0).toVar(),film=float(0).toVar(),dark=one.sub(smoothstep(.2,.75,daylight).mul(openSky)).toVar()
      If(floor.mul(followed).greaterThan(.5),()=>{
        const door=toEntry().toVar()
        brought.assign(carriedIn(door.y))
        film.assign(trodden(door))
      })
      If(followed.greaterThan(.5),()=>{sum.assign(lived(floor,brought,dark))})
      // Wet rubber is darker, and shows the lamps and the doors in long soft streaks.
      If(film.greaterThan(.01),()=>{sum.assign(sum.mul(film.mul(-.34).add(1)).add(streaking(dark,film).mul(glancing(.07,1)).mul(film)))})
    }
    if(modelled())sum.mulAssign(aglow)
  }).Else(()=>{
    const face=abs(dot(normalView,positionViewDirection)).min(1).toVar()
    const ray=paneRay()
    const coat=smoothstep(.035,.18,max(rgb.r,max(rgb.g,rgb.b)))
    // In shade the panorama can be several times brighter than the body.
    // Keep the grazing reflection, with a much fainter wash straight on.
    // On Ultra the clear coat shows what stands there, and not only a brighter tone.
    const along=one.sub(face),wash=pow(along,4).mul(.71).add(.048)
    const plain=(initialLevel.compact?wash:mix(wash,pow(along,3).mul(.8).add(.06),viewsShown)).mul(coat).mul(mirroredSky),share=modelled()?plain.toVar():plain
    const faceLight=light.indirectDiffuse.add(light.directDiffuse)
    const shadow=one.sub(smoothstep(.04,.33,max(faceLight.x,max(faceLight.y,faceLight.z))))
    sum.addAssign(rgb.mul(shadow).mul(daylight).mul(.24))
    const soiled=float(0).toVar()
    if(modelled()){
      const {flat,along}=onWall(normalLocal,p),dirt=streaked(sum,p,along.toVar(),flat.mul(coat.mul(.7).add(.3)),max(rgb.r,max(rgb.g,rgb.b)))
      share.mulAssign(one.sub(dirt.share.mul(.7)))
      soiled.assign(dirt.share)
      sum.assign(dirt.paint)
    }
    // Black rubber stays dark beside the lacquer. The skirt turns under the body
    // and catches less light from the street than the waist of the car.
    const seal=one.sub(smoothstep(.014,.042,max(rgb.r,max(rgb.g,rgb.b))))
    // On Ultra the dirt of the wheels lies on the sides, so they need not turn as dark towards the street.
    const skirt=modelled()?smoothstep(.1,.62,p.y).mul(.3).add(.7):smoothstep(.16,1.08,p.y).mul(.68).add(.32)
    const spray=modelled()?float(0):one.sub(smoothstep(.48,1.3,p.y.add(sin(p.z.mul(3.75)).mul(.064)))).mul(coat)
    const runoff=sin(p.z.mul(14).add(sin(p.z.mul(43)))).mul(.09).add(.84)
    const paint=mix(sum,sum.mul(vec3(.57,.48,.41)).add(vec3(.045,.037,.029)),spray.mul(runoff))
    const image=surroundings(ray,.046),coated=(c:Node<'vec3'>)=>mix(paint,c,share.mul(one.sub(spray.mul(.67)))).mul(skirt).mul(one.sub(seal.mul(.72)))
    if(initialLevel.compact){
      sum.assign(coated(image))
      return
    }
    // Polish is on the coloured sheets and, from end to end between the windows, on black glass. The bellows have none.
    const band=seal.mul(step(1.05,p.y)).mul(step(1.1,abs(p.x))).mul(viewsShown).mul(pow(one.sub(face),5).mul(.86).add(.06)).mul(mirroredSky).toVar()
    // Sprayed paint is never as flat as glass.
    const rough=()=>{
      const street=truly(ray,()=>image,max(share.mul(step(.9,coat)),band),step(band,.001).mul(.03),band.lessThan(.001)).toVar()
      sum.assign(coated(street).add(street.mul(band)))
    }
    if(!modelled()){rough();return}
    // Rubber, dull plastic and grey bellows are dark and have no colour of their own. All else is lacquered.
    const bright=max(rgb.r,max(rgb.g,rgb.b)),pigment=bright.sub(min(rgb.r,min(rgb.g,rgb.b))).div(bright.max(.001))
    If(viewsShown.greaterThan(0).and(coat.greaterThan(.3)).and(bright.greaterThan(.21).or(pigment.greaterThan(.35))).and(length(positionView).lessThan(75)),()=>{
      const {along,side}=onWall(normalLocal,p),wet=carRain.mul(smoothstep(10,22,length(positionView)).oneMinus()).toVar(),lean=float(0).toVar(),cover=float(0).toVar(),dark=daylight.oneMinus().toVar()
      If(wet.greaterThan(.02),()=>{
        const run=rivulets(dragged(along,p.y,side,drag),p.y,pixel)
        lean.assign(run.lean)
        cover.assign(run.cover.mul(wet))
      })
      const {ray,facing}=bentRay({normal:normalView,p,along,panel:numbered,aged:valmet,run:{lean,cover}})
      // On a round edge a pixel holds a whole street, and one lamp of it would sparkle.
      const turning=length(fwidth(ray)).mul(.5).min(.5).toVar()
      // Dirt lies over the clear coat and takes its shine.
      const share=glossy(facing).mul(soiled.mul(-1.25).add(1).max(.12)).mul(coat).mul(mirroredSky).toVar()
      const street=vivid(lacquerMirror(positionWorld.add(ray.mul(.06)),ray,soiled.mul(.05).add(.004).add(turning),turning),dark).toVar()
      street.addAssign(lines(ray,p.y,along).mul(dark))
      const sunlit=smoothstep(.12,.5,max(light.directDiffuse.r,max(light.directDiffuse.g,light.directDiffuse.b)).div(max(rgb.r,max(rgb.g,rgb.b)).max(.03))).mul(daylight)
      sum.assign(sum.mul(skirt).mul(.9).mul(wetNight(p.y,dark)).mul(deepened(rgb,daylight,mix(.65,.75,calm))).mul(share.oneMinus()).add(street.mul(share)).add(sunIn(ray,sunlit).mul(share)))
    }).Else(rough)
  })
  // The desk and the bulkhead of the old tram screen its cab floor from both the sky and the saloon.
  If(valmet.greaterThan(.5).and(p.z.lessThan(-3.42)).and(p.y.lessThan(1.5)).and(p.y.greaterThan(.89)).and(abs(p.x).lessThan(.8)).and(length(positionView).lessThan(2.14)),()=>{
    const shade=smoothstep(.90,1.48,p.y).mul(.36).add(.24)
    sum.assign(rgb.mul(shade).mul(daylight.mul(.62).add(.38)).add(sum.mul(.12)))
  })
  // Snow and slush of the street cling to whatever hangs low. What faces up below the windows is the bar before the nose, a coupler or a step.
  if(modelled())If(roofSnow.greaterThan(.02).and(p.y.lessThan(1.25)).and(length(positionView).lessThan(60)).and(surface.lessThan(1.5)).and(max(abs(p.x).sub(1),abs(normalLocal.z).sub(.4)).greaterThan(0).or(p.y.lessThan(.86))),()=>{
    const {flat,along}=onWall(normalLocal,p),{cover,tone}=crusted(p,along.toVar(),flat,normalLocal)
    // The heap on the bumper of an old tram is snow right through. No other paint down there is that white.
    const heap=valmet.mul(step(.75,min(rgb.r,min(rgb.g,rgb.b)))),lit=light.indirectDiffuse.add(light.directDiffuse).toVar()
    // The strongest channel tells the light. A deep green has no red to divide by.
    sum.assign(mix(sum,tone.mul(max(lit.r,max(lit.g,lit.b)).div(max(rgb.r,max(rgb.g,rgb.b)).max(.004))).mul(smoothstep(-.1,.7,p.y).mul(.35).add(.65)),max(cover,heap)))
  })
  if(modelled())If(carRain.greaterThan(.02).and(length(positionView).lessThan(22)).and(surface.lessThan(1.5).or(surface.greaterThan(BLACK-.5))),()=>{
    const {flat,along,side}=onWall(normalLocal,p),sky=skyAt(tones,vec3(0,1,0)).mul(openSky).toVar(),at=dragged(along,p.y,side,drag).toVar()
    If(length(positionView).lessThan(9),()=>{sum.assign(beaded(sum,sky,p,at,flat))})
    const run=rivulets(at,p.y,pixel)
    sum.assign(flowing(sum,sky,{...run,cover:run.cover.mul(flat)}))
    // Where the roof ends over the windows of the X54, the X34 and the old tram. At night the drops hold the light of the street.
    If(length(positionView).lessThan(7),()=>{sum.assign(hanging(sum,sky.add(vec3(1.7,1.4,.95).mul(daylight.oneMinus())),p,along,mix(mix(2.737,2.692,calm),3.0115,valmet),flat,drag,daylight))})
  })
})

// The merged body carries fabric, the cab desk, steel fittings and distant glazing.
const threads=vec2(place.x,place.y.add(place.z)).mul(172)
const resolved=one.sub(smoothstep(.10,.38,length(fwidth(threads))))
const finish=select(surface.lessThan(1.5),.38,select(surface.lessThan(2.5),.88,
    select(surface.lessThan(3.5),.68,select(surface.lessThan(4.5),.31,select(surface.lessThan(5.5),.78,.16)))))
const metal=select(surface.greaterThan(3.5).and(surface.lessThan(4.5)),.82,0)

const interiorLight=tunnelled(light=>{
  const body=one.sub(step(1.5,surface))
  light.indirectSpecular.mulAssign(one.sub(body.mul(.89)))
  shelter(light,inside)
  saloon(light)
})

/** Paint and glass of one vehicle. `stable` is the calmer glass of the X34. */
export function tramMaterials(atlas:Texture,mark:Color,daylight:Coat['daylight'],stable:boolean,room:Room,outdoors:Coat['outdoors'],drag:Coat['drag']):Record<'paint'|'glass',MeshStandardMaterial|SheenMaterial>{
  const own:Coat={daylight,outdoors,drag,atlas,stable,room,mark:new Vector3(mark.r,mark.g,mark.b)}
  const paint=new TramMaterial(own,interiorLight)
  paint.side=DoubleSide
  paint.roughnessNode=finish
  paint.metalnessNode=metal
  paint.colorNode=coat
  paint.userData.panels=true
  const glass=new TramMaterial(own,stable?stableGlass:liveGlass)
  Object.assign(glass,{side:DoubleSide,vertexColors:true,transparent:true,opacity:.7,depthWrite:false,roughness:.16,forceSinglePass:true})
  return {paint:steady(paint,atlas,daylight,outdoors,drag,...initialLevel.compact?[]:[streetSun.edition],...follows()?[sheet()]:[]),glass:steady(glass,atlas,daylight,outdoors,drag)}
}

/** The same paint shader as the light vehicle, with the street visible
 * through its far windows. Only the side glass uses this material. */
export function passingGlass(paint:unknown){
  if(!(paint instanceof TramMaterial))return
  const pane=new TramMaterial(paint.coat,interiorLight)
  pane.userData.valmet=paint.userData.valmet
  pane.roughnessNode=finish
  pane.metalnessNode=metal
  pane.colorNode=coat
  pane.transparent=true
  pane.depthWrite=false
  return pane
}
