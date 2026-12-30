import {BufferAttribute,Color,DynamicDrawUsage,Group,InstancedBufferAttribute,InstancedMesh,Matrix4,MeshBasicMaterial,Vector3,type BufferGeometry} from 'three'
import {abs,attribute,cameraPosition,float,fract,max,mix,mx_noise_float,normalWorldGeometry,positionGeometry,positionLocal,positionWorld,select,sin,smoothstep,step,vec2,vec3} from 'three/tsl'
import type {Node} from 'three/webgpu'
import type {Steps} from '../../core/works.js'
import {steady} from '../../render/gpu/nodes.js'
import {SheenMaterial} from '../../render/gpu/lit.js'
import {fitting} from '../../render/lamplight.js'
import {bring,geometryOf,type Model,type Shape} from '../../render/models.js'
import type {SkyUniforms} from '../../render/weather.js'
import {blow,wind,yields} from '../../render/wind.js'
import {carRain,roofSnow} from '../../vehicles/cars/paintwork.js'
import type {Site} from '../buildings/shopfronts/pavement.js'
import {dice} from './clutter/draw.js'
import {lengthOf,write} from './clutter/letters.js'

/** What scripts/models/wares.py makes. */
export type Part='shirt'|'tee'|'knit'|'coat'|'dress'|'trousers'|'hanger'|'rail'|'card'|'crate'|'apples'|'oranges'|'tomatoes'|'lemons'|'loaves'|
  'pot'|'bucket'|'box'|'geranium'|'grass'|'winter'|'tulips'|'roses'|'daisies'|'chair'|'table'|'cup'
/** One part of a display: where it stands in it, the colour of what the part leaves open, and what is written on a card. */
export interface Piece {part:Part;at:Matrix4;dye:number;text?:string}

/** Clothes that hang together were bought together: colours of one season, and most of them quiet. */
const seasons=[
  [0x2f3b4c,0x6f7f8c,0xd8d2c4,0x8b3a2f,0x3d4a3a,0x26272b],[0xc9a58a,0xb8694a,0xefe7d8,0x7a5a45,0x93a08a,0x4a4f57],
  [0xd9b8b5,0x8c2f45,0x2c3140,0xf0ece4,0x6b7d94,0xb3a48f],[0xe2c25a,0x4f86a6,0xf2efe6,0xd46a5a,0x5f8f7b,0x2d3a55],
] as const
const racks:Readonly<Record<string,readonly Part[]>>={
  summer:['tee','dress','shirt','tee','trousers','dress'],winter:['coat','knit','coat','trousers','knit','shirt'],other:['shirt','coat','knit','dress','trousers','tee'],
}
const paints=[0x2f5d4a,0x9c3326,0xd3a02f,0x35566f,0xe4e0d4,0x24282a] as const
const petals=[0xd8344a,0xf0b93a,0xf4efe6,0xe67fa0,0xb5407c,0xe8703a] as const
const cards=[0xf7ef3a,0xff8a3c,0xf76fa6,0xb7f04a] as const
/** What the cards say. All of them are ordinary prices, and no shop has a name. */
export const prices={rail:['ALE -50 %','10 €','29 €','ALE -30 %'],fruit:['2,90 / KG','1,99 / KG','3,50 / KG','0,99 / KG'],bread:['4,50','3,90'],flowers:['8 €','12 €']} as const

const pick=<V>(from:readonly V[],seed:number)=>from[Math.floor(dice(seed)*from.length)%from.length]
const sized=new Vector3(),lying=new Matrix4()
/** `turn` goes round the upright and `tilt` then leans it towards the street. */
const put=(x=0,y=0,z=0,turn=0,tilt=0,size=1)=>new Matrix4().makeRotationX(tilt).multiply(lying.makeRotationY(turn)).scale(sized.setScalar(size)).setPosition(x,y,z)

