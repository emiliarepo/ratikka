import {BufferAttribute,Color,DoubleSide,DynamicDrawUsage,Group,InstancedBufferAttribute,InstancedMesh,Matrix4,MeshBasicMaterial,Vector3,type BufferGeometry} from 'three'
import {Fn,abs,attribute,cameraPosition,float,floor,fract,length,max,mix,mx_noise_float,normalWorldGeometry,positionGeometry,positionLocal,positionWorld,select,sin,smoothstep,step,vec2,vec3} from 'three/tsl'
import type {Node} from 'three/webgpu'
import type {Steps} from '../../core/works.js'
import {steady} from '../../render/gpu/nodes.js'
import {SheenMaterial} from '../../render/gpu/lit.js'
import {fitting} from '../../render/lamplight.js'
import {bring,geometryOf,type Model,type Shape} from '../../render/models.js'
import type {SkyUniforms} from '../../render/weather.js'
import {lays,rush,stirs} from '../../render/stir/air.js'
import {tremor} from '../../render/stir/tremor.js'
import {blow,wind,yields} from '../../render/wind.js'
import {carRain,roofSnow} from '../../vehicles/cars/paintwork.js'
import type {Loose} from '../../render/loose.js'
import {cleared} from '../../render/winter-day.js'
import type {Site} from '../buildings/shopfronts/pavement.js'
import {dice} from './clutter/draw.js'
import {blanket} from './blanket.js'
import {boardOf,leaning,menus,written,type Board,type Menu} from './clutter/greens.js'
import {lengthOf,write} from './clutter/letters.js'

/** What scripts/models/wares.py makes. */
export type Part='shirt'|'tee'|'knit'|'coat'|'dress'|'trousers'|'hanger'|'rail'|'card'|'crate'|'apples'|'oranges'|'tomatoes'|'lemons'|
  'pot'|'bucket'|'box'|'geranium'|'grass'|'winter'|'tulips'|'roses'|'daisies'|'chair'|'table'|'cup'|'board'|'lantern'|'blanket'
/** One part of a display: where it stands in it, the colour of what the part leaves open, and what is written on a card or a board.
 * `weave` is the pattern of cloth, and a garment at the end of a row is `last`, so its side is in the light. */
export interface Piece {part:Part;at:Matrix4;dye:number;text?:string;weave?:number;last?:boolean}
/** Patterns of cloth: one colour, broad stripes across, thin ones along, a check, two yarns, small flowers, and the ribs of a jumper. */
const EVEN=0,BROAD=1,THIN=2,CHECK=3,YARN=4,PRINT=5,RIBS=6
const weaves:Partial<Record<Part,readonly number[]>>={tee:[EVEN,EVEN,EVEN,YARN,YARN,BROAD],shirt:[EVEN,EVEN,THIN,THIN,CHECK,YARN],dress:[EVEN,EVEN,PRINT,PRINT,THIN],
  coat:[EVEN,EVEN,YARN],trousers:[EVEN,YARN],knit:[RIBS]}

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
export const prices={rail:['ALE\n-50 %','10 €','29 €','ALE\n-30 %'],apples:['OMENA\n2,90 €/KG','OMENA\n2,50 €/KG'],oranges:['APPELSIINI\n2,90 €/KG'],
  tomatoes:['TOMAATTI\n3,90 €/KG','TOMAATTI\n4,50 €/KG'],lemons:['SITRUUNA\n3,50 €/KG'],flowers:['KIMPPU\n12 €','KIMPPU\n9 €','15 €']} as const
/** What the boards say on this step. Where a poster stands on the others, somebody has written down the ices. */
export const slates:Readonly<Record<Board,Menu>>={...menus,poster:['JÄÄTELÖ',['VANILJA','3,50 €'],['MANSIKKA','3,50 €'],['LAKRITSI','3,90 €']]}

const pick=<V>(from:readonly V[],seed:number)=>from[Math.floor(dice(seed)*from.length)%from.length]
const sized=new Vector3(),lying=new Matrix4()
/** `turn` goes round the upright and `tilt` then leans it towards the street. */
const put=(x=0,y=0,z=0,turn=0,tilt=0,size=1)=>new Matrix4().makeRotationX(tilt).multiply(lying.makeRotationY(turn)).scale(sized.setScalar(size)).setPosition(x,y,z)

