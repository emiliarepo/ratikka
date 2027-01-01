import type {BufferGeometry,Texture} from 'three'
import {CustomBlending,DoubleSide,InstancedInterleavedBuffer,InterleavedBufferAttribute,OneFactor,OneMinusSrcAlphaFactor,Vector4,ZeroFactor} from 'three'
import {MeshBasicNodeMaterial,type Node} from 'three/webgpu'
import {Fn,If,abs,attribute,bool,cameraPosition,cameraViewMatrix,dot,exp,faceDirection,float,fract,frameId,fwidth,int,interleavedGradientNoise,ivec2,floor,length,max,min,mix,mod,normalGeometry,normalWorldGeometry,normalize,positionGeometry,positionLocal,positionWorld,property,
  referenceAttribute,renderGroup,screenCoordinate,select,sign,sin,smoothstep,step,texture,uniformArray,uv,varying,vec2,vec3,vec4} from 'three/tsl'
import {withSwap} from '../../../render/gpu/marks.js'
import {LitMaterial,SheenMaterial} from '../../../render/gpu/lit.js'
import {steady} from '../../../render/gpu/nodes.js'
import {addLamplight} from '../../../render/lamplight.js'
import {burning,occupied} from '../../../render/lit-windows.js'
import {houseView} from '../../../render/rainlight/fronts.js'
import {initialLevel} from '../../../render/levels.js'
import {skySeen,tones} from '../../../render/rainlight/shaders.js'
import {SOAKS,deepened,rainedOn} from '../../../render/soak.js'
import {trueMirror} from '../../../render/rainlight/trace.js'
import {behindGlass,mirroring,sheetOver,withPane} from '../../../render/gpu/marks.js'
import type {SkyUniforms} from '../../../render/weather.js'
import {LONE,isOpen,type Hours} from '../../../render/shop-hours.js'
import {LIGHTS} from '../shopfronts/looks.js'
import {billow} from '../shopfronts/cloth.js'
import {glint,masonryLight,wetWall} from '../facade.js'
import {mains} from '../../../render/mains.js'
import {byHand} from '../after-dark.js'
import {daylightAt,BOUNCED,HOME,SHOP,SKYLIT,facing,grime,lampShare,lean,roomLamp,roomShare,throughGlass,thrown,twoPanes} from '../glass.js'
import {evening,granite,plaster,type Grains} from '../masonry.js'
import {gathered,threads} from '../soot.js'
import {onLedges} from '../../../render/cleared-snow.js'
import {cleared} from '../../../render/winter-day.js'
import {shopMirror} from '../shopfronts/pane.js'
import {homeLight,homeRoom,throughCloth} from './rooms.js'
import {depthOf,diceOf,leafOf,postOf,sideLit} from './sashes.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
const one=float(1)

/** Metres from the camera within which a window is a model. The shader of the wall paints the others. */
export const REACH=60
/** From this share of its reach on, a model gives way to its simple shape or to the paint of the wall. Meanwhile it is drawn point by point, and
 * seen from the side those points show in a narrow window. So only few windows are ever on their way. */
const GIVES=.9
/** How much of a part is its model: 1 close by, and 0 where its reach ends. */
export const given=(metres:F,reach:F)=>smoothstep(reach.mul(GIVES),reach,metres).oneMinus()
/** Whether the model has this point of the screen while its share is `share`. The two throw the same dice, so together they fill every point,
 * and each picture throws anew, so the history of Ultra blends them. */
export const taken=(share:F)=>(interleavedGradientNoise as unknown as (at:Node)=>F)(screenCoordinate.xy.add(float(frameId.mod(64)).mul(5.588238))).lessThan(share)
/** How the numbers of one window reach the shaders, four at a time. */
export const LANES=['grow','bay','coat','trim'] as const
export type Lane=typeof LANES[number]
/** The seed of a house is below this. What windows add to it counts the ages of houses from 1, and has 8 more for offices. */
export const SEEDS=256
/** Room for the numbers of so many windows. They share one list, as a shape may have only eight. Three counts names and not
 * lists, and the places of the copies take one. With a ninth name it gives every shape a shader of its own, and sends all its
 * places again with every draw. */
