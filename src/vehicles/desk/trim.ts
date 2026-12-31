import {Mesh,type BufferGeometry} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,abs,attribute,cameraPosition,dot,float,floor,fract,fwidth,length,max,min,mix,modelWorldMatrix,modelWorldMatrixInverse,normalize,positionGeometry,reflect,select,sign,smoothstep,
  step,uv,varying,vec2,vec3,vec4} from 'three/tsl'
import {complete,type Work} from '../../core/works.js'
import {initialLevel} from '../../render/levels.js'
import {modelled} from '../../render/models.js'
import {grain,speck} from '../../render/gpu/grain.js'
import {openSky} from '../../render/gpu/lit.js'
import {blankDrawing,ownTexture,steady} from '../../render/gpu/nodes.js'
import {Steam} from './steam.js'
import {ADAPTED,CabMaterial,aged,beam,dayInside,daylight,dusk,eye,held,lamp,lampLight,leaves,pastArm,reading,screenLight,shaded,skyLight,streetShade,sun,sunLight,throughWindows,toLamp,toSun,waiting,type F,type Opening,type V3} from './light.js'
import {screenFilm} from './film.js'
import {Daylight} from './openings.js'
import {cabFrit,cabPane} from './pane.js'
import {clearOf,openTo,shadeEdition} from './shade.js'
import {skyIn,skyAt,streetSun,tones,windowSun} from '../../render/rainlight/shaders.js'
import {arms,carriedFace,carriedPlace} from './arm.js'
import {driverSeat} from './console.js'
import {SHUT} from './fine.js'
import {CLOTH,ENAMEL,GLASS,GRAINED,LAMP,RUBBER,SKIN,SMOOTH,STEEL,type CabKit,type Point} from './kit.js'
import {legends} from './legends.js'
import {Cab,type ShellModel} from './parts.js'

const print=ownTexture<CabMaterial>(blankDrawing(),legends)
const one=float(1)
/** How dark a cab is by its panes alone, at night or under a roof, and the grey that they mirror in the plastic on a phone. */
const dark=one.sub(skyLight.mul(openSky))
/** The daylight that lies in a cab from all of its panes at once, as grey as its plastic: full at noon and under a white sky, little of it, and warm, on a gold evening, when the street lies in the shade, and
 * none at night. */
const sky=dot(vec3(skyIn),vec3(.3,.5,.2)),high=smoothstep(.4,.9,sky),lying=mix(vec3(1.14,1,.8),vec3(1),high).mul(high.mul(.7)).mul(skyLight).mul(openSky)
const sheen=mix(vec3(tones.horizon),vec3(dot(vec3(tones.horizon),vec3(.3,.5,.2))),skyLight.oneMinus().mul(.5))
const trim=varying(attribute<'vec2'>('trim','vec2')),kind=trim.x,worn=trim.y
const isKind=(which:number)=>abs(kind.sub(which)).lessThan(.5)

/** How dark the folds over a joint of a finger are. Three of them cross it, not quite straight. */
function folds(drawn:V3){
  const {x:past,y:creased}=uv(),at=past.add(grain(drawn.xy.mul(420)).sub(.5).mul(.0011)).toVar(),pixel=fwidth(past).toVar()
  const wide=max(.00034,pixel.mul(.6)).toVar()
  const line=(middle:number)=>smoothstep(wide.mul(2),0,abs(at.sub(middle)))
  return line(-.0021).mul(.7).add(line(0)).add(line(.0019).mul(.8)).mul(creased).mul(one.sub(smoothstep(.0012,.003,pixel))).min(1)
}
/** The grain that is pressed into plastic: small round cushions with creases between them. Gives which way a cushion leans at a place, and how deep in a crease
 * that is. The cushions are one unit wide. */