/** Metres from the ground to the rail, and from its middle to the last hanger. */
const HANGS=1.42,ENDS=.6
function rail(seed:number,season:string,out:Piece[]){
  const colours=pick(seasons,seed),kinds=racks[season]??racks.other,clothes:Piece[]=[]
  out.push({part:'rail',at:put(),dye:pick([0xe8e8e4,0x24272a,0xb9bcbc],seed+1)})
  let part:Part='tee',dye=0,left=0,weave=0
  // Now and then somebody has pushed them apart to look at one.
  const gap=ENDS*(1.2*dice(seed+2)-.6)
  for(let x=-ENDS,i=0;x<ENDS;i++){
    const k=seed+i*13
    if(left--<=0){
      part=pick(kinds,k+3)
      dye=pick(colours,k+4)
      weave=pick(weaves[part]!,k+14)
      left=Math.floor(dice(k+5)*3)
    }else if(dice(k+6)<.5)dye=pick(colours,k+7)
    // No two sizes fall alike, and nobody hangs them up quite straight.
    const at=put(x,HANGS,0,(dice(k+8)-.5)*.3+(dice(k+9)<.5?Math.PI:0),0,.94+.1*dice(k+12))
    clothes.push({part,at,dye,weave},{part:'hanger',at,dye:0xffffff})
    const next=x+(part==='coat'||part==='knit'?.07:.053)*(.8+.5*dice(k+10))
    x=x<gap&&next>=gap?next+.1:next
  }
  clothes[0].last=clothes[clothes.length-2].last=true
  const side=dice(seed+11)<.5?-1:1
  out.push(...clothes,{part:'card',at:put(side*.56,HANGS+.01,.02,0,0,1.15),dye:pick(cards,seed+12),text:pick(prices.rail,seed+13)})
}
/** New crates are yellow, and old ones go grey. */
const slats=[0xffffff,0xf4e8d4,0xe0d3c2,0xc9c0b4] as const
/** Four crates side by side lean towards the street, each on an empty one. */
function crates(seed:number,out:Piece[]){
  const fruit=(['apples','oranges','tomatoes','lemons'] as const).toSorted((a,b)=>dice(seed+a.length+a.charCodeAt(0))-dice(seed+b.length+b.charCodeAt(0)))
  for(let i=0;i<4;i++){
    const x=(i-1.5)*.354+(dice(seed+i*17+5)-.5)*.012,k=seed+i*17,skew=(dice(k)-.5)*.07,tilt=.16+.09*dice(k+6),quarter=Math.PI/2
    const top=put(x,.262+.012*dice(k+1),.03,quarter+skew,tilt)
    out.push({part:'crate',at:put(x,0,-.01+.03*(dice(k+7)-.5),quarter-skew*1.4),dye:pick(slats,k+8)},{part:'crate',at:top,dye:pick(slats,k+9)},{part:fruit[i],at:top,dye:0xffffff})
    // The card hangs on the front boards, where no fruit hides it.
    const card=new Matrix4().makeTranslation((dice(k+2)-.5)*.05,.022,.268).premultiply(put(x,.262+.012*dice(k+1),.03,skew,tilt)).multiply(put(0,0,0,0,0,.88)).multiply(new Matrix4().makeRotationZ((dice(k+4)-.5)*.12))
    out.push({part:'card',at:card,dye:dice(k+10)<.4?0xf3efe2:pick(cards,k+11),text:pick(prices[fruit[i]],k+3)})
  }
}
/** Buckets in two rows. Those by the wall stand on crates turned upside down. */
function flowers(seed:number,season:string,out:Piece[]){
  const kinds:readonly Part[]=season==='spring'||season==='winter'?['tulips','tulips','roses']:season==='summer'?['roses','daisies','roses','daisies','tulips']:['daisies','roses']
  for(const side of [-1,1])out.push({part:'crate',at:new Matrix4().makeRotationZ(Math.PI).setPosition(side*.3,.212,-.17),dye:pick(slats,seed+side+6)})
  for(let i=0;i<6;i++){
    const back=i<3,k=seed+i*19,at=put((i%3-1)*.44+(back?0:.05)*(dice(k)-.5),back?.213:0,back?-.17:.18,dice(k+1)*6)
    out.push({part:'bucket',at,dye:0xffffff},{part:pick(kinds,k+2),at,dye:pick(petals,k+3)})
  }
  out.push({part:'card',at:put(.01,.36,.315,0,-.14,.9),dye:0xf3efe2,text:pick(prices.flowers,seed+4)})
}
const fleeces=[0x7c1f24,0x7a7d80,0xb98a2e,0x2f4a40,0xc9c2b4,0x35566f] as const
function table(seed:number,out:Piece[],blankets:boolean){
  const dye=pick(paints,seed),turn=dice(seed+1)*6
  out.push({part:'table',at:put(0,0,0,turn),dye})
  if(dice(seed+2)<.6)out.push({part:'cup',at:put(0,0,0,turn),dye:0xffffff})
  // Nobody pushes a chair back quite straight.
  for(const side of [1,-1]){
    const at=put(side*(.62+.1*dice(seed+side+3)),0,(dice(seed+side+5)-.5)*.16,(side<0?Math.PI:0)+(dice(seed+side+7)-.5)*.7)
    out.push({part:'chair',at,dye})
    // Whoever sits outside in April needs one. All of a café are of one colour. `last` leaves it in the light.
    if(blankets)out.push({part:'blanket',at,dye:pick(fleeces,seed+9),weave:seed%3?EVEN:CHECK,last:true})
  }
}
function pot(seed:number,season:string,out:Piece[]){
  const plant=season==='winter'?'winter':pick(season==='autumn'?['box','grass','winter'] as const:['box','geranium','geranium','grass'] as const,seed+1),at=put()
  out.push({part:'pot',at,dye:0xffffff},{part:plant,at:put(0,0,0,dice(seed+2)*6),dye:pick(petals,seed+3)})
  // When the evenings are dark, every third shop puts a candle beside its plant.
  if((season==='winter'||season==='autumn')&&seed%3===0)out.push({part:'lantern',at:put(seed%2?.235:-.235,0,.2,dice(seed+5)),dye:0xffffff})
}
const frames=[0xb98a58,0x8a5f3c,0x3a3330,0x2f4a40] as const
function board(seed:number,season:string,shop:string|undefined,out:Piece[]){
  out.push({part:'board',at:put(),dye:pick(frames,seed),text:boardOf(seed,season,false,shop)})
}
/** What a shop has put out here at this time of the year, or nothing where the shapes of all other steps stay. */
export function display({kind,seed,shop}:Pick<Site,'kind'|'seed'|'shop'>,season:string,blankets=false):readonly Piece[]|undefined{
  const out:Piece[]=[],own=seed%9973
  switch(kind){
    case 'rail':rail(own,season,out);break
    case 'crate':crates(own,out);break
    case 'flowers':flowers(own,season,out);break
    case 'table':table(own,out,blankets);break
    case 'pot':pot(own,season,out);break
    case 'board':board(seed,season,shop,out);break
    default:return
  }
  return out
}

