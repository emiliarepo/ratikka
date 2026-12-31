import {hour} from '../hour.js'
import {drawnPicture} from '../../../render/drawn.js'
import {complete} from '../../../core/works.js'
import {normalSteps,spend} from '../../../render/panels.js'
import * as T from 'three'
import type {Scene} from 'three'
import type {Node,NodeBuilder} from 'three/webgpu'
import {Fn,If,abs,atan,attribute,cameraPosition,cos,dot,float,floor,fract,fwidth,length,max,min,mix,normalWorld,normalize,positionLocal,positionWorld,pow,reference,reflect,
  renderGroup,smoothstep,step as past,vec2,vec3} from 'three/tsl'
import {dress} from '../../../render/dress.js'
import {seen} from '../../../render/gpu/lit.js'
import {number,steady} from '../../../render/gpu/nodes.js'
type Point = readonly [x:number,y:number,z:number]
type Style = [paint:number,kind?:number,id?:number]

export const replacedIds = ['b792319']

// The two register circles are not quite concentric. Keep their common axis
// within 7 cm. Angles increase clockwise from east, heights are N2000.
const X=163.54, Z=-1166.22, bays=144, step=Math.PI*2/bays
const point=(i: number,r: number,y: number): Point=>[Math.cos(i*step)*r,y,Math.sin(i*step)*r]
const bronze=0x594e45, lip=0x9b9784, dark=0x292a2b, copper=0x83998d
const pane=1, patina=2, shop=3, lamp=4, fluting=5, timber=6

