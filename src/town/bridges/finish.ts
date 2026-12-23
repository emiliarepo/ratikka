import {DataTexture,RepeatWrapping,LinearFilter,LinearMipmapLinearFilter,type Material,type MeshLambertMaterial,type MeshStandardMaterial,type Texture} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {Fn,If,abs,attribute,cameraPosition,clamp,distance,dot,exp,float,floor,fract,fwidth,length,max,min,mix,mod,normalize,positionLocal,pow,property,
  reflect,select,smoothstep,step,texture,uv,varying,vec2,vec3} from 'three/tsl'
import {dress,painted} from '../../render/dress.js'
import type {Light} from '../../render/gpu/lit.js'
import {among,steady} from '../../render/gpu/nodes.js'
import {addLamplight} from '../../render/lamplight.js'
import {soaked,wetPaving} from '../../render/rainlight/shaders.js'
import {skyUniforms,type SkyUniforms} from '../../render/weather.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
export type Finish='SECONDARY'|'PITKA'|'PAVERS'|'GRAIN'
export type DeckUniforms=SkyUniforms&{grains:{value:Texture}}

// Standalone bridge studies have no sky kit. CityView can supply weather.u
// to use the exact same noise field and lighting as the banks.
export function studyWeather(){
  const data=new Uint8Array(256*256*4)
  let seed=672036
  for(let i=0;i<data.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)|0
    data[i]=seed>>>24
  }
  const map=new DataTexture(data,256,256)
  map.wrapS=map.wrapT=RepeatWrapping
  map.magFilter=LinearFilter
  map.minFilter=LinearMipmapLinearFilter
  map.generateMipmaps=map.needsUpdate=true
  const u=skyUniforms()
  u.skyMid.value.setHex(0x9eabb2)
  u.skyTop.value.setHex(0x527ca6)
  u.sunDir.value.set(.45,.75,.48)
  u.sunlight.value.setHex(0xfff4de)
  u.sunBright.value=.8
  return {...u,grains:{value:map}}
}

const one=float(1),hold=(name:string)=>property('float',name)
// What the paint tells the light, as in the ground shader.
const look={moisture:hold('deckMoisture'),patina:hold('deckPatina'),near:hold('deckNear'),soaked:hold('deckSoaked'),tone:hold('deckTone'),
  recess:hold('deckRecess'),speck:hold('deckSpeck'),scatter:hold('deckScatter'),grain:hold('deckGrain')}

function stoneJoint(p:V2,pixel:V2,size:V2,width:F){
  const q=p.div(size).toVar(),footprint=pixel.div(size).toVar()
  q.x.addAssign(mod(floor(q.y),2).mul(.5))
  const edge=min(fract(q),fract(q).oneMinus()).mul(size)
  const joint=vec2(1).sub(smoothstep(vec2(width.mul(.42)),max(vec2(width),size.mul(footprint)),edge)).toVar()
  return max(joint.x,joint.y).mul(one.sub(smoothstep(.055,.4,max(footprint.x,footprint.y))))
}
// Integrate a stripe over the pixel, including subpixel paint at distance.
function stripeCoverage(d:F,width:number,pixel:F){
  const w=max(.004,pixel).toVar()
  return clamp(w.add(width).mul(.5).sub(abs(d)).div(w),0,min(float(width).div(w),1))
}
function brokenLine(s:F,pixel:F){
  const d=abs(mod(s,6).sub(1.5)).toVar()
  return mix(stripeCoverage(min(d,float(6).sub(d)),3,pixel),.5,smoothstep(1,4,pixel))
}
/** Snow lies thinner where people drive and cycle. */
const thinSnow=(id:F)=>among(id,7,8,13,24,25,31)