type F=Node<'float'>
type V3=Node<'vec3'>
/** What the shader does with a point: dyed cloth, thin leaves, lime on clay, the grain of wood, the skin of fruit, earth, zinc or chipped paint. */
const PLAIN=0,CLOTH=1,LEAF=2,CLAY=3,WOOD=4,FRUIT=5,EARTH=6,ZINC=7,PAINT=8,SLATE=9,CHALK=10,FLAME=11,POST=12,WAX=13
/** Added to that number where the point takes the colour of its piece. Stems and hearts of flowers keep their own. */
const DYED=128
interface Finish {color:number;shine:number;kind?:number;metal?:number;dyed?:true}
const leaf=(color:number,dyed?:true):Finish=>({color,shine:.35,kind:LEAF,dyed}),fruit=(color:number):Finish=>({color,shine:.58,kind:FRUIT})
const finishes:Readonly<Record<string,Finish>>={
  cloth:{color:0xffffff,shine:.08,kind:CLOTH,dyed:true},rib:{color:0xe6e6e6,shine:.06,kind:CLOTH,dyed:true},seam:{color:0x9a9a9a,shine:.1,dyed:true},
  oak:{color:0xc79a63,shine:.42,kind:WOOD},wire:{color:0xb4b8ba,shine:.75,metal:.8},tube:{color:0xffffff,shine:.6,kind:PAINT,dyed:true},rubber:{color:0x17181a,shine:.25},
  card:{color:0xffffff,shine:.2,dyed:true},paper:{color:0xeeeae0,shine:.2},ink:{color:0x17171b,shine:.3},
  slat:{color:0xcfae7c,shine:.16,kind:WOOD,dyed:true},soil:{color:0x2c2018,shine:.05,kind:EARTH},clay:{color:0xb4643f,shine:.14,kind:CLAY},zinc:{color:0x737a7c,shine:.52,metal:.55,kind:ZINC},
  apple:fruit(0xa8261c),'apple-dark':fruit(0x7e1a18),orange:fruit(0xe87a14),'orange-pale':fruit(0xef9a2c),tomato:fruit(0xc92c17),'tomato-pale':fruit(0xd9502a),
  lemon:fruit(0xeccb2a),'lemon-pale':fruit(0xe3d35c),
  stem:leaf(0x47602f),leaf:leaf(0x3f6a2a),'leaf-deep':leaf(0x1f3f1b),'leaf-pale':leaf(0x7f9f4d),straw:leaf(0xb9a468),needle:leaf(0x2c4a30),birch:{color:0x4b3128,shine:.3},
  heather:leaf(0x8d4b78),'heather-pale':leaf(0xc69ab9),petal:leaf(0xffffff,true),'petal-deep':leaf(0xc4c4c4,true),bloom:leaf(0xffffff,true),'bloom-deep':leaf(0xbcbcbc,true),pollen:{color:0xd8a520,shine:.1},
  paint:{color:0xffffff,shine:.55,kind:PAINT,dyed:true},china:{color:0xefeee8,shine:.88},coffee:{color:0x2a140a,shine:.9},
  frame:{color:0xffffff,shine:.4,kind:POST,dyed:true},slate:{color:0x262c2a,shine:.22,kind:SLATE},chalk:{color:0xe8e6dc,shine:.05,kind:CHALK},'chalk-warm':{color:0xe9b95e,shine:.05,kind:CHALK},
  iron:{color:0x1d1f20,shine:.5},wax:{color:0xefe2c4,shine:.4,kind:WAX},flame:{color:0xffb14a,shine:0,kind:FLAME},
}
/** Red, green and blue with how open a point is, then shine, metal, wear and what it is made of. */
const ink=attribute<'vec4'>('ink','vec4'),make=attribute<'vec4'>('make','vec4'),row=attribute<'vec2'>('row','vec2'),dye=attribute<'vec4'>('dye','vec4')