/** Metres from the ground to the rail, and from its middle to the last hanger. */
const HANGS=1.42,ENDS=.6
function rail(seed:number,season:string,out:Piece[]){
  const colours=pick(seasons,seed),kinds=racks[season]??racks.other
  out.push({part:'rail',at:put(),dye:pick([0xe8e8e4,0x24272a,0xb9bcbc],seed+1)})
  let part:Part='tee',dye=0,left=0
  // Now and then somebody has pushed them apart to look at one.
  const gap=ENDS*(1.2*dice(seed+2)-.6)
  for(let x=-ENDS,i=0;x<ENDS;i++){
    const k=seed+i*13
    if(left--<=0){
      part=pick(kinds,k+3)
      dye=pick(colours,k+4)
      left=Math.floor(dice(k+5)*4)
    }else if(dice(k+6)<.3)dye=pick(colours,k+7)
    const at=put(x,HANGS,0,(dice(k+8)-.5)*.24+(dice(k+9)<.5?Math.PI:0))
    out.push({part,at,dye},{part:'hanger',at,dye:0xffffff})
    const next=x+(part==='coat'||part==='knit'?.072:.055)*(.85+.4*dice(k+10))
    x=x<gap&&next>=gap?next+.1:next
  }
  const side=dice(seed+11)<.5?-1:1
  out.push({part:'card',at:put(side*.56,HANGS+.01,.02,0,0,1.15),dye:pick(cards,seed+12),text:pick(prices.rail,seed+13)})
}
/** Four crates side by side lean towards the street, each on an empty one. */
function crates(seed:number,shop:string|undefined,out:Piece[]){
  const bread=shop==='bakery',fruit=(['apples','oranges','tomatoes','lemons'] as const).toSorted((a,b)=>dice(seed+a.length+a.charCodeAt(0))-dice(seed+b.length+b.charCodeAt(0)))
  for(let i=0;i<4;i++){
    const x=(i-1.5)*.352,k=seed+i*17,skew=(dice(k)-.5)*.05,tilt=.2,quarter=Math.PI/2
    const top=put(x,.262+.012*dice(k+1),.03,quarter+skew,tilt)
    out.push({part:'crate',at:put(x,0,-.01,quarter-skew),dye:0xffffff},{part:'crate',at:top,dye:0xffffff},{part:bread?'loaves':fruit[i],at:top,dye:0xffffff})
    out.push({part:'card',at:put(x+(dice(k+2)-.5)*.1,.375,.275,0,-.12,.8),dye:bread?0xf3efe2:pick(cards,seed+1),text:pick(bread?prices.bread:prices.fruit,k+3)})
  }
}
/** Buckets in two rows. Those by the wall stand on crates turned upside down. */
function flowers(seed:number,season:string,out:Piece[]){
  const kinds:readonly Part[]=season==='spring'||season==='winter'?['tulips','tulips','roses']:season==='summer'?['roses','daisies','daisies']:['daisies','roses']
  for(const side of [-1,1])out.push({part:'crate',at:new Matrix4().makeRotationZ(Math.PI).setPosition(side*.3,.212,-.17),dye:0xffffff})
  for(let i=0;i<6;i++){
    const back=i<3,k=seed+i*19,at=put((i%3-1)*.44+(back?0:.05)*(dice(k)-.5),back?.213:0,back?-.17:.18,dice(k+1)*6)
    out.push({part:'bucket',at,dye:0xffffff},{part:pick(kinds,k+2),at,dye:pick(petals,k+3)})
  }
  out.push({part:'card',at:put(.24,.2,.35,0,-.1,.9),dye:0xf3efe2,text:pick(prices.flowers,seed+4)})
}
function table(seed:number,out:Piece[]){
  const dye=pick(paints,seed),turn=dice(seed+1)*6
  out.push({part:'table',at:put(0,0,0,turn),dye})
  if(dice(seed+2)<.6)out.push({part:'cup',at:put(0,0,0,turn),dye:0xffffff})
  // Nobody pushes a chair back quite straight.
  for(const side of [1,-1])out.push({part:'chair',at:put(side*(.62+.1*dice(seed+side+3)),0,(dice(seed+side+5)-.5)*.16,(side<0?Math.PI:0)+(dice(seed+side+7)-.5)*.7),dye})
}
function pot(seed:number,season:string,out:Piece[]){
  const plant=season==='winter'?'winter':pick(season==='autumn'?['box','grass','winter'] as const:['box','geranium','geranium','grass'] as const,seed+1),at=put()
  out.push({part:'pot',at,dye:0xffffff},{part:plant,at:put(0,0,0,dice(seed+2)*6),dye:pick(petals,seed+3)})
}
/** What a shop has put out here at this time of the year, or nothing where the shapes of all other steps stay. */
export function display({kind,seed,shop}:Pick<Site,'kind'|'seed'|'shop'>,season:string):readonly Piece[]|undefined{
  const out:Piece[]=[],own=seed%9973
  switch(kind){
    case 'rail':rail(own,season,out);break
    case 'crate':crates(own,shop,out);break
    case 'flowers':flowers(own,season,out);break
    case 'table':table(own,out);break
    case 'pot':pot(own,season,out);break
    default:return
  }
  return out
}

