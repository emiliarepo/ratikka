import type {Texture} from 'three'
import type {Node,TextureNode} from 'three/webgpu'
import {If,abs,cross,dFdx,dFdy,dot,float,floor,fract,ivec2,length,max,min,mix,normalize,pow,property,select,sign,smoothstep,sqrt,step,
  texture,vec2,vec3,vec4} from 'three/tsl'
import {among} from '../../../render/gpu/nodes.js'
import {initialLevel} from '../../../render/levels.js'
import {frosts} from '../../../render/rime.js'

// Bedrock for the ground shader. All coordinates are world metres, sampled on
// three axes so a cliff keeps the same grain as a flat outcrop.
type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
/** How detailed rock is drawn, and the picture of rock around the tile. */
export type RockMap={tier:F;map:TextureNode;at:V3}

const one=float(1)
// A lattice of joints, tilted off the compass and off level.
const lattice=[vec3(.799,.114,-.590),vec3(-.087,.993,.075),vec3(.595,-.009,.804)]
const across=(v:V3)=>lattice[0].mul(v.x).add(lattice[1].mul(v.y)).add(lattice[2].mul(v.z))
const back=(v:V3)=>vec3(dot(lattice[0],v),dot(lattice[1],v),dot(lattice[2],v))
const share=(at:V2,rock:RockMap)=>at.sub(rock.at.xy).add(.5).div(193)

/** Rows of blocks with staggered ends. `edge` holds metres to the joints and
 * `stone` a random value for each stone. */
function blocks(grains:TextureNode,q:V3,size:V3){
  const hash=(a:F,b:F,c:number|F)=>{
    const third=floor(c),at=vec2(floor(a).add(third.mul(37)),floor(b).add(third.mul(113)))
    return grains.load(ivec2(fract(at.div(256)).mul(256))) as unknown as Node<'vec4'>
  }
  const g=q.div(size).toVar(),y=floor(g.y).toVar()
  const row=hash(y,float(7),3).toVar(),lean=fract(g.y).sub(.5).mul(1.1).toVar()
  // Slanted ends keep the blocks from reading as laid masonry.
  const gx=g.x.add(row.x.mul(3)).add(lean.mul(row.z.sub(.5))).toVar(),x=floor(gx).toVar()
  const gz=g.z.add(row.y.mul(3)).add(lean.mul(row.w.sub(.5))).add(hash(x,y,5).z).toVar()
  const f=fract(vec3(gx,g.y,gz)).toVar()
  return {edge:min(f,one.sub(f)).mul(size).toVar(),stone:hash(x,y,floor(gz)).toVar()}
}

/** How far each block stands proud of the surveyed ground, in metres. For the vertex shader. */
export function rockNoise(grains:Texture){
  const map=texture(grains)
  return (p:V2)=>(map.sample(p.div(256)) as unknown as TextureNode).level(float(0)).r
}
export function rockRelief(grains:Texture,p:V3,cut:F){
  const noise=rockNoise(grains),map=texture(grains)
  const warp=vec3(noise(p.xz.mul(.7).add(p.y.mul(.31))),noise(p.zx.mul(.6).sub(p.y.mul(.27)).add(31)),noise(p.xz.mul(.8).add(p.y.mul(.4)).add(77)))
    .sub(.5).add(vec3(0,noise(p.xz.mul(.21).add(p.y.mul(.13))).sub(.5).mul(2.4),0)).toVar()
  const {stone}=blocks(map,across(p.add(warp.mul(.7))),vec3(2.3,1.25,1.9))
  const {stone:chip}=blocks(map,across(p.add(warp.mul(.3)).add(9)),vec3(.62,.41,.53))
  const worn=noise(p.xz.mul(.9).add(p.y.mul(.6))).mul(.6).add(noise(p.zx.mul(2.1).sub(p.y.mul(1.7))).mul(.4))
  return mix(worn.mul(.2).mul(stone.x.mul(.4).add(.6)).add(.05),stone.x.mul(stone.x).mul(.3).add(chip.y.mul(.12)).add(.02),cut)
}

