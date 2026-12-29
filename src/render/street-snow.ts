import type {Node,VarNode} from 'three/webgpu'
import {If,float,length,luminance,max,mix,select,smoothstep,vec2,vec3} from 'three/tsl'
import type {Light} from './gpu/lit.js'
import {initialLevel} from './levels.js'
import {SNOW,tyrePaths} from './materials.js'
import {carve} from './relief.js'
import {COVERED,LAYER,MINGLED,broken,crust,slush,thinned} from './snow-cover.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
interface Street {
  p:V2
  /** How far `p` moves in a pixel. Take them before any branch. */
  across:V2;down:V2
  /** Metres from the eye, and the share of the fine detail that is left there. */
  reach:F;detail:F
  /** Whether sharp relief is worth its price. */
  high:Node<'bool'>
  snow:F;falling:F
  /** 1 where people walk, 0 where wheels roll. */
  pavement:F
  /** Setts that serve both. Their worn edges run on until they meet wheels or rails. */
  shared?:Node<'bool'>
  /** A track bed that no car uses. Nobody brings grit there. */
  own:Node<'bool'>
  /** Joints of setts, which no wheel sweeps. */
  joint?:F
  /** Snow against a kerb. */
  bank?:F
  /** Noise of the ground: decimetres, centimetres and millimetres. */
  speck:F;grain:F;grit:F
  /** How the eye and the sun look at the ground, where snow stands high enough to hide some of it. */
  sight?:{run:V2;sun:V3;bright:F}
}

function thinSnow(albedo:VarNode<'vec3',V3>,{p,across,down,detail,snow,falling,pavement,shared,own,joint=float(0),bank=float(0),speck,grain,grit}:Street){
  const slope=vec2(0).toVar(),walk=float(pavement).toVar(),shade=float(1).toVar(),ice=float(0).toVar(),powder=float(0).toVar()
  const lain=mix(...COVERED,walk).toVar(),tone=vec3(...MINGLED).toVar(),soiled=float(.5).toVar(),open=float(1).toVar()
  // Cars bring the grit. A track of its own stays white.
  const driven=select(own,.12,mix(1,.72,falling))
  If(detail.greaterThan(0),()=>{
    const paths=tyrePaths(p,across,down)
    if(shared)walk.assign(select(shared,smoothstep(.01,.17,paths.tread).mul(smoothstep(.03,.24,paths.mark).oneMinus()),walk))
    powder.assign(smoothstep(.002,.021,max(paths.tread,paths.mark)).oneMinus())
    const lie=thinned(p,across,down,walk,paths)
    lain.assign(lie.cover)
    tone.assign(lie.tone)
    soiled.assign(lie.dirt)
    open.assign(lie.open)
    ice.assign(lie.shine.mul(walk.oneMinus()).mul(snow).mul(detail))
  })
  const dirt=driven.mul(walk.oneMinus()).toVar()
  // Wheels sweep the tops of the setts, not their joints.
  lain.assign(max(lain,joint.mul(.7)))
  const kerb=bank.mul(mix(.8,1,walk)),lies=snow.mul(open).toVar()
  const cover=mix(mix(...COVERED,walk),mix(lain,1,kerb),detail).mul(lies).toVar()
  tone.assign(mix(tone,slush(speck.sub(.5).mul(.4),float(.5)),kerb.mul(.6)))
  // Compacted snow still veils the warm pavement beneath it.
  albedo.assign(mix(albedo,vec3(luminance(albedo)).mul(vec3(.86,.95,1.08)),lies.mul(walk)))
  // The wheel tracks are wet through.
  albedo.mulAssign(ice.mul(.55).oneMinus())
  const lying=mix(vec3(...SNOW).mul(speck.mul(.26).add(grain.mul(.12)).add(.76)),tone.mul(grain.mul(.4).add(.8)),dirt)
  albedo.assign(mix(albedo,lying,cover))
  // Grit settles in the pressed path and leaves the powder on
  // either side white. Use the same footprint the paint sees.
  const path=smoothstep(.35,.85,lain.add(speck.sub(.5).mul(.17))).oneMinus().mul(walk).mul(lies).mul(detail)
  albedo.assign(mix(albedo,vec3(.36,.295,.222).mul(grit.mul(.88).add(.45)),path.mul(.76)))
  return {cover,ice,shade,sunlit:float(1),seen:p,slope:slope.mul(lies),powder,dirt,
    /** Snow that lies thick and clean enough to light up by itself. */
    packed:cover.mul(dirt.mul(max(soiled,kerb).mul(.45).add(.1)).oneMinus()),
    /** How much of its own relief the surface below keeps. */
    bare:cover.mul(mix(.97,.77,walk)).oneMinus()}
}

