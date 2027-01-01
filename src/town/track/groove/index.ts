import * as T from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,abs,attribute,luminance,cameraPosition,clamp,diffuseColor,dot,float,fwidth,max,min,mix,normalize,normalView,positionWorld,positionViewDirection,property,select,smoothstep,texture,varying,vec2,vec3} from 'three/tsl'
import {initialLevel} from '../../../render/levels.js'
import {cleared} from '../../../render/winter-day.js'
import {grey} from '../../../render/overcast.js'
import {steelReflection} from '../../../render/rainlight/shaders.js'
import {viewsShown} from '../../../render/rainlight/around.js'
import {addLamplight} from '../../../render/lamplight.js'
import {SheenMaterial} from '../../../render/gpu/lit.js'
import {number,steady} from '../../../render/gpu/nodes.js'
import {rainClock,raining} from '../../../render/rain/air.js'
import {Batch, xyz, type LinePose} from '../../../render/mesh.js'
import {autumnIn,snowIn,type Year} from '../../../render/year.js'
import {HEAD,SET} from '../../../core/rail.js'

/** Where the joints on either side of a rail end, inside and outside of the gauge, and how high they are drawn. */
export const JOINT={inner:.429,outer:.594,top:-.011-SET,head:-.002-SET}

// Absolute lateral distances from the track axis, then the two edge heights.
// Filter the groove and bevels in the shader on a continuous surface.
// Separate millimetre-wide faces leave gaps and change normals within a
// single pixel at grazing angles. Keep the running crown and seam heights.
const CROWN=HEAD.y+SET
const section = [
  [JOINT.inner, HEAD.inner, -.013, CROWN],
  [HEAD.inner, HEAD.outer, CROWN, CROWN],
  [HEAD.outer, JOINT.outer, CROWN, -.011],
  [JOINT.inner, JOINT.inner, -.013, -.086],
  [JOINT.outer, JOINT.outer, -.086, -.011]
] as const

/** The tag that the shader reads: worn steel and its groove. `use` says from 0 to 1 how many trams polish it. */
const worn=(use:number)=>-1.4+.4*use
const WALL=-2

// Batch has one independent vertex per face corner. Reuse its RGB slot for
// transverse mm, chainage and a negative tag. Leave indices and normals alone.
// `at` moves a place across the rail to where the steel really is. The shader keeps to the full profile.
function face(batch:Batch,a:LinePose,b:LinePose,from:number,to:number,[l,r,y,h]:readonly [number,number,number,number,...unknown[]],tag:number,
  at:(p:'a'|'b',l:number)=>number){
  const wall=l===r
  const u=1000*(wall?-y:l), v=1000*(wall?-h:r)
  const i=batch.p.length/3
  batch.vertex(xyz(a,at('a',l),y-SET),{r:u,g:from,b:tag})
  batch.vertex(xyz(a,at('a',r),h-SET),{r:v,g:from,b:tag})
  batch.vertex(xyz(b,at('b',r),h-SET),{r:v,g:to,b:tag})
  batch.vertex(xyz(b,at('b',l),y-SET),{r:u,g:to,b:tag})
  // A mirrored rail turns the other way round. Its faces have to look outwards all the same, or the sun takes them for a back.
  if(at('a',1)>0!==wall)batch.i.push(i,i+1,i+2,i,i+2,i+3)
  else batch.i.push(i,i+2,i+1,i,i+3,i+2)
}

export function railPair(batch:Batch, a:LinePose, b:LinePose, from:number, to:number, use=1){
  for(const sign of [-1,1]){
    const phase=sign<0?37:0,at=(_:string,l:number)=>sign*l
    for(const row of section)face(batch,a,b,from+phase,to+phase,row,row[0]===row[1]?WALL:worn(use),at)
  }
}

/** One rail of a junction. The head of a blade tapers to a share of its width at either end. */
export function railHead(batch:Batch,a:LinePose&{blade:number},b:LinePose&{blade:number},sign:number,from:number,to:number,use:number,walls:boolean){
  const lift=a.blade<1||b.blade<1?.0005:0
  const at=(end:'a'|'b',l:number)=>sign*(l>.51&&l<.6?.51+(l-.51)*(end==='a'?a:b).blade:l)
  for(const [l,r,y,h] of section)if(walls||l!==r)
    face(batch,a,b,from,to,[l,r,y===CROWN?y+lift:y,h===CROWN?h+lift:h],l===r?WALL:worn(use),at)
}