const paintOf=(kind:Finish,u:DeckUniforms)=>Fn(()=>{
  const {rain,snow,skyMid}=u,grains=texture(u.grains.value)
  const grain=(p:V2)=>grains.sample(p.div(256)).x
  const lane=kind==='SECONDARY'?varying(attribute<'vec3'>('lane','vec3')):kind==='PITKA'?vec3(uv().yx.mul(3),7):vec3(0,0,kind==='PAVERS'?6:7)
  const {moisture,patina,near,speck,scatter,grain:g,tone,recess}=look
  const world=positionLocal,p=world.xz.toVar(),reach=distance(cameraPosition,world).toVar(),id=floor(lane.z.add(.5)).toVar()
  near.assign(one.sub(smoothstep(27,155,reach)))
  speck.assign(grain(p.mul(6.2)))
  patina.assign(grain(p.mul(.293)))
  scatter.assign(grain(p.mul(.049)))
  g.assign(grain(p.mul(83)))
  tone.assign(.5)
  recess.assign(0)
  moisture.assign(0)
  const pixel=max(fwidth(p.x),fwidth(p.y)).toVar(),albedo=painted.toVar()
  const q=vec2(p.x.mul(.998).sub(p.y.mul(.055)),p.x.mul(.055).add(p.y.mul(.998))).toVar(),spread=fwidth(q).toVar(),beside=kind==='PITKA'?fwidth(lane).toVar():vec2(0)
  If(id.greaterThan(0),()=>{
    // Match the ground's aggregate grain and warm asphalt/stone tone across abutments.
    const stain=scatter.add(patina).mul(.5).toVar()
    const filling=grain(p.mul(.5).add(grain(p.mul(1.63)).mul(.2))).toVar()
    const blotch=grain(p.mul(.135).add(patina.mul(.3))).toVar()
    const paved=()=>{
      const small=among(id,11,13).toVar()
      const size=select(small,select(id.equal(13),vec2(.206,.115),vec2(.163,.129)),
        select(id.equal(10),vec2(.72,.36),select(id.equal(6),vec2(.42),vec2(.45,.3)))).toVar()
      const cell=q.div(size).toVar()
      cell.x.addAssign(mod(floor(cell.y),2).mul(.5))
      recess.assign(stoneJoint(q,spread,size,select(small,.008,.012)))
      const stone=(grains.sample(mod(floor(cell),256).add(.5).div(256)) as unknown as TextureNode).level(float(0)) as unknown as Node<'vec4'>
      tone.assign(stone.y)
      const detail=tone.sub(.5).mul(select(small,.49,.26)).add(1)
      albedo.mulAssign(mix(detail.mul(one.sub(recess.mul(.57))),1,smoothstep(.04,.48,pixel.div(size.y))))
      moisture.assign(select(small,.27,.22))
    }
    const rolled=()=>{
      const grit=mix(g.mul(.30).add(.87),1,smoothstep(.015,.052,pixel))
      const clumps=speck.mul(.24).add(.89).mul(patina.mul(.19).add(.91))
      albedo.mulAssign(mix(1,filling.mul(.20).add(.86).mul(grit).mul(clumps),near))
      albedo.mulAssign(vec3(1.025,1.01,.98))
      moisture.assign(.67)
    }
    albedo.mulAssign(mix(.85,1.15,stain).mul(mix(mix(.75,1.26,g),mix(.82,1.19,speck),.39)))
    if(kind==='PAVERS')paved()
    else if(kind==='SECONDARY')If(among(id,6,10,11,12,13,19),paved).Else(rolled)
    else rolled()
    albedo.mulAssign(mix(.80,1.15,blotch))
    const cover=smoothstep(.16,.71,stain.mul(.84).add(speck.mul(.16)))
    albedo.assign(mix(albedo,vec3(.796,.839,.914),snow.mul(cover).mul(select(thinSnow(id),.12,.66))))
    const line=float(0).toVar()
    if(kind==='PITKA'){
      const x=abs(lane.x).toVar(),s=lane.y
      // Both banks are asphalt across the rails. Carry the bank's grain
      // through the expansion joint before easing into quieter deck wear.
      const bank=one.sub(smoothstep(.15,6,min(s,float(75).sub(s))))
      const grit=mix(g.mul(.36).add(.85),1,smoothstep(.015,.056,pixel))
      const clumps=speck.mul(.28).add(.87).mul(patina.mul(.21).add(.9))
      const aggregate=mix(mix(.71,1.31,g),mix(.795,1.23,speck),.39)
      const apron=painted.mul(mix(.83,1.16,stain).mul(aggregate)).toVar()
      apron.mulAssign(mix(1,filling.mul(.22).add(.85).mul(mix(1,grit.mul(clumps),near)),near))
      apron.mulAssign(mix(.77,1.17,blotch))
      albedo.assign(mix(albedo,apron,bank))
      const dx=beside.x,ds=beside.y
      // The centre divider and lane lines share the rail bed's depth.
      line.assign(stripeCoverage(x.sub(.105),.10,dx))
      line.addAssign(stripeCoverage(x.sub(3.25),.10,dx).mul(brokenLine(s,ds)))
      line.addAssign(stripeCoverage(x.sub(6.73),.10,dx).add(stripeCoverage(x.sub(8.97),.08,dx)))
      const track=abs(x.sub(5)).sub(.79).toVar()
      albedo.mulAssign(one.sub(exp(track.mul(track).mul(-10)).mul(patina.mul(.7).add(.65)).mul(.105)))
      albedo.mulAssign(one.sub(exp(abs(x.sub(6.95)).mul(-4)).mul(.24)))
    }
    if(kind==='SECONDARY')If(id.equal(31),()=>{
      // Fit to YLRE 646536/537/585/588 in oblique ten metre slices.
      // The metadata axis is straight and misses the southern bend.
      const s=lane.y.sub(lane.x.mul(.4)).toVar(),bend=max(vec2(s).sub(vec2(49,141)),vec2(0)).toVar()
      const curve=vec2(.00212327,.00198905).mul(bend).toVar()
      const centre=s.mul(.03501).sub(.07983).add(dot(curve,bend)),slope=curve.x.add(curve.y).mul(2).add(.03501).toVar()
      const x=abs(lane.x.add(centre)).div(length(vec2(one.sub(slope.mul(.4)),slope))).toVar()
      const dx=fwidth(x).toVar(),ds=fwidth(s)
      line.assign(stripeCoverage(x.sub(4.32),.11,dx).mul(brokenLine(s,ds)))
      line.addAssign(stripeCoverage(x.sub(.57),.10,dx))
      line.mulAssign(smoothstep(2,9,s).mul(one.sub(smoothstep(184,193,s))))
      const wheel=abs(abs(x.sub(4.32)).sub(1.9)).sub(.79).toVar()
      albedo.mulAssign(one.sub(exp(wheel.mul(wheel).mul(-9)).mul(.09)))
    })
    albedo.assign(mix(albedo,vec3(.76,.74,.66).mul(speck.mul(.26).add(.76)),clamp(line,0,1)))
  })
  // Dries as the ground beside it does, in ground/shader.ts.
  const water=smoothstep(0,.35,rain),dried=one.sub(rain).mul(.45)
  const reflectivity=water.mul(moisture.add(.16)).mul(smoothstep(.28,.65,patina.add(speck.mul(.24)).sub(dried)))
  // Close by, a film with the street in it takes over, as on the ground.
  look.soaked.assign(select(moisture.greaterThan(0),soaked(u,reach),0))
  albedo.assign(mix(albedo,albedo.mul(.4).add(skyMid.mul(.35)),reflectivity.mul(one.sub(look.soaked))))
  albedo.mulAssign(one.sub(rain.mul(.18).mul(step(.01,moisture))))
  return albedo
})()

