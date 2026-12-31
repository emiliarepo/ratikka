import {DEPTH,blizzard} from './blizzard.js'
import type {Node,VarNode} from 'three/webgpu'
import {If,float,luminance,max,mix,select,smoothstep,vec2,vec3} from 'three/tsl'
import type {Light} from './gpu/lit.js'
import {initialLevel} from './levels.js'
import {COVERED,MINGLED,SNOW,clods,rutAt,slush,snowCover,tyrePaths} from './materials.js'
import type {SkyUniforms} from './weather.js'
import {clearedSnow,layCleared,type Cleared} from './cleared-snow.js'
import {cleared} from './winter-day.js'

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
}

/** Snow on whatever people walk and wheels roll on, laid over the colour so far. The ground and the decks of bridges share it, so it runs
 * on over a joint. Nothing below a roof is white. A street that has been cleared hands over what it `found`, if it has looked already. */
export function streetSnow(albedo:VarNode<'vec3',V3>,{p,across,down,reach,detail,high,snow,falling,pavement,shared,own,joint=float(0),bank=float(0),speck,grain,grit}:Street,found?:Cleared){
  if(cleared)return layCleared(albedo,found??clearedSnow({p,across,down,reach,pavement,own}),snow)
  const slope=vec2(0).toVar(),walk=float(pavement).toVar(),shade=float(1).toVar(),ice=float(0).toVar(),powder=float(0).toVar()
  const lain=mix(...COVERED,walk).toVar(),tone=vec3(...MINGLED).toVar(),soiled=float(.5).toVar(),open=float(1).toVar()
  // Cars bring the grit. A track of its own stays white.
  const driven=select(own,.12,mix(1,.72,falling))
  If(detail.greaterThan(0),()=>{
    const paths=tyrePaths(p,across,down)
    if(shared)walk.assign(select(shared,smoothstep(.01,.17,paths.tread).mul(smoothstep(.03,.24,paths.mark).oneMinus()),walk))
    powder.assign(smoothstep(.002,.021,max(paths.tread,paths.mark)).oneMinus())
    const lie=snowCover(p,across,down,{pavement:walk},paths)
    lain.assign(lie.cover)
    tone.assign(lie.tone)
    soiled.assign(lie.dirt)
    open.assign(lie.open)
    ice.assign(lie.shine.mul(walk.oneMinus()).mul(snow).mul(detail))
    if(!initialLevel.compact)If(high.and(reach.lessThan(32)).and(walk.lessThan(.5)),()=>{
      // Clods stand up, and a ridge falls off towards the wheels on both sides.
      const rise=(e:V2)=>clods(p.add(e),across,down).sub(lie.lump).mul(lie.clod.mul(.85).add(.15)).mul(4).sub(rutAt(p.add(e.mul(5))).r.sub(paths.mark).mul(2))
      slope.assign(vec2(rise(vec2(.045,0)),rise(vec2(0,.045))).negate().mul(smoothstep(18,32,reach).oneMinus()))
      // Under a grey sky the sides of the clods see less light than their tops.
      shade.assign(slope.length().min(1).mul(-.42).add(1.07))
    })
  })
  const dirt=driven.mul(walk.oneMinus()).toVar()
  // A snowstorm fills the tracks, and hides what lay there before.
  const buried=initialLevel.compact?undefined:smoothstep(0,.34*DEPTH,blizzard.deep).toVar()
  if(buried){
    lain.assign(mix(lain,.985,buried))
    dirt.mulAssign(buried.mul(-.94).add(1))
    ice.mulAssign(buried.oneMinus())
    slope.mulAssign(buried.mul(-.6).add(1))
    shade.assign(mix(shade,shade.mul(.25).add(.75),buried))
    powder.assign(max(powder,buried))
  }
  // Wheels sweep the tops of the setts, not their joints.
  lain.assign(max(lain,joint.mul(.7)))
  const kerb=bank.mul(mix(.8,1,walk)),lies=snow.mul(open).toVar()
  const cover=mix(buried?mix(mix(...COVERED,walk),.985,buried):mix(...COVERED,walk),mix(lain,1,kerb),detail).mul(lies).toVar()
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
  // Seen from a tram it is grey more than brown.
  albedo.assign(initialLevel.compact?mix(albedo,vec3(.36,.295,.222).mul(grit.mul(.88).add(.45)),path.mul(.76)):mix(albedo,vec3(.4,.37,.335).mul(grit.mul(.6).add(.65)),path.mul(.6)))
  return {cover,ice,shade,slope:slope.mul(lies),powder,dirt,
    /** Snow that lies thick and clean enough to light up by itself. */
    packed:cover.mul(dirt.mul(max(soiled,kerb).mul(.45).add(.1)).oneMinus()),
    /** How much of its own relief the surface below keeps. */
    bare:cover.mul(mix(.97,.77,walk)).oneMinus()}
}

/** The light on snow that lies `packed` thick. The sky sets the colour of its diffuse bounce. Keep the direct light, and let the fill fall away at dusk.
 * On a clear day and with the grid of bounced light the real share of the sky is there already. */
export function snowFill(light:Light,packed:F,{night,skyMid,clearDay,bounced}:Pick<SkyUniforms,'night'|'skyMid'|'clearDay'|'bounced'>){
  const fill=night.oneMinus().mul(.161).mul(smoothstep(.3,.96,packed)).mul(max(clearDay,bounced).oneMinus())
  const sky=light.indirectDiffuse
  const deficit=max(0,fill.sub(luminance(sky.add(light.directDiffuse))))
  sky.addAssign(deficit.mul(skyMid).div(max(.04,luminance(skyMid))))
}
