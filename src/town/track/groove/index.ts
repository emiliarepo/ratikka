import * as T from 'three'
import type {Node} from 'three/webgpu'
import {Fn,If,abs,attribute,luminance,cameraPosition,clamp,dot,float,fwidth,max,min,mix,normalize,normalView,positionWorld,positionViewDirection,property,smoothstep,texture,varying,vec2,vec3} from 'three/tsl'
import {initialLevel} from '../../../render/levels.js'
import {steelReflection} from '../../../render/rainlight/shaders.js'
import {addLamplight} from '../../../render/lamplight.js'
import {SheenMaterial} from '../../../render/gpu/lit.js'
import {number,steady} from '../../../render/gpu/nodes.js'
import {Batch, xyz, type LinePose} from '../../../render/mesh.js'

// Absolute lateral distances from the track axis, then the two edge heights.
// The two shoulders collect snow on bridge spans. The groove, the head and its bevels wear like those in the street.
const bridgeSection = [
  [.325, .468, -.013, -.013, 'shoulder'],
  [.468, .500, -.011, -.011, 'steel'],
  [.500, .510, -.008,  .001, 'steel'],
  [.510, .559,  .001,  .001, 'steel'],
  [.559, .567,  .001, -.008, 'steel'],
  [.567, .715, -.011, -.011, 'shoulder'],
  [.325, .325, -.013, -.086, 0x5e4d44],
  [.715, .715, -.086, -.011, 0x5b4b42]
] as const

// Filter the groove and bevels in the shader on a continuous surface.
// Separate millimetre-wide faces leave gaps and change normals within a
// single pixel at grazing angles. Keep the running crown and seam heights.
const section = [
  [.413, .510, -.013,  .001],
  [.510, .559,  .001,  .001],
  [.559, .612,  .001, -.011],
  [.413, .413, -.013, -.086],
  [.612, .612, -.086, -.011]
] as const

/** The tag that the shader reads: worn steel and its groove. `use` says from 0 to 1 how many trams polish it. */
const worn=(use:number)=>-1.4+.4*use
const WALL=-2,SHOULDER=-3

// Batch has one independent vertex per face corner. Reuse its RGB slot for
// transverse mm, chainage and a negative tag. Leave indices and normals alone.
// `at` moves a place across the rail to where the steel really is. The shader keeps to the full profile.
function face(batch:Batch,a:LinePose,b:LinePose,from:number,to:number,[l,r,y,h]:readonly [number,number,number,number,...unknown[]],tag:number,
  at:(p:'a'|'b',l:number)=>number){
  const wall=l===r
  const u=1000*(wall?-y:l), v=1000*(wall?-h:r)
  const i=batch.p.length/3
  batch.vertex(xyz(a,at('a',l),y),{r:u,g:from,b:tag})
  batch.vertex(xyz(a,at('a',r),h),{r:v,g:from,b:tag})
  batch.vertex(xyz(b,at('b',r),h),{r:v,g:to,b:tag})
  batch.vertex(xyz(b,at('b',l),y),{r:u,g:to,b:tag})
  batch.i.push(i,i+1,i+2,i,i+2,i+3)
}

export function railPair(batch:Batch, a:LinePose, b:LinePose, from:number, to:number, bridge:boolean, use=1){
  for(const sign of [-1,1]){
    const phase=sign<0?37:0,at=(_:string,l:number)=>sign*l
    if(bridge){
      for(const row of bridgeSection){
        const [l,r,y,h,ink]=row
        if(typeof ink==='number')batch.stripe(a,b,sign*l,sign*r,y,ink,h)
        else face(batch,a,b,from+phase,to+phase,row,ink==='steel'?worn(use):SHOULDER,at)
      }
    }else for(const row of section)face(batch,a,b,from+phase,to+phase,row,row[0]===row[1]?WALL:worn(use),at)
  }
}