function finished({t}:Pick<SkyUniforms,'t'>){
  const p=positionGeometry,shine=make.x,metal=make.y,wear=make.z,open=ink.w,code=make.w.mul(255).round().toVar(),dyed=step(DYED-.5,code).toVar(),kind=code.sub(dyed.mul(DYED)).toVar(),chance=fract(abs(dye.w))
  const is=(k:number)=>abs(kind.sub(k)).lessThan(.5),when=(k:number)=>select(is(k),float(1),float(0)) as F
  const near=smoothstep(4,11,positionWorld.distance(cameraPosition)).oneMinus().toVar()
  const seat=p.add(vec3(chance.mul(37),chance.mul(11),chance.mul(23))).toVar()
  const blotch=mx_noise_float(seat.mul(19)).toVar(),fine=mx_noise_float(seat.mul(240)).mul(near).toVar()
  const cloth=when(CLOTH).toVar(),thin=when(LEAF).toVar(),post=when(POST).toVar(),wood=when(WOOD).add(post).toVar(),clay=when(CLAY).toVar(),paint=when(PAINT).toVar()
  // The whole part says how the cloth is woven, and below 0 its neighbours leave its side in the light.
  const weave=floor(abs(dye.w)).toVar(),woven=(k:number)=>select(abs(weave.sub(k)).lessThan(.5),cloth,float(0)) as F
  // A point is made of one thing only, so all of them share two noises, each at a place of its own. The shader is built
  // four times as fast as with one noise for each.
  const at=(places:readonly (readonly [Node<'bool'>,V3])[])=>mx_noise_float(places.reduce<V3>((rest,[here,place])=>select(here,place,rest) as V3,vec3(0))).toVar()
  const sewn=(k:number)=>is(CLOTH).and(abs(weave.sub(k)).lessThan(.5)),seated=(x:number,y=x,z=x)=>seat.mul(vec3(x,y,z)) as V3
  // The grain runs along a board, and up a post.
  const coarse=at([[sewn(PRINT),vec3(floor(vec2(p.z,p.y).mul(34)),chance.mul(9))],[sewn(YARN),seated(90,900,420)],[is(WOOD),seated(7,230,7)],[is(POST),seated(160,6,160)],
    [is(CLAY),seated(46,13,46)],[is(PAINT),seated(31)],[is(FRUIT),seated(14)],[is(ZINC),seated(38,17,38)],[is(EARTH),seated(130)],
    [is(SLATE),vec3(p.z.mul(4).add(p.y.mul(3)),p.y.mul(9),chance.mul(9))],[is(CHALK),seated(420)]])
  const dense=at([[sewn(YARN),seated(60,90,60)],[is(WOOD),seated(2.1,69,2.1)],[is(POST),seated(48,1.8,48)],[is(FRUIT),seated(330)],
    [is(SLATE),vec3(p.z.mul(9),p.y.mul(60).add(p.z.mul(22)),chance)]])
  const wave=(at:F)=>abs(fract(at).sub(.5)).mul(2),lines=(at:F,wide:number)=>smoothstep(wide,wide+.08,wave(at)).oneMinus()
  const broad=lines(p.y.mul(24),.42).mul(woven(BROAD)),thin1=lines(p.z.mul(70),.2).mul(woven(THIN)).mul(near.mul(.6).add(.25))
  const check=lines(p.z.mul(17),.4).add(lines(p.y.mul(17),.4)).mul(.32).mul(woven(CHECK))
  const cell=vec2(p.z,p.y).mul(34).toVar(),lot=coarse
  const print=smoothstep(.16,.3,length(fract(cell).sub(.5).add(lot.mul(.2)))).oneMinus().mul(step(-.12,lot)).mul(woven(PRINT)).mul(near.mul(.6).add(.4))
  const yarn=coarse.mul(near).add(dense.mul(.4)).mul(.3).mul(woven(YARN))
  const ribs=wave(p.z.mul(95)).sub(.5).mul(.5).mul(near).mul(woven(RIBS))
  const threads=sin(p.y.mul(2600)).mul(sin(p.z.add(p.x).mul(2600))).mul(near).mul(.05).mul(cloth)
  const grain=coarse.add(dense).mul(.5)
  const base=ink.rgb.pow(2.2).mul(mix(vec3(1),dye.rgb,dyed)).toVar()
  // What is woven into dark cloth is pale, and into pale cloth dark.
  const second=mix(vec3(.72,.7,.64),vec3(.035,.045,.075),step(.22,base.g)),other=mix(second,vec3(.62,.3,.24),woven(PRINT).mul(step(.1,lot)))
  const cloths=mix(base,other,max(max(broad,thin1),max(check,print)).clamp(0,1)).mul(threads.add(yarn).add(ribs).add(blotch.mul(.05)).add(1))
  // Clothes keep the light from each other, and their middle hangs in the dark.
  const between=mix(float(.38),float(1),smoothstep(.02,.2,abs(p.z))),deep=mix(float(1),between,cloth.mul(step(0,dye.w)))
  // Water that seeps through the pot leaves a pale bloom of lime, most of it below the rim and at the foot.
  const lime=smoothstep(.1,1,blotch.mul(.55).add(coarse.mul(.45)).add(smoothstep(.13,0,p.y).mul(.55)).add(smoothstep(.19,.27,p.y).mul(.3))).mul(clay).toVar()
  // Paint goes first where hands and feet are, and never all along an edge.
  const chipped=smoothstep(1.2,1.38,wear.add(coarse.mul(.75)).add(fine.mul(.22))).mul(paint).toVar()
  const fruits=when(FRUIT).toVar(),ripe=coarse.mul(fruits),freckles=smoothstep(.45,.7,dense).mul(fruits).mul(near)
  const spangle=coarse.mul(when(ZINC))
  const crumbs=coarse.mul(when(EARTH))
  const rust=mix(vec3(.16,.065,.03),vec3(.27,.27,.26),smoothstep(-.1,.35,fine.add(blotch)))
  // The old menu was wiped away with a sleeve, and its dust stayed. Chalk only catches on the high points of the slate.
  const smear=smoothstep(-.25,.7,coarse.add(dense.mul(.35))).mul(when(SLATE))
  const holds=smoothstep(-.5,-.05,coarse.mul(near)).mul(.75).add(.25)
  let colour=mix(base,cloths,cloth).mul(grain.mul(wood).mul(.42).add(spangle.mul(.16)).add(crumbs.mul(.55)).add(ripe.mul(.3)).add(freckles.mul(.18)).add(1)).mul(blotch.mul(thin).mul(.3).add(1)) as V3
  colour=mix(colour,colour.mul(vec3(1,2.1,.9)),smoothstep(.1,.55,ripe).mul(.7)) as V3
  colour=mix(mix(colour,vec3(.62,.55,.47),lime.mul(.42)),rust,chipped) as V3
  colour=mix(colour.add(smear.mul(.055)),vec3(.03,.037,.034),holds.oneMinus().mul(when(CHALK))).mul(deep) as V3
  const up=normalWorldGeometry.y,wet=carRain.mul(cloth.mul(.5).add(.5)).toVar()
  const snow=when(FLAME).oneMinus().mul(smoothstep(.55,.85,up.add(blotch.mul(.2))).mul(smoothstep(.4,.75,open))).mul(roofSnow).toVar()
  const soaked=max(max(cloth,wood),max(clay,when(EARTH)))
  colour=mix(colour.mul(wet.mul(soaked.mul(-.32).add(-.06)).add(1)),vec3(.82,.85,.9),snow).mul(mix(float(.34),float(1),open)) as V3
  const material=new SheenMaterial(light=>{
    fitting(light)
    // Leaves, petals and thin cloth let some of the light through that falls on their far side.
    light.indirectDiffuse.mulAssign(thin.mul(.3).add(1))
  })
  material.side=DoubleSide
  material.colorNode=colour
  // A flame flickers, and shines by itself.
  material.emissiveNode=vec3(1,.5,.13).mul(when(FLAME)).mul(sin(t.mul(9).add(chance.mul(40))).mul(sin(t.mul(23))).mul(.18).add(1)).mul(11)
    // The wax glows below it, and the iron catches a little.
    .add(vec3(1,.42,.1).mul(when(WAX)).mul(smoothstep(.02,.1,p.y)).mul(1.1))
  material.roughnessNode=mix(shine.oneMinus().add(fine.mul(.05)).add(spangle.mul(.18)).add(chipped.mul(.3)).add(lime.mul(.1)).sub(wet.mul(soaked.oneMinus()).mul(.35)).clamp(.12,1),float(.9),snow)
  material.metalnessNode=metal.mul(snow.oneMinus())
  // Clothes swing from the rail and leaves nod, each after its own time.
  const place=vec2(positionLocal.x,positionLocal.z),blows=yields(blow(place)).toVar(),low=p.y.negate().max(0),high=p.y.sub(.36).max(0)
  const swings=blows.mul(sin(t.mul(2.3).add(chance.mul(6.28))).mul(.045).add(.03)).mul(low).mul(when(CLOTH))
  const nods=blows.mul(sin(t.mul(4.1).add(chance.mul(6.28)).add(p.x.mul(9)).add(p.z.mul(7))).mul(.06).add(.03)).mul(high).mul(when(LEAF))
  // Each garment falls a little to one side, and in a slow bend of its own.
  const own=chance.mul(6.28),leans=sin(own.mul(5)).mul(.022).add(sin(p.z.mul(6).add(own.mul(3))).mul(.02)).mul(low).mul(when(CLOTH))
  const goes=swings.add(nods)
  // The wind of a tram takes cloth and leaves along, and all that stands trembles as the ground does.
  const gale=stirs()?lays(rush(place)).mul(low.mul(when(CLOTH)).mul(.3).add(high.mul(when(LEAF)).mul(.35))):vec2(0),shakes=stirs()?Fn(()=>tremor(place))().mul(sin(t.mul(39).add(own))).mul(p.y.clamp(0,1.5)).mul(.005):float(0)
  material.positionNode=positionLocal.add(vec3(gale.x.add(shakes),0,gale.y.add(shakes.mul(.4)))).add(vec3(wind.way.x.mul(goes),0,wind.way.y.mul(goes))).add(vec3(row.x.mul(leans),0,row.y.mul(leans)))
  steady(material,roofSnow,carRain)
  return material
}