const cushions=Fn(([at]:[Node<'vec2'>])=>{
  const cell=floor(at).toVar(),q=fract(at).toVar(),first=float(9).toVar(),second=float(9).toVar(),way=vec2(0).toVar()
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
    const own=cell.add(vec2(i,j)).toVar(),r=vec2(i,j).add(vec2(speck(own),speck(own.add(19.7))).mul(.72).add(.14)).sub(q).toVar(),d=dot(r,r).toVar()
    If(d.lessThan(first),()=>{
      second.assign(first)
      first.assign(d)
      way.assign(r)
    }).ElseIf(d.lessThan(second),()=>{second.assign(d)})
  }
  const crease=smoothstep(.34,.02,second.sqrt().sub(first.sqrt())).toVar()
  return vec3(way.negate().mul(crease.mul(1.1).add(.35)),crease)
})
/** What a small bright light gives back in a face that is `rough`, beside what it lights. `flat` is what the face gives back when one looks straight at it. */
const highlight=(n:V3,view:V3,ray:V3,rough:F,flat:V3)=>{
  const h=normalize(view.add(ray)).toVar(),nh=dot(n,h).max(0).toVar(),lh=dot(ray,h).clamp(.12,1).toVar(),a2=rough.mul(rough).toVar(),k=nh.mul(nh).mul(a2.sub(1)).add(1).toVar()
  const bent=one.sub(lh).pow(5)
  return flat.mul(bent.oneMinus()).add(bent).mul(a2.div(k.mul(k)).min(60)).mul(.25).div(lh.mul(lh).max(.1)).div(rough.mul(2).add(.5))
}
/** What the eye sees of a face at `at` that looks along `facing`, both at the corners of the mesh. On a `limb` the grain and the folds of the skin move with it. A phone has only the colour of the skin. */
function surface(at:V3,facing:V3,limb=false){
  const fine=limb&&!initialLevel.compact,p=varying(at),normal=varying(facing),drawn=fine?varying(positionGeometry):p
  // The corners are close enough together for the soft light.
  const soft=varying(Fn(()=>(initialLevel.deep?mix(daylight(at,facing),dayInside(at,facing).mul(ADAPTED),throughWindows):daylight(at,facing)).add(screenLight(at,facing).mul(openSky.oneMinus().mul(1.5).add(1))).add(reading(at,facing)))())
  const simple=varying(Fn(()=>sunLight().mul(windowSun).mul(beam(at,facing,toSun)).add(lampLight().mul(beam(at,facing,toLamp))))())
  // A phone has no mirrors in the plastic. More daylight and an even sheen of the sky stand in for them, as grey as the houses around.
  // Its picture does not get used to the dark either, so at night the screens light the desk, its switches and the hands enough to tell them apart.
  const plain=varying(Fn(()=>{
    const grey=vec3(dot(soft,vec3(.3,.5,.2))),up=smoothstep(-.3,.8,facing.y).toVar(),screens=vec3(.19,.22,.24).mul(up.mul(.5).add(.5)).mul(dark)
    return vec4(soft.add(mix(grey,soft,.4).mul(one.sub(dark)).mul(6.5)).add(simple).add(screens),mix(.06,openSky.mul(.25),dark).mul(up))
  })())
  return Fn(()=>{
    const sign=limb?vec4(0):print.sample(uv()) as unknown as Node<'vec4'>
    const base=mix(attribute<'vec3'>('color','vec3'),sign.rgb,sign.a).toVar(),fold=float(0).toVar()
    if(fine)If(isKind(SKIN),()=>{
      // Blood shows in some places more than in others, most of all over the joints.
      const blood=grain(drawn.xy.mul(95)).mul(.55).add(grain(drawn.xy.mul(260)).mul(.45)).sub(.5).add(uv().y.mul(.45))
      fold.assign(folds(drawn))
      base.mulAssign(vec3(1.13,.93,.9).sub(1).mul(blood).add(1).mul(one.sub(fold.mul(.42))))
    })
    const lit:F=isKind(LAMP).select(worn,0)
    const glow=base.mul(lit).mul(mix(.2,.55,dusk))
    if(initialLevel.compact){
      // That much light would wash out paper, skin and white keys. Above a middle grey it has less and less of an effect.
      const got=base.mul(plain.xyz).toVar(),bright=dot(got,vec3(.3,.5,.2)).sub(.3).max(0).toVar()
      return got.mul(bright.div(bright.mul(2).add(1)).add(.3).div(bright.add(.3))).add(sheen.mul(plain.w)).add(glow).add(sign.rgb.mul(sign.a).mul(dark).mul(.2))
    }
    const n=normalize(normal).toVar(),view=normalize(eye.sub(p)).toVar()
    // Grain of a millimetre, gone before it could shimmer, and worn flat where hands lie.
    const laid=(fine?drawn.xy:select(abs(n.y).greaterThan(.6),p.xz,select(abs(n.x).greaterThan(.6),p.yz,p.xy))).mul(780).toVar()
    const near=one.sub(smoothstep(.35,1.1,length(fwidth(laid)))).toVar()
    const {deep}=initialLevel,crease=float(0).toVar()
    // Hands leave some places duller than others, and nobody wipes the corners.
    const smudge=deep?grain(p.xz.mul(vec2(13,17))).mul(.6).add(grain(p.xz.add(p.y).mul(61)).mul(.4)).toVar():float(.5)
    const rough=isKind(GRAINED).or(isKind(RUBBER)).select(one,isKind(CLOTH).select(initialLevel.deep?.4:1.3,isKind(SKIN).select(initialLevel.deep?.5:.8,0))).mul(one.sub(worn.mul(.7))).mul(near).toVar()
    if(deep)If(isKind(GRAINED).and(near.greaterThan(.01)),()=>{
      const grained=cushions(laid.mul(.74)).toVar(),depth=near.mul(one.sub(worn.mul(.6))).toVar(),lean=grained.xy.mul(depth).mul(.34).toVar()
      crease.assign(grained.z.mul(depth))
      n.assign(normalize(n.add(select(abs(n.y).greaterThan(.6),vec3(lean.x,0,lean.y),select(abs(n.x).greaterThan(.6),vec3(0,lean.x,lean.y),vec3(lean,0))))))
      base.mulAssign(crease.mul(-.6).add(.78))
      rough.assign(0)
    })
    If(rough.greaterThan(.01),()=>{
      const a=grain(laid),b=grain(laid.yx.add(17.3))
      n.assign(normalize(n.add(vec3(a.sub(.5),b.sub(.5),a.sub(b)).mul(rough).mul(.42))))
      base.mulAssign(a.mul(.5).add(.75).sub(1).mul(rough).add(1))
    })
    // Old paint has gone where hands and tools rub: in a few places a hand wide, and not all along an edge. A brown rim runs around the dull steel.
    const bare=float(0).toVar()
    If(isKind(ENAMEL).and(worn.greaterThan(.02)),()=>{
      const touched=smoothstep(.5,.72,grain(vec2(p.x.add(p.z),p.y).mul(5.7))).mul(.62).add(.3)
      const left=grain(laid.mul(.037)).mul(.6).add(grain(laid.mul(.11)).mul(.27)).add(grain(laid.mul(.52).add(9)).mul(.13)).sub(worn.mul(touched)).toVar()
      bare.assign(smoothstep(-.012,.008,left).oneMinus())
      base.assign(mix(mix(vec3(.05,.029,.02).min(base),base,smoothstep(.015,.06,left)),vec3(.078,.077,.074),bare))
    })
    // Even black plastic gives back a hundredth, which only daylight brings out.
    base.assign(max(base,skyLight.mul(openSky).mul(isKind(GLASS).select(0,.012))))
    // Corners of a model are dark because they see little of the panes.
    const open=initialLevel.deep?kind.sub(kind.add(.05).floor()).div(SHUT).clamp(0,1).oneMinus():one
    const around=deep?openTo(p,normalize(normal)).toVar():one,plastic=isKind(GRAINED).or(isKind(SMOOTH)).or(isKind(RUBBER)).select(1,0).toVar()
    const got=soft.mul(open).mul(deep?around.mul(.78).add(.22):one).toVar(),arm=isKind(SKIN).or(isKind(CLOTH)).select(0,1).toVar()
    // The arm keeps the sky off the desk below it.
    if(!deep)got.mulAssign(one.sub(smoothstep(.16,.03,pastArm(p,vec3(0,1,0))).mul(arm).mul(.55)))
    // Dust lies on what looks up, most of all where no cloth gets into a corner.
    if(deep)If(isKind(CLOTH).or(isKind(SKIN)).or(isKind(LAMP)).not(),()=>{
      const lies=smoothstep(.35,.9,normalize(normal).y).mul(one.sub(worn.mul(.8))).toVar()
      base.assign(mix(base,vec3(.2,.19,.17),lies.mul(open.oneMinus().mul(.16).add(smudge.sub(.35).max(0).mul(.035)).add(crease.mul(.03)))))
    })
    // On Ultra everything in the cab throws a real shadow. Elsewhere only the hood and the arms do.
    const clear=vec2(1).toVar()
    const direct=beam(p,n,sun,deep).mul(windowSun).toVar(),passed=beam(p,n,lamp,deep).toVar()
    if(deep)If(direct.add(passed).greaterThan(.001),()=>{clear.assign(clearOf(p,normalize(normal)))})
    else clear.assign(vec2(smoothstep(.026,.044,pastArm(p,sun)),smoothstep(.02,.055,pastArm(p,lamp))).oneMinus().mul(arm).oneMinus())
    direct.mulAssign(clear.x)
    // Old keys and tape are dull. With the gloss of new ones the low sun would wash out their names.
    const shine=vec3(0).toVar(),hard=isKind(SMOOTH).or(isKind(LAMP)).select(aged.mul(.5).add(.17),isKind(STEEL).select(.2,isKind(GLASS).select(.05,isKind(ENAMEL).select(.15,isKind(SKIN).select(.36,isKind(CLOTH).select(.8,.42))))))
      .mul(one.sub(worn.mul(.4))).mul(smudge.mul(.5).add(.75)).toVar(),flat=isKind(STEEL).select(base,vec3(.042)) as unknown as V3
    If(direct.greaterThan(.001),()=>{
      const all=sunLight().mul(direct).mul(streetShade(p)).toVar()
      got.addAssign(all)
      if(deep)shine.addAssign(all.mul(highlight(n,view,sun,hard,flat)).mul(isKind(GRAINED).select(.35,1)))
    })
    const lamps=lampLight().mul(passed).mul(clear.y).toVar()
    got.addAssign(lamps)
    if(deep)shine.addAssign(lamps.mul(highlight(n,view,lamp,hard,flat)))
    // Grey plastic is as grey in the sun as in the shade beside it. Only a trace of both colours is left.
    if(deep)got.assign(mix(got,vec3(dot(got,vec3(.3,.5,.2))).mul(vec3(1.02,1,.98)),plastic.mul(.85)))
    // Eyes in the cab are used to the cab, so its plastic is a middle grey by day and never the black that a camera sees against the street.
    // On Ultra the light in the cab is that of its windows, and the eye looks out at the street.
    if(!deep){
      got.addAssign(lying.mul(1.6).mul(plastic).mul(open).mul(.62).mul(smoothstep(-.3,.8,n.y).mul(.45).add(.55)))
      got.mulAssign(mix(one,held,plastic))
    }
    // Dark wool takes up little of the blue of the sky.
    if(deep)got.assign(mix(got,vec3(dot(got,vec3(.3,.5,.2))),isKind(CLOTH).select(.6,0)))
    // Light goes a little way into skin and comes out red, most of all where the skin turns away from it. Eyes that are used to street lamps
    // see little of their colour on a hand.
    If(isKind(SKIN),()=>{
      got.assign(mix(got,vec3(dot(got,vec3(.3,.5,.2))),dusk.mul(.62)).mul(dusk.mul(-.3).add(1)))
      got.mulAssign(mix(vec3(1.05,.97,.94),vec3(1.01,1,.99),smoothstep(0,.5,dot(got,vec3(.4)))))
    })
    // The panes mirror in the plastic, long and dull along the grain, small and clear in glass and paint.
    const ray=reflect(view.negate(),n).toVar(),face=dot(view,n).clamp(0,1).toVar()
    const dull=isKind(GLASS).select(.02,isKind(SMOOTH).or(isKind(LAMP)).select(.1,isKind(STEEL).select(.14,.3))).mul(one.sub(worn.mul(.45))).toVar()
    const out=leaves(p,ray,dull),seen=max(out.x,out.y).mul(shaded(p,ray).oneMinus()).mul(open).mul(deep?around.mul(.6).add(.4):one).toVar()
    const beyond=mix(vec3(tones.horizon).mul(.4).add(vec3(.32,.25,.17).mul(windowSun)),skyAt(tones,modelWorldMatrix.mul(vec4(ray,0)).xyz),smoothstep(-.12,.2,ray.y)).toVar()
    // By day the plastic mirrors what waits outside its windows, not a sky that a bridge or a house may hide.
    // The sleeves and the skin are too dull to mirror it, and their shader has no room for more.
    if(deep&&!limb)If(isKind(GLASS).not(),()=>{
      const ahead=mix(waiting[1],waiting[0],smoothstep(-.12,.35,ray.y)),beside=ray.x.greaterThan(0).select(waiting[3],waiting[2])
      beyond.assign(mix(beyond,mix(ahead,beside,smoothstep(.45,.8,abs(ray.x))),throughWindows))
    })
    // At night the lit walls and the wet street outside still show in every edge.
    if(deep)beyond.addAssign(vec3(.3,.205,.11).mul(dusk).mul(smoothstep(-.5,.1,ray.y)).mul(smoothstep(.75,.2,ray.y)))
    // Matt plastic mixes the blue above with the grey around it.
    const outside=mix(vec3(dot(beyond,vec3(.3,.5,.2))),beyond,isKind(GLASS).select(1,.55)).mul(openSky)
    const fresnel=one.sub(face).pow(5).mul(.96).add(.04)
    const gloss=isKind(GLASS).select(1,isKind(SMOOTH).or(isKind(LAMP)).select(.75,isKind(STEEL).select(0,isKind(CLOTH).select(deep?.012:.08,isKind(SKIN).select(one.sub(fold).mul(.2),deep?.5:.36))))).add(worn.mul(.3)).mul(deep?smudge.mul(.7).add(.65).mul(crease.mul(-.5).add(1)):one).min(1)
    const mirror=outside.mul(seen).add(got.mul(.02)).toVar()
    const colour=base.mul(got).add(mirror.mul(fresnel).mul(gloss).mul(bare.mul(-.6).add(1))).toVar()
    If(isKind(STEEL),()=>{colour.assign(base.mul(mirror.mul(.8).add(got.mul(.35))))})
    if(deep){
      colour.addAssign(shine)
      // The nap of wool catches light along the edge of a sleeve.
      colour.addAssign(got.mul(vec3(.02,.021,.024)).mul(isKind(CLOTH).select(one.sub(face).pow(3),0)))
    }
    // The pale sky lies on every edge and key that looks up, most of all where one sees along it.
    if(!deep)colour.addAssign(lying.mul(held).mul(plastic).mul(open).mul(.62).mul(smoothstep(.5,.95,n.y)).mul(one.sub(face).pow2().mul(.075).add(.01)).mul(vec3(.97,1,1.04)))
    // Dust shows where the sun comes in low over the desk.
    const dust=speck(p.xz.mul(1900).floor()).mul(.5).add(grain(p.xz.mul(vec2(23,61)))).mul(near)
    colour.addAssign(got.mul(.011).mul(dust).mul(n.y.max(0)).mul(one.sub(face).pow2()))
    // The blind is thin enough for the sky behind it.
    return colour.add(glow).add(vec3(skyIn).mul(openSky).mul(isKind(CLOTH).select(worn,0)).mul(.045))
  })()
}
const desk=surface(positionGeometry,attribute<'vec3'>('normal','vec3')),limbs=surface(carriedPlace,carriedFace,true)