export function lanes(geometry:BufferGeometry,room:number){
  const list=new InstancedInterleavedBuffer(new Float32Array(4*LANES.length*room),4*LANES.length)
  LANES.forEach((name,i)=>geometry.setAttribute(name,new InterleavedBufferAttribute(list,4,4*i)))
  return geometry
}
/** How open a point is, its wear and the number of its material, from 0 to 255, as the last two of four numbers of 16 bits. */
export const packed=(open:number,wear:number,material:number)=>[open+256*(wear>>1),material] as const
/** What `stretched` keeps of a point. Take it apart before the pixels, or it would be blended. */
function madeOf(){
  const all=attribute<'vec4'>('made','vec4'),both=floor(all.z.mul(32767).add(.5)),worn=floor(both.div(256))
  return {stretch:all.xy,open:vec2(both.sub(worn.mul(256)).div(255),worn.div(127)),kind:int(all.w.mul(32767).add(.5))}
}
const lane=(name:Lane)=>attribute<'vec4'>(name,'vec4')

/** Where a simple shape is that stands for a model: gone while the camera is close, except for its shadow. That lies a little
 * inside the model, which would be dark otherwise. `stand` has the middle of the part and its reach, negative for round shapes. */
export function yields(ready:F,camera:V3){
  const stand=attribute<'vec4'>('stand','vec4'),matrix=referenceAttribute('instanceMatrix','mat4') as unknown as Node<'mat4'>
  const side=(i:number)=>length((matrix as unknown as {element(i:number):V4}).element(i).xyz)
  const size=vec3(side(0),side(1),side(2)),smaller=min(vec3(.05).div(size),.3).oneMinus()
  const back=vec3(0,0,step(0,stand.w).mul(-.03).div(size.z)),share=given(length(camera.sub(stand.xyz)),abs(stand.w)).mul(ready).toVar()
  return {positionNode:select(share.greaterThanEqual(1),stand.xyz,positionLocal),maskNode:taken(varying(share)).not(),maskShadowNode:bool(true),
    castShadowPositionNode:matrix.mul(vec4(positionGeometry.mul(smaller).add(back),1)).xyz}
}

/** What each material of the model is made of: its colour, and how rough and how much of a metal it is.
 * Colours of 0 come from the house. */
const MADE:Readonly<Record<string,readonly [r:number,g:number,b:number,rough:number]>>={
  plaster:[0,0,0,.9],wood:[0,0,0,.55],putty:[0,0,0,.62],sheet:[.24,.255,.265,.5],white:[.62,.6,.55,.5],cloth:[0,0,0,.95],
  leaf:[.045,.12,.032,.45],pot:[.4,.16,.075,.7],iron:[.035,.037,.04,.5],glow:[1,.62,.26,.6],bulb:[1,.74,.42,.5],
  frame:[0,0,0,.45],oak:[.28,.15,.07,.5],linen:[.7,.64,.54,.9],ink:[.03,.03,.034,.5],cream:[.76,.69,.55,.7],red:[.42,.05,.035,.55],teal:[.04,.2,.22,.4],goods:[0,0,0,.85],canvas:[0,0,0,.92],boards:[0,0,0,.42],tiles:[0,0,0,.35],chalk:[.72,.72,.68,.9],amber:[.62,.33,.07,.5],rose:[.62,.3,.32,.6],sky:[.3,.43,.52,.4],granite:[0,0,0,.8],door:[0,0,0,.34],brass:[.62,.42,.16,.3],stone:[.33,.31,.29,.72],dirt:[.068,.059,.047,.96],moss:[.06,.085,.028,.9],steel:[.21,.22,.215,.55],
}
/** What stands behind the glass, where little of the day arrives and the lamp of the room does. */
const INDOORS:ReadonlySet<string>=new Set(['white','cloth','leaf','pot','glow'])
const COAT:ReadonlySet<string>=new Set(['wood','putty','door','frame','boards','tiles'])
/** What has the second colour of its unit. */
const TRIM:ReadonlySet<string>=new Set(['plaster','goods','canvas','granite'])

/** Goods that come in other colours on the next shelf. */
const MIXED:ReadonlySet<string>=new Set(['red','teal','amber','rose','sky'])