/** A part with the colours of its materials. A card gets its writing as well. */
export function shapeOf(shape:Shape,materials:readonly string[],text?:string):BufferGeometry{
  const from=text?text in slates?menu(shape,text as Board):priced(shape,text):shape,count=from.open.length,inks=new Uint8Array(4*count),makes=new Uint8Array(4*count)
  for(let i=0;i<count;i++){
    const name=pens[from.material[i]]??materials[from.material[i]],{color,shine,metal=0,kind=PLAIN,dyed=false}=finishes[name]
    inks.set([color>>16,color>>8&255,color&255,from.open[i]],4*i)
    makes.set([255*shine,255*metal,from.wear[i],kind+(dyed?DYED:0)],4*i)
  }
  const geometry=geometryOf(from)
  geometry.deleteAttribute('baked')
  return geometry.setAttribute('ink',new BufferAttribute(inks,4,true)).setAttribute('make',new BufferAttribute(makes,4,true))
}
/** Numbers for what is written, above those of any material. */
const INK=255,CHALKED=254,WARM=253
const pens:Readonly<Record<number,string>>={[INK]:'ink',[CHALKED]:'chalk',[WARM]:'chalk-warm'}
/** A shape with strokes of a pen on it. `place` turns a point of the writing into one of the shape. */
function pen(shape:Shape){
  const position=[...shape.position],normal=[...shape.normal],index=[...shape.index],material=[...shape.material],open=[...shape.open],wear=[...shape.wear]
  return {
    stroke([x,y]:readonly [number,number],[u,v]:readonly [number,number],half:number,kind:number,place:(x:number,y:number)=>readonly [number,number,number],facing:readonly [number,number,number]){
      const far=Math.hypot(u-x,v-y)||1,a=(v-y)/far*half,b=(u-x)/far*half,first=open.length
      for(const [s,t] of [[x-a-b*.6,y+b-a*.6],[x+a-b*.6,y-b-a*.6],[u+a+b*.6,v-b+a*.6],[u-a+b*.6,v+b+a*.6]]){
        position.push(...place(s,t))
        normal.push(...facing)
        material.push(kind)
        open.push(255)
        wear.push(0)
      }
      index.push(first,first+1,first+2,first,first+2,first+3)
    },
    done:():Shape=>({position:new Float32Array(position),normal:new Float32Array(normal),index:new Uint16Array(index),material:new Uint8Array(material),open:new Uint8Array(open),wear:new Uint8Array(wear)}),
  }
}
/** The writing lies on the front of the card, 21 by 15 cm, and on its back for those who come the other way. A second line is the price. */
function priced(card:Shape,text:string):Shape{
  const {stroke,done}=pen(card),lines=text.split('\n')
  for(const side of [1,-1])for(const [i,line] of lines.entries()){
    const high=Math.min(lines.length>1?i?.062:.042:.085,.18/lengthOf(line)),middle=lines.length>1?i?.083:.146:.11
    write(line,-high*lengthOf(line)/2,middle-high/2,high,text.length+i,(a,b)=>stroke(a,b,high*.085,INK,(x,y)=>[x*side,y,side*.0024],[0,0,side]))
  }
  return done()
}
function menu(board:Shape,which:Board):Shape{
  const {stroke,done}=pen(board),slope=Math.hypot(1,.225)
  for(const s of [-1,1])written(slates[which],false,which.length+s,(a,b,half,ink)=>stroke(a,b,half,ink===0xe8e6dc?CHALKED:WARM,(x,y)=>[...leaning(s,y,-s*x,.0075)],[s/slope,.225/slope,0]))
  return done()
}