type V2=Node<'vec2'>
// One opaque pass. Retain the city's hemisphere, shadows, fog and exposure.
// Skylines in the glass are a procedural proxy. The reflected ray moves with
// the eye while the blinds and office partitions stay fixed to the sash.
const one=float(1),dusk=number()
const rnd=Fn(([p]:[V2])=>{
  const q=fract(p.xyx.mul(vec3(.1031,.1030,.0973))).toVar()
  q.addAssign(dot(q,q.yzx.add(33.33)))
  return fract(q.x.add(q.y).mul(q.z))
})
const grain=Fn(([p]:[V2])=>{
  const i=floor(p).toVar(),f=fract(p).toVar(),s=f.mul(f).mul(vec2(3).sub(f.mul(2))).toVar()
  return mix(mix(rnd(i),rnd(i.add(vec2(1,0))),s.x),mix(rnd(i.add(vec2(0,1))),rnd(i.add(1)),s.x),s.y)
})
/** The fog of the scene, which the glass reflects low in the sky. */
const mist=Fn((_:[],builder:NodeBuilder)=>{
  const {fog}=(builder as unknown as {scene:Scene}).scene
  return fog?vec3(reference('color','color',fog).setGroup(renderGroup) as unknown as Node<'vec3'>):vec3(.52,.67,.83)
})
const facade=()=>steady(dress(new T.MeshStandardMaterial({vertexColors:true,roughness:.55}),{},seen(sum=>{
  const panel=attribute<'vec4'>('panel','vec4'),uvp=panel.xy.toVar(),k=panel.z.toVar(),id=panel.w.toVar(),local=positionLocal
  const seed=rnd(vec2(id,3)).toVar(),x=uvp.x,y=uvp.y,span=fwidth(uvp).toVar(),foot=max(span.x,span.y).toVar(),fine=one.sub(smoothstep(.006,.022,foot)).toVar()
  const radius=length(local.xz).toVar(),ring=fwidth(radius).toVar(),is=(kind:number)=>abs(k.sub(kind)).lessThan(.25)
  If(is(2),()=>{
    // Folded seams, dark runoff from the cap and blooms of verdigris.
    const p=uvp.add(vec2(seed.mul(57),id)).toVar(),bloom=grain(p.mul(vec2(5,2))).mul(.55).add(grain(p.mul(14)).mul(.3)).add(grain(p.mul(65)).mul(.15))
    const wick=grain(p.mul(vec2(47,3))).toVar(),edge=min(x,one.sub(x))
    const stain=smoothstep(.16,.91,bloom.add(seed.sub(.5).mul(.15)).sub(y.mul(.24)).add(wick.mul(.13)))
    sum.mulAssign(mix(vec3(.68,.65,.63),vec3(.98,1.19,1.09),stain).mul(wick.mul(.20).add(seed.mul(.10)).add(.88)))
    sum.mulAssign(one.sub(one.sub(smoothstep(0,foot.add(.024),edge)).mul(fine).mul(.33)))
    sum.addAssign(vec3(.08,.095,.07).mul(fine).mul(one.sub(smoothstep(.003,.012,abs(x.sub(.022))))).mul(one.sub(hour)))
  }).ElseIf(is(1).or(is(3)),()=>{
    const retail=k.greaterThan(2),look=normalize(positionWorld.sub(cameraPosition)).toVar(),n=normalWorld,facing=dot(look,n).negate().toVar()
    const ray=reflect(look,n).toVar(),glance=max(0,one.sub(abs(facing))).toVar(),fres=glance.mul(glance).mul(glance)
    const az=atan(ray.x,ray.z).mul(5).toVar(),h=ray.y.add(seed.sub(.5).mul(.024)).toVar(),block=rnd(vec2(floor(az),17)).toVar()
    const sky=mix(mist(),vec3(.18,.42,.71).mul(one.sub(hour)),smoothstep(0,.68,h))
    const reflection=mix(vec3(.045,.065,.085).mul(block.add(.5)).mul(one.sub(hour.mul(.87))),sky,smoothstep(-.05,.02,h.sub(block.mul(.23))))
      .mul(grain(vec2(az.mul(1.6),h.mul(18))).mul(.46).add(.68)).mul(mix(vec3(.53,.73,.94),vec3(.92,.97,1),seed)).toVar()
    const room=rnd(vec2(floor(id.div(3)),4)).toVar(),shade=rnd(vec2(id,7)).toVar(),hem=shade.mul(1.25).toVar()
    const blind=smoothstep(float(.99).sub(hem),float(1.01).sub(hem),y).mul(past(.55,shade)).toVar()
    const slats=cos(y.mul(300)).mul(one.sub(smoothstep(.003,.016,span.y))).mul(.05).add(.95),recess=one.sub(smoothstep(.82,1,y).mul(.48))
    const inside=mix(vec3(.021,.028,.034),vec3(.27,.29,.28).mul(slats),blind).toVar(),lit=smoothstep(.68,.76,room).mul(seed.mul(.4).add(.6)).toVar()
    // Parallax on an implied shallow display wall behind the glazing.
    const shift=dot(look.xz,vec2(n.z.negate(),n.x)).div(max(.35,facing)),sx=x.add(shift.mul(.36)).toVar()
    const strip=past(.16,sx).mul(past(sx,.84)).mul(past(.48,y)).mul(past(y,.505)).toVar()
    If(retail,()=>{
      const shelfY=y.add(look.y.mul(.17)).toVar(),frame=past(.045,fract(sx)).toVar(),aisle=past(.13,shelfY).mul(past(shelfY,.64)).mul(frame).toVar()
      const shelf=vec2(sx.mul(11),shelfY.mul(8)).toVar(),jar=rnd(floor(shelf).add(id)).toVar()
      const stock=past(.13,fract(shelf.x)).mul(past(fract(shelf.y),jar.mul(.49).add(.4))),rail=past(.91,fract(shelf.y))
      const merch=mix(mix(vec3(.32,.08,.026),vec3(.09,.24,.21),jar),vec3(.52,.38,.16),past(.74,jar))
      const goods=aisle.mul(mix(.45,stock,fine)).toVar(),counter=past(.14,shelfY).mul(past(shelfY,.32)).mul(past(.45,seed)).toVar()
      inside.assign(mix(vec3(.044,.037,.03).mul(frame.add(.6)).add(merch.mul(goods)),vec3(.13,.072,.032),counter)
        .add(vec3(.24,.18,.1).mul(aisle).mul(rail).mul(fine)))
      lit.assign(room.mul(.46).add(.52).mul(frame.mul(.33).add(goods.mul(.54)).sub(counter.mul(.29)).add(.28)))
      blind.assign(0)
      strip.assign(past(.79,shelfY).mul(past(shelfY,.812)))
      reflection.mulAssign(.56)
    })
    const bulb=mix(vec3(1,.58,.27),vec3(.84,.88,.94),smoothstep(.84,.98,room))
    const light=bulb.mul(lit).mul(dusk.mul(1.04).add(hour.oneMinus().mul(.04))).mul(blind.mul(.26).add(strip.mul(1.8)).add(.28)).mul(seed.mul(.45).add(.65))
    sum.assign(inside.mul(one.sub(hour.mul(.94))).add(light).mul(recess).mul(seed.mul(.45).add(.55))
      .add(reflection.mul(fres.mul(.52).add(seed.mul(.12)).add(.19)).mul(one.sub(blind.mul(.5)))).add(sum.mul(.22)))
  }).ElseIf(is(4),()=>{
    sum.addAssign(vec3(1,.72,.41).mul(dusk.mul(2.32).add(hour.oneMinus().mul(.32))))
  }).ElseIf(is(5),()=>{
    sum.mulAssign(cos(x.mul(31.416)).mul(one.sub(smoothstep(.04,.12,span.x))).mul(.12).add(.88))
    sum.addAssign(vec3(.07,.045,.02).mul(dusk).mul(smoothstep(4,10.6,local.y).add(.14)))
  }).ElseIf(is(6),()=>{
    sum.mulAssign(one.sub(one.sub(smoothstep(.02,.13,fract(radius.mul(9)))).mul(one.sub(smoothstep(.03,.095,ring))).mul(.24)))
    sum.addAssign(vec3(.09,.042,.016).mul(dusk).mul(pow(max(0,cos(radius.sub(26).mul(.785))),6).add(.14)))
  }).ElseIf(is(7),()=>{
    const seams=abs(fract(local.xz.mul(1.65)).sub(.5))
    sum.mulAssign(one.sub(smoothstep(.465,.5,max(seams.x,seams.y)).mul(fine).mul(.24)).mul(smoothstep(29,38,radius).mul(.48).add(.52)))
    sum.addAssign(vec3(.044,.022,.008).mul(dusk).mul(pow(max(0,cos(radius.sub(26).mul(.785))),4).add(.22)))
  })
})))

