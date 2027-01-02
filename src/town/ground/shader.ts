import {initialLevel} from '../../render/levels.js'
import {streetLight,ungilt} from '../../render/street-sky.js'
import {groundTint} from './colours.js'
import {ruts} from '../../render/ruts.js'
import {outputMode} from '../../render/gpu/marks.js'
import {sides,traced,tracesAt} from '../../render/traces.js'
import {DataTexture,FrontSide,LinearFilter,RGBAFormat,RGFormat,RedFormat,type Texture,type Vector3} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {DFGLUT,abs,bool,cameraPosition,cameraViewMatrix,clamp,cos,cross,dFdx,dFdy,diffuseColor,Discard,distance,dot,exp2,float,floor,Fn,fract,fwidth,If,int,inverseSqrt,
  ivec2,length,log2,Loop,luminance,max,min,mix,normalize,normalLocal,normalViewGeometry,positionLocal,property,roughness,select,sign,sin,smoothstep,step,texture,textureSize,varying,vec2,vec3,vec4} from 'three/tsl'
import {resolveEdges,verge} from './edges/shader.js'
import {FRINGE,linesOf,settle} from './edges/laid.js'
import {SheenMaterial,type Light} from '../../render/gpu/lit.js'
import {among,ownTexture,ownTriple,steady,unevenness} from '../../render/gpu/nodes.js'
import {openings} from '../../render/gpu/openings.js'
import {facetPosition,facetSurface} from './rock/facets.js'
import {underLamps} from '../../render/gpu/lamplight.js'
import {lightFrom} from '../../render/gpu/surroundings.js'
import {snowFill,streetSnow} from '../../render/street-snow.js'
import {JOINT,crushed,sink,sweep,untouched,snowedIn} from '../../render/cleared-snow.js'
import {cleared,thawed} from '../../render/winter-day.js'
import {HOLLOW,earthPool,grainLight,groundStreak,mirrored,slopeOf,soaked,standing,wetPaving,street as streetProbe} from '../../render/rainlight/shaders.js'
import {HOLDS} from '../../render/water/field.js'
import {begins,damped,firstDrops,shines} from '../../render/water/onset.js'
import {real as realWater,waterAt} from '../../render/water/seen.js'
import {settledAt} from '../../render/stir/settled.js'
import {finelySeen,viewsShown} from '../../render/rainlight/around.js'
import {rockLook,rockPainter} from './rock/shader.js'
import {ironAmong,carriageway} from './road.js'
import {layStones,slabFate,streetWay} from './stones.js'
import {dividing,fallenLeaves,flushSetts,frontSky,graniteOf,gutterDirt,kerbStones} from './kerb.js'
import {LAWN_METRES,PATHS,RING,SIDES,WEAR_METRES,wearTexture} from '../../render/wear.js'
import {BALD,CLIMB,LEVEL,SHEER,TREAD,WALKS,baldness,dryness,patchAt,skyOnGrass,lampOnGrass,turfTone,wayUpAt} from '../flora/sward.js'
import {barkChips,bedAfar,compost,stoneDust} from './mulch.js'
import {bareEarth} from './earth.js'
import {ages} from '../../render/standing.js'
import {agedGround} from '../years/ground.js'
import {addLamplight,addStreaks} from '../../render/lamplight.js'
import {createAir} from '../../render/sky.js'
import {storm} from '../../render/storm.js'
import {SPLASHED,steeped,waterline} from '../../render/waterline.js'
import type {SkyUniforms} from '../../render/weather.js'
import {ASPHALT,MEAN,METRES,SLAB,SNOW,askew,scan,scanEdition,scanSlope,scanned,setts,widened,tyrePaths} from '../../render/materials.js'
import {SUNKEN,hollowAt} from '../../render/hollows.js'

type F=Node<'float'>
type V2=Node<'vec2'>
export type GroundUniforms=SkyUniforms&{grains:{value:Texture};autumn:F;/** From 0 in June to 1 in the drought of August. */late:F;rcHigh:Node<'bool'>;rcRockTier:F}
/** The kinds of ground. Each is one shader that all its tiles share. */
export type GroundKind='edges'|'coarse'|'facets'|'far'

/** A tile of ground. Its fields are what the shared shader reads of it. */
export class GroundMaterial extends SheenMaterial {
  edges:Texture|null=null
  rock:Texture|null=null
  rockAt:Vector3|null=null
  /** Lit windows show in it. */
  readonly gleams=true
  /** `origin` holds the corner in metres and the texels to a metre. */
  constructor(readonly land:Texture,readonly origin:Vector3,shape:(light:Light)=>void){super(shape)}
}

const one=float(1),two=vec2(1),fadeDistance=96
/** Metres over which the ground outside the survey takes over. */
export const transition=4
const stand=(format:typeof RedFormat|typeof RGFormat|typeof RGBAFormat,linear=false)=>{
  const map=new DataTexture(new Uint8Array(4),1,1,format)
  if(linear)map.minFilter=map.magFilter=LinearFilter
  map.needsUpdate=true
  return map
}
const as4=(map:TextureNode)=>map as unknown as Node<'vec4'>
const span=(map:TextureNode)=>vec2(textureSize(map,int(0)) as unknown as Node<'uvec2'>)
const part=(v:Node<'vec4'>,i:Node<'int'>)=>(v as unknown as {element(i:Node<'int'>):F}).element(i)
const hold=(name:string)=>property('float',name)

// What the paint tells the light.
const look={loose:hold('groundLoose'),rough:hold('groundRough'),spec:hold('groundSpec'),moisture:hold('groundMoisture'),wet:hold('groundWet'),patina:hold('groundPatina'),
  granite:hold('groundGranite'),binder:hold('groundBinder'),flood:hold('groundFlood'),near:hold('groundNear'),snow:hold('groundSnow'),drift:hold('groundDrift'),ice:hold('groundIce'),
  // Below a film of rain: its share, the brightness and joint of a stone, and grain.
  soaked:hold('groundSoaked'),dried:hold('groundDried'),held:hold('groundHeld'),tone:hold('groundTone'),recess:hold('groundRecess'),speck:hold('groundSpeck'),scatter:hold('groundScatter'),grain:hold('groundGrain'),
  /** The share of cast iron, on the lids in a street. */
  iron:hold('groundIron'),
  /** The share of the sun that a kerb keeps off, and the share of its stone. */
  shaded:hold('groundShaded'),kerb:hold('groundKerb'),/** The share of its upright side. */front:hold('groundFront'),/** Whether the sun comes to the street there. */reached:hold('groundReached'),
  /** Which way the face of a stone leans, in the world, and how smooth tar makes a place. */
  lean:property('vec2','groundLean'),/** What the light of the shade takes off the colour of a single stone. */even:property('vec3','groundEven'),/** The water that stands there: metres deep, how it leans, and how much of the place it has to say. */water:property('vec4','groundWater'),/** How it foams. */foam:hold('groundFoam'),/** How far the first rain has closed to a film that shines. */closes:hold('groundCloses'),/** What the first drops leave of the light of the stone. */damp:hold('groundDamp'),
  /** How much wheels have polished a carriageway, and below zero elsewhere. */worn:hold('groundWorn'),tar:hold('groundTar'),/** How far rain closes over the stones of asphalt. */closed:hold('groundClosed'),
  /** The share of the sky that what stands on the ground leaves to it. */
  contact:hold('groundContact'),/** The share of grass. */grass:hold('groundGrass'),
  /** On a cleared street: how much snow lies at this very place, and how wet it is beside it. */
  cover:hold('groundCover'),wetness:hold('groundWetness')}

/** What a kerb leaves of the sun. The light of a lamp comes from elsewhere, so only the sun loses it. */
export const pastKerb=(shadow:Node<'vec3'>)=>shadow.mul(one.sub(look.shaded))

/** What cloud leaves of the colour of asphalt, setts and track beds. */
const DULL=initialLevel.passes===3?1:.46
/** What a road of roughness .58 mirrors when seen along the ground, by the formula that Three has for the sun: half of it comes from less than .13 to the side
 * and a fifth from beyond .4, and most from .14 to .9 above the horizon. Each look is about a third as wide as it is `tall`. */