/** How far each step of detail reaches, in metres. The last goes on to the end. */
const STEPS=[7,18] as const
/** Too thin to throw a shadow that anybody would miss. */
const thin:ReadonlySet<Part>=new Set<Part>(['hanger','card','cup','lantern'])
/** How many of one part there is room for. */
const ROOM:Partial<Record<Part,number>>={hanger:640,crate:320}
const COMMON=256
/** What stands still and has a top on which snow can lie. */
const holds:ReadonlySet<Part>=new Set<Part>(['board','table','chair','crate','pot'])

/** The displays near the eye, drawn once for each part and step of detail. `arrived` is told when the shapes are there. */
export function createDisplays(parent:Group,sky:Pick<SkyUniforms,'t'>,arrived:()=>void){
  const known=new WeakMap<Site,{season:string;blankets:boolean;pieces:readonly Piece[]}>(),spot=new Matrix4(),tint=new Color()
  let pools:Map<string,InstancedMesh>|undefined
  const bodies=new Map<Part,BufferGeometry>(),snowy=new Map<Site,Loose>()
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
        const rows=new InstancedBufferAttribute(new Float32Array(2*room),2)
        rows.setUsage(DynamicDrawUsage)
        geometry.setAttribute('row',rows)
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
    for(const [name,shapes] of [...parts,['blanket',[blanket(materials.indexOf('cloth'))]]] as const){
      const part=name as Part,room=ROOM[part]??COMMON
      if(cleared&&holds.has(part))bodies.set(part,geometryOf(shapes[Math.min(1,shapes.length-1)]))
      for(const [step,shape] of shapes.entries()){
        pool(keyOf(part,step),shapeOf(shape,materials),room,false)
        yield
      }
      if(!thin.has(part))pool(keyOf(part,'shadow'),geometryOf(shapes[shapes.length-1]),room,true)
      if(part==='card')for(const text of new Set(Object.values(prices).flat()))pool(keyOf(part,0,text),shapeOf(shapes[0],materials,text),64,false)
      if(part==='board')for(const text of Object.keys(slates))for(const step of [0,1]){
        pool(keyOf(part,step,text),shapeOf(shapes[step],materials,text),64,false)
        yield
      }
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
      // The way along the rail, in which a garment can swing.
      ;(mesh.geometry.attributes.row as InstancedBufferAttribute).setXY(mesh.count,matrix.elements[0],matrix.elements[2])
    }
    mesh.count++
  }
  return {
    leave,
    begin(){if(shown)for(const mesh of pools!.values())mesh.count=0},
    /** Whether the display stands here, so that the simple shape of the other steps does not. */
    show(site:Site,season:string,at:Matrix4,far:number,whole=true,blankets=false){
      if(!shown)return false
      let own=known.get(site)
      if(own?.season!==season||own.blankets!==blankets){
        const pieces=display(site,season,blankets)
        if(!pieces)return false
        known.set(site,own={season,blankets,pieces})
      }
      if(cleared&&season==='winter'){
        if(!whole)snowy.delete(site)
        else if(!snowy.has(site)){
          const tops=own!.pieces.flatMap(({part,at:place})=>{
            const geometry=bodies.get(part)
            return geometry?[{geometry,matrix:new Matrix4().multiplyMatrices(at,place)}]:[]
          })
          if(tops.length)snowy.set(site,{x:site.x,z:site.z,most:.07,sources:()=>tops})
        }
      }
      const step=far<STEPS[0]?0:far<STEPS[1]?1:2
      own!.pieces.forEach(({part,at:place,dye,text,weave=0,last},i)=>{
        spot.multiplyMatrices(at,place)
        // What is written is only drawn where somebody could read it.
        const chance=(weave+.98*dice(site.seed%9973+i*3)+.01)*(last?-1:1)
        add(text&&(step<2||part==='board')?keyOf(part,step&&part==='board'?1:0,text):keyOf(part,step),spot,dye,chance)
        if(!thin.has(part))add(keyOf(part,'shadow'),spot,0,0)
      })
      return true
    },
    /** A shop has taken this in. */
    gone(site:Site){snowy.delete(site)},
    /** What stands here and can carry snow. */
    get snowy():Iterable<Loose>{return snowy.values()},
    end(){
      if(!shown)return
      for(const mesh of pools!.values()){
        mesh.visible=mesh.count>0
        if(!mesh.visible)continue
        mesh.instanceMatrix.needsUpdate=true
        for(const name of ['dye','row']){
          const own=mesh.geometry.attributes[name] as InstancedBufferAttribute|undefined
          if(own)own.needsUpdate=true
        }
      }
    },
  }
}