/** `camera` is where the parts were chosen for, and `ready` how much of them may show yet. `shop` is what burns in each shop, for their fronts. */
export function joinery(u:SkyUniforms,grains:Texture,camera:V3,materials:readonly string[],ready:F,shop?:Hours){
  const seen=texture(grains),grit:Grains=p=>seen.sample(p.div(256)) as unknown as V4
  const hash=(p:V2)=>(seen.load(ivec2(fract(floor(p).div(256)).mul(256))) as unknown as V4).r
  const matrix=referenceAttribute('instanceMatrix','mat4') as unknown as Node<'mat4'>
  const grow=lane('grow'),bay=varying(lane('bay')).setInterpolation('flat','first') as unknown as V4
  /** The numbers of the room behind, by the same dice as in the shader of the wall. */
  const address=bay.xy.add(mod(bay.z,SEEDS)).add(bay.w),marks=floor(bay.z.div(SEEDS)),office=marks.greaterThan(7.5),age=mod(marks,8)
  const thrownFor=()=>vec3(hash(address.add(53)),hash(address.add(27)),hash(address)).toVar()
  const tenant=()=>{
    const dice=thrownFor(),glassID=dice.z,night=lampShare(u,HOME).mul(u.shutter).toVar()
    return {dice,night:roomLamp(u).mul(u.shutter).toVar(),on:select(office,occupied(glassID,u.awake.y),burning(glassID,night,u.awake.x)).toVar()}
  }
  /** Bars and mouldings keep their size in a wider opening, and what lies between them stretches. */
  const {stretch,open:spots,kind}=madeOf(),fitted=positionGeometry.add(vec3(stretch.mul(grow.xy),0))
  const middle=matrix.mul(vec4(0,grow.w.mul(.5),0,1)).xyz.sub(shop?normalize(matrix.mul(vec4(1,0,0,0)).xyz).mul(lane('bay').w).add(normalize(matrix.mul(vec4(0,0,1,0)).xyz).mul(lane('bay').z)):0)
  // What it stands for comes back by the same distance.
  const share=given(length(camera.sub(middle)),lane('trim').a).mul(ready)
  const place=(local:V3)=>select(share.greaterThan(0),matrix.mul(vec4(local,1)).xyz,middle)

  const table=uniformArray(materials.map(name=>new Vector4(...MADE[name]??MADE.white)),'vec4').setGroup(renderGroup) as unknown as {element(i:Node<'int'>):V4}
  const row=table.element(kind),is=(names:ReadonlySet<string>)=>materials.reduce<Node<'bool'>>((any,name,i)=>names.has(name)?any.or(kind.equal(i)):any,kind.lessThan(0))
  const only=(name:string)=>kind.equal(materials.indexOf(name))
  const coat=lane('coat').rgb,trim=lane('trim').rgb
  // What `fitOut` packs into the first number of a part of a shop: its light, whether it stands in the room behind the stage and
  // turns its side to the street, and the colours of its goods.
  const code=lane('bay').x,bits=(from:number,count:number)=>mod(floor(code.div(from)),count),inRoom=shop?bits(32,2).greaterThan(.5):bool(false)
  const mixed=()=>{
    const hue=bits(128,4),rgb=row.rgb
    return select(is(MIXED),select(hue.equal(1),mix(vec3(dot(rgb,vec3(.3,.4,.3))),rgb.bgr,.6),select(hue.equal(2),mix(vec3(dot(rgb,vec3(.4,.4,.2))),rgb.brg,.5),select(hue.equal(3),mix(vec3(dot(rgb,vec3(.3,.5,.2))),rgb,.45),rgb))),rgb)
  }
  // The pale stripes of an awning, where it has none.
  const plain=shop?only('linen').and(inRoom.not()).and(bits(128,2).greaterThan(.5)):bool(false)
  // How much of it is there goes with its colour, as a shader may hand on no more than 16 values.
  const both=varying(vec4(select(plain,trim,select(is(COAT),select(only('putty'),coat.mul(.8).add(.02),coat),select(is(TRIM),trim,select(only('cloth'),coat,shop?mixed():row.rgb)))),share)) as unknown as V4,own=both.rgb,shown=both.a,maskNode=taken(shown)
  // In a shop all that lies behind the glass stands in the light of its lamps, which hang over it near the pane. They graze its sides.
  const indoors=shop?positionGeometry.z.lessThan(-.125).or(inRoom):is(INDOORS),under=vec2(positionGeometry.y.sub(2.7).mul(.55),positionGeometry.z.add(.32)),
    // Metres behind the glass. Of what turns its side to the street all of it counts as equally deep.
    pulled=length(matrix.mul(vec4(0,0,1,0)).xyz),behind=select(bits(64,2).greaterThan(.5),abs(lane('bay').w),abs(lane('bay').z).sub(fitted.z.mul(pulled)))
  // In the room lamps hang from the whole ceiling: they lie on whatever looks up and in arcs on the walls.
  const hangs=float(2.45).sub(fitted.y).mul(.5),arcs=sin(fitted.x.add(lane('bay').w).mul(Math.PI*2/1.3)).mul(.13).mul(smoothstep(.9,2.2,fitted.y)).add(1)
  const pooled=max(0,normalGeometry.y).mul(.75).add(max(0,normalGeometry.y.negate()).mul(.12)).add(abs(normalGeometry.y).oneMinus().mul(.72).mul(arcs)).div(hangs.mul(hangs).mul(.45).add(1)).add(.14)
  // A shader may hand on no more than 16 values, so three of them share one.
  const lit=varying(vec3(select(inRoom,pooled,max(0,dot(normalGeometry,vec3(0,.76,.65))).mul(select(normalGeometry.y.greaterThan(.9),.75,1.1)).add(abs(normalGeometry.x).mul(.42).div(dot(under,under).mul(1.3).add(1))).add(.3)),behind,select(inRoom,1,0))) as unknown as V3,beam=lit.x
  const flags=varying(vec4(select(indoors,1,0),select(only('plaster'),1,0),select(is(COAT),1,0),select(only('glow'),1,select(only('bulb'),.4,0)))) as unknown as V4
  const finish=varying(vec4(row.a,select(only('sheet'),.25,select(only('brass'),.9,select(only('iron'),.3,0))),select(only('granite'),1,0),shop?fitted.y.add(bits(128,2).mul(3)):lane('bay').x.add(fitted.y))) as unknown as V4
  const upon=varying(vec3(spots,lane('coat').a.add(fitted.y))) as unknown as V3,open=upon.xy,above=upon.z,n=normalWorldGeometry

  // The wall has no hole in the map of the shadows. So cloth asks for the sun outside, where its ray comes in, and whether that is in the opening.
  // All of it is worked out for the points of the shape, as a shader may hand on no more than 16 values: where the ray comes in, as shares
  // of half the width and of the height, and how far outside that is. The last is where the point itself lies across the opening.
  const front=normalize(matrix.mul(vec4(0,0,1,0)).xyz),toSun=max(dot(u.sunDir,front),.08),depth=fitted.z.negate()
  const enters=fitted.xy.add(vec2(dot(u.sunDir,vec3(front.z,0,front.x.negate())),u.sunDir.y).div(toSun).clamp(vec2(-6),vec2(6)).mul(depth))
  const ray=varying(vec4(enters.x.div(grow.z.mul(.5).max(.01)),enters.y.div(grow.w.max(.01)),depth.add(.04).div(toSun),fitted.x.div(grow.z.mul(.5).max(.01)))) as unknown as V4
  // Where a point of a shop is along its front, from the middle on, and above its own foot.
  const along=shop?varying(vec2(lane('bay').w.add(fitted.x.mul(length(matrix.mul(vec4(1,0,0,0)).xyz))),fitted.y)) as unknown as V2:ray.xy
  const shaft=()=>{
    const gap=min(one.sub(abs(ray.x)),min(ray.y,one.sub(ray.y))),soft=fwidth(ray.xy)
    return smoothstep(0,max(soft.x,soft.y).add(.01),gap).mul(4.2)
  }
  const solid=Object.assign(new SheenMaterial(light=>{
    masonryLight(light,u,n)
    wetWall(light,n,one.sub(finish.y))
    // The shaft is that of the sun. By night all direct light is that of lamps in the street, and with the same gain a curtain was white fog in the beam of a car.
    if(!shop)light.directDiffuse.mulAssign(mix(1,mix(shaft(),.4,smoothstep(0,.3,u.night)),flags.x))
    addLamplight(light,positionWorld,n)
  }),{maskNode,dry:true},shop?{}:{receivedShadowPositionNode:positionWorld.add(u.sunDir.mul(ray.z.mul(flags.x)))})
  // Cloth and leaves have no thickness.
  solid.side=DoubleSide
  solid.positionNode=place(fitted)
  // Of the cloth in a shop, only an awning hangs outside.
  if(shop){
    const z=positionGeometry.z,cloth=only('canvas').or(only('linen')).and(z.greaterThan(.25)).and(inRoom.not()),hangs=z.greaterThan(1.2)
    const belly=select(cloth.and(hangs.not()),sin(z.sub(.27).clamp(0,1).mul(Math.PI)),0),hem=select(cloth.and(hangs),positionGeometry.y.add(.43).div(-.2).clamp(0,1),0)
    solid.positionNode=place(fitted).add(select(cloth.and(share.greaterThan(0)),billow(u)(matrix.mul(vec4(fitted,1)).xz,fitted.x,belly,hem,front),vec3(0)))
  }
  // Patterns lie on the side of the part that a face belongs to, not on the facet itself, or a chiselled stone would be all streaks.
  const spot=varying(vec3(dot(matrix.mul(vec4(fitted.x,0,0,1)).xz,normalize(matrix.mul(vec4(1,0,0,0)).xz)),matrix.mul(vec4(0,fitted.y,0,1)).y,shop?fitted.z.mul(pulled):fitted.z)) as unknown as V3
  const turned=varying(normalGeometry) as unknown as V3,looks=abs(turned).toVar(),reach=fwidth(spot).toVar(),pixel=max(reach.x,max(reach.y,reach.z)).toVar()
  const metres=select(looks.z.greaterThan(max(looks.x,looks.y)),spot.xy,select(looks.x.greaterThan(looks.y),spot.zy,spot.xz)).toVar()
  const rough=property('float','joineryRoughness'),bent=property('vec2','joineryLean')
  solid.colorNode=Fn(()=>{
    const out=own.toVar(),inside=flags.x
    rough.assign(finish.x)
    bent.assign(vec2(0))
    If(flags.y.greaterThan(.5),()=>{out.mulAssign(plaster(grit,metres,pixel,float(0)).paint.mul(gathered(grit,metres,pixel,n.y)))})
    If(only('sheet'),()=>{out.mulAssign(threads(grit,metres,pixel).mul(-.4).add(1))})
    If(finish.z.greaterThan(.5),()=>{
      // The foot of the house takes what wheels and boots throw up, and is wet for as long as the street.
      const stone=granite(grit,metres,pixel,one),low=one.sub(smoothstep(.02,.5,finish.w.add(grit(metres.mul(2.3)).x.sub(.5).mul(.3)))).toVar()
      const damp=u.rain.mul(one.sub(u.snow)).mul(one.sub(smoothstep(.2,1.5,finish.w))).toVar()
      // Blocks above the foot have hardly any, or the streaks of all of them join to a curtain.
      // A band over a shop is washed with its windows, so the rain has drawn little on it.
      const runs=shop?select(finish.w.greaterThan(2.9),-.1,-.3):mix(-.3,-.06,smoothstep(.4,.9,finish.w))
      out.mulAssign(stone.paint.mul(threads(grit,metres,pixel).mul(runs).add(1)).mul(one.sub(damp.mul(.34))))
      // Dry dirt from the street, in grains, up to where the splashes reach.
      const splash=smoothstep(.3,.62,low.mul(.75).add(grit(metres.mul(31)).x.sub(.5).mul(.5)).add(.02))
      out.assign(mix(out,vec3(.105,.089,.072).mul(grit(metres.mul(27).add(5)).y.mul(.7).add(.65)),splash.mul(.6)))
      rough.assign(stone.rough.sub(damp.mul(.36)))
      bent.assign(stone.lean)
    })
    if(shop){
      const joint=(at:F,wide:F)=>smoothstep(0,max(.004,wide),abs(fract(at).sub(.5)).mul(-1).add(.5))
      If(only('boards'),()=>{
        const line=metres.x.div(.13),plank=floor(line),run=metres.y.div(1.9).add(fract(plank.mul(.618)))
        out.mulAssign(grit(vec2(plank.mul(3),floor(run).mul(7))).x.mul(.5).add(.72).mul(threads(grit,metres.yx,pixel).mul(-.25).add(1)))
        out.mulAssign(joint(line,pixel.mul(9)).mul(.5).add(.5))
      })
      If(only('tiles'),()=>{
        const cell=metres.div(.3)
        out.mulAssign(grit(floor(cell).mul(5)).x.mul(.16).add(.9).mul(min(joint(cell.x,pixel.mul(4)),joint(cell.y,pixel.mul(4))).mul(.4).add(.6)))
      })
    }
    // Dirt settles in the corners that no rain rinses, and paint wears through on the edges.
    const cloud=grit(metres.mul(9)).toVar(),hidden=smoothstep(.62,.12,open.x).mul(one.sub(inside)).mul(one.sub(finish.z))
    out.mulAssign(mix(vec3(1),vec3(.58,.545,.5),hidden.mul(cloud.x.mul(.6).add(.2)).clamp(0,1)))
    const bare=smoothstep(.72,1,open.y.mul(cloud.y.mul(.7).add(.5))).mul(flags.z)
    out.assign(mix(out,vec3(.2,.17,.135),bare.mul(.4)))
    out.mulAssign(cloud.z.sub(.5).mul(.12).add(1))
    // What looks up holds dust and soot.
    out.assign(mix(out,vec3(.15,.14,.125),smoothstep(.55,.95,n.y).mul(cloud.w.mul(.4)).mul(one.sub(inside))))
    if(!initialLevel.compact){
      const wet=u.rain.mul(one.sub(u.snow)).mul(rainedOn(n)).mul(one.sub(inside)).toVar(),drinks=select(finish.z.greaterThan(.5),SOAKS.granite,select(flags.y.greaterThan(.5),SOAKS.plaster,select(only('sheet'),SOAKS.sheet,SOAKS.enamel)))
      out.assign(deepened(out,wet.mul(drinks)))
    }
    if(cleared){
      const snow=onLedges(positionWorld,n.y).toVar(),lies=snow.a.mul(one.sub(inside)).toVar()
      out.assign(mix(out,snow.rgb,lies))
      rough.assign(mix(rough,.9,lies))
    }
    return out.mul(mix(evening(u.night,above),shop?vec3(select(lit.z.greaterThan(.5),daylightAt(lit.y).mul(select(only('boards').or(only('tiles')).or(n.y.greaterThan(.9)),1.1,2.3)),select(n.y.greaterThan(.9),.16,.3))).mul(u.night.mul(-.55).add(1)):vec3(.16),inside))
  })()
  solid.normalNode=normalize(cameraViewMatrix.mul(vec4(normalize(n.add(vec3(n.z.mul(bent.x),bent.y,n.x.mul(bent.x).negate()))),0)).xyz).mul(faceDirection)
  // Behind glass no sky lies on a floor.
  solid.roughnessNode=shop?mix(rough,.95,flags.x):rough
  solid.metalnessNode=finish.y
  // The picture has a shade of its own for corners, so the baked one only helps where that ends.
  solid.aoNode=mix(open.x.mul(.65).add(.35),shop?mix(open.x.mul(open.x),open.x.mul(.6).add(.4),lit.z):open.x.mul(open.x),flags.x)
  solid.emissiveNode=Fn(()=>{
    const out=vec3(0).toVar()
    if(shop)If(flags.x.greaterThan(.5),()=>{
      const seen=own.mul(beam).mul(mix(open.x.mul(open.x),open.x.mul(.65).add(.35),lit.z)).toVar(),within=mod(floor(bay.x.div(32)),2),row=shop.at(floor(bay.y)).toVar()
      const light=LIGHTS.slice(1).reduce<V3>((all,rgb,i)=>select(mod(bay.x,8).equal(i+1),vec3(...rgb),all),vec3(...LIGHTS[0])).toVar()
      // After closing time only some of the lamps burn. A single one leaves a cone of light on what stands below it.
      const off=abs(along.x.sub(fract(bay.y).sub(.5).mul(LONE))),wide=float(2.72).sub(along.y).mul(.24).add(.3),cone=exp(off.div(wide).pow2().negate())
      const single=step(1.5,row.w),trading=mix(row.x.mul(mix(1,select(flags.w.greaterThan(.2),step(off,.35),cone),single)),row.y,within)
      // White goods under a lamp keep their shape. Half the strength of the lamps still shows beside a street in the shade.
      const thrownBack=seen.mul(seen.mul(2).add(mix(.25,.45,within))).toVar(),burns=lampShare(u,SHOP*3).mul(u.night.mul(.45).add(.55))
      out.assign(thrownBack.div(thrownBack.mul(.55).add(1)).mul(light).mul(trading).mul(burns))
      // The lamps themselves.
      If(flags.w.greaterThan(.2),()=>{out.assign(light.mul(1.9).mul(trading).mul(burns))})
    })
    else{
      // The sides of the opening and its sill, which look at the glass.
      const up=finish.w.sub(bay.x),beside=step(-.03,up).mul(step(abs(ray.w),1.02)).mul(max(0,turned.x.mul(sign(ray.w)).negate()))
      const below=select(up.lessThan(.3),max(0,turned.y),max(0,turned.y.negate())).mul(one.sub(smoothstep(1,1.25,abs(ray.w))))
      const side=max(beside,below).mul(sideLit(max(0,spot.z.add(depthOf(age))))).mul(step(.5,age)).mul(one.sub(flags.x)).toVar()
      If(flags.x.greaterThan(.5).or(side.greaterThan(0)),()=>{
        const {dice,night,on}=tenant(),{colour,power}=homeLight(dice,office)
        // Cloth and leaves stand against the lamp of the room, so only a little of it comes through or round them.
        out.assign(own.mul(colour).mul(power).mul(night).mul(on).mul(mix(side,throughCloth(ray.w,up.div(1.6),dice,u.t,office).mul(.85),flags.x)))
        If(flags.w.greaterThan(.5),()=>{out.assign(own.mul(night.mul(2.1).add(.12)).mul(mix(.25,1,on)))})
      })
    }
    // The lamp over a door burns all night.
    If(flags.w.greaterThan(.2).and(flags.w.lessThan(.6)).and(shop?flags.x.lessThan(.5):bool(true)),()=>{out.assign(own.mul(lampShare(u,HOME).mul(1.9).add(.1)))})
    return out
  })()

  // The sun is in the room when it is on the middle of the window.
  const sunIn=property('float','roomSun')
  const room=Object.assign(new LitMaterial(light=>{masonryLight(light,u,n);light.directDiffuse.mulAssign(sunIn)}),{maskNode,dry:true,receivedShadowPositionNode:varying(middle).add(n.mul(.06))}),shining=property('vec3','roomLight'),at=varying(uv()),grown=varying(vec2(grow.z.mul(.5),grow.w)) as unknown as V2
  room.positionNode=place(vec3(positionGeometry.x.mul(grow.z),uv().y.mul(grow.w),positionGeometry.z))
  const across=()=>{
    const v=cameraPosition.sub(positionWorld).normalize().toVar(),slope=vec2(dot(v,vec3(n.z,0,n.x.negate())),v.y).div(max(.21,dot(v,n)))
    return {v,slope}
  }
  room.colorNode=Fn(()=>{
    const {slope}=across(),{dice,night,on}=tenant(),metres=vec2(at.x.sub(.5).mul(grown.x).mul(2),at.y.mul(grown.y)).toVar(),size=fwidth(metres)
    const view=homeRoom({at:metres,size:vec2(grown.x.mul(2),grown.y),slope,own:dice,office,time:u.t,pixel:max(size.x,size.y),
      sun:vec3(dot(u.sunDir,vec3(n.z,0,n.x.negate())),u.sunDir.y,dot(u.sunDir,n))})
    sunIn.assign(view.sunny.add(BOUNCED))
    const day=view.day.mul(roomShare(u)).toVar()
    shining.assign(day.mul(throughGlass(u.skyMid)).mul(SKYLIT).add(view.lamps.mul(night).mul(on)))
    If(mains.on.greaterThan(0).and(office.not()),()=>{
      const wide=size.div(vec2(grown.x.mul(2),grown.y))
      shining.addAssign(byHand({at:at.xy,own:dice,up:burning(dice.z,one,u.awake.x),pixel:max(wide.x,wide.y),time:u.t,place:positionWorld.xz}))
    })
    return day
  })()
  room.emissiveNode=shining

  solid.outputNode=withSwap(shown,withPane(flags.x.greaterThan(.5)))
  room.outputNode=withSwap(shown,withPane(bool(true)))

  const pane=Object.assign(new MeshBasicNodeMaterial(),{maskNode})
  // A grille is there only while its shop is shut.
  const mesh=shop?only('inner').and(isOpen(shop.at(floor(lane('bay').y)))):bool(false)
  pane.positionNode=select(mesh,middle,place(fitted))
  // It lies over what is behind, whose mark it keeps, but takes its turn among the solid things, before the wall.
  Object.assign(pane,{blending:CustomBlending,blendSrc:OneFactor,blendDst:OneMinusSrcAlphaFactor,blendSrcAlpha:ZeroFactor,blendDstAlpha:OneFactor,premultipliedAlpha:true,depthWrite:false})
  const local=varying(fitted) as unknown as V3
  /** A lattice of steel. What is thinner than a pixel covers a share of it. */
  const grille=(at:V2)=>{
    const by=vec2(1/.13,1/.1),px=dot(fwidth(at),by).toVar(),thick=.09
    const bars=(v:F)=>{
      const drawn=max(px,thick),line=drawn.mul(.5).sub(abs(fract(v).sub(.5))).div(px.max(1e-5)).add(.5).clamp(0,1).mul(float(thick).div(drawn))
      return mix(line,thick,smoothstep(.3,.7,px))
    }
    const over=at.mul(by).toVar(),steel=max(bars(over.x.add(over.y)),bars(over.x.sub(over.y))).mul(.94).toVar()
    // The street lies on it, by day the sky and by night its lamps.
    return behindGlass(vec4(vec3(.2,.21,.22).mul(throughGlass(u.skyMid)).add(vec3(.02,.016,.011).mul(u.night)).mul(steel),steel),vec3(.2,.21,.22))
  }
  const second=varying(select(only('inner'),1,0)) as unknown as F
  const glass=()=>{
    // The leaves hang as the wall paints them.
    const {v}=across(),post=shop?float(0):postOf(age),leaf=leafOf({at:local.xy,half:grown.x,high:grown.y,post}),dice=diceOf(leaf.right,thrownFor()).toVar()
    const corner=leaf.at.toVar(),flat=vec2(dot(positionWorld.xz,vec2(n.z.negate(),n.x)),positionWorld.y)
    const inner=shop?float(0):second,old=shop?float(.12):select(post.greaterThan(0),.1,1),by=lean({at:corner,own:dice,old,metres:flat}).toVar()
    // The second sheet hangs in a frame of its own in an old window, and in a new one it is sealed to the first and bends the other way. So everything
    // stands in the glass twice, a little apart.
    if(!shop)by.assign(mix(by,lean({at:corner.negate(),own:dice.zxy,old,metres:flat.add(3.7)}),inner.mul(mix(.16,.45,old))))
    const away=thrown(v,n,by).toVar()
    // Both sheets of glass together give back what `twoPanes` says.
    const gloss=one.sub(twoPanes(facing(v,n)).oneMinus().sqrt()).toVar()
    // The same street as in the paint of the wall, or a window would change its colour where the two meet.
    const mirrored=throughGlass(shop?shopMirror(away,n,by.mul(1.3)):trueMirror(bool(true),positionWorld.add(n.mul(.2)),away,()=>houseView(positionWorld,away,skySeen(u,away),tones.sunDir))).toVar(),pixels=fwidth(flat)
    mirrored.addAssign(u.sunlight.mul(u.sunBright).mul(glint(max(0,dot(away,u.sunDir)).toVar(),pixels.x.add(pixels.y))).mul(2))
    const dust=grime(corner,grit(flat.mul(vec2(6.1,9.7))).x,grit(vec2(flat.x.mul(17),flat.y.mul(.8)).add(dice.z.mul(31))).y).mul(one.sub(inner)).clamp(0,1).toVar()
    const film=vec3(.34,.32,.28).mul(u.skyMid).mul(dust)
    return sheetOver(vec4(mirrored.mul(gloss).add(film).mul(mirroring),max(gloss,dust)),n)
  }
  pane.outputNode=Fn(()=>{
    if(!shop)return glass()
    const out=vec4(0).toVar()
    If(second.greaterThan(.5),()=>{out.assign(grille(local.xy))}).Else(()=>{out.assign(glass())})
    return out
  })()

  // The wall behind has no opening. A sheet that nobody sees stands in front of it and keeps it from being drawn there. That of a shop
  // comes whole with the first bit of its model, as the painted room then starts to move back behind the wall.
  const plug=Object.assign(new MeshBasicNodeMaterial({colorWrite:false}),shop?{}:{maskNode})
  plug.positionNode=place(vec3(positionGeometry.x.mul(grow.z),uv().y.mul(grow.w),.012))
  const sheet=Object.assign(new MeshBasicNodeMaterial({colorWrite:false}),{maskNode})
  sheet.positionNode=place(fitted)
  for(const material of [solid,room,pane,plug,sheet])steady(material)
  return {solid,room,pane,plug,sheet}
}