type F=Node<'float'>
type V3=Node<'vec3'>
/** What the shader does with a point: dyed cloth, thin leaves, lime on clay, the grain of wood, the skin of fruit, earth, zinc or chipped paint. */
const PLAIN=0,CLOTH=1,LEAF=2,CLAY=3,WOOD=4,FRUIT=5,EARTH=6,ZINC=7,PAINT=8
/** Added to that number where the point takes the colour of its piece. Stems and hearts of flowers keep their own. */
const DYED=128
interface Finish {color:number;shine:number;kind?:number;metal?:number;dyed?:true}
const leaf=(color:number,dyed?:true):Finish=>({color,shine:.35,kind:LEAF,dyed}),fruit=(color:number):Finish=>({color,shine:.62,kind:FRUIT})
const finishes:Readonly<Record<string,Finish>>={
  cloth:{color:0xffffff,shine:.08,kind:CLOTH,dyed:true},rib:{color:0xe6e6e6,shine:.06,kind:CLOTH,dyed:true},seam:{color:0x9a9a9a,shine:.1,dyed:true},
  oak:{color:0xc79a63,shine:.42,kind:WOOD},wire:{color:0xb4b8ba,shine:.75,metal:.8},tube:{color:0xffffff,shine:.6,kind:PAINT,dyed:true},rubber:{color:0x17181a,shine:.25},
  card:{color:0xffffff,shine:.2,dyed:true},paper:{color:0xeeeae0,shine:.2},ink:{color:0x17171b,shine:.3},
  slat:{color:0xcfae7c,shine:.16,kind:WOOD},soil:{color:0x2c2018,shine:.05,kind:EARTH},clay:{color:0xb4643f,shine:.14,kind:CLAY},zinc:{color:0x9ba2a3,shine:.6,metal:.7,kind:ZINC},
  apple:fruit(0xa8261c),'apple-dark':fruit(0x7e1a18),orange:fruit(0xe87a14),'orange-pale':fruit(0xef9a2c),tomato:fruit(0xc92c17),'tomato-pale':fruit(0xd9502a),
  lemon:fruit(0xeccb2a),'lemon-pale':fruit(0xe3d35c),crust:{color:0xa3632b,shine:.24,kind:EARTH},crumb:{color:0xe3c290,shine:.08,kind:EARTH},
  stem:leaf(0x55703a),leaf:leaf(0x3f6a2a),'leaf-deep':leaf(0x1f3f1b),'leaf-pale':leaf(0x7f9f4d),straw:leaf(0xb9a468),needle:leaf(0x2c4a30),birch:{color:0x4b3128,shine:.3},
  heather:leaf(0x8d4b78),'heather-pale':leaf(0xc69ab9),petal:leaf(0xffffff,true),'petal-deep':leaf(0xc4c4c4,true),bloom:leaf(0xffffff,true),'bloom-deep':leaf(0xbcbcbc,true),pollen:{color:0xd8a520,shine:.1},
  paint:{color:0xffffff,shine:.55,kind:PAINT,dyed:true},china:{color:0xefeee8,shine:.88},coffee:{color:0x2a140a,shine:.9},
}
/** Red, green and blue with how open a point is, then shine, metal, wear and what it is made of. */
const ink=attribute<'vec4'>('ink','vec4'),make=attribute<'vec4'>('make','vec4'),dye=attribute<'vec4'>('dye','vec4')