function assembleCab(geometry:BufferGeometry,kit:CabKit,opening:Opening,eye:Point,model?:ShellModel){
  const daylight=initialLevel.deep?new Daylight(geometry,opening):undefined,changing=[streetSun.edition,shadeEdition,...daylight?[daylight.there]:[]]
  const lit=()=>Object.assign(new CabMaterial(opening),daylight&&{daylight}),material=lit()
  material.colorNode=desk
  const {controls,fitted,resting,loosened,shifted}=kit
  const shell=model&&modelled()?{...model,split:()=>kit.split(geometry)}:undefined
  return new Cab(geometry,steady(material,...changing),{controls,fitted,resting,loosened,shifted,shell},eye,()=>{
    const skin=lit(),arm=new Mesh(arms(),steady(skin,...changing)),seen=initialLevel.compact?[]:[cabPane(opening,daylight),new Steam(),...initialLevel.deep&&kit.panes.length?[screenFilm(opening,kit.panes)]:[],...initialLevel.deep&&model?[cabFrit(opening,model.glass)]:[]]
    skin.colorNode=limbs
    skin.positionNode=carriedPlace
    arm.name='Arms'
    arm.renderOrder=-3
    arm.frustumCulled=false
    material.addEventListener('dispose',()=>{
      skin.dispose()
      daylight?.dispose()
      for(const {geometry,material} of seen){
        geometry.dispose()
        material.dispose()
      }
    })
    return [arm,...seen]
  })
}

/** A cab with its light worked out from the panes. `eye` is where the driver's eye is while nothing moves. Parts of a `model` replace the shell of the kit on Ultra. */
export function cabMesh(kit:CabKit,opening:Opening,eye:Point=[opening.aside??0,driverSeat.y,driverSeat.z],model?:ShellModel){
  return complete(cabMeshSteps(kit,opening,eye,model))
}

/** The same cab, built in steps. */
export function* cabMeshSteps(kit:CabKit,opening:Opening,eye:Point=[opening.aside??0,driverSeat.y,driverSeat.z],model?:ShellModel):Work<Cab>{
  const geometry=yield* kit.building()
  yield
  return assembleCab(geometry,kit,opening,eye,model)
}