/** Snow with a thickness. What stands high enough hides the ground behind it and shades what lies beside it. */
function thickSnow(albedo:VarNode<'vec3',V3>,{p,across,down,reach,detail,high,snow,falling,pavement,shared,own,joint=float(0),bank=float(0),speck,grain,grit,sight}:Street){
  const slope=vec2(0).toVar(),shade=float(1).toVar(),sunlit=float(1).toVar(),walk=float(pavement).toVar(),seen=p.toVar()
  const here=tyrePaths(p,across,down)
  if(shared)walk.assign(select(shared,smoothstep(.01,.17,here.tread).mul(smoothstep(.03,.24,here.mark).oneMinus()),walk))
  const heap=bank.mul(mix(.8,1,walk)).toVar(),ground={pavement:walk,kerb:heap}
  const stands=(at:V2)=>crust(at,across,down,ground,undefined,false).height
  if(sight){
    const tall=smoothstep(18,30,reach).oneMinus().mul(LAYER).mul(snow).toVar()
    If(tall.greaterThan(.001),()=>{
      const top=p.sub(sight.run.mul(tall)).toVar()
      seen.assign(top.add(carve(sight.run,tall,shift=>stands(top.add(shift)),9)))
    })
  }
  const paths=sight?tyrePaths(seen,across,down):here,lie=broken(seen,across,down,walk,paths,heap),{height,edge,low}=lie
  const near=detail.mul(smoothstep(20,34,reach).oneMinus()).toVar()
  If(high.and(near.greaterThan(0)),()=>{
    const step=max(.018,length(vec2(length(across),length(down))).mul(.6)).toVar(),level=sight?height:stands(seen).toVar()
    slope.assign(level.sub(vec2(stands(seen.add(vec2(step,0))),stands(seen.add(vec2(0,step))))).mul(float(LAYER).div(step)).clamp(-2,2).mul(near))
    // A floor close under a broken edge sees little of the sky.
    shade.assign(mix(1,mix(1.05,.6,smoothstep(-.6,-.08,edge).mul(smoothstep(-.08,.08,edge).oneMinus())).sub(length(slope).min(1).mul(.2)),near))
    if(sight)If(sight.bright.greaterThan(.05),()=>{
      const away=sight.sun.xz.mul(float(LAYER).div(max(sight.sun.y,.08))).toVar(),hidden=float(0).toVar()
      for(const f of [.12,.3,.55,.85])hidden.assign(max(hidden,stands(seen.add(away.mul(f))).sub(height).sub(f).mul(7)))
      sunlit.assign(mix(1,hidden.clamp(0,1).oneMinus(),near))
    })
  })
  // Cars bring the grit. A track of its own stays white. Wheels sweep the tops of the setts, not their joints.
  const driven=select(own,.12,mix(1,.72,falling)).mul(walk.oneMinus()).toVar(),lies=snow.mul(lie.open).toVar()
  const cover=mix(mix(...COVERED,walk),max(lie.cover,joint.mul(.7)),detail).mul(lies).toVar()
  const ice=lie.shine.mul(walk.oneMinus()).mul(snow).mul(detail).toVar()
  albedo.mulAssign(ice.mul(.55).oneMinus())
  const white=vec3(...SNOW).mul(speck.mul(.2).add(grain.mul(.1)).add(.82))
  const tone=mix(vec3(...MINGLED),mix(lie.tone,slush(speck.sub(.5).mul(.4),float(.5)),heap.mul(.6).mul(walk.oneMinus())),detail).mul(grain.mul(.3).add(.85))
  albedo.assign(mix(albedo,mix(white,tone,max(driven,walk.mul(low))),cover))
  // Grit lies on the trodden path. The snow on either side stays white.
  albedo.assign(mix(albedo,vec3(.2,.17,.14),smoothstep(.52,.74,grit).mul(.5).add(.08).mul(low).mul(walk).mul(lies).mul(detail)))
  return {cover,ice,shade,sunlit,
    /** The place that the eye really meets. */
    seen,slope:slope.mul(lies),powder:mix(smoothstep(.002,.021,max(here.tread,here.mark)).oneMinus(),low.oneMinus(),walk),dirt:driven,
    packed:cover.mul(driven.mul(max(lie.dirt,heap).mul(.6).add(.1)).oneMinus()),
    bare:cover.mul(mix(.97,.77,walk)).oneMinus()}
}
/** Snow on whatever people walk and wheels roll on, laid over the colour so far. The ground and the decks of bridges share it, so it runs
 * on over a joint. Nothing below a roof is white. */
export const streetSnow=(albedo:VarNode<'vec3',V3>,street:Street)=>(initialLevel.compact?thinSnow:thickSnow)(albedo,street)

/** The light on snow that lies `packed` thick. The sky sets the colour of its diffuse bounce. Keep the direct light, and let the fill fall away at dusk. */
export function snowFill(light:Light,packed:F,{night,skyMid}:{night:F;skyMid:V3}){
  const fill=night.oneMinus().mul(.161).mul(smoothstep(.3,.96,packed))
  const sky=light.indirectDiffuse
  const deficit=max(0,fill.sub(luminance(sky.add(light.directDiffuse))))
  sky.addAssign(deficit.mul(skyMid).div(max(.04,luminance(skyMid))))
}