const sheenOf=(u:DeckUniforms)=>(light:Light)=>{
  const {rain,snow,night,skyMid,skyTop,sunDir,sunlight,sunBright}=u,{moisture,patina,near}=look
  const {directDiffuse,directSpecular,indirectDiffuse,indirectSpecular}=light
  const world=positionLocal
  addLamplight(light,world,vec3(0,1,0),undefined,.95)
  const view=normalize(cameraPosition.sub(world)).toVar(),metre=fwidth(world.xz).toVar()
  If(moisture.greaterThan(.15),()=>{
    const damp=smoothstep(0,.35,rain).mul(smoothstep(.28,.64,patina.sub(one.sub(rain).mul(.45)))).mul(one.sub(snow)).toVar()
    const sheen=mix(moisture.mul(.32),.82,damp).mul(one.sub(snow.mul(.85))).mul(near.mul(.65).add(.35)).toVar()
    const fresnel=pow(one.sub(max(view.y,0)),4).mul(.96).add(.04).toVar()
    const spec=pow(max(normalize(view.add(sunDir)).y,0),mix(18,72,damp))
    const lit=smoothstep(0,.045,dot(directDiffuse,vec3(.333)))
    const above=mix(skyMid,skyTop,clamp(view.y.mul(.5).add(.25),0,1))
    directSpecular.addAssign(sunlight.mul(sunBright).mul(lit).mul(spec).mul(sheen).mul(fresnel.mul(.26).add(.14)))
    directSpecular.addAssign(above.mul(fresnel).mul(sheen).mul(one.sub(night).mul(.16).add(.12)))
  })
  If(look.soaked.greaterThan(0),()=>{
    const {speck,scatter,grain,tone,recess}=look,p:V2=world.xz,ray:V3=reflect(view.negate(),vec3(0,1,0))
    const dry=directDiffuse.add(directSpecular).add(indirectDiffuse).add(indirectSpecular).toVar()
    const film=wetPaving(u,u.grains.value,dry,{p,metre,world,ray,moisture,patina,speck,scatter,grain,tone,recess,near})
    directDiffuse.assign(mix(dry,film,look.soaked))
    for(const part of [directSpecular,indirectDiffuse,indirectSpecular])part.assign(vec3(0))
  })
}

export function deckFinish<M extends MeshLambertMaterial|MeshStandardMaterial>(material:M,kind:Finish,uniforms:DeckUniforms){
  dress(material,{colorNode:paintOf(kind,uniforms)},sheenOf(uniforms))
  material.userData.deckFinish=uniforms
  // Only the glow of the handrails changes, after dark.
  steady<Material>(material,{get value(){return material.lightMapIntensity}})
  return material
}