function finished({t}:Pick<SkyUniforms,'t'>){
  const p=positionGeometry,shine=make.x,metal=make.y,wear=make.z,open=ink.w,code=make.w.mul(255).round().toVar(),dyed=step(DYED-.5,code).toVar(),kind=code.sub(dyed.mul(DYED)).toVar(),chance=dye.w
  const is=(k:number)=>abs(kind.sub(k)).lessThan(.5),when=(k:number)=>select(is(k),float(1),float(0)) as F
  const near=smoothstep(4,11,positionWorld.distance(cameraPosition)).oneMinus().toVar()
  const seat=p.add(vec3(chance.mul(37),chance.mul(11),chance.mul(23))).toVar()
  const blotch=mx_noise_float(seat.mul(19)).toVar(),fine=mx_noise_float(seat.mul(240)).mul(near).toVar()
  const cloth=when(CLOTH).toVar(),thin=when(LEAF).toVar(),wood=when(WOOD).toVar(),clay=when(CLAY).toVar(),paint=when(PAINT).toVar()
  // Some of the clothes have stripes, woven in.
  const striped=step(.8,fract(chance.mul(7.3))).mul(cloth),band=smoothstep(.42,.5,abs(fract(p.y.mul(26)).sub(.5)).mul(2).oneMinus()).mul(striped)
  const weave=sin(p.y.mul(2600)).mul(sin(p.z.add(p.x).mul(2600))).mul(near).mul(.05)
  const grain=mx_noise_float(seat.mul(vec3(7,230,7))).mul(.5).add(mx_noise_float(seat.mul(vec3(3,60,3))).mul(.5)).toVar()
  const base=ink.rgb.pow(2.2).mul(mix(vec3(1),dye.rgb,dyed)).toVar()
  const woven=mix(base,mix(vec3(.78,.76,.7),vec3(.03,.035,.06),step(.25,base.g)),band).mul(weave.add(blotch.mul(.05)).add(1))
  // Water that seeps through the pot leaves lime behind, most of it below the rim and at the foot.
  const lime=smoothstep(.02,.5,blotch.add(mx_noise_float(seat.mul(vec3(60,16,60))).mul(.5)).add(smoothstep(.12,0,p.y).mul(.5)).add(smoothstep(.2,.27,p.y).mul(.22))).mul(clay).toVar()
  const chipped=smoothstep(.55,.78,wear.add(blotch.mul(.45)).add(fine.mul(.3))).mul(paint).toVar()
  const skin=mx_noise_float(seat.mul(vec3(90,30,90))).mul(when(FRUIT))
  const spangle=mx_noise_float(seat.mul(70)).mul(when(ZINC))
  const crumbs=mx_noise_float(seat.mul(130)).mul(when(EARTH))
  const rust=mix(vec3(.23,.1,.045),vec3(.32,.32,.31),smoothstep(-.2,.3,fine.add(blotch)))
  let colour=mix(base,woven,cloth).mul(grain.mul(wood).mul(.42).add(spangle.mul(.35)).add(crumbs.mul(.55)).add(skin.mul(.32)).add(1)).mul(blotch.mul(thin).mul(.3).add(1)) as V3
  colour=mix(mix(colour,vec3(.62,.58,.52),lime.mul(.62)),rust,chipped) as V3
  const up=normalWorldGeometry.y,wet=carRain.mul(cloth.mul(.5).add(.5)).toVar()
  const snow=smoothstep(.55,.85,up.add(blotch.mul(.2))).mul(smoothstep(.4,.75,open)).mul(roofSnow).toVar()
  const soaked=max(max(cloth,wood),max(clay,when(EARTH)))
  colour=mix(colour.mul(wet.mul(soaked.mul(-.32).add(-.06)).add(1)),vec3(.82,.85,.9),snow).mul(mix(float(.34),float(1),open)) as V3
  const material=new SheenMaterial(light=>{
    fitting(light)
    // Leaves, petals and thin cloth let some of the light through that falls on their far side.
    light.indirectDiffuse.mulAssign(thin.mul(.3).add(1))
  })
  material.colorNode=colour
  material.roughnessNode=mix(shine.oneMinus().add(fine.mul(.1)).add(chipped.mul(.3)).add(lime.mul(.1)).sub(wet.mul(soaked.oneMinus()).mul(.35)).clamp(.12,1),float(.9),snow)
  material.metalnessNode=metal.mul(snow.oneMinus())
  // Clothes swing from the rail and leaves nod, each after its own time.
  const place=vec2(positionLocal.x,positionLocal.z),blows=yields(blow(place)).toVar(),low=p.y.negate().max(0),high=p.y.sub(.36).max(0)
  const swings=blows.mul(sin(t.mul(2.3).add(chance.mul(6.28))).mul(.045).add(.03)).mul(low).mul(when(CLOTH))
  const nods=blows.mul(sin(t.mul(4.1).add(chance.mul(6.28)).add(p.x.mul(9)).add(p.z.mul(7))).mul(.06).add(.03)).mul(high).mul(when(LEAF))
  const goes=swings.add(nods)
  material.positionNode=positionLocal.add(vec3(wind.way.x.mul(goes),0,wind.way.y.mul(goes)))
  steady(material,roofSnow,carRain)
  return material
}