function grain(){
  let seed=8731
  const pixels=new Uint8Array(128*128)
  for(let i=0;i<pixels.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)|0
    pixels[i]=seed>>>24
  }
  const map=new T.DataTexture(pixels,128,128,T.RedFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

type F=Node<'float'>
const one=float(1)

/** What lies across a rail, from dark to light, in linear light. Photographs of Helsinki show rails darker than the granite beside them, with
 * a line as thin as a finger on the head. Phones draw a rail a few pixels wide and keep paler tones. */
const INK=initialLevel.compact?{
  steel:[[.15,.143,.134],[.58,.575,.555]],head:[[.062,.044,.032],[.118,.093,.072]],oxide:[[.065,.056,.052],[.137,.091,.065]],lip:[.092,.078,.064],edge:[.1,.092,.083],
  groove:[[.021,.016,.012],[.052,.041,.03]],bevel:[.066,.053,.043],seam:[[.026,.023,.022],[.155,.138,.118]],chips:[.29,.255,.21],rim:[.1,.088,.076],foot:[.07,.05,.037],
  far:[[.052,.043,.036],[.025,.018,.012],[.4,.395,.38]]
} as const:{
  steel:[[.12,.115,.108],[.4,.394,.38]],head:[[.038,.024,.016],[.066,.041,.027]],oxide:[[.04,.027,.019],[.092,.054,.034]],lip:[.064,.042,.029],edge:[.07,.05,.037],
  groove:[[.02,.013,.0085],[.068,.051,.035]],bevel:[.042,.029,.021],seam:[[.022,.019,.016],[.086,.067,.048]],chips:[.12,.094,.066],rim:[.06,.047,.037],foot:[.05,.033,.023],
  far:[[.043,.031,.023],[.014,.01,.007],[.3,.295,.285]]
} as const
const ink=(tone:readonly [number,number,number])=>vec3(...tone)

type Finish=ReturnType<typeof createFinish>
let shared:Finish|undefined
/** All rails share one steel and one section, on the line, in junctions and on bridges. */
export const railFinish=()=>shared??=createFinish()

function createFinish(){
  const noise=grain(),wet=number(),snowCover=number(),fallen=number(),seen=texture(noise)
  /** Dry steel under a closed sky is dull. It has no sun to shine in, and only along the ground does it show the sky. */
  const dull=initialLevel.compact?float(0):grey.mul(one.sub(wet))
  /** Without the reflections of Ultra a head of pure metal is black between white snow. There frost dulls it, and one line keeps it as bright as five. */
  const plain=!initialLevel.compact&&!cleared
  const gloss=property('float','railGloss')
  const ribbon=property('float','railRibbon')
  const paint=Fn(()=>{
    const place=varying(attribute<'vec3'>('color','vec3')),x=place.r.toVar(),s=place.g,colour=vec3(place).toVar()
    const width=max(1.6,fwidth(x)).toVar()
    // Convolve each long band with a pixel footprint, including across
    // separate bevel triangles. Fade fine scratches through the mip chain.
    const strip=(left:number|F,right:number|F)=>clamp(min(x.add(width.mul(.5)),right).sub(max(x.sub(width.mul(.5)),left)).div(width),0,1)
    const grit=seen.sample(vec2(x.mul(.23),s.mul(119)).div(128)).r.toVar()
    gloss.assign(1)
    if(!initialLevel.compact)ribbon.assign(0)
    If(place.b.lessThan(-1.5),()=>{
      // Bitumen seam below the shoulder, darkening into the pavement.
      colour.assign(vec3(.047,.036,.031).mul(mix(1,.32,smoothstep(11,43,x))).mul(grit.mul(.62).add(.69)))
      gloss.assign(.02)
    }).ElseIf(place.b.lessThan(0),()=>{
      const rust=seen.sample(vec2(x.mul(.036),s.mul(1.7)).div(128)).r.toVar()
      const score=seen.sample(vec2(x.mul(.42),s.mul(2.7)).div(128)).r
      // Wheels keep a line of the head bright, 1 to 2 cm wide. Beside it the steel is dull, and rust starts at the edges. Where hardly a tram
      // comes, the whole head is brown.
      const use=place.b.add(1.4).mul(2.5).clamp().toVar(),busy=plain?max(use,snowCover.mul(.7)):use,ragged=rust.sub(.5).mul(5),kept=initialLevel.compact?null:smoothstep(.1,.3,use).toVar()
      // No tram runs quite like the last, so the line wavers by a few millimetres and has soft edges.
      const swing=(row:number,often:number)=>seen.sample(vec2(row,s.mul(often)).div(128)).r.sub(.5)
      const mid=kept?swing(17.5,1.1).mul(9).add(swing(63.5,5.3).mul(4)).toVar():ragged,wide=kept?swing(101.5,2.9).mul(5).toVar():ragged
      const soft=(left:F,right:F)=>{const blur=max(width,4);return clamp(min(x.add(blur.mul(.5)),right).sub(max(x.sub(blur.mul(.5)),left)).div(blur),0,1)}
      const shine=(kept?soft(mid.sub(wide).sub(use.mul(6)).add(526),mid.add(wide).add(use.mul(10)).add(532)).mul(kept)
        :strip(ragged.sub(use.mul(5)).add(519),ragged.mul(.6).add(use.mul(8)).add(540)))
      // In winter sand and ice scour the head from edge to edge.
      const band=(kept?mix(shine,soft(swing(101.5,2.9).mul(3).add(513),swing(17.5,1.1).mul(4).add(554)).mul(kept),snowCover.mul(plain?smoothstep(.1,.3,use):smoothstep(.2,.6,use)).mul(.85)):shine).toVar()
      const crown=strip(510,559).toVar(),lip=strip(446,468).toVar(),bevel=strip(500,567).sub(crown)
      // Sealing compound laps over the ballast shoulder in a ragged bead.
      // Measure from either pavement edge, keeping all wear off the running crown.
      const edge=min(x.sub(429),float(594).sub(x)).toVar()
      const bead=rust.mul(9).add(grit.mul(4)).add(5).toVar()
      const border=edge.sub(bead).toVar()
      const shoulder=strip(429,446).add(strip(567,594)).toVar()
      const seal=one.sub(smoothstep(width.mul(-.5),width.mul(.5),border)).mul(shoulder).toVar()
      const contact=shoulder.sub(seal).toVar()
      const facing=abs(dot(positionViewDirection,normalView)).toVar()
      const sweep=one.sub(smoothstep(6,25,abs(x.sub(532).add(rust.sub(.5).mul(6)).add(facing.mul(4)))))
      const detail=one.sub(smoothstep(4,14,width)).toVar(),wear=mix(.53,sweep,detail)
      const steel=mix(ink(INK.steel[0]),ink(INK.steel[1]),wear)
        .mul(detail.mul(score.sub(.5).mul(initialLevel.compact?.12:.3).add(rust.sub(.5).mul(.10)).add(one.sub(facing).mul(.08))).add(1)).mul(mix(1,.42,kept?dull.mul(snowCover.mul(-.5).add(1)):dull)).mul(kept?snowCover.mul(plain?.6:.3).add(1):one)
      const oxide=mix(ink(INK.oxide[0]),ink(INK.oxide[1]),rust).mul(grit.mul(.62).add(.69)).toVar()
      const groove=one.sub(smoothstep(0,width.add(5),abs(border))).mul(detail).toVar()
      const grain=grit.mul(.86).add(.57)
      // Dust from the street settles on the bitumen, and rain washes it off.
      const seam=mix(ink(INK.seam[0]),ink(INK.seam[1]),rust.mul(.8).add(.2).mul(one.sub(wet.mul(.85)))).mul(grain).mul(one.sub(groove.mul(.62)))
      const chips=smoothstep(.6,.91,grit).mul(rust).mul(detail)
      const bed=mix(oxide,ink(INK.chips),chips).mul(one.sub(groove.mul(.73)))
      const part=(tone:Node<'vec3'>,share:F)=>{colour.addAssign(tone.mul(share))}
      colour.assign(vec3(0))
      part(seam,seal)
      part(bed,contact)
      part(mix(oxide,ink(INK.lip),.64),lip)
      part(ink(INK.edge),strip(459,466))
      // Sand and brake dust lie in the groove, and turn to dark mud in the rain. In autumn leaves get caught in it.
      const filled=()=>{
        if(initialLevel.compact)return mix(ink(INK.groove[0]),ink(INK.groove[1]),grit.mul(rust)).mul(one.sub(wet.mul(.62)))
        const sand=smoothstep(.3,.75,seen.sample(vec2(x.mul(.012),s.mul(.9)).div(128)).r.mul(.7).add(grit.mul(.3)))
        const leaf=smoothstep(.77,.84,seen.sample(vec2(x.mul(.05),s.mul(11)).div(128)).r).mul(fallen),tint=mix(vec3(.13,.06,.02),vec3(.27,.16,.035),rust)
        // The head keeps the light off its foot.
        return mix(mix(ink(INK.groove[0]),ink(INK.groove[1]).mul(grain),sand),tint,leaf).mul(one.sub(wet.mul(.6))).mul(smoothstep(474,500,x).mul(-.7).add(1))
      }
      part(filled(),strip(468,500))
      part(ink(INK.bevel),bevel)
      // The head is a little round, so in the wet only its ridge catches the eye, and mud breaks that line every few metres.
      const clean=initialLevel.compact?null:mix(1,smoothstep(.42,.6,seen.sample(vec2(x.mul(.01),s.mul(.4)).div(128)).r.mul(.6).add(rust.mul(.25)).add(score.mul(.15))),wet.mul(.9)).toVar()
      const mud=vec3(.052,.041,.032).mul(grain)
      part(clean?mix(mud,steel.mul(mix(.62,1,busy)),clean):steel.mul(mix(.62,1,busy)),band)
      const brown=mix(ink(INK.head[0]),ink(INK.head[1]),rust.mul(.6).add(grit.mul(.4))),beside=crown.sub(band).max(0).toVar()
      part(kept?mix(brown,vec3(.038,.036,.034).mul(score.mul(.5).add(.75)),smoothstep(11,24,abs(x.sub(532).sub(mid))).oneMinus().mul(kept).mul(.85)):brown,beside)
      part(ink(INK.rim),strip(506,510).mul(detail))
      part(ink(INK.foot),strip(559,563).mul(detail))
      colour.mulAssign(one.sub(wet.mul(float(initialLevel.compact?.28:.52).sub(band.mul(initialLevel.compact?.22:0)))))
      if(kept){
        // Brushes and flanges leave grey slush in the groove and crumbs of snow beside the rail. Even strips of snow would look like steel.
        const crumbs=seen.sample(vec2(x.mul(.09),s.mul(9)).div(128)).r.mul(.65).add(grit.mul(.35)).toVar(),slush=mix(vec3(.07,.07,.074),vec3(.27,.28,.3),crumbs)
        colour.assign(mix(colour,slush,snowCover.mul(strip(470,498)).mul(smoothstep(.36,.56,crumbs)).mul(.85)))
      // Snow stays beside the head, broken where shoes and sand reach it.
      }else colour.assign(mix(colour,vec3(.5,.53,.57),snowCover.mul(contact.add(seal)).mul(smoothstep(.16,.62,rust).mul(.86))))
      // Even at a grazing angle the running face catches a ribbon of
      // light. Filter its coverage instead of losing it to the dark web.
      // Projected coverage of polished metal survives beyond the
      // distance where the scratches and the normal map disappear.
      const scuffed=smoothstep(.25,.75,score.mul(.7).add(rust.mul(.15)).add(grit.mul(.15))).mul(.5).add(.14)
      const line=kept?soft(mid.add(526),mid.add(536)):one
      if(clean&&kept)ribbon.assign(mix(band.mul(wear.mul(.78).add(.22)).mul(rust.mul(.48).add(.76)).mul(mix(1,line.mul(.8).add(.2),dull)).mul(scuffed).add(beside.mul(.06)),line.mul(clean),wet).mul(mix(.45,1,busy)).mul(kept).mul(snowCover.mul(one.sub(wet)).mul(.9).add(1)))
      if(initialLevel.passes===3)If(wet.greaterThan(.3),()=>{
        // Rain breaks the shine of the head. It fills the groove, runs along it, and only here and there catches the sky.
        const flow=seen.sample(vec2(x.mul(.11).add(rust.mul(3)),s.mul(1.3).sub(rainClock.mul(.62))).div(128)).r.toVar(),glint=smoothstep(.5,.78,flow).mul(.18).add(.02)
        ribbon.mulAssign(one.sub(raining.mul(smoothstep(.35,.75,seen.sample(vec2(x.mul(.3),s.mul(31)).div(128)).r)).mul(.55)).mul(.72))
        ribbon.addAssign(strip(466,501).mul(smoothstep(.3,.75,wet)).mul(glint))
        colour.mulAssign(one.sub(strip(466,501).mul(wet).mul(.55)))
      })
      const far=ink(INK.far[0]).add(ink(INK.far[1]).mul(crown)).add(ink(INK.far[2]).mul(band).mul(mix(1,.42,dull)))
      colour.assign(mix(colour,far,smoothstep(14,52,width)))
      if(kept){
        // Snow comes up to the head and over the lip of the groove. Wheels press it, so it is wet and dirty there, and it breaks off in crumbs.
        const torn=rust.sub(.5).mul(13).add(grit.sub(.5).mul(7)).toVar(),lies=soft(float(420),torn.add(plain?469:463)).add(soft(torn.negate().add(plain?562:566),float(603))).min(1).mul(snowCover).toVar()
        const near=smoothstep(4,34,edge.sub(torn.mul(.5))),snow=mix(vec3(.68,.69,.71),vec3(.27,.265,.26),near).mul(grit.mul(.24).add(.88))
        colour.assign(mix(colour,snow,lies.mul(.94)))
      }
      gloss.assign((clean?band.mul(clean):band).mul(wet.mul(.19).add(.32)).add(lip.mul(.08)).add(seal.mul(wet).mul(.23)).add(.018).mul(detail))
    })
    return colour
  })()
  const material=new SheenMaterial(light=>{
    addLamplight(light,positionWorld,vec3(0,1,0))
    // On a wet street the true mirror shows the lamps already. Dry steel keeps its sun.
    light.directSpecular.mulAssign(initialLevel.compact?gloss:gloss.mul(mix(1,select(viewsShown.greaterThan(0),.2,1),smoothstep(0,.35,wet))))
    if(!initialLevel.compact){
      const view=normalize(positionWorld.sub(cameraPosition))
      const ray=vec3(view.x,abs(view.y),view.z)
      // In the sun or in the wet a line shines from most sides. Dry in the shade it is a cool grey, and bright only where it shows the low sky ahead.
      const lit=max(max(wet,snowCover.mul(.55)),smoothstep(.03,.25,luminance(light.directDiffuse).div(luminance(diffuseColor.rgb).max(.01)))).toVar()
      const glancing=smoothstep(.04,mix(.34,.57,lit),ray.y).oneMinus()
      // Fine scratches scatter the sky, so the steel shines pale and never as blue as the sky itself.
      const seen=steelReflection(ray),pale=mix(seen,luminance(seen).mul(vec3(1.03,1,.95)),.74)
      const along=smoothstep(.02,.17,ray.y).oneMinus(),sheen=pale.mul(mix(glancing.mul(.92).add(mix(.045,.2,lit)),along.mul(.6).add(.04),dull))
      // Three gives metal the whole open sky, and houses hide most of that from a rail in the shade.
      // Rain does not open the street: with all of the sky a wet rail was twice as bright as in the traced picture, down into its groove.
      const open=initialLevel.passes===3?lit.mul(wet.mul(.85).oneMinus()):lit
      light.indirectSpecular.assign(light.indirectSpecular.mul(mix(.25,1,max(open,dull))).add(sheen.mul(ribbon)))
    }
  })
  // The steel of porcelain(), whose vertex colours hold millimetres here.
  Object.assign(material,{side:T.DoubleSide,roughnessNode:mix(.82,.26,gloss.mul(2).clamp()),metalnessNode:plain?gloss.mul(2).clamp().mul(snowCover.mul(-.65).add(1)):gloss.mul(2).clamp(),colorNode:paint})
  steady(material)
  material.addEventListener('dispose',()=>noise.dispose())
  return {material,update(ctx:{weather:string,wet?:number,season:string,year?:Year}){
    wet.value=ctx.wet??(ctx.weather==='rain'?1:0)
    snowCover.value=snowIn(ctx)
    fallen.value=autumnIn(ctx)
  }}
}