/** One rail of a junction. The head of a blade tapers to a share of its width at either end. */
export function railHead(batch:Batch,a:LinePose&{blade:number},b:LinePose&{blade:number},sign:number,from:number,to:number,use:number,walls:boolean){
  const lift=a.blade<1||b.blade<1?.0005:0
  const at=(end:'a'|'b',l:number)=>sign*(l>.51&&l<.6?.51+(l-.51)*(end==='a'?a:b).blade:l)
  for(const [l,r,y,h] of section)if(walls||l!==r)
    face(batch,a,b,from,to,[l,r,y>0?y+lift:y,h>0?h+lift:h],l===r?WALL:worn(use),at)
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

type Finish=ReturnType<typeof createFinish>
let shared:Finish|undefined
/** All rails share one steel, on the line, in junctions and on bridges. */
export const railFinish=()=>shared??=createFinish()

function createFinish(){
  const noise=grain(),wet=number(),snowCover=number(),seen=texture(noise)
  const gloss=property('float','railGloss')
  const ribbon=property('float','railRibbon')
  const paint=Fn(()=>{
    const ink=varying(attribute<'vec3'>('color','vec3')),x=ink.r.toVar(),s=ink.g,colour=vec3(ink).toVar()
    const width=max(1.6,fwidth(x)).toVar()
    // Convolve each long band with a pixel footprint, including across
    // separate bevel triangles. Fade fine scratches through the mip chain.
    const strip=(left:number|F,right:number|F)=>clamp(min(x.add(width.mul(.5)),right).sub(max(x.sub(width.mul(.5)),left)).div(width),0,1)
    const grit=seen.sample(vec2(x.mul(.23),s.mul(119)).div(128)).r.toVar()
    gloss.assign(1)
    if(!initialLevel.compact)ribbon.assign(0)
    If(ink.b.lessThan(-2.5),()=>{
      // The ground wear map stops at the abutment. Use the existing
      // shoulder faces for the furrow and the ridge at its outer edge.
      const distance=abs(x.sub(517)).add(grit.sub(.5).mul(15)).toVar()
      const bank=smoothstep(78,182,distance)
      const dry=mix(vec3(.047,.031,.023),vec3(.143,.108,.085),bank)
      // Resolve the compressed lip in millimetres. Light catches its
      // outward face while the wheel side is sheltered.
      const lip=smoothstep(99,112,distance).sub(smoothstep(132,151,distance))
      const packed=smoothstep(62,78,distance).mul(.24).add(.073)
      const ice=vec3(mix(packed,.68,smoothstep(111,129,distance)).add(lip.mul(.28)))
      colour.assign(mix(dry,ice,snowCover).mul(grit.mul(.22).add(.89)))
      gloss.assign(.03)
    }).ElseIf(ink.b.lessThan(-1.5),()=>{
      // Bitumen seam below the shoulder, darkening into the pavement.
      colour.assign(vec3(.047,.036,.031).mul(mix(1,.32,smoothstep(11,43,x))).mul(grit.mul(.62).add(.69)))
      gloss.assign(.02)
    }).ElseIf(ink.b.lessThan(0),()=>{
      const rust=seen.sample(vec2(x.mul(.036),s.mul(1.7)).div(128)).r.toVar()
      const score=seen.sample(vec2(x.mul(.42),s.mul(2.7)).div(128)).r
      // Wheels keep a band of the head bright, with a ragged edge. Beside it dust and rust stay on the steel.
      const use=ink.b.add(1.4).mul(2.5).clamp().toVar(),ragged=rust.sub(.5).mul(5)
      const band=strip(ragged.sub(use.mul(5)).add(519),ragged.mul(.6).add(use.mul(8)).add(540)).toVar()
      const crown=strip(510,559).toVar(),lip=strip(446,468).toVar(),bevel=strip(500,567).sub(crown)
      // Sealing compound laps over the ballast shoulder in a ragged bead.
      // Measure from either pavement edge, keeping all wear off the running crown.
      const edge=min(x.sub(413),float(612).sub(x)).toVar()
      const bead=rust.mul(11).add(grit.mul(5)).add(15).toVar()
      const border=edge.sub(bead).toVar()
      const shoulder=strip(413,446).add(strip(567,612)).toVar()
      const seal=one.sub(smoothstep(width.mul(-.5),width.mul(.5),border)).mul(shoulder).toVar()
      const contact=shoulder.sub(seal).toVar()
      const facing=abs(dot(positionViewDirection,normalView)).toVar()
      const sweep=one.sub(smoothstep(6,25,abs(x.sub(532).add(rust.sub(.5).mul(6)).add(facing.mul(4)))))
      const detail=one.sub(smoothstep(4,14,width)).toVar(),wear=mix(.53,sweep,detail)
      const steel=mix(vec3(.15,.143,.134),vec3(.58,.575,.555),wear)
        .mul(detail.mul(score.sub(.5).mul(.12).add(rust.sub(.5).mul(.10)).add(one.sub(facing).mul(.08))).add(1))
      const oxide=mix(vec3(.065,.056,.052),vec3(.137,.091,.065),rust).mul(grit.mul(.62).add(.69)).toVar()
      const groove=one.sub(smoothstep(0,width.add(5),abs(border))).mul(detail).toVar()
      const grain=grit.mul(.86).add(.57)
      const seam=vec3(.026,.023,.022).mul(grain).mul(one.sub(groove.mul(.62)))
      const chips=smoothstep(.6,.91,grit).mul(rust).mul(detail)
      const bed=mix(oxide,vec3(.29,.255,.21),chips).mul(one.sub(groove.mul(.73)))
      const part=(tone:Node<'vec3'>,share:F)=>{colour.addAssign(tone.mul(share))}
      colour.assign(vec3(0))
      part(seam,seal)
      part(bed,contact)
      part(mix(oxide,vec3(.092,.078,.064),.64),lip)
      part(vec3(.1,.092,.083),strip(459,466))
      // Sand and brake dust lie in the groove, and turn to dark mud in the rain.
      part(mix(vec3(.021,.016,.012),vec3(.052,.041,.03),grit.mul(rust)).mul(one.sub(wet.mul(.62))),strip(468,500))
      part(vec3(.066,.053,.043),bevel)
      part(steel.mul(mix(.62,1,use)),band)
      part(mix(vec3(.062,.044,.032),vec3(.118,.093,.072),rust.mul(.6).add(grit.mul(.4))),crown.sub(band).max(0))
      part(vec3(.1,.088,.076),strip(506,510).mul(detail))
      part(vec3(.07,.05,.037),strip(559,563).mul(detail))
      colour.mulAssign(one.sub(wet.mul(float(.28).sub(band.mul(.22)))))
      part(vec3(.14,.155,.17),snowCover.mul(contact.add(seal)).mul(smoothstep(.32,.85,rust)))
      // Even at a grazing angle the running face catches a ribbon of
      // light. Filter its coverage instead of losing it to the dark web.
      // Projected coverage of polished metal survives beyond the
      // distance where the scratches and the normal map disappear.
      if(!initialLevel.compact)ribbon.assign(band.mul(mix(.45,1,use)).mul(wear.mul(.78).add(.22)).mul(rust.mul(.48).add(.76)))
      const far=vec3(.052,.043,.036).add(vec3(.025,.018,.012).mul(crown)).add(vec3(.4,.395,.38).mul(band))
      colour.assign(mix(colour,far,smoothstep(14,52,width)))
      gloss.assign(band.mul(wet.mul(.19).add(.32)).add(lip.mul(.08)).add(seal.mul(wet).mul(.23)).add(.018).mul(detail))
    })
    return colour
  })()
  const material=new SheenMaterial(light=>{
    addLamplight(light,positionWorld,vec3(0,1,0))
    light.directSpecular.mulAssign(gloss)
    if(!initialLevel.compact){
      const view=normalize(positionWorld.sub(cameraPosition))
      const ray=vec3(view.x,abs(view.y),view.z)
      const glancing=smoothstep(.04,.57,ray.y).oneMinus()
      // Fine scratches scatter the sky, so the steel shines pale and never as blue as the sky itself.
      const seen=steelReflection(ray),pale=mix(seen,luminance(seen).mul(vec3(1.03,1,.95)),.74)
      const sheen=pale.mul(glancing.mul(.92).add(.2))
      light.indirectSpecular.addAssign(sheen.mul(ribbon))
    }
  })
  // The steel of porcelain(), whose vertex colours hold millimetres here.
  Object.assign(material,{side:T.DoubleSide,roughnessNode:mix(.82,.26,gloss.mul(2).clamp()),metalnessNode:gloss.mul(2).clamp(),colorNode:paint})
  steady(material)
  material.addEventListener('dispose',()=>noise.dispose())
  return {material,update(ctx:{weather:string,wet?:number,season:string}){
    wet.value=ctx.wet??(ctx.weather==='rain'?1:0)
    snowCover.value=ctx.season==='winter'?1:0
  }}
}