/** A part with the colours of its materials. A card gets its writing as well. */
export function shapeOf(shape:Shape,materials:readonly string[],text?:string):BufferGeometry{
  const from=text?written(shape,text):shape,count=from.open.length,inks=new Uint8Array(4*count),makes=new Uint8Array(4*count)
  for(let i=0;i<count;i++){
    const name=from.material[i]===INK?'ink':materials[from.material[i]],{color,shine,metal=0,kind=PLAIN,dyed=false}=finishes[name]
    inks.set([color>>16,color>>8&255,color&255,from.open[i]],4*i)
    makes.set([255*shine,255*metal,from.wear[i],kind+(dyed?DYED:0)],4*i)
  }
  const geometry=geometryOf(from)
  geometry.deleteAttribute('baked')
  return geometry.setAttribute('ink',new BufferAttribute(inks,4,true)).setAttribute('make',new BufferAttribute(makes,4,true))
}
const INK=255
/** The writing lies on the front of the card, 21 by 15 cm, and on its back for those who come the other way. */
function written(card:Shape,text:string):Shape{
  const position=[...card.position],normal=[...card.normal],index=[...card.index],material=[...card.material],open=[...card.open],wear=[...card.wear]
  const high=Math.min(.085,.18/lengthOf(text)),wide=high*lengthOf(text),pen=high*.085
  for(const side of [1,-1])write(text,-wide/2,.11-high/2,high,text.length,([x,y],[u,v])=>{
    const far=Math.hypot(u-x,v-y)||1,a=(v-y)/far*pen,b=(u-x)/far*pen,first=open.length,z=side*.0024
    for(const [s,t] of [[x-a-b*.6,y+b-a*.6],[x+a-b*.6,y-b-a*.6],[u+a+b*.6,v-b+a*.6],[u-a+b*.6,v+b+a*.6]]){
      position.push(s*side,t,z)
      normal.push(0,0,side)
      material.push(INK)
      open.push(255)
      wear.push(0)
    }
    index.push(first,first+1,first+2,first,first+2,first+3)
  })
  return {position:new Float32Array(position),normal:new Float32Array(normal),index:new Uint16Array(index),material:new Uint8Array(material),open:new Uint8Array(open),wear:new Uint8Array(wear)}
}

/** How far each step of detail reaches, in metres. The last goes on to the end. */
const STEPS=[7,18] as const
/** How many of one part there is room for. */
const ROOM:Partial<Record<Part,number>>={hanger:640,crate:320}
const COMMON=256