export function createYmpyra(){return complete(ympyraSteps())}
export function* ympyraSteps(){
  const group=new T.Group()
  group.name='Ympyrätalo · 2078'
  group.position.set(X,0,Z)
  const pos: number[]=[],rgb: number[]=[],panel: number[]=[],indices: number[]=[],color=new T.Color()
  // Lower left, upper left, upper right, lower right as seen from outside.
  function quad(a: Point,b: Point,c: Point,d: Point,paint: number,kind=0,id=0){
    const j=pos.length/3
    pos.push(...a,...b,...c,...d)
    color.setHex(paint)
    for(let i=0;i<4;i++)rgb.push(color.r,color.g,color.b)
    panel.push(0,0,kind,id,0,1,kind,id,1,1,kind,id,1,0,kind,id)
    indices.push(j,j+1,j+2,j,j+2,j+3)
  }
  // Also describes flashings, soffits and roofs by moving radially inward.
  function sweep(i: number,j: number,r: number,y: number,s: number,h: number,...style: Style){
    quad(point(i,r,y),point(i,s,h),point(j,s,h),point(j,r,y),...style)
  }
  function wall(i: number,j: number,r: number,y: number,h: number,...style: Style){sweep(i,j,r,y,r,h,...style)}
  function drum(r: number,y: number,h: number,paint: number,kind=0,count=bays){
    for(let i=0;i<count;i++)wall(i*bays/count,(i+1)*bays/count,r,y,h,paint,kind,i+813)
  }
  function deck(r: number,s: number,y: number,paint: number,kind=0){
    for(let i=0;i<bays;i++)sweep(i,i+1,r,y,s,y,paint,kind)
  }
  for(let floor=0;floor<7;floor++){
    yield
    const r=floor===6?35.32:38.2
    const y=10.68+floor*2.95, top=y+(floor===6?2.9:2.95)
    deck(r-.19,r,y,dark)
    drum(r,y,y+.94,copper,patina)
    drum(r+.012,y+.91,y+.968,lip)
    deck(r,r-.19,y+.968,bronze)
    drum(r-.15,top-.12,top,dark)
    for(let i=0;i<bays;i++){
      wall(i,i+1,r-.18,y+.96,top-.105,0x354956,pane,1+i+floor*bays)
      // Raised bronze caps with side returns.
      wall(i-.056,i+.056,r-.097,y+.958,top-.11,bronze)
      for(const sign of [-1,1]){
        const a=i+sign*.056
        const l=sign>0?r-.097:r-.18, h=sign>0?r-.18:r-.097
        quad(point(a,l,y+.96),point(a,l,top-.11),point(a,h,top-.11),point(a,h,y+.96),dark)
      }
    }
  }
  yield
  deck(38.2,35.13,28.38,0x777677)
  deck(35.32,32.62,31.28,0x858585)
  drum(32.68,31.28,35.2,copper,patina,288)
  drum(32.73,31.4,31.54,lip)
  drum(32.8,35.17,35.267,bronze)
  deck(32.8,20.88,35.267,0x666464)
  // Inner eave, radial roof seams and the narrow edge of each setback.
  for(const [r,y,s] of [[38.2,28.38,35.32],[35.32,31.28,32.8],[32.8,35.267,20.88]]){
    drum(r,y,y+.063,bronze)
    deck(r,r-.095,y+.063,lip)
    drum(r-.095,y+.063,y,bronze)
    for(let i=0;i<bays;i+=2)sweep(i,i+.025,r-.1,y+.018,s,y+.018,0x4c4946)
  }
  drum(20.88,35.267,10.68,0x485753)
  for(let f=0;f<7;f++)drum(20.82,13.63+f*2.95,12.65+f*2.95,copper)
  deck(20.88,15.06,10.68,0x74716a)
  drum(15.06,2.9,10.68,dark)
  deck(15.1,14.95,10.68,bronze)
  drum(15.1,4.2,9.96,0x405257,shop,64)
  drum(15.2,6.96,7.26,lip)
  drum(15.2,9.83,10.18,copper)
  // Granite threshold over the blurred under-building ground. Interpolate
  // radial DEM samples every 15 degrees, turning the edge down into grade.
  const grade=[
    [3.81,3.74,3.7,3.65,3.62,3.6,3.6,3.6,3.6,3.62,3.63,3.64,3.67,3.69,3.71,3.73,3.76,3.81,3.84,3.86,3.89,3.9,3.89,3.85],
    [3.83,3.77,3.72,3.65,3.6,3.57,3.56,3.58,3.59,3.59,3.58,3.62,3.67,3.71,3.75,3.78,3.83,3.88,3.93,3.98,4.02,3.99,3.9,3.87],
    [3.83,3.76,3.71,3.62,3.57,3.55,3.53,3.55,3.59,3.57,3.58,3.6,3.66,3.73,3.75,3.78,3.84,3.91,4.05,4.12,4.14,4.09,3.97,3.87],
    [3.71,3.6,3.52,3.54,3.52,3.5,3.47,3.51,3.53,3.48,3.52,3.53,3.62,3.63,3.66,3.73,3.83,4,4.15,4.23,4.22,4.12,4.01,3.88]
  ]
  function slab(i: number,n: number){
    const j=Math.floor(i/6),samples=grade[n]
    return point(i,[15,26,32,38][n],.085+T.MathUtils.lerp(samples[j%24],samples[(j+1)%24],i%6/6))
  }
  for(let i=0;i<bays;i++){
    for(let n=1;n<4;n++)quad(slab(i,n),slab(i,n-1),slab(i+1,n-1),slab(i+1,n),0x998e81,7)
    quad(point(i,38,3),slab(i,3),slab(i+1,3),point(i+1,38,3),0x665d54)
  }

  function column(i: number,r: number){
    const [x,,z]=point(i,r,0)
    for(const [lo,hi,radius,tint] of [[3,4.42,.588,dark],[4.42,10.65,.56,0x83827a],[10.65,10.69,.62,bronze]]){
      const p=(n: number,y: number): Point=>[x+radius*Math.cos(n*step*9),y,z+radius*Math.sin(n*step*9)]
      for(let n=0;n<16;n++)quad(p(n,lo),p(n,hi),p(n+1,hi),p(n+1,lo),tint,fluting)
    }
  }
  deck(15.06,38.2,10.68,0x70462e,timber)
  // Two-storey shopping arcade. Leave the court accessible through the
  // radial passage facing the square, with a second opening to the bay.
  for(let i=0;i<bays;i++){
    if(i%36===0)yield
    const a=i%72
    if(a>=14 && a<26){
      if(a%4===0)for(const r of [36.8,30.1,23.4])column(i+2,r)
      for(const r of [26,34])sweep(i+.42,i+.58,r,10.65,r+.26,10.65,0xffeac3,lamp)
      continue
    }
    const r=36.08
    if(a===13||a===26){
      const u=a===13?i+1:i
      for(let n=0;n<12;n++){
        const s=15.06+n*(r-15.06)/12,t=15.06+(n+1)*(r-15.06)/12
        const l=a===13?t:s, h=a===13?s:t
        quad(point(u,l,3),point(u,l,7.1),point(u,h,7.1),point(u,h,3),0x445157,shop,n+132)
        quad(point(u,l,7.1),point(u,l,10.68),point(u,h,10.68),point(u,h,7.1),0x445157,pane,n+195)
        const side=u+(a===13?.032:-.032)
        quad(point(side,l,6.99),point(side,l,7.17),point(side,h,7.17),point(side,h,6.99),lip)
        const end=l+(h-l)*.06
        quad(point(side,l,3),point(side,l,10.68),point(side,end,10.68),point(side,end,3),bronze)
      }
    }
    const door=i%12<2 || a===26 || a===27, sill=door?3:4.29
    wall(i,i+1,r,2.96,4.29,0x494647)
    wall(i,i+1,r+.02,sill,7.17,0x374146,shop,i)
    wall(i,i+1,r,7.17,10.68,0x353639,pane,i+267)
    wall(i-.041,i+.041,r+.065,3,10.68,0x747674)
    wall(i,i+1,r+.065,7,7.24,bronze)
    wall(i,i+1,r+.072,6.42,6.51,lip)
    if(door){
      const u=i%2===0?i+.85:i+.15
      wall(i,i+1,r+.083,6.17,6.39,dark)
      wall(i,i+1,r+.087,6.18,6.225,0xffdc99,lamp)
      wall(i+.05,i+.95,r+.055,4.22,4.32,bronze)
      wall(i-.056,i+.056,r+.085,3,6.43,lip)
      wall(u-.018,u+.018,r+.13,4.55,5.51,0xd4bc97)
      wall(i,i+1,r+.035,4.98,5.025,0xd3cfc5)
    }
    if(i%12<10 && !door){
      const tint=i%2===0?0xdf7125:0xec792b
      sweep(i+.024,i+.976,38.13,6.43,36.1,7.16,tint)
      sweep(i+.976,i+.024,38.13,6.42,36.1,7.15,0x9f4b24)
      wall(i+.024,i+.976,38.13,6.3,6.43,tint)
      wall(i,i+1,36.16,7.15,7.28,bronze)
    }
  }

  yield
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.setAttribute('panel',new T.Float32BufferAttribute(panel,4))
  geo.setIndex(indices)
  spend(pos,rgb,panel,indices)
  yield
  yield* normalSteps(geo)
  yield
  const shell=new T.Mesh(geo,facade())
  shell.castShadow=shell.receiveShadow=true
  group.add(shell)
  // Newly typeset place and service names only. The alpha-tested atlas
  // follows the curve panel by panel with a narrow stand-off from the metal.
  const atlas=drawnPicture(1024,512,ctx=>{
    const labels=['YMPYRÄTALO','APTEEKKI','KAHVILA','18']
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.font='600 108px Georgia, serif'
    ctx.fillStyle='#fff7e4'
    ctx.shadowColor='#161819'
    ctx.shadowOffsetY=6
    ctx.shadowOffsetX=4
    labels.forEach((name,n)=>{
      if(n===3)ctx.setTransform(2,0,0,1,-512,0)
      ctx.fillText(name,512,n*128+65)
  })
  })
  atlas.colorSpace=T.SRGBColorSpace
  atlas.anisotropy=4
  const vertices: number[]=[],uv: number[]=[],faces: number[]=[]
  function letters(label: number,start: number,width: number,y: number,r=38.31){
    for(let n=0;n<width;n++){
      const i=start+n, j=vertices.length/3, v=1-(label+1)/4
      vertices.push(...point(i,r,y),...point(i,r,y+.87),...point(i+1,r,y+.87),...point(i+1,r,y))
      // At the east face +Z is screen-left.
      const u=1-n/width, t=1-(n+1)/width
      uv.push(u,v,u,v+.25,t,v+.25,t,v)
      faces.push(j,j+1,j+2,j,j+2,j+3)
    }
  }
  letters(0,16,8,10.72)
  letters(1,8,6,10.72)
  letters(2,27,6,10.72)
  letters(0,89,8,10.72)
  letters(3,12,2,7.44,36.22)
  letters(3,26,2,7.44,36.22)
  const type=new T.BufferGeometry()
  type.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  type.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  type.setIndex(faces)
  const enamel=new T.MeshBasicMaterial({map:atlas,alphaTest:.32})
  group.add(new T.Mesh(type,enamel))
  return {group,update(ctx: {night: number}){
    dusk.value=ctx.night
    enamel.color.setScalar(.87+.4*ctx.night)
  },dispose(){
    type.dispose()
    enamel.dispose()
    atlas.dispose()
    geo.dispose()
    shell.material.dispose()
  }}
}