/** Where the ground lies as rock: the point on it, its face, and whether it is a loose boulder. */
export type RockSurface={pattern:V3;face:V3;loose:F}

/** What the lighting needs to know of the rock once the paint is chosen. */
export const rockLook={
  bent:property('float','rockBent'),
  normal:property('vec3','rockNormal'),
  cover:property('float','rockCover')
}

/** Paints rock, banks and smoothed-over walls onto the ground of one point. */
export function rockPainter(grains:Texture,rock:RockMap,{pattern,face,loose}:RockSurface){
  const {tier,map,at}=rock,{bent,normal,cover}=rockLook
  const seen=texture(grains)
  const p=pattern.toVar(),dx=dFdx(p).toVar(),dy=dFdy(p).toVar(),n=normalize(face).toVar()
  const weight=float(0).toVar(),cut=float(0).toVar()
  const sides=vec3(0).toVar()
  bent.assign(0)
  normal.assign(n)
  cover.assign(0)
  const grad=(uv:V2,u:V2,v:V2)=>(seen.sample(uv) as unknown as TextureNode).grad(u,v) as unknown as Node<'vec4'>
  const tri=(scale:number)=>{
    const s=scale/256,q=p.mul(s),a=dx.mul(s),b=dy.mul(s),c=vec4(0).toVar()
    If(sides.x.greaterThan(0),()=>{c.addAssign(grad(q.zy,a.zy,b.zy).mul(sides.x))})
    If(sides.y.greaterThan(0),()=>{c.addAssign(grad(q.xz.add(.37),a.xz,b.xz).mul(sides.y))})
    If(sides.z.greaterThan(0),()=>{c.addAssign(grad(q.xy.add(.71),a.xy,b.xy).mul(sides.z))})
    return c
  }
  // Tilt the normal by the screen slope of a height in metres.
  const bump=(m:V3,height:F,strength:F)=>{
    const u=cross(dy,m).toVar(),v=cross(m,dx),det=dot(dx,u).toVar(),h=height.toVar()
    const slope=u.mul(dFdx(h)).add(v.mul(dFdy(h))).mul(sign(det)).div(max(abs(det),1e-8)).toVar()
    return normalize(m.sub(slope.mul(strength).mul(min(1,float(1.1).div(max(length(slope),1e-4))))))
  }
  // Joints seen edge-on are thin. A face lying along one shows no line.
  const seamOf=(edge:V3,m:V3,kept:V3,w:F,pixel:F)=>{
    const wide=sqrt(max(one.sub(m.mul(m)),.0001)).toVar()
    const d=edge.div(wide).add(step(wide,vec3(.45))).add(one.sub(kept).mul(9)).toVar()
    const e=min(d.x,min(d.y,d.z))
    return one.sub(smoothstep(w.mul(.4),w.add(pixel),e)).mul(min(1,w.mul(1.6).div(pixel)))
  }
  function stoneAt(near:F){
    const broad=tri(.23),mid=tri(1.3),fine=tri(8.5)
    const pixel=max(length(dx),length(dy)).toVar()
    // Grey gneiss, with red granite in patches a few hundred metres wide.
    const red=smoothstep(.50,.74,seen.sample(p.xz.mul(.006/256).add(.13)).b.mul(.72).add(broad.r.mul(.28))).toVar()
    const tone=mix(vec3(.262,.259,.252),vec3(.335,.262,.226),red.mul(.8)).toVar()
    const warp=vec3(mid.r.sub(.5),mid.g.sub(.5),broad.b.sub(.5)).toVar()
    const bedding=vec3(.31,.83,-.46)
    const layer=dot(p,bedding).add(warp.x.mul(.35)).add(broad.g.mul(1.1))
    const bands=grad(vec2(layer.mul(4.1),broad.r.mul(3)).div(256),vec2(dot(dx,bedding).mul(4.1/256),0),vec2(dot(dy,bedding).mul(4.1/256),0))
    tone.mulAssign(bands.r.mul(.4).mul(one.sub(red.mul(.4))).add(broad.a.sub(.5).mul(.22)).add(.8))
    // Light has no relief to line up with, so it bends the joints with the
    // noise it already read. Elsewhere this matches rockRelief.
    const bend=vec3(warp.x,warp.y.add(warp.z.mul(2)),mid.a.sub(.5)).toVar()
    If(tier.greaterThan(0),()=>{
      const u=dx.xz.div(256),v=dy.xz.div(256)
      const noise=(uv:V2,a:V2,b:V2)=>grad(uv.div(256),a,b).r
      bend.assign(vec3(noise(p.xz.mul(.7).add(p.y.mul(.31)),u,v),noise(p.zx.mul(.6).sub(p.y.mul(.27)).add(31),u.yx,v.yx),
        noise(p.xz.mul(.8).add(p.y.mul(.4)).add(77),u,v)).sub(.5))
      bend.y.addAssign(noise(p.xz.mul(.21).add(p.y.mul(.13)),u.mul(.3),v.mul(.3)).sub(.5).mul(2.4))
    })
    const q=across(p.add(bend.mul(.7)).add(warp.mul(.09))).toVar(),axis=across(n).toVar()
    const {stone,edge}=blocks(seen,q,vec3(2.3,1.25,1.9))
    // Weathered rock keeps only some joints open.
    const kept=step(mix(vec3(.62,.5,.66),vec3(.2,.12,.2),cut),stone.xyz)
    const seam=seamOf(edge,axis,kept,mix(float(.032),.041,cut),pixel)
      .mul(smoothstep(mix(.30,.36,cut),.66,mid.a.mul(.6).add(fine.a.mul(.15)).add(.12))).toVar()
    tone.mulAssign(stone.y.sub(.5).mul(mix(.12,.16,cut)).add(1))
    const height=mid.b.mul(.05).add(fine.r.mul(.012)).toVar()
    const tilt=stone.xyz.sub(.5).mul(mix(.09,.17,cut)).toVar()
    If(tier.greaterThan(0).and(near.mul(cut).greaterThan(.02)),()=>{
      const {stone:chip,edge:side}=blocks(seen,q.add(9).add(fine.rgb.sub(.5).mul(.05)),vec3(.62,.41,.53))
      const broken=cut.mul(step(.34,stone.w)).mul(near).toVar()
      seam.assign(max(seam,broken.mul(.5).mul(smoothstep(.4,.6,mid.r)).mul(seamOf(side,axis,step(vec3(.3),chip.xyz),float(.009),pixel))))
      tilt.addAssign(chip.xyz.sub(.5).mul(.19).mul(broken))
      tone.mulAssign(chip.w.sub(.5).mul(.13).mul(broken).add(1))
    })
    const steep=one.sub(smoothstep(.35,.75,n.y)).toVar()
    const split=steep.mul(near).mul(one.sub(loose)).toVar()
    If(split.greaterThan(.01),()=>{
      // Two intersecting sets of fractures run through the whole face.
      // Keep their pitch in metres and filter the narrow edges at distance.
      const grit=tri(48)
      const jagged=mid.r.sub(.5).mul(.18).add(fine.b.sub(.5).mul(.055)).add(grit.a.sub(.5).mul(.016))
      const crack=(direction:V3,pitch:number,drift:F)=>{
        const along=dot(p,direction).add(drift.mul(.87)).add(jagged)
        return abs(fract(along.div(pitch)).sub(.5)).mul(pitch)
      }
      const joint=min(crack(vec3(.39,.91,-.26),.81,broad.b),crack(vec3(.78,-.34,.63),1.37,broad.g)).toVar()
      const line=(d:F,width:number)=>one.sub(smoothstep(width*.32,pixel.add(width),d)).mul(min(1,float(width*1.6).div(pixel)))
      const open=split.mul(smoothstep(.36,.65,mid.g.mul(.8).add(fine.g.mul(.2)))).toVar()
      const fissure=open.mul(line(joint,.026)).toVar()
      seam.assign(max(seam.mul(.5),fissure))
      const damp=open.mul(line(joint,.124)).toVar()
      const moss=damp.mul(smoothstep(.44,.67,mid.b.mul(.57).add(grit.r.mul(.43))))
      tone.assign(mix(tone.mul(one.sub(damp.mul(.48))),vec3(.09,.105,.032),moss))
      tone.mulAssign(grit.r.sub(grit.b).mul(.79).mul(split).add(1))
      height.addAssign(grit.g.mul(.0055).mul(split))
      // Half-round drill scars run vertically through several layers.
      const bore=abs(fract(dot(p.xz,vec2(.73,.68)).div(.89)).sub(.5)).mul(.89).toVar()
      const drilled=cut.mul(split).mul(smoothstep(.38,.62,broad.a.mul(.68).add(mid.g.mul(.32)))).toVar()
      const groove=drilled.mul(line(bore,.046)).toVar()
      height.subAssign(groove.mul(.028))
      tone.mulAssign(one.sub(groove.mul(.63)).add(drilled.mul(line(abs(bore.sub(.053)),.012)).mul(.55)))
    })
    If(tier.greaterThan(1).and(pixel.lessThan(.03)),()=>{
      const mica=tri(131)
      const sharp=near.mul(one.sub(smoothstep(.006,.03,pixel))).toVar()
      If(pixel.lessThan(.003),()=>{mica.assign(mix(mica,tri(389),one.sub(smoothstep(.0012,.003,pixel)).mul(.5)))})
      tone.mulAssign(sharp.mul(mica.r.sub(.5).sub(smoothstep(.70,.9,mica.g).mul(.45))).add(1))
      tone.addAssign(vec3(.13,.10,.085).mul(sharp).mul(smoothstep(.72,.9,mica.b)))
      height.addAssign(mica.r.mul(.0022).mul(sharp))
    })
    height.subAssign(seam.mul(.02))
    // Rain draws dark streaks and rust down a face.
    const streak=fine.a.mul(.25).add(mid.a.mul(.45)).add(.12).toVar()
    If(tier.greaterThan(0).and(steep.greaterThan(.02)),()=>{
      const stretch=vec2(1.9,.13).div(256)
      streak.assign(mix(grad(p.zy.mul(stretch),dx.zy.div(128),dy.zy.div(128)),grad(p.xy.mul(stretch),dx.xy.div(128),dy.xy.div(128)),
        sides.z.div(sides.x.add(sides.z).add(.001))).r)
    })
    tone.mulAssign(one.sub(steep.mul(.42).mul(smoothstep(.52,.78,streak))))
    tone.assign(mix(tone,tone.mul(vec3(1.25,.86,.58)),steep.mul(cut).mul(smoothstep(.60,.82,streak.mul(.5).add(mid.a.mul(.5)))).mul(.7)))
    // Pale quartz follows the folded bedding across the fissures. On a
    // freshly split face the exposed band has a darker mica-rich edge.
    const vein=bands.r.mul(.68).add(mid.g.mul(.32)).toVar()
    const stripe=smoothstep(.56,.71,vein).sub(smoothstep(.36,.54,vein).mul(.31))
    tone.mulAssign(stripe.mul(steep).mul(near).mul(.84).add(1))
    // Pale lichen in round spots, dark lichen in broad stains.
    If(cut.lessThanEqual(.9),()=>{
      const spots=fine.b.toVar()
      If(tier.greaterThan(0),()=>{spots.assign(tri(3.7).b)})
      const lichen=smoothstep(.60,.70,mid.a.mul(.55).add(spots.mul(.45))).mul(one.sub(cut.mul(.75)))
      tone.assign(mix(tone,vec3(.40,.41,.345).mul(fine.g.mul(.4).add(.8)),lichen.mul(.55)))
    })
    tone.mulAssign(one.sub(smoothstep(.55,.75,broad.b.mul(.6).add(mid.g.mul(.4))).mul(.34).mul(one.sub(cut.mul(.6)))))
    tone.mulAssign(one.sub(mix(.8,.62,cut).mul(seam)))
    // Undercut ledges hold shade.
    tone.mulAssign(one.sub(cut.mul(.23).mul(near).mul(one.sub(smoothstep(0,.42,edge.y))).mul(step(.35,stone.w))))
    const mossy=smoothstep(.59,.70,broad.r.mul(.34).add(mid.r.mul(.22)).add(fine.b.mul(.30)).add(one.sub(weight).mul(.62)).add(n.y.mul(.13))
      .add(seam.mul(.10).mul(one.sub(cut))).sub(cut.mul(.10)).add(initialLevel.passes===3?n.z.negate().mul(.17).add(seam.mul(.09)).add(.035):0)).toVar()
    // Salt and ice keep the moss off a shore. Waves run up it higher than up a wall, and it is pale above their line. The ground's own
    // painter adds the weed at its foot.
    const wet=float(0).toVar()
    if(initialLevel.passes===3)If(p.y.lessThan(3),()=>{
      const high=p.y.add(mid.r.sub(.5).mul(.5)).add(broad.g.sub(.5).mul(.6)).toVar()
      mossy.mulAssign(smoothstep(1.3,2.7,high))
      wet.assign(smoothstep(.7,1.15,high).oneMinus())
      tone.mulAssign(smoothstep(1.05,1.4,high).mul(smoothstep(1.9,2.9,high).oneMinus()).mul(.16).add(1))
      tone.mulAssign(mix(1,.58,wet))
    })
    tone.assign(mix(tone,mix(vec3(.105,.125,.032),vec3(.17,.17,.055),mid.g).mul(fine.r.mul(.8).add(.62)),mossy.mul(.92)))
    height.addAssign(mossy.mul(.03).mul(fine.r))
    const leant=normalize(n.add(back(tilt).mul(one.sub(mossy)).mul(one.sub(step(.5,loose).mul(.5))))).toVar()
    normal.assign(bump(leant,height,mix(.35,1,near)))
    return {tone,rough:mix(mix(.62,.95,mossy),.24,wet).toVar()}
  }
  // Turf hangs on a bank until it is too steep to root, then earth shows.
  function bankAt(turf:V3,near:F){
    const broad=tri(.8),tuft=tri(4.6),blade=tuft.brga.toVar()
    If(tier.greaterThan(0),()=>{blade.assign(tri(23))})
    const bare=smoothstep(.40,.62,one.sub(n.y).mul(.62).add(broad.r.sub(.5).mul(.55)).add(tuft.g.sub(.5).mul(.34)))
    const earth=vec3(.17,.118,.072).mul(tuft.b.mul(.5).add(blade.r.mul(.34)).add(.62))
    const stony=mix(earth,vec3(.30,.275,.24).mul(blade.b.mul(.6).add(.7)),smoothstep(.74,.8,tuft.a).mul(.8))
    const grass=turf.mul(mix(vec3(.74,.86,.70),vec3(1.10,1.06,.84),broad.g)).mul(tuft.r.mul(.42).add(blade.g.mul(.46)).add(.52))
    normal.assign(bump(n,tuft.r.mul(.10).add(blade.g.mul(.02)),mix(.3,1,near).mul(.8)))
    return mix(grass,stony,bare.mul(.86))
  }
  /** A bank of Ultra keeps the colours of the lawn at its foot, since the same blades stand on both. Only where it is too steep for soil to
   * hold does earth show, and under it granite. */
  function meadowBank(lawn:V3){
    const broad=tri(.8),tuft=tri(4.6),blade=tri(23),steep=one.sub(n.y)
    const bare=smoothstep(.72,.86,steep.add(broad.r.sub(.5).mul(.2)).add(tuft.g.sub(.5).mul(.12)))
    const earth=vec3(.15,.108,.068).mul(tuft.b.mul(.5).add(blade.r.mul(.5)).add(.5))
    const granite=mix(vec3(.27,.262,.25),vec3(.31,.245,.21),broad.b).mul(blade.b.mul(.5).add(tuft.r.mul(.3)).add(.6))
    // Broad humps hide that the map is made of flat pieces a metre wide.
    normal.assign(bump(n,broad.r.mul(.26).add(tuft.r.mul(.05)).add(blade.g.mul(.012)),float(.8)))
    return mix(lawn.mul(tuft.r.mul(.24).add(.88)),mix(earth,granite,smoothstep(.55,.75,steep.add(broad.g.sub(.5).mul(.5)))),bare)
  }
  // Paving on a wall-steep metre is a retaining wall the survey smoothed over.
  function wallAt(){
    const broad=tri(.5),fine=tri(19)
    const lift=abs(fract(p.y.div(1.2)).sub(.5)).mul(1.2),pixel=abs(dx.y).add(abs(dy.y)).add(.001).toVar()
    const joint=one.sub(smoothstep(.008,pixel.add(.014),lift)).mul(min(1,float(.02).div(pixel)))
    const stain=smoothstep(.42,.8,broad.g.mul(.75).add(fine.g.mul(.25)))
    const jointShade=one.sub(smoothstep(.01,.11,lift)).mul(one.sub(smoothstep(.04,.18,pixel)))
    const cast=broad.r.mul(.42).add(fine.r.mul(.22)).add(.68)
    return vec3(.31,.305,.30).mul(cast).mul(one.sub(joint.mul(.41)).sub(jointShade.mul(.2)).sub(stain.mul(.32)))
  }

  /** Wind from the sea packs the snow on low rock into tails and sweeps the backs between them bare. Spray freezes on what is
   * bare near the water, and the waves keep the edge dark and wet. `reach` is how much of all this there is. */
  function windswept(tone:V3,white:V3,reach:F){
    const high=p.y,along=p.x.add(p.z.mul(.37)),over=p.z.sub(p.x.mul(.37))
    // Rounded steps between the grains, or their grid shows as creases in low light.
    const heap=(x:number,z:number)=>{
      const q=vec2(along.mul(x),over.mul(z)).toVar(),f=fract(q).toVar()
      return (seen.sample(floor(q).add(f.mul(f).mul(float(3).sub(f.mul(2)))).add(.5).div(256)) as unknown as TextureNode).level(float(0)) as unknown as Node<'vec4'>
    }
    const broad=heap(.085,.26).toVar(),small=heap(.31,.93).toVar(),rugged=tri(.8),fine=tri(3.1).toVar(),grain=tri(11)
    const heaped=broad.r.sub(.5).mul(.8).add(small.g.sub(.5).mul(.34)).add(mix(.02,.8,smoothstep(.35,2.2,high))).toVar()
    // The snow ends in crumbs and in the hollows of the stone, not along a drawn line.
    const depth=heaped.add(rugged.g.sub(.5).mul(.3)).add(fine.r.sub(.5).mul(.3)).add(grain.g.sub(.5).mul(.14)).sub(smoothstep(.12,.34,high).oneMinus().mul(.9)).toVar()
    const deep=smoothstep(-.03,.11,depth).toVar()
    const spray=smoothstep(.7,1.6,high.add(small.b.sub(.5).mul(.6))).oneMinus().toVar()
    const crust=smoothstep(.34,.66,small.a.mul(.4).add(fine.b.mul(.4)).add(grain.r.mul(.2))).mul(smoothstep(.12,.34,high)).toVar()
    const glazed=spray.mul(deep.oneMinus()).toVar()
    lies.assign(deep.mul(reach))
    ice.assign(glazed.mul(reach))
    normal.assign(normalize(mix(normal,bump(normalize(mix(normal,n,deep.mul(.85))),max(heaped,0).mul(.7).add(deep.mul(.12)).add(fine.r.mul(.022)).add(glazed.mul(crust).mul(.03)),float(1)),reach)))
    // A hollow between two tails sees less of the sky.
    const packed=white.mul(smoothstep(-.1,.75,heaped.add(fine.g.sub(.5).mul(.22))).mul(.3).add(.72))
    return mix(mix(tone.mul(mix(1.1,.8,spray)),vec3(.47,.54,.59),glazed.mul(crust).mul(.62)),packed,deep)
  }

  const rough=float(.7).toVar(),lies=float(0).toVar(),ice=float(0).toVar()
  const soft=float(0).toVar(),paved=float(0).toVar()
  return {
    rough,
    /** Snow that the wind packed on low rock, and frozen spray. */
    lies,ice,
    /** Runs after the ground picks its material. Leaves `id` set to whatever
     * grows around the rock, so the ground paints the uncovered part. */
    resolve(id:F,second:F,blend:F){
      soft.assign(select(id.lessThan(5.5).or(among(id,9,14,15)),1,0))
      paved.assign(select(soft.lessThan(.5).and(id.lessThan(30)).and(among(id,12,13,20).not()).and(n.y.lessThan(.64)),1,0))
      If(loose.greaterThan(.5),()=>{
        weight.assign(1)
        cut.assign(.25)
        id.assign(4)
      }).ElseIf(soft.add(paved).greaterThan(.5),()=>{
        const r=map.sample(share(p.xz,rock)).rg.mul(at.z).toVar()
        weight.assign(r.x)
        cut.assign(r.y)
      })
      If(id.equal(4),()=>{
        id.assign(select(soft.greaterThan(.5).and(second.lessThan(3.5)),second,0))
        second.assign(id)
        blend.assign(0)
      }).ElseIf(second.equal(4),()=>{
        second.assign(id)
        blend.assign(0)
      })
    },
    paint(albedo:V3,{id,base,patina,snow,autumn,reach,flake}:{id:F;base:V3;patina:F;snow:F;autumn:F;reach:F;flake:F}){
      const bank=soft.greaterThan(.5).and(n.y.lessThan(.86)).and(p.y.greaterThan(.3)).toVar()
      const wall=paved.greaterThan(.5).and(weight.lessThan(.3)).toVar()
      If(weight.greaterThan(.12).or(bank).or(wall),()=>{
        const s=pow(abs(face),vec3(5)).toVar()
        sides.assign(max(s.div(s.x.add(s.y).add(s.z)).sub(.08),0))
        sides.divAssign(sides.x.add(sides.y).add(sides.z))
        const near=one.sub(smoothstep(30,110,reach)).toVar(),ground=albedo.toVar()
        If(wall,()=>{
          ground.assign(wallAt())
          bent.assign(1)
        }).ElseIf(bank.and(weight.lessThan(.95)),()=>{
          if(initialLevel.passes===3){
            // The snow slides off the steepest places.
            ground.assign(mix(albedo,mix(meadowBank(albedo),vec3(.77,.8,.84),snow.mul(.8).mul(smoothstep(.35,.7,n.y))),smoothstep(.74,.86,n.y).oneMinus()))
            bent.assign(1)
            return
          }
          const lean=one.sub(smoothstep(.74,.86,n.y))
          const turf=bankAt(select(among(id,9,15),vec3(.17,.17,.07),base),near)
          const aged=mix(turf,turf.mul(vec3(1.42,.9,.7)),autumn)
          ground.assign(mix(albedo,mix(aged,vec3(.77,.8,.84),snow.mul(.8).mul(smoothstep(.35,.7,n.y))),lean))
          bent.assign(1)
        })
        If(weight.greaterThan(.12),()=>{
          const plain=normal.toVar(),low=frosts()?smoothstep(2.6,4,p.y).oneMinus().mul(snow).toVar():undefined
          // Solid rock needs no ragged edge.
          cover.assign(1)
          If(weight.lessThanEqual(.985),()=>{
            const ragged=float(0).toVar()
            If(tier.greaterThan(0),()=>{ragged.assign(tri(9).r.sub(.5).mul(.34))})
            cover.assign(smoothstep(.40,.52,weight.add(tri(1.9).g.sub(.5).mul(.62)).add(ragged)))
            // The snow lies over the edge of the stone.
            if(low)cover.assign(max(cover,smoothstep(.12,.3,weight).mul(low)))
          })
          If(cover.greaterThan(.01),()=>{
            const look=stoneAt(near)
            const stone=mix(look.tone,vec3(.77,.81,.86).mul(patina.mul(.2).add(.88)),
              snow.mul(smoothstep(.52,.80,normal.y.add(flake.sub(.5).mul(.3)))).mul(.94)).toVar()
            if(low)If(low.greaterThan(0),()=>{
              stone.assign(mix(stone,windswept(look.tone,vec3(.865,.89,.93).mul(patina.mul(.23).add(.87)),low),low))
            })
            normal.assign(normalize(mix(plain,normal,cover)))
            bent.assign(1)
            ground.assign(mix(ground,stone,cover))
            rough.assign(look.rough)
          })
        })
        albedo.assign(ground)
      })
    }
  }
}