/** The displays near the eye, drawn once for each part and step of detail. `arrived` is told when the shapes are there. */
export function createDisplays(parent:Group,sky:Pick<SkyUniforms,'t'>,arrived:()=>void){
  const known=new WeakMap<Site,{season:string;pieces:readonly Piece[]}>(),spot=new Matrix4(),tint=new Color()
  let pools:Map<string,InstancedMesh>|undefined
  const keyOf=(part:Part,step:number|'shadow',text='')=>part+' '+step+' '+text
  function* build({parts,materials}:Model):Steps<Group|undefined>{
    const group=new Group(),material=finished(sky),made=new Map<string,InstancedMesh>()
    // The shadow comes from the lightest shapes, and the picture never shows them.
    const shadow=new MeshBasicMaterial({colorWrite:false,depthWrite:false})
    group.name='Shop displays'
    if(materials.some(name=>!(name in finishes)))return
    const pool=(key:string,geometry:BufferGeometry,room:number,casts:boolean)=>{
      const mesh=new InstancedMesh(geometry,casts?shadow:material,room)
      if(!casts){
        const dyes=new InstancedBufferAttribute(new Float32Array(4*room),4)
        dyes.setUsage(DynamicDrawUsage)
        geometry.setAttribute('dye',dyes)
      }
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      mesh.name=key
      mesh.castShadow=casts
      mesh.receiveShadow=!casts
      mesh.frustumCulled=false
      // One of no size, so that its shader is ready before a player comes near.
      mesh.setMatrixAt(0,spot.makeScale(0,0,0))
      mesh.count=1
      made.set(key,mesh)
      group.add(mesh)
    }
    for(const [name,shapes] of parts){
      const part=name as Part,room=ROOM[part]??COMMON
      for(const [step,shape] of shapes.entries()){
        pool(keyOf(part,step),shapeOf(shape,materials),room,false)
        yield
      }
      pool(keyOf(part,'shadow'),geometryOf(shapes[shapes.length-1]),room,true)
      if(part==='card')for(const text of new Set(Object.values(prices).flat()))pool(keyOf(part,0,text),shapeOf(shapes[0],materials,text),64,false)
    }
    pools=made
    return group
  }
  let shown=false
  const leave=bring(parent,'wares',build,()=>{shown=true;arrived()},'ultra')
  const add=(key:string,matrix:Matrix4,dye:number,chance:number)=>{
    const mesh=pools!.get(key)
    if(!mesh||mesh.count>=mesh.instanceMatrix.count)return
    mesh.setMatrixAt(mesh.count,matrix)
    const dyes=mesh.geometry.attributes.dye as InstancedBufferAttribute|undefined
    if(dyes){
      tint.setHex(dye)
      dyes.setXYZW(mesh.count,tint.r,tint.g,tint.b,chance)
    }
    mesh.count++
  }
  return {
    leave,
    begin(){if(shown)for(const mesh of pools!.values())mesh.count=0},
    /** Whether the display stands here, so that the simple shape of the other steps does not. */
    show(site:Site,season:string,at:Matrix4,far:number){
      if(!shown)return false
      let own=known.get(site)
      if(own?.season!==season){
        const pieces=display(site,season)
        if(!pieces)return false
        known.set(site,own={season,pieces})
      }
      const step=far<STEPS[0]?0:far<STEPS[1]?1:2
      own!.pieces.forEach(({part,at:place,dye,text},i)=>{
        spot.multiplyMatrices(at,place)
        add(text&&step<2?keyOf(part,0,text):keyOf(part,step),spot,dye,dice(site.seed%9973+i*3))
        add(keyOf(part,'shadow'),spot,0,0)
      })
      return true
    },
    end(){
      if(!shown)return
      for(const mesh of pools!.values()){
        mesh.visible=mesh.count>0
        if(!mesh.visible)continue
        mesh.instanceMatrix.needsUpdate=true
        const dyes=mesh.geometry.attributes.dye as InstancedBufferAttribute|undefined
        if(dyes)dyes.needsUpdate=true
      }
    },
  }
}