const STREET_LOOKS=[{aside:0,up:.4,tall:.75,part:.5},{aside:-.38,up:.5,tall:1.1,part:.25},{aside:.38,up:.5,tall:1.1,part:.25}] as const
/** How rough wet slabs and setts are. */
const FILM=.24
export function createGround(u:GroundUniforms){
  const {sunBright,sunlight,skyMid,autumn,rcHigh:high,rcRockTier:tier}=u
  // Where streets are cleared, snow and water are not the season of the whole picture but what lies at one place.
  const [snow,rain]=cleared?[look.cover,look.wetness]:[u.snow,u.rain]
  // After rain the raised parts dry first, and water stays longest in the hollows.
  const water=smoothstep(0,.35,rain),dried=one.sub(look.held).mul(.45)
  // The water is gone long before the stone is light.
  const left=()=>one.sub(initialLevel.compact?look.dried:smoothstep(0,.5,look.dried))
  const grains=texture(u.grains.value),worn=texture(wearTexture())
  const {noise,cloudSun}=createAir(u,u.grains.value)
  const land=ownTexture<GroundMaterial>(stand(RedFormat),m=>m.land)
  const edges=ownTexture<GroundMaterial>(stand(RGBAFormat),m=>m.edges!)
  const origin=ownTriple<GroundMaterial>(m=>m.origin)
  const rock={tier,map:ownTexture<GroundMaterial>(stand(RGFormat,true),m=>m.rock!),at:ownTriple<GroundMaterial>(m=>m.rockAt!)}

  // The compiler marks ponds and upper rivers with 255, outside the palette.
  const inland=(id:F)=>id.greaterThan(254.5)
  const swatch=(id:F)=>select(inland(id),vec3(.055,.098,.088),groundTint(min(id,31)))
  const material=(at:Node<'ivec2'>)=>floor(as4(land.load(at)).r.mul(255).add(.5))
  const chance=(uv:V2)=>as4(texture(u.grains.value,floor(uv).add(.5).div(256)).level(float(0))).y
  // The same noise inside a branch, where a read cannot tell how large a pixel is.
  const across=property('vec2','groundAcross'),down=property('vec2','groundDown')
  const grown=(p:V2,scale:number,shift:V2|F|number=0)=>as4((grains.sample(p.mul(scale).add(shift).div(256)) as unknown as TextureNode).grad(across.mul(scale/256),down.mul(scale/256))).x
  const perimeter=(p:V2,noise=(p:V2,scale:number)=>grown(p,scale))=>{
    const variation=noise(p,.012).mul(.35).add(.82)
    return mix(vec3(.167,.208,.126).mul(variation),vec3(.77,.8,.82),u.snow.mul(.64)).mul(noise(p,.08).mul(.36).add(.78))
  }
  /** `trodden` of the wear rules, for a place in metres. */
  function trodden(p:V2,dim:V2){
    // How much of a place is paved goes over from one square of the map to the next. A plain yes or no wore lawns down in square steps.
    const paved=(places:typeof RING)=>places.reduce((sum,[x,z])=>{
      const at=clamp(p.add(vec2(x,z)).sub(origin.xy).mul(origin.z).add(.5),vec2(0),dim.sub(2)).toVar(),f=fract(at).toVar()
      const ids=floor((land.sample(floor(at).add(1).div(dim)) as unknown as TextureNode).gather().mul(255).add(.5)) as unknown as Node<'vec4'>
      const four=ids.toVar(),on=PATHS.reduce((all,id)=>all.add(step(abs(four.sub(id)),vec4(.5))),vec4(0) as Node<'vec4'>)
      return sum.add(dot(on,vec4(f.x.oneMinus().mul(f.y),f.x.mul(f.y),f.x.mul(f.y.oneMinus()),f.x.oneMinus().mul(f.y.oneMinus()))))
    },float(0) as F)
    const share=paved(RING.slice(0,SIDES)).toVar()
    If(share.greaterThan(1),()=>{share.assign(share.add(paved(RING.slice(SIDES))).mul(smoothstep(1,2,share)))}).Else(()=>{share.assign(0)})
    return share.div(RING.length)
  }
  function stoneJoint(p:V2,pixel:V2,size:V2,width:F){
    const g=p.div(size).toVar(),dd=pixel.div(size).toVar()
    const f=fract(vec2(g.x.add(fract(floor(g.y).mul(.5))),g.y)).toVar(),edge=min(f,two.sub(f)).mul(size)
    const seam=two.sub(smoothstep(vec2(width.mul(.42)),max(vec2(width),size.mul(dd)),edge)).toVar()
    return max(seam.x,seam.y).mul(one.sub(smoothstep(.055,.4,max(dd.x,dd.y))))
  }
  // Filter each joint across its projected pixel width. The stone colour
  // also needs filtering when several rows fit in one pixel.
  function paving(cell:V2,size:V2,pixel:V2,width:F,grain:F,variation:F,near:F,sawn:F){
    const footprint=pixel.div(size),span=max(footprint.x,footprint.y).toVar()
    const mean=vec3(one.sub(width.mul(.82).mul(one.div(size.x).add(one.div(size.y))))).toVar()
    const colour=mean.toVar(),recess=float(0).toVar()
    If(span.lessThan(1).and(near.greaterThan(0)),()=>{
      const face=fract(cell).sub(.5).toVar(),margin=float(.5).sub(abs(face)).mul(size).toVar()
      const edge=margin.add(width.mul(.28).mul(grain.sub(.5))).toVar(),aa=max(pixel,vec2(.001)).toVar()
      const joint=clamp(width.mul(.62).sub(edge).div(aa).add(.5),vec2(0),min(vec2(width.mul(1.24)).div(aa),two)).toVar()
      const resolved=one.sub(smoothstep(.14,1,span)).toVar()
      // A pixel straddling a joint should not flip between two full stone colours.
      const coverage=min(margin.mul(2).div(aa),two),weight=coverage.x.mul(coverage.y).toVar()
      const tone=as4(grains.load(ivec2(fract(floor(cell).div(256)).mul(256)))).gb.sub(.5).toVar()
      recess.assign(resolved.mul(max(joint.x,joint.y)))
      look.tone.assign(resolved.mul(weight).mul(tone.x).add(.5))
      // Setts are split stone with round shoulders. Sawn slabs only lose their sharp edge.
      const shoulder=two.sub(smoothstep(vec2(0),aa.add(mix(.034,.012,sawn)),edge))
      const slope=sign(face).mul(shoulder).mul(mix(.62,.2,sawn)).add(face.mul(mix(.34,0,sawn))).add(tone.mul(mix(.17,.022,sawn)))
      // A film of water levels the stones, and keeps the long streak below a lamp.
      look.lean.assign(slope.mul(resolved).mul(near).mul(one.sub(rain.mul(one.sub(snow)).mul(.7))))
      const stone=vec3(variation.mul(tone.x).add(1)).add(vec3(.115,.029,-.074).mul(tone.y))
      colour.assign(mix(mean,mix(vec3(1),stone,weight).mul(one.sub(max(joint.x,joint.y).mul(.68))),resolved))
    })
    return {colour,recess}
  }

  // Reconstruct smooth diagonal/organic edges on coarse (factor=1) off-route tiles
  // instead of 1-metre nearest-neighbour staircases.
  function smoothEdges(groundUV:V2,dim:V2,first:F,p:V2,reach:F){
    const cell=groundUV.add(.5).toVar(),i0=ivec2(clamp(floor(cell),vec2(0),dim.sub(2))).toVar(),f=fract(cell).toVar()
    const at=(x:number,y:number)=>material(i0.add(ivec2(x,y))).toVar()
    const ids=[at(0,0),at(1,0),at(0,1),at(1,1)]
    const id=first.toVar(),second=first.toVar(),blend=float(0).toVar(),occlusion=float(0).toVar(),curb=float(1).toVar()
    If(ids[0].notEqual(ids[1]).or(ids[0].notEqual(ids[2])).or(ids[0].notEqual(ids[3])),()=>{
      // Organic domain warp on natural boundaries (grass/woods/rock/gravel); keep
      // paved/road-to-road edges crisp and straight.
      const natural=ids.map(i=>i.lessThan(5.5).or(among(i,9,14,15))).reduce((a,b)=>a.and(b)).toVar()
      const fw=f.toVar()
      If(natural,()=>{
        const warp=grains.sample(p.mul(.42/256)).gb.sub(.5).mul(.34).add(grains.sample(p.mul(1.7/256)).rg.sub(.5).mul(.12))
        fw.assign(clamp(f.add(warp),0,1))
      })
      const share=ids.map(()=>float(0).toVar())
      const cast=(m:F,k:F)=>{
        If(m.equal(ids[0]),()=>{share[0].addAssign(k)}).ElseIf(m.equal(ids[1]),()=>{share[1].addAssign(k)})
          .ElseIf(m.equal(ids[2]),()=>{share[2].addAssign(k)}).ElseIf(m.equal(ids[3]),()=>{share[3].addAssign(k)})
      }
      If(reach.lessThan(150),()=>{
        const g1=two.sub(fw),g2=fw.mul(fw).toVar(),g3=g2.mul(fw).toVar()
        const spline=(v:F,a:F,b:F,c:F)=>vec4(v.mul(v).mul(v),c.mul(3).sub(b.mul(6)).add(4),c.mul(-3).add(b.mul(3)).add(a.mul(3)).add(1),c).div(6).toVar()
        const wx=spline(g1.x,fw.x,g2.x,g3.x),wy=spline(g1.y,fw.y,g2.y,g3.y)
        // C2 cubic B-spline over the 4x4 neighbourhood turns discrete 1 m grid steps
        // on curved off-route roads and paths into smooth continuous curves.
        const lim=ivec2(dim).sub(1)
        Loop(16,({i})=>{
          const x=int(i).mod(int(4)).toVar(),y=int(i).div(int(4)).toVar()
          const m=material(ivec2(clamp(vec2(i0.add(ivec2(x.sub(1),y.sub(1)))),vec2(0),vec2(lim)))).toVar()
          cast(m,part(wx,x).mul(part(wy,y)).toVar())
        })
      }).Else(()=>{
        // Beyond 150 m a 1 m texel is near sub-pixel; 4-corner bilinear weights
        // save 12 loads per edge pixel with identical distant silhouette.
        const g=two.sub(fw)
        cast(ids[0],g.x.mul(g.y))
        cast(ids[1],fw.x.mul(g.y))
        cast(ids[2],g.x.mul(fw.y))
        cast(ids[3],fw.x.mul(fw.y))
      })
      const best=share[0].toVar(),runner=float(0).toVar()
      id.assign(ids[0])
      second.assign(ids[0])
      for(const i of [1,2,3])If(share[i].greaterThan(best),()=>{
        runner.assign(best)
        second.assign(id)
        best.assign(share[i])
        id.assign(ids[i])
      }).ElseIf(share[i].greaterThan(runner),()=>{
        runner.assign(share[i])
        second.assign(ids[i])
      })
      // Feather the narrow transition band so coarse boundaries read smoothly.
      If(second.notEqual(id),()=>{
        blend.assign(one.sub(smoothstep(0,select(natural,.18,.06),best.sub(runner))).mul(.5))
        // Synthesize subtle kerb gutter AO and raised sidewalk lip on off-route streets.
        const road=(i:F)=>among(i,7,8,22,24,25),walk=(i:F)=>among(i,6,10,11,12,13,19,23)
        If(road(id).and(walk(second)),()=>{occlusion.assign(blend.mul(.61))})
          .ElseIf(walk(id).and(road(second)),()=>{curb.assign(blend.mul(.45).add(1))})
      })
    })
    const turf=select(verge(id,second),blend,0)
    return {turf,id,occlusion,curb,second,blend,drainage:occlusion.mul(4),kerb:undefined}
  }

  /** Metres that the ground rises to the metre. Its normals leave out the drop beside a wall, so there the face that is drawn decides, as for the blades. */
  function steepness(world:Node<'vec3'>){
    const face=cross(dFdx(world),dFdy(world)).toVar(),drawn=length(face.xz).div(max(abs(face.y),1e-9)).toVar(),lit=length(normalLocal.xz).div(max(normalLocal.y,.2)).toVar()
    return select(drawn.greaterThan(lit.mul(1.5).add(.4)).and(drawn.lessThan(SHEER)),drawn,lit).toVar()
  }
  const nearPaint=(kind:Exclude<GroundKind,'far'>)=>Fn(()=>{
    const {rough,spec,moisture,wet,patina,near,snow:lies}=look
    look.wetness.assign(u.rain)
    const world=positionLocal.toVar(),p=world.xz.toVar()
    // Every patch goes white at a moment of its own. In winter all of them are.
    const turn=noise(p.mul(.9)).mul(.45).add(noise(p.mul(.11)).mul(.35)).add(noise(p.mul(7.3)).mul(.2)).mul(.7)
    look.cover.assign(smoothstep(turn,turn.add(.3),u.snow))
    const reach=finelySeen(distance(cameraPosition,world)).toVar()
    const rise=initialLevel.passes===3?steepness(world):float(0)
    // Only the tiles of mapped streets know how far it is to a kerb.
    const stones=initialLevel.passes===3&&kind==='edges'
    const painter=rockPainter(u.grains.value,rock,kind==='facets'?facetSurface:{pattern:positionLocal,face:normalLocal,loose:float(0)})
    const rawUV=p.sub(origin.xy).mul(origin.z).toVar(),dim=span(land).toVar()
    const groundUV=clamp(rawUV,vec2(0),dim.sub(2)).toVar()
    const found=material(ivec2(floor(groundUV.add(1)))).toVar()
    const {id,second,blend,occlusion,curb,drainage,turf,kerb}=kind==='edges'?resolveEdges(land,edges,groundUV,found,stones?cleared?bool(true):snow.lessThan(.01):undefined):smoothEdges(groundUV,dim,found,p,reach)
    across.assign(dFdx(p))
    down.assign(dFdy(p))
    // Stones and surfaces meet along lines that were traced as the tile loaded.
    const lines=stones?linesOf(edges,int(dim.x)):undefined,cutLine=float(0).toVar(),beside={away:float(-1).toVar(),along:float(0).toVar(),way:vec2(1,0).toVar()}
    if(lines&&kerb){
      const creep=grown(p,1.3).mul(.03).add(grown(p,41).sub(.4).mul(.03)).max(0)
      const {joint,line}=settle(lines,groundUV.div(origin.z),{id,second,blend,turf,drainage,kerb},origin.z,across,down,creep)
      cutLine.assign(joint)
      If(line.known.and(line.level.not()),()=>{
        beside.away.assign(line.away)
        beside.along.assign(line.along)
        beside.way.assign(line.way)
      })
    }
    if(ages())agedGround({id,second,blend,p,height:world.y,slope:length(normalLocal.xz).div(max(normalLocal.y,.2)),grown})
    // Under continuous snow, small earth beds take the surrounding
    // paving's snow cover. The trunk already casts a soft contact shadow.
    If(snow.greaterThan(.5).and(id.equal(0)).and(reach.lessThan(32)),()=>{
      const around=(x:number,y:number)=>{
        const at=groundUV.add(vec2(x,y).mul(origin.z.mul(1.67)))
        return material(ivec2(floor(clamp(at,vec2(0),dim.sub(2)).add(1))))
      }
      // Two corners can land on the cycleway beside the pavement.
      const a=around(-1,-1).toVar(),b=around(1,-1).toVar(),c=around(-1,1).toVar(),d=around(1,1).toVar()
      const paving=min(min(a,b),min(c,d)).toVar()
      const same=(sample:F)=>sample.equal(paving).or(sample.equal(24))
      If(among(paving,6,10,11,12).and(same(a)).and(same(b)).and(same(c)).and(same(d)),()=>{
        id.assign(paving)
        blend.assign(0)
      })
    })
    rough.assign(.88)
    spec.assign(0)
    look.lean.assign(vec2(0))
    look.drift.assign(1)
    look.ice.assign(0)
    look.tar.assign(0)
    if(initialLevel.passes===3)look.closed.assign(0)
    look.iron.assign(0)
    look.shaded.assign(0)
    look.kerb.assign(0)
    look.front.assign(0)
    look.reached.assign(0)
    look.flood.assign(0)
    look.grass.assign(0)
    look.dried.assign(0)
    look.held.assign(rain)
    moisture.assign(0)
    look.tone.assign(.5)
    look.recess.assign(0)
    if(initialLevel.passes===3)look.even.assign(vec3(1))
    // Nobody paves a bank. Where the map lets a path run up one, the grass beside it goes on.
    if(initialLevel.passes===3)If(among(id,...WALKS).and(inverseSqrt(rise.mul(rise).add(1)).add(grown(p,2.3).sub(.5).mul(.05)).lessThan(LEVEL)),()=>{
      id.assign(0)
      second.assign(0)
      blend.assign(0)
      turf.assign(0)
    })
    painter.resolve(id,second,blend)
    const q=askew(p).toVar(),pixel=fwidth(q).toVar(),metre=fwidth(p).toVar()
    if(initialLevel.passes===3){look.water.assign(vec4(0));look.foam.assign(0);look.closes.assign(mix(1,shines(rain),begins));look.damp.assign(1)}
    const base=swatch(id).toVar()
    If(blend.greaterThan(0),()=>{base.assign(mix(base,swatch(second),blend))})
    near.assign(one.sub(smoothstep(27,initialLevel.deep?230:155,reach)))
    const vegetation=id.lessThan(3.5).or(id.equal(14)).toVar()
    const mineral=grains.sample(hollowAt(p).mul(SUNKEN/256)).rgb.toVar()
    const speck=noise(p.mul(6.2)).toVar(),scatter=noise(p.mul(.049)).toVar()
    patina.assign(mineral.r)
    // Bend the repeating aggregate with metre-scale noise. Keep derivatives
    // continuous across material boundaries, including grass alongside roads.
    const fineUV=p.mul(83/256).toVar()
    If(high,()=>{fineUV.addAssign(mineral.gb.sub(.5).mul(12/256))})
    const dx=dFdx(fineUV).toVar(),dy=dFdy(fineUV).toVar()
    const size=vec2(1).toVar(),slab=among(id,6,10,12,16,19).toVar(),sett=among(id,11,13,17,22).toVar(),asphalt=among(id,7,8,23,24).toVar()
    const loose=among(id,5,9,15,20).toVar()
    look.loose.assign(select(loose,1,0))
    const walked=select(among(id,7,8,13,22,24,25),0,1),paved=slab.or(sett).or(asphalt).or(id.equal(25)).toVar()
    if(initialLevel.passes===3){
      look.worn.assign(-1)
      If(u.night.greaterThan(.01).and(rain.greaterThan(.1)).and(walked.lessThan(.5)).and(reach.lessThan(20)),()=>{look.worn.assign(tyrePaths(p,across,down).mark)})
    }
    const swept=cleared?untouched():undefined
    if(swept)If(u.snow.greaterThan(0).and(paved),()=>{
      sweep(swept,{p,across,down,reach,pavement:walked,own:id.equal(25),rails:id.equal(22),sun:u.sunDir,...initialLevel.passes===3?{dusted:settledAt(streetProbe.image,p)}:{}})
      // The film lifts whatever lies below a lamp, and dirty slush would come out white.
      if(initialLevel.passes===3)for(const tone of [swept.tone,swept.clean])tone.mulAssign(u.night.mul(swept.dirt).mul(-.34).add(1))
      // From here on bare stone is as bare as in autumn, with its own joints, water and mirrors.
      look.cover.assign(swept.cover.mul(u.snow.mul(40).min(1)))
      // Stones that will come through the rim are soaked, and what follows has to know that before it knows the stones.
      const bare=look.cover.oneMinus()
      look.wetness.assign(u.rain.mul(initialLevel.passes===3?select(swept.known.greaterThan(.5).and(swept.high.lessThan(.02)),1,bare):bare))
    })
    // A filtered texel spans about 4 mm of tar or gravel. Coarser noise
    // mixed into this layer would obscure the edges of the scanned chips.
    const scale=select(asphalt,245/83,select(loose,select(id.equal(5),170/83,46/83),select(high.and(vegetation),26/83,1))).toVar()
    const fines=as4((grains.sample(fineUV.mul(scale)) as unknown as TextureNode).grad(dx.mul(scale),dy.mul(scale))).rgb.toVar()
    const g=fines.r,stain=clamp(scatter.mul(.5).add(patina.mul(.5)),0,1).toVar()
    const wear=mix(mix(.71,1.31,g),mix(.795,1.23,speck),.39).toVar()
    const albedo=base.toVar(),recess=float(0).toVar()
    const loosely=()=>({p,footprint,sun:u.sunDir.xz.div(max(length(u.sunDir.xz),.001)),grown:(at:V2,scale:number,shift?:number)=>grown(at,scale,shift),lot:(cell:V2)=>as4(grains.load(ivec2(fract(floor(cell).div(256)).mul(256))))})
    const packed=float(0).toVar(),powder=float(0).toVar(),dirt=float(0).toVar(),polish=float(0).toVar(),gutter=float(0).toVar()
    // On Ultra one function paints all asphalt, here and on the decks of bridges. The rest of this shader then keeps off it.
    const road=initialLevel.passes===3?carriageway():null,driven=initialLevel.passes===3?among(id,7,23,24):id.equal(7)
    // On Ultra the setts are made in ground/stones.ts, and all paving follows its street.
    const way=initialLevel.passes===3?streetWay():null,grid=way?.at??q,gridX=way?vec2(0).toVar():across,gridY=way?vec2(0).toVar():down,gridPixel=way?vec2(1).toVar():pixel
    /** The same, but not where that function paints. */
    const elsewhere=(place:Node<'bool'>)=>road?place.and(driven.not()):place
    If(high,()=>{
      wear.assign(g.sub(.5).mul(.38).add(speck.sub(.5).mul(.095)).add(1))
      albedo.mulAssign(scatter.sub(.5).mul(.11).add(1))
    })
    // Gentle moving cloud-shadow dappling on partly cloudy daylight frames (all tiers).
    const partly=smoothstep(.08,.45,u.cloud).mul(one.sub(smoothstep(.72,.96,u.cloud))).mul(sunBright).toVar()
    If(partly.greaterThan(.01),()=>{
      const drift=p.mul(.0016).add(vec2(.0028,.0011).mul(u.t.mul(max(.35,u.wind))))
      albedo.mulAssign(one.sub(partly.mul(.13).mul(smoothstep(.34,.68,grains.sample(drift).r))))
    })
    look.granite.assign(select(among(id,11,13,17,22),1,0))
    look.binder.assign(select(asphalt,1,0))
    If(vegetation,()=>{
      const m=mineral.g.toVar(),turf=fines.r.toVar()
      // Unclassified verges should read as one surface from the tram.
      // Avoid metre-wide patches of bare soil and sub-pixel grain at a distance.
      If(high.not(),()=>{
        m.assign(grown(p,.71,speck.mul(.22)))
        turf.assign(grown(p,26))
      })
      If(id.equal(0),()=>{
        albedo.assign(base.mul(mix(vec3(.77,.90,.68),vec3(1.08,1.11,.84),stain)))
        albedo.mulAssign(m.sub(.5).mul(.16).add(turf.sub(.5).mul(.28)).mul(near).add(1))
      }).Else(()=>{
        // Under the trees moss and blueberry share the floor with brown needles.
        const litter=smoothstep(.4,.74,patina.mul(.6).add(speck.mul(.4)))
        const bed=select(id.equal(2),mix(vec3(.082,.112,.036),vec3(.116,.092,.058),litter),base).toVar()
        albedo.assign(mix(bed.mul(vec3(.77,.84,.71)),bed.mul(vec3(1.33,1.15,.88)),stain))
        albedo.mulAssign(mix(.80,1.17,m).mul(mix(1,mix(.72,1.26,turf),near)))
      })
      const dry=smoothstep(.35,.76,m.mul(.48).add(patina.mul(.32)).add(speck.mul(.20)))
      albedo.mulAssign(mix(vec3(.77,.91,1.01),vec3(1.07,1.01,.86),dry))
      If(high,()=>{albedo.mulAssign(near.mul(turf.sub(.5).mul(.11).add(fines.g.sub(.5).mul(.24))).add(1))})
      If(id.equal(1),()=>{
        // Short grass bends into tufts. The same filtered blade field
        // changes its colour and the angle it presents to the light.
        const tuft=grown(q,4.7,patina.mul(.8)).sub(.5).toVar()
        const tips=fines.b.sub(fines.g).mul(one.sub(smoothstep(4,16,reach)))
        const blades=turf.sub(.5).mul(.29).add(tuft.mul(.36)).add(tips.mul(.6))
        albedo.mulAssign(vec3(.66,.70,.47).mul(blades.mul(near).add(1)))
        look.lean.assign(vec2(tuft.add(tips),turf.sub(.5)).mul(.64).mul(near).mul(one.sub(snow)))
      })
      if(!initialLevel.compact)If(high.and(among(id,2,3)),()=>{
        // Dry crowns of grass stand above a cooler mat. Keep their colour
        // in clumps large enough to see across the verge from a moving cab.
        const patch=mineral.b.mul(.57).add(scatter.mul(.43)).toVar()
        const crown=smoothstep(.33,.69,patch.add(speck.sub(.5).mul(.18))).toVar()
        const growth=mix(vec3(.48,.69,.66),vec3(1.34,1.19,.78),crown)
        const thatch=turf.sub(.5).mul(.61).add(fines.b.sub(.5).mul(.41))
        const rim=blend.mul(select(second.equal(9),1,.38)).mul(one.sub(stain.mul(.58)))
        albedo.mulAssign(mix(vec3(1),growth.mul(one.add(thatch)).mul(u.night.mul(.39).add(1)),near))
        albedo.assign(mix(albedo,vec3(.23,.158,.083).mul(stain.add(.56)),rim.mul(near)))
      })
      // The short grass beneath low shrubs continues the green verge.
      If(id.equal(3),()=>{albedo.mulAssign(mix(vec3(.61,.86,.96),vec3(1),autumn))})
      // Lit autumn turf loses the bright straw tips visible in sunlight.
      const straw=mix(vec3(1.55,.88,.68),vec3(.76,.72,.69),u.night)
      albedo.assign(mix(albedo,albedo.mul(straw),autumn))
      albedo.assign(mix(albedo,vec3(.865,.89,.93).mul(patina.mul(.23).add(.87)),snow))
    }).Else(()=>{
      albedo.mulAssign(mix(.83,1.16,stain).mul(wear))
      const a=float(1).toVar()
      // From the cab a pixel stretches along the street. The rail bed
      // and wheel paths stay several pixels wide after individual chips fade.
      const daylight=one.sub(snow).mul(one.sub(water)).mul(one.sub(u.night))
      const dry=select(among(id,7,13,22,24),daylight.mul(one.sub(smoothstep(29,45,reach))),0)
      const grain=dry.mul(one.sub(smoothstep(14,25,reach)))
      If(slab.or(sett),()=>{
        if(way){
          way.find(p)
          gridX.assign(way.into(across))
          gridY.assign(way.into(down))
          gridPixel.assign(abs(gridX).add(abs(gridY)))
        }
        size.assign(select(slab,way?select(id.equal(10),vec2(.45,.32),vec2(.32,.32)):select(id.equal(10),vec2(.72,.36),select(id.equal(6),vec2(.42,.42),vec2(.45,.3))),
          select(id.equal(13),vec2(.206,.115),vec2(.163,.129))))
        const straight=grid.div(size).toVar(),cell=vec2(straight.x.add(fract(floor(straight.y).mul(.5))),straight.y).toVar()
        const width=select(slab,way?.007:.012,.008).toVar()
        If(high,()=>{
          const stone=paving(cell,size,gridPixel,width,g,select(slab,.20,.36),near,select(slab,1,0))
          recess.assign(stone.recess)
          albedo.mulAssign(mix(vec3(1),stone.colour,near))
        }).Else(()=>{
          const tone=chance(cell).toVar()
          recess.assign(stoneJoint(q,pixel,size,width))
          look.tone.assign(tone)
          a.assign(select(slab,tone.mul(.267).add(.861).mul(one.sub(recess.mul(.6))),tone.mul(.54).add(.68).mul(one.sub(recess.mul(.53)))))
        })
        moisture.assign(select(slab,.22,.27))
      }).ElseIf(asphalt,()=>{
        // A broad change in binder age, with millimetre chips in the surface.
        // Leave the red cycleways and the lighter paved footpaths distinct.
        If(elsewhere(among(id,7,24)).and(scanned.greaterThan(0)).and(reach.lessThan(46)),()=>{
          const {mark,tread,close}=tyrePaths(p,across,down)
          const span=initialLevel.compact?max(close,dry):close
          polish.assign(mark.mul(span))
          // Rails embedded in asphalt sit in a lighter cast strip.
          // Keep the street's granite and grass beds intact.
          const strip=smoothstep(.04,.4,tread).mul(span).mul(select(u.snow.greaterThan(0),0,1))
          // On compact GPUs read the stain directly from the existing channel.
          if(initialLevel.compact){
            // The centre of the casting stays grey. Brake dust settles
            // under the shoulders and tar darkens its expansion joints.
            const dust=smoothstep(.52,.79,tread).mul(speck.mul(.32).add(.84))
            const concrete=mix(vec3(.116,.123,.131),vec3(.073,.068,.064),dust)
            const joint=smoothstep(.78,.96,tread)
            const casting=vec3(.157,.151,.139).mul(tread.mul(.54).add(.71)).mul(one.sub(smoothstep(.65,.94,tread).mul(.54)))
            base.assign(mix(base,mix(casting,concrete.mul(one.sub(joint.mul(.16))),dry),strip))
          }else{
            const dust=smoothstep(.40,.79,tread).mul(speck.mul(.32).add(.84))
            const concrete=mix(vec3(.165,.154,.139),vec3(.058,.041,.032),dust)
            base.assign(mix(base,concrete.mul(one.sub(smoothstep(.8,.96,tread).mul(.32))),strip))
          }
        })
        gutter.assign(clamp(one.sub(curb).mul(3).add(occlusion.mul(4)).add(drainage.mul(.63)),0,1).mul(near))
        const grit=fines.b.sub(fines.g).mul(.89).mul(one.sub(smoothstep(.008,.04,max(metre.x,metre.y))))
        albedo.assign(base)
        // Rubber polishes the aggregate pale on a dry street. Water
        // lies deepest in those same tracks and darkens them first.
        const scoured=select(id.equal(7),dry,0)
        const wheel=mix(polish.mul(-.61),smoothstep(.049,.54,polish).mul(.11),scoured)
        a.assign(grit.add(1).mul(wheel.add(1)).mul(gutter.mul(speck.mul(.66).sub(.53)).add(1)))
        if(road)If(driven,()=>{
          road.lay({base,p,x:across,y:down,reach,speck,patina,scatter,drift:mineral.gb,fines,gutter,water,snow,night:u.night,tyres:select(id.equal(7),1,0)})
          polish.assign(road.polish)
          look.iron.assign(road.iron)
          if(swept){
            const left=smoothstep(.35,.6,road.warm).oneMinus()
            swept.cover.mulAssign(left)
            swept.high.assign(mix(-.03,swept.high,left))
            look.cover.assign(swept.cover.mul(u.snow))
          }
          albedo.assign(road.albedo)
          // Chewing gum lies on every pavement, trodden flat and black.
          If(id.equal(23).and(reach.lessThan(18)).and(snow.lessThan(.1)),()=>{
            const square=p.div(.31).toVar(),own=floor(square).toVar(),lot=chance(own).toVar()
            const off=fract(square).sub(.5).sub(vec2(chance(own.add(5)),chance(own.add(11))).sub(.5).mul(.7)).mul(.31)
            const spot=lot.mul(.012).add(.009).sub(length(off.mul(vec2(1,lot.mul(.5).add(.8))))).div(max(metre.x,metre.y).max(.002)).add(.5).clamp(0,1)
            albedo.mulAssign(spot.mul(select(fract(lot.mul(17.3)).greaterThan(.45),1,0)).mul(smoothstep(11,18,reach).oneMinus()).mul(-.42).add(1))
          })
        })
        If(elsewhere(near.greaterThan(0)),()=>{
          // The wear map includes sealed utility cuts. Keep both layers
          // inside carriageway asphalt and clear of the kerb profile.
          const age=smoothstep(.24,.56,scatter.mul(.7).add(patina.mul(.3)))
          const old=mix(age,age.mul(.31).add(.69),dry)
            .mul(one.sub(smoothstep(.01,.35,max(drainage,blend)))).toVar()
          If(id.equal(7).and(old.greaterThan(.01)),()=>{
            const aged=(uv:V2,u:V2,v:V2)=>as4((worn.sample(uv.div(WEAR_METRES)) as unknown as TextureNode).grad(u.div(WEAR_METRES),v.div(WEAR_METRES))).rg
            const turn=(v:V2)=>vec2(v.x.mul(.56).sub(v.y.mul(.47)),v.x.mul(.47).add(v.y.mul(.56)))
            const one=aged(p,across,down).toVar(),two=aged(turn(p),turn(across),turn(down)).toVar()
            const drawn=max(one.x,two.x.mul(.8)).toVar()
            // Close by, a texel is wider than a crack. Keep only its dark middle there.
            const line=mix(smoothstep(.23,.61,drawn),min(1,drawn.mul(1.4)),smoothstep(.006,.03,max(length(across),length(down)))).mul(old).toVar()
            const mended=one.y.sub(128/255).add(two.y.sub(128/255).mul(dry).mul(.67)).mul(old).clamp(-.31,.27).toVar()
            const oil=smoothstep(.49,.81,patina.mul(.67).add(speck.mul(.14)).add(mineral.g.mul(.19))).mul(mix(polish,polish.oneMinus(),dry))
            // Old tar is worn grey by the tyres. It shows by its smooth skin more than by its colour.
            a.mulAssign(mended.mul(.8).add(1).mul(line.mul(-.3).add(1)).mul(oil.mul(-.16).add(1)))
            look.tar.assign(max(line.mul(.45),clamp(mended.mul(-1.6),0,.5)))
          })
        })
        if(road)look.closed.assign(select(driven,road.closed,max(look.tar,smoothstep(.35,.95,gutter).mul(.9))))
        look.tar.assign(road?select(driven,road.tar,max(look.tar,polish.mul(.36))):max(look.tar,polish.mul(.36)))
        moisture.assign(.67)
      }).ElseIf(id.equal(25),()=>{
        // A cast track bed gets broad aggregate mottling and a small paste sheen.
        a.assign(mix(.96,1.04,patina))
        If(high,()=>{a.mulAssign(fines.b.sub(.5).mul(.21).add(1))})
        moisture.assign(.42)
      }).ElseIf(loose,()=>{
        // Metro formation is packed as stony soil. Let its crushed stone
        // continue between the sleepers and down the banks. The finer sand
        // and path gravel keep their map colours.
        const bed=among(id,15,20),sand=id.equal(5)
        const chips=fines.g.sub(fines.r).toVar()
        const depth=select(sand,.38,select(bed,1.2,1.16)).mul(near).toVar()
        albedo.assign(mix(base,vec3(luminance(base)).mul(vec3(.47,.49,.51)),select(bed,.88,0)))
        a.assign(clamp(chips.mul(depth).add(speck.sub(.5).mul(.26)).add(.96),.28,1.82))
        look.lean.assign(fines.gb.sub(.5).mul(depth).mul(.78).mul(one.sub(snow)))
        If(id.equal(9),()=>{
          if(!initialLevel.compact)If(high,()=>{
            // Fine dust on compacted gravel, darker stones at its shoulder.
            const bank=blend.mul(select(second.lessThan(3.5),1,.36))
            const stone=smoothstep(.24,.74,mineral.b.mul(.7).add(speck.mul(.3))).sub(.5)
            albedo.mulAssign(vec3(.97,.91,.84).mul(one.add(stone.mul(.47)).sub(bank.mul(.8))))
          })
          // Compacted fine gravel between loose, rain-darkened patches.
          const pressed=smoothstep(.34,.67,mineral.b.mul(.65).add(speck.mul(.35))).mul(near)
          albedo.mulAssign(mix(vec3(.56,.51,.46),vec3(1.08,1.04,.98),pressed).mul(one.sub(water.mul(.31))))
          look.lean.mulAssign(one.sub(pressed.mul(.6)))
        })
      })
      // The scans of real stone, where they are here. They take the place of all that was drawn above, and leave the colour of the city.
      const detail=select(high,near,one.sub(smoothstep(19,53,reach))).toVar()
      const real=scanned.greaterThan(0).and(detail.greaterThan(0)).and(slab.or(sett).or(asphalt)).toVar()
      If(real,()=>{
        const seen=vec4(MEAN,MEAN,MEAN,1).toVar(),lean=vec2(0).toVar(),drawn=vec3(1).toVar()
        // Before the true mirror water fills the grain of a stone, and only its round shape is left.
        const filled=initialLevel.compact?undefined:select(viewsShown.greaterThan(0),water.mul(one.sub(snow)),0).toVar()
        const blunt=(v:V2,metres:number)=>filled?widened(v,filled.mul(metres)):v
        If(sett,()=>{
          if(way){
            const iron=ironAmong(p,across,down,reach,speck),stone=one.sub(iron.plate).toVar()
            const laid=layStones({way,p,x:across,y:down,speck,patina,small:select(id.equal(11),1,0),water,snow,kerb:lines&&beside,iron})
            seen.assign(vec4(mix(iron.metal,laid.colour,stone),laid.height))
            lean.assign(laid.lean.mul(stone))
            recess.assign(laid.joint.mul(stone))
            look.tone.assign(laid.tone)
            polish.assign(laid.polish.mul(stone))
            look.even.assign(mix(vec3(1),laid.even,stone))
            look.iron.assign(iron.plate)
            return
          }
          // Keep the narrow axis of a grazing footprint on the granite.
          const focus=initialLevel.compact?mix(.74,.38,grain):.74
          const stones=setts(q,across.mul(focus),down.mul(focus),filled?.mul(.032))
          seen.assign(stones.seen)
          lean.assign(stones.slope.mul(1.76))
          // Shade the lower shoulders as well as the gaps. A chipped
          // rim catches light just before the stone falls into the joint.
          recess.assign(one.sub(smoothstep(.18,.61,seen.w)))
          look.tone.assign(luminance(seen.rgb).mul(1.6))
          // Granite is red, grey and yellow. The scan has all of them, but pale, under a yellow cast that belongs to its own street.
          const light=luminance(seen.rgb).toVar()
          seen.rgb.assign(max(seen.rgb.div(vec3(1.057,1,.953)).sub(light).mul(mix(1.6,.5,recess)).add(light),0).mul(light.div(MEAN).max(.2).pow(.3)).mul(vec3(1.02,1,.97)))
          // Sand and shade fill the joints, whatever the colour of the stones.
          const rim=smoothstep(.49,.65,seen.w).mul(one.sub(smoothstep(.65,.78,seen.w)))
          seen.rgb.mulAssign(mix(1.13,.11,recess).add(rim.mul(.33)))
          // The highest faces on the tram bed polish smooth.
          polish.assign(select(id.equal(13),smoothstep(.48,.74,seen.w),0))
          if(initialLevel.compact)If(id.equal(24).and(dry.greaterThan(0)),()=>{
            // One filtered track sample covers both tyre rubber on the
            // crowns and the tar strip at the embedded rail.
            const {mark,tread}=tyrePaths(p,across,down)
            const crown=one.sub(recess).mul(smoothstep(.05,.69,mark)).mul(dry)
            const tar=smoothstep(.5,.8,tread).mul(dry)
            const bevel=dot(lean,u.sunDir.xz).clamp(-.28,.28)
            const joint=smoothstep(.28,.65,recess).mul(.56)
            seen.rgb.mulAssign(one.add(bevel.sub(joint).mul(grain)).mul(one.sub(crown.mul(.41))).mul(one.sub(tar.mul(.28))))
            polish.assign(max(polish,crown))
          })
          else If(high.and(among(id,13,22)).and(reach.lessThan(46)),()=>{
            // The same mapped wheel paths that compress snow scour the
            // tops of the setts. Grit remains lodged between the stones.
            const {mark,tread,close}=tyrePaths(p,across,down)
            const rolling=smoothstep(.03,.55,mark).mul(close).mul(one.sub(snow))
            const crown=one.sub(recess).mul(rolling)
            // In winter that channel holds footsteps.
            const bed=smoothstep(.16,.66,tread).mul(close).mul(one.sub(u.snow))
            const tar=smoothstep(.39,.8,tread).mul(close).mul(one.sub(u.snow)).mul(speck.mul(.4).add(.8)).toVar()
            const worn=mix(vec3(.96,.965,.97),vec3(.84,.85,.86),stain)
            seen.rgb.mulAssign(mix(vec3(1),worn,crown))
            seen.rgb.mulAssign(vec3(1).sub(bed.mul(.10)).sub(vec3(.5,.61,.66).mul(tar)))
            // The steel channels carry water along the worn edges. Keep
            // the raised middle of each stone proud of the wet film.
            seen.w.mulAssign(one.sub(tar.mul(.43)))
            lean.mulAssign(one.sub(crown.mul(.55)))
            polish.assign(max(polish,crown))
          })
        }).ElseIf(slab,()=>{
          // Each slab of the city shows one of the 36 in the scan, without its edge. The joints are the city's own.
          const row=grid.div(size),cell=vec2(row.x.add(fract(floor(row.y).mul(.5))),row.y).toVar(),own=floor(cell).toVar(),inner=.86/6
          const pick=floor(vec2(chance(own.add(3)),chance(own.add(51))).mul(6)),uv=pick.add(fract(cell).mul(.86).add(.07)).div(6)
          const x=gridX.div(size).mul(inner).toVar(),y=gridY.div(size).mul(inner).toVar(),layer=float(SLAB)
          seen.assign(scan(layer,uv,x,y))
          const face=fract(cell).sub(.5),edge=vec2(.5).sub(abs(face)).mul(size)
          const aa=max(gridPixel,vec2(.001)),span=max(aa.x.div(size.x),aa.y.div(size.y))
          const resolved=one.sub(smoothstep(.14,.68,span))
          // Small chips expose the pale cut edge above the shadowed seam.
          const bevel=two.sub(smoothstep(vec2(.004),aa.add(fines.r.mul(.012).add(.013)),edge))
          const shoulder=max(bevel.x,bevel.y).mul(resolved)
          const tilt=vec2(chance(own.add(7)),chance(own.add(9))).sub(.5)
          lean.assign(scanSlope(layer,uv,blunt(x,.0086),blunt(y,.0086)).mul(.47).add(sign(face).mul(bevel).mul(way?.2:.58).add(tilt.mul(.11)).mul(resolved)))
          // Dirt beds into the porous edge before the joint. On the high
          // side a worn strip exposes the pale stone under the surface.
          const rim=one.sub(smoothstep(.012,aa.x.add(.047),min(edge.x,edge.y))).mul(resolved)
          const dirt=rim.mul(speck.mul(.53).add(.18)).mul(one.sub(shoulder))
          const wear=shoulder.mul(way?.08:.49).add(1).mul(one.sub(recess.mul(way?.6:.91))).mul(one.sub(dirt))
          if(way){
            const {asphalt,tint}=slabFate(cell),soot=patina.mul(.6).add(speck.mul(.4)).sub(.5).mul(.55).add(1)
            seen.rgb.assign(mix(seen.rgb.mul(tint).mul(soot).mul(wear),vec3(.76,.77,.74).mul(MEAN).mul(fines.r.sub(.5).mul(.7).add(1)),asphalt))
            lean.assign(way.back(lean).mul(asphalt.oneMinus()))
          }else seen.rgb.mulAssign(mix(.61,1.23,chance(own.add(17))).mul(wear))
        }).Else(()=>{
          const chips=()=>{
            // One compact texel covers 1.56 mm. Drift the scan with the broad
            // mineral field so neighbouring patches have different phases.
            const metres=METRES[ASPHALT],layer=float(ASPHALT)
            const at=q.add(mineral.gb.sub(.5).mul(.34)).div(metres).toVar()
            // Remove the scan's broad light and dark areas before they can
            // form a repeating grid. The street supplies its own slow variation.
            const visible=one.sub(smoothstep(12,37,reach))
            If(reach.lessThan(37),()=>{
              // Preserve narrow chips where a phone pixel runs a long
              // way along the road but only millimetres across it.
              const focus=initialLevel.compact?mix(1,.36,grain):1
              const x=askew(across).mul(focus).div(metres),y=askew(down).mul(focus).div(metres)
              const chips=scan(layer,at,x,y)
              const mean=scan(layer,at,vec2(.036,0),vec2(0,.036))
              const grey=luminance(chips.rgb).sub(luminance(mean.rgb)).mul(3.25).add(MEAN).max(.035)
              seen.rgb.assign(vec3(mix(MEAN,grey,visible)))
              lean.assign(scanSlope(layer,at,blunt(x,.0375),blunt(y,.0375)).mul(.75).mul(one.sub(polish.mul(.48))).mul(visible))
            })
            // Cracks, tar and mended places stay from before.
            drawn.assign(vec3(a))
            if(initialLevel.compact)If(dry.greaterThan(0),()=>{
              const tyre=smoothstep(.025,.68,polish)
              const fleck=speck.sub(.5).mul(.14).add(stain.sub(.5).mul(.2))
              const binder=vec3(.76,.80,.85).mul(one.add(fleck).sub(tyre.mul(.38)))
              drawn.mulAssign(mix(vec3(1),binder,dry))
            })
          }
          if(road)If(driven,()=>{
            seen.w.assign(road.height)
            lean.assign(road.lean)
          }).Else(chips)
          else chips()
        })
        if(way&&swept)If(swept.high.greaterThan(-JOINT).and(swept.known.greaterThan(0)),()=>{
          sink(swept,select(sett,seen.w.sub(.62).mul(.075),recess.mul(-.012)),max(pixel.x,pixel.y))
          look.cover.assign(swept.cover.mul(u.snow))
          look.wetness.assign(u.rain.mul(look.cover.oneMinus()))
        })
        const tone=mix(vec3(luminance(seen.rgb)),seen.rgb,select(sett,1,select(asphalt,0,.6))).div(MEAN)
        // Asphalt is calm. From standing height its stones are a fine grey, not a pattern.
        const plain=base.mul(scatter.sub(.5).mul(.16).add(patina.sub(.5).mul(.14)).add(1))
        const shown=mix(albedo.mul(mix(1,a,near)),plain.mul(drawn).mul(mix(vec3(1),tone,select(slab,.93,1))),detail)
        albedo.assign(road?select(driven,albedo,select(sett,mix(base,seen.rgb,detail),shown)):shown)
        // The water line rises from the joints to the crowns. Only submerged faces lose their relief.
        If(water.greaterThan(0),()=>{
          // After rain a street dries in patches: first where tyres carry the water off, then on high stones and below
          // the trees, and last in the joints and along the kerb. Below a roof it never got wet.
          const {mark,close,lee}=tyrePaths(p,across,down)
          const shade=lee.add(speck.sub(.5).mul(initialLevel.compact?.16:.03)).toVar()
          // Each stone has its own time. When the wheels outweigh that, their tracks have straight edges and look painted.
          const compact=initialLevel.compact,wheels=compact?smoothstep(.15,.6,mark).mul(close):mark.mul(close).mul(smoothstep(.1,.8,patina.add(mineral.g.sub(.5).mul(.2))))
          const late=patina.sub(.5).mul(compact?.7:.8).add(speck.sub(.5).mul(compact?.3:.12)).sub(compact?seen.w.sub(.6).mul(.4):select(sett,seen.w.sub(.6).mul(.7),seen.w.sub(.6).mul(.06).add(.12))).add(recess.mul(compact?.2:.35)).add(max(gutter,drainage).mul(.3)).sub(wheels.mul(compact?.58:.75)).add(compact?.74:select(asphalt,g.sub(.5).mul(.12),0).add(.83))
          const from=mix(late.clamp(.1,compact?.95:1.1),1.1,u.falling).sub(shade.mul(mix(.3,1.05,u.falling))),over=one.sub(rain).sub(from)
          // A stone turns light slowly, and soon after the rain even the first ones are still damp. Fine noise here, or the grain of a scan without stones, would tear the edge of the damp into flakes.
          const light=compact?smoothstep(-.05,.05,over):smoothstep(-.3,.42,over).mul(smoothstep(.25,.7,one.sub(rain)).mul(.5).add(.5))
          look.dried.assign(max(light,smoothstep(compact?.68:.62,compact?.8:.86,shade)).mul(detail))
          if(initialLevel.passes===3){
            // Around the eye water is real, and what it wets is wet.
            const share=realWater(p).mul(one.sub(snow)).toVar()
            If(share.greaterThan(0),()=>{
              const lies=waterAt(streetProbe.image,p).toVar()
              look.water.assign(vec4(lies.xyz,share))
              look.foam.assign(lies.w.mul(share))
              look.dried.mulAssign(smoothstep(.00003,.00025,lies.x).mul(share).oneMinus())
            })
          }
          if(initialLevel.passes===3)If(begins.greaterThan(0),()=>{
            // The first drops leave dark spots. They join, and setts are dark before asphalt shines. Under a tree it all comes later.
            const soak=rain.mul(select(sett,1.1,select(slab,1.05,.9))).mul(shade.clamp(0,.8).mul(smoothstep(.4,.95,rain).oneMinus()).oneMinus()).mul(max(gutter,drainage).mul(.2).add(1)).toVar(),wide=max(length(across),length(down)).toVar()
            const spotted=firstDrops(p,soak,wide,chance,grown(p,23).mul(.5).add(grown(p,53,.37).mul(.2)).add(speck.mul(.3)).sub(.5).mul(1.5).add(.5)).toVar()
            look.closes.assign(mix(look.closes,mix(1,shines(soak),begins),detail))
            look.dried.assign(mix(look.dried,0,begins.mul(detail)))
            look.damp.assign(damped(spotted.mul(one.sub(snow)),look.closes,select(moisture.greaterThan(0),mirrored(snow,distance(world,cameraPosition)),0)))
          })
          // Until a place has dried it holds nearly all of its water, and is darker.
          look.held.assign(mix(rain,max(rain,.9),initialLevel.passes===3?max(detail,begins):detail))
          albedo.mulAssign(one.sub(smoothstep(0,.35,one.sub(rain)).mul(water).mul(one.sub(look.dried)).mul(one.sub(snow)).mul(detail).mul(initialLevel.passes===3?begins.oneMinus().mul(.5):.5)))
          const level=look.held.mul(.68).add(patina.sub(.5).mul(.42))
          const depth=level.sub(seen.w.mul(one.sub(recess))).toVar()
          If(asphalt,()=>{
            // The camber sheds water. Wear only biases where the broader
            // hollows fill, so a tyre path can dry out between two pools.
            const hollow=grown(q,.81,patina.mul(.41)).sub(.5).toVar()
            const edge=grown(q,2.4,speck.mul(.11)).sub(.5)
            const surface=hollow.mul(.45).add(edge.mul(.15)).add(patina.sub(.5).mul(.27)).add(speck.sub(.5).mul(.06))
            const low=max(polish.sqrt().mul(.21),max(gutter,drainage).mul(.49))
            depth.assign(surface.add(low).sub(.155).sub(dried.mul(.82)))
          })
          const brim=smoothstep(-.16,.17,depth),puddle=initialLevel.compact?null:brim.toVar()
          // A few calm puddles: along the kerb, in ruts and in hollows. Stones stand out of them, and a joint alone is too narrow to mirror.
          if(puddle)If(viewsShown.greaterThan(0),()=>{
            const low=max(gutter,drainage).mul(.2).add(mark.mul(close).mul(u.falling.mul(.05).add(road?.15:.08))).add(select(slab,.075,.045)).sub(seen.w.sub(.5).mul(select(sett,.12,.04))).sub(one.sub(look.held).mul(.4)).sub(one.sub(rain).mul(.15)).add(u.falling.mul(.018)).add(storm.pour.mul(.6)).toVar()
            // A road is built to shed its water. Most of it is only wet, and pools lie along the kerb and where it has sunk.
            if(initialLevel.passes===3)low.subAssign(select(id.equal(7),max(gutter,drainage).oneMinus().mul(.12),0))
            // Once the drops stop, the last water has run to the lowest places and stands there with a clear outline: at the kerb and where wheels have worn the road.
            const calm=initialLevel.passes===3
            if(calm)low.addAssign(one.sub(u.falling).mul(max(gutter,drainage).mul(.16).add(road?mark.mul(close).mul(.09):0)))
            // As it dries, its rim turns from a line into a damp border. Under a wall of water the pools run together.
            // Drops keep it moving, most where it is shallow, so in rain it has no line either.
            puddle.assign(smoothstep(0,max(max(one.sub(rain).mul(calm?.33:1),storm.pour).mul(.3),u.falling.mul(rain).mul(.12)).add(.05),standing({patina,scatter,speck},low)))
            // Stones stand out of real water as high as they are cut. One scan of asphalt covers 80 cm, and the same dents in every copy of it filled with
            // water like the print of a wallpaper. So there the fine grain stands out, which does not repeat.
            const cut=select(sett,seen.w.sub(.5).mul(.007),select(slab,seen.w.sub(.5).mul(.0012),g.sub(.5).mul(.0024)))
            if(calm)puddle.assign(mix(puddle,smoothstep(.0002,.0026,look.water.x.sub(HOLDS).sub(cut)),look.water.w))
          })
          look.flood.assign((puddle??brim).mul(water).mul(one.sub(snow)).mul(detail).mul(left()).mul(initialLevel.passes===3?look.closes:1))
        })
        look.lean.assign(lean.mul(detail).mul(1.25).mul(one.sub(look.flood.mul(.94))))
      }).Else(()=>{albedo.mulAssign(road?select(driven,1,mix(1,a,near)):mix(1,a,near))})
      If(loose,()=>{albedo.mulAssign(mix(.83,1.14,patina))})
      const trodden=scanned.greaterThan(0).and(slab.or(sett).or(asphalt).or(id.equal(25))).toVar()
      If(trodden.and(u.snow.greaterThan(0)),()=>{
        // Preserve the wheel paths on road and track setts.
        const lain=streetSnow(albedo,{p,across,down,reach,detail,high,snow:u.snow,falling:u.falling,pavement:walked,shared:id.equal(22),own:id.equal(25),
          joint:select(sett,recess,0),bank:max(drainage,clamp(occlusion.mul(4),0,1)),speck,grain:g,grit:fines.r},swept)
        look.ice.assign(lain.ice)
        look.drift.assign(lain.shade)
        powder.assign(lain.powder)
        dirt.assign(lain.dirt)
        // Snow fills the joints and lies nearly flat.
        look.lean.assign(look.lean.mul(lain.bare).add(lain.slope))
        recess.mulAssign(lain.cover.oneMinus())
        packed.assign(lain.packed)
      })
      const cover=smoothstep(.16,.71,stain.mul(.84).add(speck.mul(.16)))
      // Feet press the snow of a gravel path into a grey sheet. Bare gravel between white patches would look like a carpet.
      const sheet=initialLevel.compact||cleared?cover:select(id.equal(9),cover.mul(.55).add(.45),cover)
      if(!initialLevel.compact&&!cleared)albedo.assign(mix(albedo,vec3(luminance(albedo)).mul(vec3(.96,.97,1)),select(id.equal(9),snow.mul(.75),0)))
      albedo.assign(mix(albedo,vec3(...SNOW),snow.mul(sheet).mul(select(among(id,7,8,13,24,25),.12,.66)).mul(select(trodden,0,1))))
    })
    // A paved path can share a material cell with the bank between
    // tracks. Dress only the slopes next to ballast and the narrow
    // strips enclosed by it. Keep level paths and crossings clear.
    if(!initialLevel.compact)If(high.and(near.greaterThan(0)).and(snow.lessThan(1)).and(among(id,6,15)),()=>{
      const clear=near.mul(one.sub(snow))
      const beside=(x:number,z:number)=>{
        const at=groundUV.add(vec2(x,z).mul(origin.z)).add(mineral.gb.sub(.5).mul(.48)).add(1)
        return material(ivec2(clamp(at,vec2(0),dim.sub(1)))).toVar()
      }
      const slope=length(normalLocal.xz).toVar()
      const shoulder=smoothstep(.07,.20,slope).toVar()
      If(id.equal(6),()=>{
        const rail=(x:number,z:number)=>beside(x,z).equal(15)
        const north=rail(0,-9).or(rail(0,-4)),south=rail(0,9).or(rail(0,4))
        const west=rail(-9,0).or(rail(-4,0)),east=rail(9,0).or(rail(4,0))
        const enclosed=north.and(south).or(west.and(east))
        const bank=north.or(south).or(west).or(east)
        // Paving ends in a hard edge that is a little ragged. A green haze over slabs looks like paint.
        const ragged=slope.add(speck.sub(.5).mul(.06)).add(fines.r.sub(.5).mul(.04))
        shoulder.assign(select(enclosed.or(bank),smoothstep(.15,.175,ragged),0))
      }).Else(()=>{
        // Dry grass creeps onto the ballast from the outside of the
        // cutting. Vary the reach with the same field as the turf.
        const verge=(x:number,z:number)=>select(beside(x,z).lessThan(3.5),1,0)
        const edge=verge(1,0).add(verge(-1,0)).add(verge(0,1)).add(verge(0,-1)).min(1)
        shoulder.assign(max(shoulder,edge.mul(smoothstep(.21,.69,stain.add(speck.sub(.5).mul(.61))))))
      })
      const earth=mix(vec3(.086,.08,.066),vec3(.19,.154,.068),smoothstep(.26,.65,stain))
      const scrub=mix(earth,vec3(.068,.106,.036),smoothstep(.28,.65,mineral.b.add(speck.sub(.5).mul(.3))))
      const cover=shoulder.mul(clear)
      const straw=smoothstep(.51,.76,speck.mul(.7).add(patina.mul(.3))).mul(cover)
      albedo.mulAssign(mix(1,wear.mul(.94),select(id.equal(15),clear,0)))
      albedo.assign(mix(albedo,scrub.mul(wear),cover))
      albedo.assign(mix(albedo,vec3(.31,.24,.086),straw.mul(.64)))
      look.lean.assign(mix(look.lean,fines.gb.sub(.5),cover))
    })
    // A second grain scale stays fixed to the ground. Fade it before
    // individual grains become smaller than the footprint of a pixel.
    const footprint=max(metre.x,metre.y).toVar()
    const closeGrain=one.sub(smoothstep(.004,.016,footprint)).mul(one.sub(snow)).toVar()
    If(closeGrain.greaterThan(0).and(vegetation.or(loose).or(slab).or(way?bool(false):sett)),()=>{
      const sharp=grown(p,157).sub(.5).toVar()
      const amount=select(vegetation,.44,select(loose,.54,.49))
      albedo.mulAssign(one.add(sharp.mul(amount).mul(closeGrain)))
    })
    // Compaction follows the mapped path, including bends. Sample the
    // adjacent ground in metres so the verge has the same width on all tiles.
    if(!initialLevel.compact)If(among(id,9,14).and(snow.lessThan(1)),()=>{
      const seen=loosely()
      If(id.equal(9),()=>{
        const {colour,lean}=stoneDust(seen,base,blend.mul(select(second.lessThan(3.5),.8,.3)))
        albedo.assign(mix(colour.mul(one.sub(water.mul(.34))),albedo,snow))
        look.lean.assign(lean.mul(one.sub(snow)))
      }).Else(()=>{
        const {colour,lean}=compost(seen)
        // The plants stand thinner from here on, and the ground takes over their colour. In winter nothing blooms, and a bed stays soil.
        const bare=smoothstep(initialLevel.deep?24:15,initialLevel.deep?78:49,reach).mul(u.snow.lessThan(.01).select(one,0))
        albedo.assign(mix(mix(colour.mul(one.sub(water.mul(.4))),bedAfar(p,(at,scale)=>grown(at,scale),one),bare),albedo,snow))
        look.lean.assign(lean.mul(one.sub(snow)))
      })
    })
    If(id.equal(9).or(id.equal(1)).and(reach.lessThan(10)).and(snow.lessThan(1)),()=>{
      const close=one.sub(smoothstep(4,10,reach)).mul(one.sub(snow)).toVar()
      const pickAt=(cell:V2)=>as4(grains.load(ivec2(fract(floor(cell).div(256)).mul(256)))).rgb.toVar()
      const edge=select(id.equal(9),1,9)
      const scatter=grown(q,5.6).mul(.49).add(grown(p,17).mul(.51)).toVar()
      // Interpolate coverage across cell centres. A binary neighbour
      // test left square notches in the worn strip on diagonal paths.
      const centre=groundUV.add(.5).add(mineral.gb.sub(.5).mul(.22)).toVar()
      const start=clamp(floor(centre),vec2(0),dim.sub(2)).toVar(),part=fract(centre).toVar()
      const beside=(x:number,z:number)=>select(material(ivec2(start.add(vec2(x,z)))).equal(edge),1,0)
      const coverage=mix(mix(beside(0,0),beside(1,0),part.x),mix(beside(0,1),beside(1,1),part.x),part.y)
      const border=smoothstep(.04,.53,coverage).toVar()
      const earth=vec3(.18,.118,.069).mul(mix(.62,1.14,scatter)).mul(one.sub(water.mul(.38)))
      const margin=border.mul(smoothstep(.44,.74,scatter)).mul(.72).toVar()
      If(id.equal(9),()=>{
        if(!initialLevel.compact){albedo.assign(mix(albedo,earth,margin.mul(close).mul(.7)));return}
        const loose=border.mul(.52).add(scatter.mul(.75)).toVar()
        const grit=grown(p,134).sub(.5)
        const fine=base.mul(vec3(.84,.80,.74)).mul(one.sub(water.mul(.31))).mul(grit.mul(.53).add(1))
        albedo.assign(mix(albedo,fine,close.mul(.77)))
        albedo.assign(mix(albedo,earth,margin.mul(close)))
        // Two irregular sizes of flattened chips. The dark shoulder is
        // offset towards the ground, with a bright facet opposite it.
        for(const scale of [14,29]){
          const cell=(scale===14?p:q).mul(scale).toVar(),pick=pickAt(cell)
          const at=fract(cell).sub(.5).add(pick.xy.sub(.5).mul(.29)).toVar()
          const local=vec2(at.x.add(at.y.mul(pick.b.sub(.5))),at.y.mul(pick.g.mul(.72).add(.95))).toVar()
          const radius=pick.r.mul(.19).add(.11),aa=footprint.mul(scale*.56).max(.012)
          const shape=(d:V2)=>max(length(d),abs(d.x.add(d.y.mul(.54))).mul(1.05))
          const stone=one.sub(smoothstep(radius.sub(aa),radius.add(aa),shape(local)))
          const shadow=one.sub(smoothstep(radius.sub(aa),radius.add(aa).add(.06),shape(local.add(vec2(.048,.068)))))
          const light=pick.b.mul(.91).add(.66).add(local.y.mul(1.82)).add(local.x.mul(.53))
          const weight=smoothstep(.57,.89,pick.g.add(loose.mul(scale===14?.65:.92)))
          const fade=one.sub(smoothstep(.20,.41,footprint.mul(scale)))
          albedo.mulAssign(one.add(mix(shadow.mul(-.53),light.sub(1),stone).mul(weight).mul(close).mul(fade)))
        }
      }).Else(()=>{
        // Leave bare soil at the path edge.
        albedo.assign(mix(albedo,earth,margin.mul(close)))
      })
    })
    // The existing track-bed map follows the actual rail curves and
    // excludes bridge spans. Its green channel holds footprints in snow.
    const vergeGrass=id.lessThan(1.5).or(id.equal(3))
    const lawnReach=initialLevel.deep?62:28,trod=float(0).toVar()
    look.grass.assign(select(id.lessThan(1.5),1,select(id.equal(3),.6,0)))
    If(vergeGrass.and(reach.lessThan(lawnReach)).and(snow.lessThan(.01)).and(initialLevel.compact?autumn.lessThan(1):true),()=>{
      const close=one.sub(smoothstep(16,lawnReach,reach)).toVar()
      // Warp each repeat over several metres. A half-size footprint
      // keeps the cut ends visible from a grazing cab angle.
      const uv=q.add(mineral.gb.mul(.63)).div(LAWN_METRES)
      const lawn=as4((worn.sample(uv) as unknown as TextureNode)
        .grad(across.mul(.52/LAWN_METRES),down.mul(.52/LAWN_METRES))).ba.toVar()
      const light=lawn.x.sub(.51).mul(1.56).add(1).toVar()
      // Rises dry out over tens of metres, and tufts of a stronger grass
      // stand out over one or two. Clover keeps to the moist places.
      const lush=smoothstep(.29,.7,grown(p,1.43).mul(.5).add(stain.mul(.34)).add(speck.mul(.16))).toVar()
      const parched=smoothstep(.44,.74,scatter.mul(.52).add(patina.mul(.33)).add(speck.mul(.15))).toVar()
      const fresh=mix(vec3(.093,.137,.035),vec3(.152,.178,.052),smoothstep(.59,.83,lawn.x))
      const cut=mix(select(id.equal(3),vec3(.205,.184,.073),fresh),vec3(.058,.094,.027),lush)
      const dry=mix(cut,vec3(.225,.192,.086),parched.mul(mix(.62,.2,lush)))
      const green=mix(dry,vec3(.071,.128,.041),lawn.y.mul(one.sub(parched))).mul(light).toVar()
      if(initialLevel.passes===3){
        // The blades above have these colours too. Between them one looks down on dead grass, moss and earth.
        const sward=turfTone(p,id,u.late,(p,pace)=>grown(p,pace)),fibre=fines.b.mul(.55).add(lawn.x.mul(.45))
        const thatch=mix(mix(vec3(.07,.054,.032),mix(vec3(.16,.15,.066),vec3(.235,.19,.108),u.late),fibre),vec3(.07,.09,.026).mul(fibre.add(.5)),smoothstep(.5,.68,grown(p,2.9)).mul(.7))
        const open=smoothstep(3,20,reach).oneMinus().mul(.5).add(.1).mul(one.sub(sward.lush.mul(.4)))
        green.assign(mix(dryness(sward.tone,rise).mul(light.mul(.6).add(.4)),thatch,open))
      }
      const {tread,mark}=tyrePaths(p,across,down)
      const painted=select(id.equal(1).and(scanned.greaterThan(0)),1,0)
      const stripe=green.mul(one.add(mark.mul(.13).mul(painted)))
      const shoulder=smoothstep(.24,.79,tread.add(speck.sub(.5).mul(.085))).mul(painted)
      const summer=mix(stripe,vec3(.105,.078,.043).mul(light),shoulder.mul(.84)).toVar()
      if(!initialLevel.compact){
        // Whoever turns a corner cuts it, and wears the grass inside it down to earth.
        // Broken edges come from asking a little to one side.
        const aside=mineral.gb.sub(.5).mul(1.5).add(vec2(speck,fines.b).sub(.5).mul(.7))
        trod.assign(smoothstep(.47,.7,trodden(p.add(aside),dim).add(patina.sub(.5).mul(.16))).mul(select(id.equal(3),0,1)).mul(smoothstep(.34,.44,rise).oneMinus()))
        const earth=mix(vec3(.128,.094,.058),vec3(.232,.185,.128),fines.r.mul(.6).add(patina.mul(.4)))
        summer.assign(mix(summer,vec3(.196,.166,.078).mul(light),smoothstep(0,.6,trod).mul(.8)))
        summer.assign(mix(summer,earth,smoothstep(.46,.86,trod.add(fines.b.sub(.5).mul(.3)))))
      }
      // Planting beds have dark mulch between the plants. Only the
      // taller clumps rise through it, in groups rather than single tips.
      const soil=vec3(.076,.047,.029).mul(light).toVar()
      if(!initialLevel.compact)If(id.equal(3),()=>{soil.assign(barkChips(loosely()).colour)})
      const bed=mix(soil,green,smoothstep(.35,.8,lush.add(speck.sub(.5).mul(.51))))
      const growth=select(id.equal(3),bed,summer).mul(mix(vec3(1),initialLevel.passes===3?vec3(1.2,.96,.76):vec3(1.06,.9,.86),autumn)).mul(initialLevel.passes===3?.8:1)
      albedo.assign(mix(albedo,growth,close.mul(select(id.equal(0),initialLevel.passes===3?.92:.61,.92))))
      look.grass.mulAssign(one.sub(smoothstep(.46,.86,trod)))
    })
    // Alternating mower passes bend the turf towards and away from the light.
    // The coarse grain breaks up the swaths where the grass grows unevenly.
    If(id.equal(1).and(reach.lessThan(initialLevel.deep?148:85)).and(snow.lessThan(.01)),()=>{
      const row=dot(p,vec2(1.48,.67)).add(stain.mul(.63))
      const bent=sin(row).mul(.075).add(stain.sub(.5).mul(.39))
      albedo.mulAssign(one.add(bent.mul(one.sub(smoothstep(48,initialLevel.deep?148:85,reach)))))
    })
    // Fallen leaves gather in drifts, thinner on the paths, where feet and brooms move them.
    If(autumn.greaterThan(0).and(snow.lessThan(.01)).and(vegetation.or(id.equal(9))).and(reach.lessThan(initialLevel.compact?10:90)),()=>{
      const drift=smoothstep(.36,.72,scatter.mul(.34).add(patina.mul(.4)).add(speck.mul(.26))).mul(select(id.equal(9),.3,1)).toVar()
      const patch=q.mul(8.3).toVar(),seed=as4(grains.load(ivec2(fract(floor(patch).div(256)).mul(256)))).rgb.toVar()
      const offset=fract(patch).sub(.5).add(seed.xy.sub(.5).mul(.31)).toVar()
      const angle=seed.r.mul(6.28),u=vec2(cos(angle),sin(angle))
      const v=vec2(dot(offset,u),dot(offset,vec2(u.y.negate(),u.x))).toVar()
      const aa=footprint.mul(4.2).max(.008),single=initialLevel.passes===3?float(0):one.sub(smoothstep(.011,.032,footprint))
      const fallen=abs(v.x).mul(.62).add(abs(v.y)).add(abs(v.x).mul(abs(v.y)).mul(1.7))
      const leaf=one.sub(smoothstep(float(.24).sub(aa),aa.add(.24),fallen)).mul(smoothstep(-.06,.06,drift.mul(.62).add(.05).sub(seed.b.sub(.2))))
      // Linden and birch turn yellow, maple and rowan rust. Old leaves are brown.
      const hue=mix(mix(vec3(.47,.31,.045),vec3(.36,.135,.03),smoothstep(.45,.62,seed.g)),vec3(.17,.092,.044),smoothstep(.66,.8,seed.r)).mul(select(v.y.greaterThan(0),1.1,.72))
      // On Ultra true leaves lie on the ground as far as one can tell them apart, each from the tree above it. Further off they are a colour.
      const cover=mix(drift.mul(initialLevel.passes===3?smoothstep(20,42,reach).mul(.24).add(.06):.3),leaf,single).mul(one.sub(smoothstep(initialLevel.compact?6:55,initialLevel.compact?10:90,reach)))
      albedo.assign(mix(albedo,mix(vec3(.32,.185,.04),hue,single),cover.mul(autumn)))
    })
    If(vegetation.and(snow.greaterThan(0)).and(reach.lessThan(46)),()=>{
      const {mark,close}=tyrePaths(p,across,down)
      albedo.mulAssign(one.sub(smoothstep(.04,.67,mark).mul(close).mul(snow).mul(.46)))
    })
    lies.assign(select(vegetation,snow,max(snow.mul(.2),packed)))
    // Snow that nobody has touched is uneven too: it fell from trees, thawed and froze again, and dogs ran over it.
    const uneven=initialLevel.passes===3&&cleared,fringe=uneven?float(0).toVar():undefined
    const verges=initialLevel.compact||cleared?120:100
    If(u.snow.greaterThan(0).and(reach.lessThan(verges)).and(inland(id).not()),()=>{
      const heaped=(share:F,rise=.5)=>{
        const {high,open,lean}=crushed(p,across,down,max(pixel.x,pixel.y)),close=smoothstep(30,44,reach).oneMinus().mul(share).mul(u.snow).toVar()
        look.lean.assign(mix(look.lean,lean.mul(rise),close))
        look.drift.mulAssign(open.mul(.34).mul(close).add(1))
        return high
      }
      const bedAt=(at:Node<'ivec2'>)=>{
        const m=material(at).toVar()
        return select(m.lessThan(3.5).or(among(m,14,15)),1,0)
      }
      // Snow lies thicker than the kerb, so its rim wanders over the hard edge.
      // On the lower steps a path is so narrow that so wide a wander would leave its edge bare for metres.
      const g4=groundUV.add(.5).add(mineral.gb.sub(.5).mul(initialLevel.compact||cleared?2.4:select(id.equal(9),.8,2.4))).toVar(),g5=ivec2(floor(g4)).toVar(),f=fract(g4).toVar()
      const h=f.mul(f).mul(float(3).sub(f.mul(2))).toVar(),corner=(x:number,y:number)=>bedAt(g5.add(ivec2(x,y)))
      const bed=mix(mix(corner(0,0),corner(1,0),h.x),mix(corner(0,1),corner(1,1),h.x),h.y).toVar()
      If(vegetation,()=>{
        albedo.mulAssign(one.sub(one.sub(smoothstep(.55,1,bed)).mul(.2).mul(one.sub(smoothstep(60,verges,reach)))))
        // As rough as on the paths beside it, or a lawn looks like a smooth sheet with an outline.
        if(uneven)If(reach.lessThan(44),()=>{heaped(one,.85)})
      }).ElseIf(among(id,13,16).not(),()=>{
        const torn=grown(p,1.35).mul(.5).add(grown(p,4.3).mul(.3)).add(speck.mul(.2)).sub(.5)
        // Where people walk the snow of the verge ends in a torn rim. A road keeps its kerb.
        const rim=initialLevel.compact||cleared?null:select(walked.greaterThan(.5).and(id.greaterThan(5.5)),1,0).toVar()
        const depth=rim?bed.add(torn.mul(mix(.55,.8,rim)).add(speck.sub(.5).mul(.3).add(fines.r.sub(.5).mul(.22)).mul(rim)).mul(mix(1,bed.mul(4).min(1),rim))).toVar():null
        const spill=(depth&&rim?smoothstep(mix(.5,.17,rim),mix(1.02,.27,rim),depth).mul(mix(.85,1,rim)):smoothstep(.5,1.02,bed.add(torn.mul(.55))).mul(.85)).toVar()
        // Snow stands a few centimetres above the path and shades its edge.
        if(depth&&rim)albedo.mulAssign(smoothstep(.01,.17,depth).mul(rim).mul(smoothstep(24,60,reach).oneMinus()).mul(-.34).add(1))
        If(spill.greaterThan(.01),()=>{
          // The square of earth round a street tree is too small to spill over.
          // A verge also has a bed further along its edge.
          const along=(from:Node<'ivec2'>)=>min(1,[[3,9],[-3,9],[3,-9],[-3,-9]].map(([x,y])=>bedAt(from.add(ivec2(x,y))).add(bedAt(from.add(ivec2(y,x))))).reduce((a,b)=>a.add(b)))
          if(uneven){
            // One answer for each square of the map would end the snow in steps. Ask at all four corners before its rim breaks.
            const at=(x:number,y:number)=>along(g5.add(ivec2(x,y)))
            spill.mulAssign(mix(mix(at(0,0),at(1,0),h.x),mix(at(0,1),at(1,1),h.x),h.y))
            // Its rim breaks along its lumps, and is no veil.
            If(reach.lessThan(44),()=>{
              const share=smoothstep(.1,.4,spill).toVar(),torn=smoothstep(.3,.42,spill.add(heaped(share).mul(7)))
              spill.assign(mix(torn,spill,smoothstep(30,44,reach)))
              // New snow lies on the pavement as well, so nothing white ends there.
              fringe?.assign(select(id.equal(9),spill,0))
              spill.mulAssign(snowedIn.mul(.92).oneMinus())
            })
          }else if(rim)If(id.equal(9).not(),()=>{spill.mulAssign(along(g5))})
          else spill.mulAssign(along(g5))
        })
        spill.mulAssign(u.snow)
        albedo.assign(mix(albedo,vec3(...SNOW).mul(patina.mul(.2).add(rim?mix(.86,.98,rim):.86)),spill))
        lies.assign(max(lies,spill))
        if(cleared)look.cover.assign(max(look.cover,spill))
      })
    })
    // New snow lies on a gravel path too, and feet press it grey in patches. The clean snow beside it still reaches over its edge.
    if(fringe)If(id.equal(9).and(snowedIn.greaterThan(.01)),()=>{
      const trod=smoothstep(.3,.75,patina.mul(.6).add(speck.mul(.4))),lain=snowedIn.mul(u.snow).mul(smoothstep(.02,.3,snowedIn.add(fines.r.sub(.5).mul(.3)))).toVar()
      albedo.assign(mix(albedo,vec3(...SNOW).mul(mix(mix(.82,.6,trod),.98,fringe)).mul(fines.g.sub(.5).mul(.16).add(1)),lain.mul(.96)))
      lies.assign(max(lies,lain.mul(.9)))
      look.cover.assign(max(look.cover,lain))
    })
    if(!initialLevel.compact)If(high.and(among(id,7,8,13,22,24)).and(reach.lessThan(32)).and(u.snow.lessThan(.3)),()=>{
      const width=max(.005,footprint).toVar(),clear=one.sub(smoothstep(18,32,reach))
      // Loose road grit and windblown leaves settle along the kerb.
      const border=max(drainage,occlusion.mul(5)).max(one.sub(curb)).clamp(0,1)
      If(border.greaterThan(.015),()=>{
        const dust=border.mul(clear).mul(smoothstep(.26,.64,patina.add(speck.sub(.5).mul(.42)))).toVar()
        albedo.mulAssign(one.sub(road?select(driven,0,dust.mul(.59)):dust.mul(.59)))
        // In summer the wind finds hardly any.
        const leaf=fallenLeaves({p,share:border.mul(autumn.mul(.5).add(.012)),pixel:width,chance})
        albedo.assign(mix(albedo,leaf.colour,leaf.covered.mul(one.sub(smoothstep(.012,.049,width)))))
      })
    })
    // In March the sand of the whole winter lies on all paving, most of it along the edges, and the grass is flat, dark and wet.
    if(!initialLevel.compact)If(thawed.greaterThan(0).and(reach.lessThan(120)),()=>{
      const bare=thawed.mul(lies.clamp(0,1).oneMinus()).toVar()
      If(vegetation,()=>{
        const flat=mix(vec3(.05,.043,.024),vec3(.15,.122,.066),fines.r.mul(.55).add(patina.mul(.45)))
        albedo.assign(mix(albedo,flat,bare.mul(smoothstep(.2,.55,speck.mul(.4).add(patina.mul(.6))).mul(.4).add(.5))))
      }).ElseIf(paved,()=>{
        const edge=max(drainage,occlusion.mul(4)).max(high.select(one.sub(curb),0)).clamp(0,1)
        const film=smoothstep(.3,.75,patina.mul(.45).add(speck.mul(.25)).add(scatter.mul(.2)).add(edge.mul(.5))).mul(.45).add(edge.mul(.35)).add(.12).min(.92)
        const grains=smoothstep(.55,.8,fines.r.add(edge.mul(.12))).mul(smoothstep(.02,.07,footprint).oneMinus()).mul(.5)
        const sand=mix(vec3(.3,.28,.25),vec3(.42,.39,.34),fines.g).mul(moisture.mul(-.45).add(1))
        albedo.assign(mix(albedo,sand,max(film,grains).mul(bare)))
      })
    })
    // Adjacent steps share a winding centre line. Each sole has a
    // compressed toe and heel with a raised lip of displaced powder.
    // Work in metres so unloading a tile never moves a trail.
    const steps=(direction:V2,pitch:number,wide:F)=>{
      const along=dot(p,direction).toVar()
      const side=dot(p,vec2(direction.y,direction.x.negate())).add(sin(along.mul(.27)).mul(.12))
      const lane=floor(side.div(pitch)).toVar()
      // A 30 × 11 cm sole, 70 cm between steps and 17 cm across.
      const walk=along.div(.7).add(lane.mul(.61))
      const stride=floor(walk).toVar(),foot=fract(stride.mul(.5)).mul(4).sub(1)
      const seed=initialLevel.compact?fract(lane.mul(.382).add(stride.mul(.618))).toVar():chance(vec2(lane,stride)).toVar()
      const v=fract(walk).sub(.5).mul(.7).add(seed.sub(.5).mul(.05))
      const u=side.sub(lane.add(.5).mul(pitch)).sub(foot.mul(v.mul(.07).add(.085)))
      const toe=length(vec2(u,v.sub(.05).mul(.55))).sub(.055)
      const heel=length(vec2(u,v.add(.1).mul(.82))).sub(.041)
      const waist=length(vec2(u.sub(foot.mul(.008)),v.mul(.42))).sub(.029)
      const d=min(waist,min(toe,heel)).toVar(),aa=wide.mul(.42).add(.007)
      const cut=one.sub(smoothstep(aa.negate(),aa,d))
      const lip=one.sub(smoothstep(0,aa.add(.024),abs(d.sub(.015))))
      return lip.mul(.17).sub(cut.mul(.23)).mul(seed.mul(.38).add(.61))
    }
    If(lies.greaterThan(.74).and(powder.greaterThan(0)).and(reach.lessThan(15)).and(among(id,6,10,11,12,16,19,23)),()=>{
      const wide=max(length(across),length(down)).toVar()
      const crossed=steps(vec2(.8,.6),4.8,wide)
      const dents=initialLevel.compact?crossed:crossed.add(steps(vec2(.28,-.96),8.6,wide))
      const trail=one.sub(smoothstep(.04,.13,wide)).mul(one.sub(smoothstep(8,15,reach)))
      look.drift.mulAssign(one.add(dents.mul(trail).mul(smoothstep(.74,.91,lies)).mul(powder)))
    })
    // Real prints of shoes and tyres. The snow of a cleared street has them already, in its height.
    if(traced){
      const prints={cut:float(0).toVar(),lip:float(0).toVar(),wet:(swept?.wet??float(0)).toVar(),lean:vec2(0).toVar()}
      // On a stone that is wet already nobody sees a wet sole. So in rain there is nothing to look for.
      const thick=smoothstep(.25,.7,lies).toVar(),shows=look.wetness.mul(1.6).min(1).mul(look.dried.oneMinus()).oneMinus().toVar(),here=thick.greaterThan(0).or(shows.greaterThan(0))
      If(swept?here.and(paved.not().or(u.snow.lessThanEqual(0))):here,()=>{
        const own=tracesAt(p,across,down)
        for(const [to,from] of [[prints.cut,own.cut],[prints.lip,own.lip],[prints.wet,own.wet]] as const)to.assign(from)
        prints.lean.assign(own.lean)
      })
      If(prints.cut.add(prints.lip).mul(thick).greaterThan(.01),()=>{
        look.lean.assign(mix(look.lean,look.lean.mul(.3),prints.cut.mul(thick)).add(sides(prints,select(vegetation,.075,.045)).mul(thick)))
        look.drift.mulAssign(prints.lip.mul(.14).sub(prints.cut.mul(.3)).mul(thick).add(1))
        albedo.mulAssign(mix(vec3(1),vec3(.86,.875,.9),prints.cut.mul(thick)))
      })
      const damp=prints.wet.mul(max(look.cover,thick).oneMinus()).mul(shows).mul(select(paved,1,.4)).toVar()
      If(damp.greaterThan(.01),()=>{
        albedo.mulAssign(damp.mul(-.46).add(1))
        rough.assign(mix(rough,.42,damp.mul(.7)))
      })
    }
    // Where many cut a corner over the snow of a lawn, or have gone one after the other, they press a grey path into it.
    if(traced)If(vegetation.and(id.lessThan(1.5)).and(u.snow.greaterThan(.5)).and(reach.lessThan(40)),()=>{
      const aside=mineral.gb.sub(.5).mul(1.5).add(vec2(speck,fines.b).sub(.5).mul(.7)),wide=max(length(across),length(down)).toVar()
      const cut=smoothstep(.45,.68,trodden(p.add(aside),dim).add(patina.sub(.5).mul(.16))).mul(smoothstep(.34,.44,rise).oneMinus())
      // A whole corner is never pressed flat, only the way through it.
      const way=max(cut.mul(.35),smoothstep(.22,.6,tyrePaths(p,across,down).tread.add(speck.sub(.5).mul(.12)))).mul(smoothstep(26,40,reach).oneMinus()).toVar()
      If(way.greaterThan(.01),()=>{
        const dents=steps(vec2(.8,.6),.62,wide).add(steps(vec2(-.67,-.74),.71,wide)).add(steps(vec2(.28,-.96),.9,wide)).mul(smoothstep(.04,.13,wide).oneMinus())
        albedo.mulAssign(mix(vec3(1),vec3(.86,.867,.88),way.mul(speck.mul(.3).add(.8)).min(1)))
        look.drift.mulAssign(dents.mul(.9).sub(.07).mul(way).add(1))
        look.lean.mulAssign(way.mul(-.5).add(1))
      })
    })
    // Everybody crosses the snow that ploughs leave in a street, and each comes from somewhere else.
    if(initialLevel.passes===3&&swept)If(paved.and(swept.high.greaterThan(.008)).and(reach.lessThan(15)),()=>{
      const wide=max(length(across),length(down)).toVar(),trail=one.sub(smoothstep(.04,.13,wide)).mul(one.sub(smoothstep(8,15,reach)))
      // New snow holds only the prints of those who have come since.
      const dents=steps(vec2(.8,.6),3.1,wide).add(steps(vec2(.28,-.96),3.7,wide)).add(steps(vec2(-.97,.24),4.3,wide)).mul(snowedIn.mul(-.8).add(1))
      // Tyres roll them out again.
      const kept=smoothstep(.05,.18,tyrePaths(p,across,down).mark).mul(walked.oneMinus()).oneMinus()
      look.drift.mulAssign(one.add(dents.mul(trail).mul(kept).mul(walked.mul(.7).add(.8)).mul(smoothstep(.008,.03,swept.high))))
    })
    // A broad drift has a bright shoulder towards the open sky. Sample
    // both sides along the wind, so level snow has no spots of its own.
    If(lies.greaterThan(.3).and(reach.lessThan(42)).and(cleared?paved.not():true),()=>{
      const wind=vec2(p.x.add(p.y.mul(.37)).add(patina.mul(.72)),p.y.sub(p.x.mul(.37)).mul(.31))
      const face=grown(wind,.86,.27).sub(grown(wind,.86,-.27))
      const ridge=grown(wind,2.1,.19).sub(grown(wind,2.1,-.19))
      const pressed=one.sub(smoothstep(.35,.91,lies))
      const bank=clamp(occlusion.mul(3).add(drainage),0,1)
      const form=face.mul(.26).add(ridge.mul(.17)).mul(dirt.oneMinus()).add(speck.sub(.5).mul(.055)).sub(bank.mul(.27)).sub(pressed.mul(.31))
      // Long wind ridges stand out on the undisturbed grassy banks.
      const relief=select(vegetation,face.mul(.14).add(ridge.mul(.09)),0)
      look.drift.mulAssign(form.add(relief).mul(1.39).clamp(-.62,.65).mul(one.sub(smoothstep(18,42,reach))).mul(smoothstep(.3,.72,lies)).add(1))
    })
    painter.paint(albedo,{id,base,patina,snow,autumn,reach,flake:mineral.g})
    // Diffuse, warm/dark flecks and lower contrast at long range.
    If(high.not().and(asphalt.not()),()=>{albedo.mulAssign(mix(.77,1.17,noise(p.mul(.135).add(patina.mul(.3)))))})
    const reflectivity=water.mul(moisture.add(.16)).mul(smoothstep(.28,.65,patina.add(speck.mul(.24)).sub(dried))).mul(left())
    // Paving close by carries a film with the street in it instead.
    look.soaked.assign(select(moisture.greaterThan(0),soaked({rain,snow},reach),0).mul(left()).mul(initialLevel.passes===3?look.closes:1))
    If(asphalt,()=>{
      rough.assign(mix(float(.68).sub(look.tar.mul(.18)),.11,look.flood))
    })
    look.recess.assign(recess)
    look.speck.assign(speck)
    look.scatter.assign(scatter)
    look.grain.assign(g)
    albedo.assign(mix(albedo,albedo.mul(.4).add(skyMid.mul(.35)),reflectivity.mul(one.sub(initialLevel.compact?soaked({rain,snow},reach):mirrored(snow,reach)))))
    if(lines){
      const crystals=grains.sample(p.mul(340/256)).rgb.toVar(),clouds=grains.sample(p.mul(97/256)).rgb.toVar(),pixel=max(metre.x,metre.y).toVar()
      const kerb=kerbStones({lines,origin,p,height:world.y,across,down,dry:one.sub(snow.mul(100)),reach,sun:u.sunDir,night:u.night,speck,patina,crystals,clouds,chance})
      If(among(id,7,22).and(kerb.away.greaterThan(-.47)),()=>{albedo.assign(gutterDirt(albedo,{away:kerb.away,flush:max(kerb.flush,kerb.low.mul(.9)),patina,scatter,speck,fines,dry:one.sub(water),pixel}))})
      // The map knows no distance to a kerb that is a strip of its own. It is the same stone, with dirt along both sides.
      If(id.equal(12).and(snow.lessThan(.1)),()=>{
        const dirt=smoothstep(.12,.42,blend.add(speck.sub(.5).mul(.3)).add(fines.g.sub(.5).mul(.3)))
        albedo.assign(mix(graniteOf(patina,fract(scatter.mul(9.7)),crystals,clouds),vec3(.05,.044,.036),dirt.mul(.7)).mul(water.mul(-.3).add(1)))
      })
      const strip=bool(false).toVar()
      If(among(id,10,12).and(snow.lessThan(.1)).and(reach.lessThan(160)),()=>{strip.assign(dividing(land,groundUV,origin.z))})
      If(strip.or(kerb.flush.greaterThan(0).and(kerb.away.greaterThan(-.1))),()=>{
        const setts=flushSetts({p,away:select(strip,.3,kerb.away),pixel,chance,crystals,clouds})
        albedo.assign(mix(albedo,setts.colour.mul(water.mul(-.35).add(1)),setts.covered))
        look.lean.assign(mix(look.lean,setts.lean,setts.covered))
      })
      // Where two kinds of paving meet, the saw left a straight cut with dirt in it.
      albedo.mulAssign(cutLine.mul(snow.oneMinus()).mul(-.62).add(1))
      albedo.assign(mix(albedo,kerb.colour,kerb.stone))
      look.lean.assign(mix(look.lean,kerb.lean,kerb.stone))
      // The stone hides what the paving behind it looks like.
      for(const part of [look.flood,look.recess])part.mulAssign(one.sub(kerb.stone))
      look.kerb.assign(kerb.stone)
      look.front.assign(kerb.face)
      // A film of water lies on level stone. On the upright side it would mirror whatever is brightest far down the street, and a wet kerb turned white.
      const upright=max(smoothstep(.25,.9,length(kerb.lean)).mul(kerb.stone),kerb.face).toVar()
      // Without a mirror the wet stone is still dark. It ran along the road like a dry white strip, and by night more so.
      // The gutter at its foot runs, but its own top sheds the water: a closed film there showed the sky as a white line.
      if(initialLevel.passes===3){
        albedo.mulAssign(upright.mul(look.soaked).mul(mix(.45,.62,underLamps.wet)).oneMinus())
        look.closed.mulAssign(kerb.stone.oneMinus())
      }
      look.soaked.mulAssign(upright.oneMinus())
      look.even.assign(mix(look.even,vec3(1),kerb.stone))
      look.shaded.assign(kerb.shade)
      // Little rain meets the upright side.
      if(initialLevel.passes===3)look.damp.assign(mix(look.damp,1,upright))
    }
    // The drops fall on whatever lies on top: lids, kerbs and dirt.
    if(initialLevel.passes===3)albedo.mulAssign(look.damp)
    if(swept)look.shaded.assign(max(look.shaded,swept.cast.mul(look.cover.oneMinus()).mul(u.snow)))
    albedo.mulAssign(one.sub(rain.mul(.28)))
    // Weathering crosses dozens of stones at once. The middle of a
    // carriageway wears pale while the kerb retains dust and tar.
    If(elsewhere(way?asphalt:asphalt.or(sett)).and(snow.lessThan(.9)),()=>{
      const coat=one.sub(snow).mul(near).mul(one.sub(water.mul(.65)))
      const dry=patina.mul(.55).add(scatter.mul(.45)).sub(.5)
      const light=luminance(albedo).toVar()
      const clean=mix(vec3(light),albedo,select(sett,.68,.81))
      const shoulder=gutter.mul(.37).add(one.sub(curb).mul(.56))
      const wear=dry.mul(select(asphalt,1.14,.68)).add(polish.mul(select(asphalt,.16,.08))).sub(shoulder).sub(select(asphalt,.17,.085))
      // The gutter catches grit that the tyres swept off the road.
      const road=select(id.equal(7),one.sub(water).mul(one.sub(u.night)),0)
      const chips=speck.sub(.5).mul(.32).add(fines.b.sub(.5).mul(.55))
      const grit=gutter.mul(smoothstep(.46,.79,fines.r.mul(.6).add(speck.mul(.4))))
      const exposed=dry.mul(.36).add(chips).add(.13).add(grit.mul(1.6)).sub(shoulder)
      albedo.assign(mix(albedo,clean.mul(max(.28,mix(wear,exposed,road).add(1))),coat))
    })
    // A mown lawn ends in a cut edge a hand wide, with the earth bare beside the paving.
    // Where feet leave the path the straw reaches further in. Only broken tips cross onto it.
    const soil=float(0).toVar()
    If(turf.greaterThan(0).and(reach.lessThan(30)),()=>{
      // The map tells the way to the edge in its own squares, and those of quiet streets are three times as wide.
      const edge=float(.5).sub(float(.5).sub(turf).mul(float(3).div(origin.z))).add(speck.sub(.5).mul(.15)).add(fines.r.sub(.5).mul(.12)).add(trod.mul(.3))
      const fringe=select(vergeGrass,smoothstep(.31,.45,edge),smoothstep(.47,.6,edge))
      if(lines){
        // Bare earth where no blade stands, and a crumbling line of it everywhere else.
        const off=float(.5).sub(turf).div(FRINGE).add(speck.sub(.5).mul(.05)).add(fines.r.sub(.5).mul(.06))
        const bare=smoothstep(-.03,.04,max(select(vergeGrass,baldness(patchAt(p,BALD)),0),.035).sub(off)),earth=mix(vec3(.105,.078,.05),vec3(.215,.17,.118),fines.b.mul(.6).add(patina.mul(.4)))
        albedo.assign(mix(albedo,earth,bare.mul(.9).mul(one.sub(snow)).mul(one.sub(smoothstep(20,34,reach)))))
        soil.assign(bare.mul(one.sub(smoothstep(9,18,reach))))
      }else{
        // The grass ends in straw and moss. A dark rim all round would look burnt.
        const straw=mix(vec3(.172,.143,.063),vec3(.082,.078,.036),smoothstep(.4,.49,edge.sub(trod.mul(.3))))
        albedo.assign(mix(albedo,straw.mul(fines.b.add(.49)),fringe.mul(.7).mul(one.sub(snow)).mul(one.sub(smoothstep(15,30,reach))).mul(one.sub(smoothstep(.017,.07,max(metre.x,metre.y))))))
      }
    })
    if(initialLevel.passes===3)If(snow.lessThan(.01).and(reach.lessThan(62)).and(rockLook.cover.lessThan(.5)),()=>{
      const slid=float(0).toVar(),ragged=grown(p,5).sub(.5).mul(.3).add(grown(p,29).sub(.5).mul(.3)).add(grown(p,120).sub(.5).mul(.5)).toVar(),pool=float(0).toVar()
      If(vergeGrass,()=>{
        soil.assign(max(soil,smoothstep(.14,.6,trod.add(ragged.mul(.8)).add(fines.b.sub(.5).mul(.35)))))
        // People tread a way up a bank. The blades leave the same place free, and grow into it from both sides.
        If(rise.greaterThan(CLIMB*.7),()=>{
          const path=smoothstep(TREAD*2.1,TREAD*.3,wayUpAt(p,normalLocal.xz).add(ragged.mul(.5))).mul(smoothstep(CLIMB*.8,CLIMB*1.25,rise)).mul(one.sub(smoothstep(30,60,reach)))
          // Feet lay roots and stones bare.
          slid.assign(path.mul(.6))
          soil.assign(max(soil,path.mul(.85)))
        })
      }).ElseIf(among(id,6,10,11,16,19,23,24).and(reach.lessThan(26)),()=>{
        // Shoes carry sand from a worn place onto the paving beside it. It lies thinly, and first in the joints.
        const drift=vec2(grown(p,67),grown(p,67,.41)).sub(.5).mul(.34).add(vec2(patina,grown(p,1.7)).sub(.5).mul(.3)).toVar()
        const beside=(x:number,z:number)=>select(material(ivec2(clamp(groundUV.add(vec2(x,z).add(drift).mul(origin.z)).add(1),vec2(0),dim.sub(1)))).lessThan(1.5),1,0)
        const near=beside(.38,.12).add(beside(-.38,-.12)).add(beside(-.12,.38)).add(beside(.12,-.38)).add(beside(.17,.2)).add(beside(-.17,-.2)).add(beside(0,0)).div(7).toVar()
        // At the foot of a bank earth has run out over it.
        soil.assign(max(soil,smoothstep(.24,.36,rise.add(ragged.mul(.1))).mul(.95)))
        If(near.greaterThan(.05),()=>{
          const worn=smoothstep(.44,.62,trodden(p.add(drift),dim)).mul(one.sub(smoothstep(16,26,reach)))
          soil.assign(max(soil,worn.mul(smoothstep(.08,.6,near.mul(1.15).add(ragged.mul(.8)).add(recess.mul(.35)))).mul(.96)))
        })
      })
      If(soil.greaterThan(.01),()=>{
        const earth=bareEarth({p,footprint,sun:u.sunDir.xz.div(max(length(u.sunDir.xz),.001)),grown,slid,lot:cell=>as4(grains.load(ivec2(fract(floor(cell).div(256)).mul(256))))})
        // Wet earth is dark. A few puddles stand in the hollows of what is trodden hard, and the rest of the rain drains away.
        If(vergeGrass.and(water.greaterThan(0)),()=>{
          const deep=earthPool(patina,grown(p,HOLLOW)).add(grown(p,13).sub(.5).mul(.02)).sub(one.sub(rain).mul(.12)).toVar()
          earth.colour.mulAssign(one.sub(water.mul(smoothstep(-.16,.02,deep).mul(.3).add(.34))))
          pool.assign(smoothstep(.0,.02,deep).mul(soil).mul(water).mul(one.sub(slid)).mul(smoothstep(.985,.995,normalLocal.y)).mul(one.sub(smoothstep(24,34,reach))))
        }).Else(()=>{earth.colour.mulAssign(one.sub(water.mul(.4)))})
        albedo.assign(mix(albedo,earth.colour,soil))
        look.lean.assign(mix(look.lean,earth.lean.mul(near),soil).mul(one.sub(pool)))
        // Only a puddle mirrors. Sand on the paving takes the film of water away.
        look.flood.assign(mix(look.flood,pool,soil))
        look.recess.mulAssign(one.sub(soil))
        // Bare earth has no share in the light that blades catch from the sky. With it the last grass on a worn place stood out like camouflage.
        look.grass.mulAssign(one.sub(smoothstep(0,.6,soil)))
        moisture.assign(select(vergeGrass,select(pool.greaterThan(0),.22,0),moisture))
        look.soaked.assign(select(vergeGrass,soaked({rain,snow},reach).mul(pool),look.soaked.mul(one.sub(soil))))
      })
    })
    // The quarter-metre wear map follows the rails. Its channels
    // switch to tyre pressure and footprints when snow settles.
    If(scanned.greaterThan(0).and(snow.lessThan(.01)).and(reach.lessThan(43)).and(elsewhere(among(id,...(way?[0,1,7,25]:[0,1,7,13,22,25])))),()=>{
      const {tread,close}=tyrePaths(p,across,down)
      const lawn=id.lessThan(1.5)
      const pressure=tread.add(speck.sub(.5).mul(.1)).toVar()
      const band=smoothstep(select(lawn,.09,.38),.73,pressure).mul(close).toVar()
      const rust=mix(vec3(.088,.037,.015),vec3(.23,.146,.069),smoothstep(.38,.75,fines.r))
      const dust=mix(albedo.mul(vec3(.55,.41,.32)),rust,.35)
      const track=mix(select(lawn,vec3(.061,.039,.018),dust),vec3(.026,.019,.016),smoothstep(.6,.81,pressure))
      const deposit=smoothstep(.22,.78,patina).mul(.44).add(.53)
      albedo.assign(mix(albedo,track,band.mul(deposit)))
    })
    // Road granite takes up tyre rubber on both sides of the rails.
    // Carry a rough tar joint across the change to asphalt, off the kerbs.
    if(!initialLevel.compact)If(blend.greaterThan(0).and(id.equal(7).and(second.equal(22)).or(id.equal(22).and(second.equal(7)))),()=>{
      const joint=smoothstep(.04,.48,blend.add(speck.sub(.5).mul(.17)))
      const tar=vec3(.039,.035,.032).mul(speck.mul(.7).add(.65))
      albedo.assign(mix(albedo,tar,joint.mul(near).mul(one.sub(snow))))
    })
    const pond=inland(id).toVar()
    If(pond,()=>{
      // Still water: a dark body under broken sky colour. Ice carries snow.
      const drift=grown(p,.31,vec2(.05,-.03).mul(u.t))
      albedo.assign(mix(mix(base,skyMid.mul(.30),.36).mul(drift.mul(.20).add(.90)),vec3(.74,.79,.84).mul(patina.mul(.12).add(.9)),snow.mul(.85)))
      moisture.assign(1)
    })
    if(!initialLevel.compact)If(id.equal(4).or(id.equal(5)).and(world.y.lessThan(9)),()=>{
      // Broad bands of wet stone and sand are still visible across a bay,
      // where the fine grain and individual seams no longer resolve.
      const level=world.y.add(noise(p.mul(.081)).sub(.5).mul(1.13))
      const wash=one.sub(smoothstep(.35,2.4,level))
      const beach=mix(vec3(.34,.26,.18),vec3(1.22,1.06,.87),one.sub(wash))
      const stone=mix(vec3(.18,.21,.23),vec3(.86,.81,.76),one.sub(wash))
      albedo.mulAssign(mix(vec3(1),select(id.equal(4),stone,beach),smoothstep(42,160,reach).mul(one.sub(snow))))
    })
    // Saturated shoreline band and a narrow, wet granite edge.
    const rocky=rockLook.cover
    wet.assign(one.sub(smoothstep(.21,.89,world.y)).mul(one.sub(painter.lies)))
    lies.assign(max(lies,painter.lies))
    look.ice.assign(max(look.ice,painter.ice))
    If(rocky.greaterThan(.5).and(world.y.lessThan(.83)),()=>{
      const pool=one.sub(smoothstep(.22,.62,world.y.add(speck.mul(.11)).sub(mineral.r.mul(.18))))
      albedo.assign(mix(albedo,albedo.mul(vec3(.44,.55,.31)),pool.mul(one.sub(snow))))
    })
    If(id.equal(5).and(world.y.lessThan(1.95)),()=>{
      // A low crest has a long sunward slope and a steep lee. Distort
      // the wind rows slowly, then break them where the waves reach.
      const level=world.y.add(patina.sub(.5).mul(.16)).add(speck.mul(.024)).toVar()
      // The last dry samples often share the compiler's 34 cm floor.
      // Their interpolated slope still finds the drop to open water.
      const lip=smoothstep(.075,.52,length(normalLocal.xz).add(speck.sub(.5).mul(.12)))
      const wash=one.sub(smoothstep(.31,.59,level)).mul(lip.mul(.81).add(.19)).mul(one.sub(snow)).toVar()
      const visible=one.sub(smoothstep(.014,.064,footprint)).mul(one.sub(snow)).mul(one.sub(smoothstep(1.2,1.9,level)))
      const phase=q.x.mul(27).add(mineral.g.mul(15)).add(sin(q.y.mul(2.7)).mul(.72)).add(scatter.mul(6)).toVar()
      const crest=sin(phase).sub(sin(phase.mul(2)).mul(.4)).mul(.155).mul(visible).mul(one.sub(wash.mul(.74)))
      wet.assign(wash)
      albedo.mulAssign(mix(vec3(1.08,1.06,1.03),vec3(.44,.39,.33),wash).mul(one.add(crest)))
      // Broken ribbons of wrack hold pebbles along the last high-water mark.
      const ridge=one.sub(smoothstep(.018,.138,abs(level.sub(.5).add(mineral.r.sub(.5).mul(.22)))))
      const weed=smoothstep(.42,.64,speck.mul(.28).add(scatter.mul(.4)).add(fines.r.mul(.32))).mul(ridge).mul(one.sub(snow))
      albedo.assign(mix(albedo,vec3(.069,.061,.021),weed.mul(.93)))
      If(reach.lessThan(15),()=>{
        const grid=q.mul(7).add(vec2(grown(p,2.4),grown(q,3.8)).mul(.77)).toVar(),pick=as4(texture(u.grains.value,floor(grid).add(.5).div(256)).level(float(0))).rgb.toVar()
        const at=fract(grid).sub(.5).add(pick.gb.sub(.5).mul(.54)).toVar()
        const d=length(at.mul(vec2(1,1.36))),r=pick.r.mul(.18).add(.054),blur=max(.016,footprint.mul(4))
        const chip=one.sub(smoothstep(r.sub(blur),r.add(blur),d))
        const shade=one.sub(smoothstep(r,r.add(.13),length(at.add(vec2(.037,-.06)))))
        const count=smoothstep(.86,.95,fract(pick.r.mul(7.23)).add(ridge.mul(.27)).sub(wash.mul(.08))).mul(visible)
        albedo.mulAssign(one.sub(shade.mul(.6).mul(count)))
        albedo.assign(mix(albedo,vec3(.26,.225,.185).mul(pick.g.mul(1.3).add(.26).sub(at.y.mul(2.2))),chip.mul(count)))
        // Alternating heels and toes only near a paved or gravel approach.
        const path=(x:number,y:number)=>among(material(ivec2(floor(clamp(groundUV.add(vec2(x,y).mul(origin.z)),vec2(0),dim.sub(2)).add(1)))),6,9,10,12,23)
        If(path(2,0).or(path(-2,0)).or(path(0,2)).or(path(0,-2)),()=>{
          const step=q.y.div(.69).toVar(),side=fract(floor(step).mul(.5)).sub(.25).mul(.39)
          const axis=q.x.add(sin(q.y.mul(.54)).mul(.43)).add(side)
          const foot=vec2(fract(axis.div(2.6)).sub(.5).mul(2.6),fract(step).sub(.5).mul(.69))
          const sole=min(length(foot.sub(vec2(0,.044)).mul(vec2(1,.57))),length(foot.add(vec2(0,.087))).add(.009))
          const print=one.sub(smoothstep(.029,.069,sole)).mul(visible).mul(smoothstep(.27,.58,scatter))
          albedo.mulAssign(one.sub(print.mul(.53)))
        })
      })
      rough.assign(mix(.9,.26,wash))
      spec.assign(wash.mul(.58))
    })
    if(kind!=='edges')If(vegetation.and(wet.greaterThan(.01)).and(rocky.lessThan(.5)),()=>{
      albedo.assign(mix(albedo,swatch(float(4)).mul(patina.mul(.24).add(.82)),wet.mul(.72)))
    })
    // On Ultra the stones are soaked as far up as the waves reach, and overgrown where they always stand in the water.
    if(initialLevel.deep)If(world.y.lessThan(SPLASHED).and(id.equal(5).not()).and(vegetation.not().or(rocky.greaterThan(.5))),()=>{
      const marks=waterline(world),bare=one.sub(snow.mul(.85))
      albedo.assign(mix(albedo,steeped(albedo,marks),bare))
      wet.assign(max(wet.mul(.5),marks.wet.mul(bare).mul(.9)))
    })
    albedo.mulAssign(one.sub(wet.mul(.44)))
    If(high,()=>{
      const finish=(r:F|number,s:F|number)=>()=>{
        rough.assign(r)
        spec.assign(s)
      }
      If(pond,finish(mix(.14,.8,snow),1))
        .ElseIf(rocky.greaterThan(.5),finish(painter.rough,.12))
        .ElseIf(vegetation,finish(.95,0))
        .ElseIf(asphalt,finish(clamp(float(.5).sub(fines.b).mul(.20).add(.54).sub(look.tar.mul(.22)),.34,.78),look.tar.mul(.2).add(.34)))
        .ElseIf(sett,finish(mix(.40,.90,recess),one.sub(recess.mul(.85)).mul(.46)))
        .ElseIf(slab,finish(mix(.50,.90,recess),one.sub(recess.mul(.8)).mul(.34)))
        .ElseIf(id.equal(25),finish(.52,.30))
        .Else(finish(.86,.06))
      If(vegetation.not().or(rocky.greaterThan(.5)).and(pond.not()),()=>{
        const puddle=water.mul(smoothstep(.26,.62,patina.add(speck.mul(.22)).sub(dried))).mul(one.sub(snow)).mul(left())
        const damp=max(look.flood,max(select(asphalt,0,puddle),wet.mul(.85))).toVar()
        if(initialLevel.passes===3)damp.mulAssign(one.sub(soil).mul(look.closes))
        rough.assign(mix(rough,.09,damp))
        spec.assign(mix(spec,.92,damp))
      })
      spec.mulAssign(one.sub(snow.mul(.85)).mul(near.mul(.65).add(.35)))
    })
    If(asphalt,()=>{
      const worn=smoothstep(.03,.94,polish).mul(patina.mul(.55).add(.45))
      // Wheels polish asphalt, and still it is matt until it is wet.
      rough.assign(mix(rough,mix(.8,initialLevel.passes===3?.72:.48,worn),u.cloud.mul(.7).mul(one.sub(water))))
    })
    if(road){
      const film=initialLevel.passes===3?water.mul(look.closes):water
      rough.assign(mix(rough,mix(.7,.42,film),look.iron.mul(one.sub(look.flood))))
      spec.assign(mix(spec,mix(.35,.8,film),look.iron))
      rough.assign(mix(rough,mix(.74,.3,film),look.kerb))
      spec.assign(mix(spec,mix(.22,.7,film),look.kerb))
      look.binder.mulAssign(one.sub(look.kerb))
    }
    If(look.granite.greaterThan(0),()=>{
      const dry=one.sub(water).mul(one.sub(snow))
      rough.assign(mix(rough,mix(.52,.9,recess).sub(polish.mul(way?.11:.08)),dry))
    })
    // Slush water stands in the wheel tracks.
    If(look.ice.greaterThan(0),()=>{
      rough.assign(mix(rough,.27,look.ice))
      spec.assign(mix(spec,.8,look.ice))
    })
    // Use the ground grid's existing contact mask. Deepen the foot of
    // walls and kerbs without another lookup or another shadow map.
    // Where the grid of bounced light works, the shade that is measured in the picture darkens them too. The painted gutter
    // then stays pale, or granite beside snow turns black.
    const shut=one.sub(occlusion).mul(mix(1,max(curb,u.bounced.mul(.72)),near)),contact=(initialLevel.passes===3?mix(shut,1,u.traced):shut).toVar()
    const diffuse=smoothstep(.66,.93,u.cloud).mul(one.sub(u.night)).mul(one.sub(snow)).mul(one.sub(water)).toVar()
    // A phone has pale asphalt, which cloud must not make as bright as the kerb. On High and Ultra the colours are measured, and cloud leaves them alone:
    // with half of them, dry streets on a grey day were as dark as wet ones.
    if(DULL<1)albedo.mulAssign(mix(1,select(among(id,...(way?[7,24,25]:[7,13,22,24,25])),DULL,1),diffuse))
    // The foot of a wall sees less sky, but no less sun.
    look.contact.assign(contact.mul(mix(1,contact,max(sunBright,diffuse).mul(near).mul(one.sub(u.bounced)))))
    const beyond=length(rawUV.sub(groundUV)).toVar()
    If(beyond.greaterThan(0),()=>{albedo.assign(mix(albedo,perimeter(p),smoothstep(0,transition,beyond.div(origin.z))))})
    return albedo
  })()

  const world=positionLocal
  function nearLight(light:Light){
    if(initialLevel.passes===3)If(look.front.greaterThan(0),()=>{
      const sky=light.indirectDiffuse,above=lightFrom(world,vec3(0,1,0)).toVar()
      sky.assign(mix(sky,frontSky(sky,{albedo:diffuseColor.rgb,above,sun:u.open.sub(u.shaded),reached:look.reached}),look.front))
    })
    const beam=cloudSun(world)
    light.directDiffuse.mulAssign(beam)
    light.directSpecular.mulAssign(beam)
    // The ground grid is as fine as the four-metre sky map or finer.
    // Interpolate its fill instead of binding a seventeenth fragment texture.
    const above=varying(Fn(()=>{
      const {fill,visible}=streetLight(u,world)
      return vec4(fill,visible)
    })()),street=initialLevel.compact?above:null
    light.indirectDiffuse.mulAssign(above.xyz.mul(look.contact))
    // In a photograph all stones in the shade are nearly one brown. Their own colours show in the sun.
    if(initialLevel.passes===3)light.indirectDiffuse.mulAssign(mix(vec3(1),look.even,look.near.mul(.62).mul(one.sub(look.snow))))
    if(!initialLevel.compact)skyOnGrass(light,look.grass,{cloud:u.cloud,night:u.night,snow:look.snow})
    if(initialLevel.deep)lampOnGrass(light,look.grass.mul(look.snow.oneMinus()),u.night)
    const lit=mix(look.contact,1,max(u.clearDay,sunBright.mul(.6)))
    light.directDiffuse.mulAssign(lit)
    const {spec,moisture,patina,near,snow:lies}=look,guessed=one.sub(max(u.clearDay,u.bounced))
    // Dirty snow counts as less than snow, but it hides what lies below just as well. Asphalt and granite must not differ under it.
    const buried=cleared?max(lies,snow):lies
    If(lies.greaterThan(.01),()=>{
      snowFill(light,lies,u)
    })
    // Rough binder scatters blue skylight. Keep the low sun, lamps and
    // reflections coloured by adjusting only the indirect light under them.
    If(max(look.binder,look.granite).greaterThan(0),()=>{
      // A tall building can hide the sun even at noon. Keep the aggregate
      // visible under skylight, but leave lamps and the film of rain alone.
      const shelter=max(look.binder,look.granite.mul(.69)).mul(one.sub(smoothstep(.005,.046,luminance(light.directDiffuse))))
        .mul(one.sub(u.night)).mul(one.sub(look.soaked)).mul(one.sub(buried)).toVar()
      const shade=max(look.granite.mul(.73),one.sub(smoothstep(.26,.65,u.sunDir.y))).mul(one.sub(buried)).mul(.86).max(shelter).mul(guessed).toVar()
      const sky=light.indirectDiffuse
      sky.assign(mix(sky,vec3(luminance(sky)).mul(vec3(1.03,1.02,1.01)),shade))
      sky.mulAssign(shelter.mul(.81).mul(guessed).add(1))
      if(street){
        // At either end of a passage the roof occupies less of the sky.
        // Return soft daylight to dry asphalt only where the sun misses it.
        const open=smoothstep(.02,.38,street.w)
        // In open streets the sky already supplies most of the fill.
        const diffuse=mix(.010,.019,open).mul(mix(1,.45,smoothstep(.22,.46,street.w)))
        const bounce=diffuse.mul(look.binder).mul(shelter).mul(smoothstep(.02,.24,u.sunDir.y))
        const flecks=look.speck.mul(.48).add(.76)
        const grain=clamp(luminance(sky).mul(66),0,1.2).add(.85)
        sky.addAssign(vec3(.86,.95,1.13).mul(bounce).mul(flecks).mul(grain))
      }
      light.indirectSpecular.mulAssign(one.sub(shade.mul(.83)))
    })
    // At a shallow angle, the ridges on setts and the sides of
    // wheel tracks shield the hollow behind them from direct light.
    const rake=u.raking.mul(initialLevel.passes===3?look.granite.mul(one.sub(lies)):max(lies,look.granite)).mul(one.sub(look.front))
    if(initialLevel.passes===3)If(lies.greaterThan(0),()=>{
      // A sun this low lights the near sides of all lumps, and their tops hide most of the hollows from the eye. Sun also goes through snow,
      // so a side that looks away is dim and not black. With the plain cosine half of a street in the sun was black stripes.
      const toward=dot(look.lean,u.sunDir.xz).div(u.sunDir.y.max(.16)).toVar()
      light.directDiffuse.mulAssign(mix(1,toward.div(abs(toward).mul(.62).add(1)).add(1.12).max(.1),lies))
    })
    const fall=dot(look.lean,u.sunDir.xz).mul(3).sub(look.recess.mul(initialLevel.passes===3?.12:.3)).clamp(-.74,.44)
    light.directDiffuse.mulAssign(fall.mul(rake).add(1))
    If(look.granite.greaterThan(0),()=>{
      // The lip facing away from the sun shields the low end of the stone.
      // Use the same filtered slope as the normal so the shadow dies with it.
      const slope=dot(look.lean,u.sunDir.xz)
      const shade=clamp(slope.mul(1.65).sub(look.recess.mul(initialLevel.passes===3?.2:.64)),-.8,.34)
      light.directDiffuse.mulAssign(shade.mul(sunBright).mul(one.sub(lies)).mul(one.sub(look.front)).add(1))
    })
    // Where the sun itself falls. Below, lamps count too.
    const sunny=smoothstep(.001,.01,luminance(light.directDiffuse)).toVar()
    addLamplight(light,world,vec3(0,1,0))
    // The phone adds lamp pools here. Let the same ridges and wheel
    // tracks catch light from them as from the low sun.
    If(lies.greaterThan(.3),()=>{
      // The sky is brightest round a low sun. So a lump in the shade of a house still has a warm side and a blue one.
      if(initialLevel.passes===3)light.indirectDiffuse.mulAssign(vec3(.62,.45,.2).mul(dot(look.lean,u.sunDir.xz).clamp(-.45,.6)).mul(u.raking).mul(sunBright).add(1))
      light.indirectDiffuse.mulAssign(look.drift)
      light.directDiffuse.mulAssign(look.drift)
    })
    const view=normalize(cameraPosition.sub(world)).toVar(),added=vec3(0).toVar()
    const sun=sunlight.mul(sunBright).toVar()
    // Before the branches: a derivative inside one is undefined at its edge, see docs/webgpu.md.
    const metre=fwidth(world.xz).toVar(),east=dFdx(world.xz).toVar(),south=dFdy(world.xz).toVar(),flat=normalize(cross(dFdx(world),dFdy(world))).toVar(),up=slopeOf(u)
    // Rain drains into loose ground. Neither the compact preset’s minimum
    // sheen nor the shoreline finish should mirror the sky in dry soil.
    const strength=select(high,spec,mix(.12,.62,moisture).mul(one.sub(snow.mul(.85)))).mul(one.sub(look.loose))
    // A long view down the street catches the sky in the smooth faces
    // of the setts and the wheel-polished binder. Grit, joints and the
    // shoulder scatter it. Wet paving below has its own reflection.
    const facing=one.sub(smoothstep(.04,.44,abs(view.y)))
    const skin=look.binder.mul(look.tar).add(look.granite.mul(one.sub(look.recess)).mul(.46)).toVar()
    // Below a closed sky a polished track would be one long pale streak, as on a wet road.
    if(initialLevel.passes===3)skin.mulAssign(u.lid.mul(one.sub(water)).mul(one.sub(lies)).mul(-.7).add(1))
    // At a shallow angle the wheel tracks catch a narrow patch of sky.
    // Snow between the wheels stays matt.
    const sheen=skin.mul(one.sub(lies)).add(look.ice.mul(.56)).mul(facing).mul(near).mul(one.sub(look.soaked))
    // Each stone has its own polish. Noise that ignores the stones reads as waves at a shallow angle.
    const broken=mix(.45,clamp(look.tone,.1,.9),look.granite)
    light.directSpecular.mulAssign(strength)
    light.indirectSpecular.mulAssign(strength.mul(one.sub(look.soaked)))
    // A stone that is only damp has less of the street in it, but no sky in its place. Between dry and wet, slabs lay there as white as snow.
    // The picture of the sky knows no houses, and shade had a grey-violet film. Of what the open sky gives, the grid of bounced light says how much
    // comes to this place, and so much of it is mirrored here.
    const reaches=initialLevel.passes===3?float(1).toVar():undefined,comes=vec4(0).toVar()
    if(reaches)If(u.night.lessThan(1),()=>{
      comes.assign(lightFrom(world,vec3(0,1,0)))
      reaches.assign(mix(1,luminance(comes.rgb).div(max(luminance(u.shaded),1e-4)).min(1),comes.w.mul(one.sub(u.night))))
    })
    // One half of what a rough stone mirrors is the stones before it.
    const across=u.horizon.mul(reaches??1).mul(.5).toVar()
    if(reaches){
      // On a clear day `sky-light.ts` has the houses in the mirror of all dull things already, but from the grid, which makes them far too bright.
      light.indirectSpecular.mulAssign(reaches)
      // Seen along the ground, stone mirrors what stands above the horizon down the street, as wet stone does, and as much of it as its finish says.
      // Its lower half would be the road itself, which the stones hide from each other. That is all, so there it has no polish of its own.
      // No lamp in that picture may outshine the sky. The share holds for level ground: a boulder by the sea was as white as the sky.
      const level=smoothstep(.95,.99,abs(flat.y)).mul(one.sub(rockLook.cover)).toVar()
      If(viewsShown.greaterThan(0).and(facing.mul(level).greaterThan(.01)).and(u.night.lessThan(1)).and(look.loose.lessThan(.99)).and(lies.lessThan(.99)).and(look.soaked.lessThan(.99)),()=>{
        const by=facing.mul(level).mul(one.sub(u.night)).toVar(),seen=vec3(0).toVar()
        const share=vec2(DFGLUT({roughness,dotNV:abs(view.y)}) as unknown as Node<'vec2'>).toVar()
        // Grains lean aside too. With one look the strip of sky between two rows of houses lay on the road as a band with sharp edges.
        for(const {aside,up,tall,part} of STREET_LOOKS)
          seen.addAssign(groundStreak(normalize(vec3(view.x.add(view.z.mul(aside)).negate(),max(abs(view.y),up),view.z.sub(view.x.mul(aside)).negate())),float(tall)).mul(part))
        seen.assign(ungilt(seen).mul(luminance(u.horizon).div(max(luminance(seen),1e-4)).min(1)))
        // That picture is the one from the eye, which may see over a wall at whose foot these stones lie: a church in the low sun lay there on 25 m of setts in
        // deep orange. The grid knows how much light comes to this place at all, and in the traced picture a dry stone mirrors about as much. Asked sideways, it
        // still had the church that looks over the edge of the wall. What is far too bright is not what the stone sees, so then its colour goes as well.
        const fits=luminance(comes.rgb).mul(1.3).div(max(luminance(seen),1e-4)).min(1).toVar()
        seen.assign(mix(seen,mix(comes.rgb,seen.mul(fits),smoothstep(.5,1,fits)),comes.w))
        const mirror=seen.mul(share.x.mul(.04).add(share.y)).mul(one.sub(look.loose)).mul(one.sub(lies)).mul(one.sub(look.soaked))
        light.indirectSpecular.assign(mix(light.indirectSpecular,mirror,by))
        across.mulAssign(one.sub(by))
      })
    }
    if(!initialLevel.compact)light.indirectSpecular.mulAssign(water.mul(left()).mul(4).min(1).mul(select(moisture.greaterThan(0),mirrored(snow,distance(world,cameraPosition)),0)).oneMinus())
    // The polish of a dry stone is visible at grazing angles even in open shade.
    // At that angle a stone mirrors the low edge of the sky, and only where no house hides it. On a clear day the sky
    // higher up is so blue that it would paint the shade. Standing water in the slush keeps only the brightness.
    const low=u.horizon.mul(above.w).toVar(),known=float(0).toVar()
    // With true mirrors the light of the street is known. A rough stone mirrors that: the houses at the end of it and the strip of sky.
    if(reaches){
      known.assign(1)
      low.assign(across)
    }else if(!initialLevel.compact)If(viewsShown.greaterThan(0).and(sheen.greaterThan(.004)),()=>{
      const seen=lightFrom(world,vec3(view.x.negate(),abs(view.y),view.z.negate()))
      known.assign(seen.w)
      low.assign(mix(low,seen.rgb.mul(.5),known))
    })
    const open=mix(mix(skyMid,u.horizon,u.raking.mul(.82)),low,max(u.unaided,u.clearDay.mul(.7)).max(known)),source=mix(open,vec3(luminance(open)),look.ice.mul(.72))
    light.indirectSpecular.addAssign(source.mul(sheen).mul(broken.mul(.43).add(.084)).mul(one.sub(u.night)))
    If(lies.greaterThan(.2).and(sunBright.greaterThan(.04).or(underLamps.snow.greaterThan(.1))).and(near.greaterThan(.05)).and(rockLook.cover.lessThan(.5)),()=>{
      if(initialLevel.passes===3){
        // Crystals of 3 mm. Further off one stands for as many as share some twenty pixels, so a glint is a point as fine as the picture at any
        // distance. Each flashes only from its own direction and twinkles as the eye moves, nearly all of them faintly. The shade has none.
        const turned=east.x.mul(south.y).sub(east.y.mul(south.x)).toVar(),area=max(abs(turned),1e-9).toVar()
        const fine=exp2(floor(log2(area.mul(20).sqrt().reciprocal().min(330)))).toVar(),crystal=world.xz.mul(fine).toVar(),own=floor(crystal).toVar()
        const seed=chance(own).toVar(),off=crystal.sub(own).sub(fract(vec2(seed.mul(37),seed.mul(91))).mul(.6).add(.2)).div(fine).toVar()
        const points=vec2(off.x.mul(south.y).sub(off.y.mul(south.x)),off.y.mul(east.x).sub(off.x.mul(east.y))).div(area)
        const spark=one.sub(smoothstep(.35,1,length(points))).mul(smoothstep(.8,1,fract(seed.mul(61).add(dot(view,vec3(17,9,23)))))).mul(fract(seed.mul(173)).pow(6).mul(2.6).add(.06))
        const shine=sun.mul(sunny).add(light.directDiffuse.mul(underLamps.snow).mul(3))
        added.addAssign(shine.mul(spark).mul(lies).mul(one.sub(look.wetness.mul(.8))).mul(one.sub(smoothstep(12,34,distance(world,cameraPosition)))))
      }else{
        // Single crystals, smaller than a pixel beyond a few metres. Each one
        // flashes only from its own direction, so they twinkle as the eye moves.
        const crystal=world.xz.mul(31).toVar(),own=floor(crystal).toVar(),wide=metre.mul(31)
        const seed=chance(own).toVar(),facet=fract(seed.mul(61).add(dot(view,vec3(17,9,23))))
        const spark=one.sub(smoothstep(.12,.42,length(crystal.sub(own).sub(.5)))).mul(smoothstep(.918,.99,seed)).mul(smoothstep(.86,1,facet))
        const shine=sun.mul(1.45).add(skyMid.mul(.61)).add(light.directDiffuse.mul(underLamps.snow).mul(5))
        added.addAssign(shine.mul(spark).mul(lies).mul(one.sub(smoothstep(.35,1.1,max(wide.x,wide.y)))))
      }
    })
    light.directSpecular.addAssign(added)
    If(look.soaked.greaterThan(0),()=>{
      const {directDiffuse,directSpecular,indirectDiffuse,indirectSpecular}=light,{speck,scatter,grain,tone,recess}=look
      const dry=directDiffuse.add(grainLight(directSpecular)).add(indirectDiffuse).add(indirectSpecular).toVar(),p=world.xz
      // The film makes a stone dark by itself, so the first drops must not do it twice.
      const film=wetPaving(u,u.grains.value,initialLevel.passes===3?dry.div(look.damp):dry,{p,metre,world,view,up,moisture,patina,speck,scatter,grain,tone,recess,near,flood:look.flood,held:look.held,lean:look.lean,...initialLevel.passes===3?{water:look.water,foam:look.foam,worn:look.worn,setts:look.granite,closed:look.closed}:{}})
      directDiffuse.assign(mix(dry,film,look.soaked))
      for(const part of [directSpecular,indirectDiffuse,indirectSpecular])part.assign(vec3(0))
    })
    addStreaks(light,world,abs(flat.y))
  }

  // The coarse ground behind the tiles, down to where they have not loaded yet.
  function far(excluded:Texture,extent:V2,shift:readonly [number,number],wrap:number){
    const uv=world.xz.sub(origin.xy),beyond=abs(uv.sub(clamp(uv,vec2(0),extent))),outside=length(beyond)
    const paint=Fn(()=>{
      const b=beyond.toVar(),inside=ivec2(clamp(uv.div(192),vec2(0),span(texture(excluded)).sub(1)))
      // Two exterior axes meet beyond both detail strips. Keep the corner.
      Discard(length(b).lessThan(transition).and(min(b.x,b.y).equal(0)).and(as4(texture(excluded).load(inside)).r.greaterThan(.5)))
      // The picture of the ground repeats, and holds what is near the player.
      const id=material(ivec2(clamp(floor(uv.div(8).add(.5)),vec2(0),extent.div(8))).add(ivec2(...shift)).mod(int(wrap))).toVar()
      const base=select(inland(id),vec3(.09,.127,.10),swatch(id)).toVar()
      If(id.lessThan(3.5).or(id.equal(14)),()=>{base.assign(mix(base,base.mul(vec3(1.42,.90,.70)),autumn))})
      if(!initialLevel.compact){
        // Wet rock and sand follow the waterline, even beyond the last
        // detailed tile. A broad drying band breaks up the distant bank.
        const patch=noise(world.xz.mul(.081)).sub(.5)
        const wet=smoothstep(.35,2.4,world.y.add(patch.mul(1.13))).oneMinus()
        const bank=select(id.equal(5),vec3(1.22,1.06,.87),vec3(.86,.81,.76))
        base.mulAssign(mix(vec3(1),bank,select(id.equal(4).or(id.equal(5)),1,0)))
        base.mulAssign(mix(vec3(1),vec3(.29,.34,.41),wet))
      }
      base.assign(mix(base,vec3(.77,.8,.82),u.snow.mul(.64)))
      base.mulAssign(noise(world.xz.mul(.018)).mul(.24).add(.88).mul(noise(world.xz.mul(.08)).mul(.36).add(.78)))
      return select(length(b).greaterThan(0),perimeter(world.xz,(p,scale)=>noise(p.mul(scale))),base)
    })()
    // Fade into the sky beyond the last ground.
    const light=(l:Light)=>{
      addLamplight(l,world,vec3(0,1,0))
      const away=smoothstep(0,fadeDistance,outside).toVar()
      l.directDiffuse.mulAssign(one.sub(away))
      l.indirectDiffuse.mulAssign(one.sub(away))
      l.directSpecular.addAssign(u.horizon.mul(away))
    }
    return (map:Texture,at:Vector3)=>{
      const m=new GroundMaterial(map,at,light)
      m.colorNode=paint
      // Each tile that loads or goes is marked in the mask. With an old mask the coarse ground flickers through the snow.
      return steady(m,excluded)
    }
  }

  const bentNormal=Fn(()=>{
    const n=normalize(cameraViewMatrix.transformDirection(rockLook.normal)),flat=normalize(normalViewGeometry).toVar()
    // Relief comes from the fine pavement joints or a scanned stone.
    If(high.or(scanned.greaterThan(0)),()=>{flat.assign(normalize(flat.add(initialLevel.passes===3?cameraViewMatrix.mul(vec4(look.lean.x,0,look.lean.y,0)).xyz.mul(look.snow.mul(-.85).add(1)):cameraViewMatrix.mul(vec4(look.lean.x,0,look.lean.y,0)).xyz)))})
    return select(rockLook.bent.greaterThan(.5),n,flat)
  })()
  const sunHere=(shadow:Node<'vec3'>)=>Fn(()=>{
    const free=shadow.toVar()
    look.reached.assign(free.g)
    return pastKerb(free)
  })()
  const paints=new Map<string,Node<'vec3'>>()
  const paintOf=(kind:Exclude<GroundKind,'far'>)=>{
    let paint=paints.get(kind)
    if(!paint)paints.set(kind,paint=nearPaint(kind))
    return paint
  }
  // One node for all tiles, or Three would write the whole shader once more for each of them.
  const position=facetPosition(u.grains.value,rock),plain=mix(look.rough,.9,look.snow)
  // Gravel and the edges of setts turn inside one pixel, and a lamp in smooth wet stone would light single pixels of them.
  const calm=initialLevel.compact?plain:plain.pow(4).add(unevenness(look.lean).mul(2)).pow(.25).min(1)
  // Whoever follows the light by itself looks at each pixel hundreds of times, so there the stone is as smooth as it is. A film of rain fills its pores.
  const finish=initialLevel.compact?calm:select(outputMode.lessThan(-10.5),mix(plain,plain.min(FILM),look.soaked.clamp(0,1).mul(step(plain,.72))),calm)
  function near(map:Texture,at:Vector3,skin:{map:Texture;at:Vector3},edgeMap:Texture|null,facets:boolean){
    const m=new GroundMaterial(map,at,nearLight)
    m.rock=skin.map
    m.rockAt=skin.at
    m.edges=edgeMap
    m.colorNode=paintOf(facets?'facets':edgeMap?'edges':'coarse')
    m.normalNode=bentNormal
    m.roughnessNode=finish
    m.side=FrontSide
    if(initialLevel.passes===3)Object.assign(m,{receivedShadowNode:sunHere})
    if(facets){
      m.positionNode=position
      Object.assign(m,{polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2})
    }
    return steady(m,scanEdition,ruts)
  }
  return {near,far,mask:openings({rcLand:land,rcOrigin:origin})}
}
