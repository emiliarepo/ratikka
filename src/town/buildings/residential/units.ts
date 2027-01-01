import {spreadOut} from '../../../render/gpu/spread.js'
import {lightsUp,type Day} from '../../../core/calendar.js'
import {ROLL,furled} from '../shopfronts/cloth.js'
import {GREY,RED,SAWN} from '../../ground/stones.js'
import {BufferAttribute,BufferGeometry,Color,Float32BufferAttribute,Group,InstancedBufferAttribute,InstancedMesh,Matrix4,MeshBasicMaterial,PlaneGeometry,Int16BufferAttribute,Vector3,type InterleavedBufferAttribute,type Material} from 'three'
import type {Node} from 'three/webgpu'
import {abs,attribute,length,positionGeometry,select,varying} from 'three/tsl'
import {model,readied,shaped,type Model,type Shape} from '../../../render/models.js'
import {number,triple} from '../../../render/gpu/nodes.js'
import {grit} from '../../../render/grit.js'
import {createHours} from '../../../render/shop-hours.js'
import type {Season,SkyUniforms} from '../../../render/weather.js'
import {CLOTHS,clothOf} from '../glass.js'
import type {Opening,PaintedWall} from '../index.js'
import type {Instance} from './place.js'
import {AGES,BLINDS,CURTAINS,OFFICE_BLINDS,type Age} from './sashes.js'
import {LANES,REACH,SEEDS,given,joinery,lanes,packed,taken} from './joinery.js'
import {BLOCK,carved} from './carving.js'

/** A part of a house that has a model as long as the camera is close. */
export interface Unit {
  /** Its name in the file. */
  part:string
  matrix:Matrix4
  /** The middle of its front, and how close the camera must come to it. */
  middle:Vector3
  reach:number
  /** What each shader reads: its size, the bay it fills, its paint and the colour of the wall's trim. */
  size:readonly [w:number,h:number]
  bay:readonly [column:number,row:number,seed:number,room:number]
  /** The age of its house and whether that has offices, for a window. */
  kind?:{age:Age;office:boolean}
  coat:Color;trim:Color
  /** Metres from the pavement to its foot. */
  above:number
  /** A window or a door, for which the wall has no hole. */
  opening?:'square'|'arched'
  /** Which way the wall looks in which its shop is, for what stands in the room. */
  wall?:readonly [x:number,z:number]
  /** The only time of year in which it is there. */
  season?:Season
}
/** The simple shapes that stand for a part as long as the camera is not close. */
export interface Stand {boxes:Instance[];round:boolean;middle:Vector3;reach:number;above:number}

/** Many small parts of one wall, which are made when the camera comes within `reach` of the ball around them. */
export interface Crowd {middle:Vector3;far:number;make:()=>readonly Unit[]}

/** The size at which the scripts draw a part, how much of its rim keeps its shape in another size, and where along it a post and
 * a rail stand that do so too. */
interface Drawn {wide:number;high:number;edge?:number;post?:number;rail?:number}
const window={wide:1.3,high:1.8,edge:.09},door={wide:1.5,high:2.6,edge:.09},pane={wide:2.4,high:2.72,edge:.12},shelf={wide:1.2,high:2.2,edge:.03},stone={wide:2,high:.6},BAR=.04
const DRAWN:Readonly<Record<string,Drawn>>={
  'window-jugend':{...window,post:.5,rail:.66},'window-classic':{...window,post:.5},'window-functional':{...window,post:.745},'window-modern':{...window,post:.7},
  'window-timber':{...window,post:.5,rail:.68},
  // The wall gives an arch nearly the same share of every opening.
  'window-jugend-arched':{...window,post:.5,rail:1-.55/1.8},'window-classic-arched':{...window,post:.5,rail:1-.55/1.8},'plug-arched':{...window,post:.5,rail:1-.55/1.8},
  'bench-jugend':window,'bench-classic':window,
  // Curtains and blinds hang from side to side. Plants and lamps have one size.
  curtain:{...window,edge:0},gathered:{...window,edge:0},blind:{...window,edge:0},
  'door-jugend':{...door,post:.5,rail:.79},'door-classic':{...door,post:.5,rail:.79},'door-timber':{...door,post:.5,rail:.79},'door-functional':{...door,post:.697},'door-modern':{...door,post:.697},
  'surround-jugend':{...door,edge:0},'surround-classic':{...door,edge:0},
  'balcony-jugend':{wide:2.2,high:.98},'balcony-classic':{wide:2.2,high:.98},'balcony-functional':{wide:2.2,high:.95},
  jugend:{wide:2,high:.42},classic:{wide:2,high:.5},'rock-0':stone,'rock-1':stone,'rock-2':stone,'slab-0':stone,'slab-1':stone,'slab-2':stone,course:{wide:2,high:.165},plinth:{wide:2,high:.055},
  pipe:{wide:1,high:3.1,edge:.5},bars:{wide:.6,high:.4,edge:.05},
  ...Object.fromEntries(['block','hewn','ashlar'].flatMap(name=>[0,1,2,3].map(i=>[`${name}-${i}`,BLOCK]))),...Object.fromEntries([0,1,2,3].map(i=>['soil-'+i,{wide:1,high:1}])),
  'bay-timber':{...pane},'bay-metal':{...pane},'entry-timber':{...pane,wide:1.15,edge:.2},'entry-metal':{...pane,wide:1.15,edge:.2},lobby:{...pane,wide:1.15,edge:.1},porch:{...pane,wide:1.15,edge:.1},slim:{wide:2.4,high:.41},lintel:{wide:2.4,high:.62},sheet:{wide:2.4,high:.58,edge:.1},
  grille:{...pane,edge:.1},'bay-low':{...pane},'ground-boards':{...pane,edge:0},'ground-tiles':{...pane,edge:0},bistro:{wide:1.2,high:1.3,edge:0},ledge:{wide:1.2,high:1.2,edge:.09},'stage-timber':{...pane,edge:0},'stage-metal':{...pane,edge:0},'side-timber':{...pane,edge:0},'side-metal':{...pane,edge:0},fascia:{wide:2.4,high:.69},awning:{wide:2.4,high:.6,edge:.12},
  'room-boards':{...pane,edge:0},'room-tiles':{...pane,edge:0},station:{wide:.96,high:2.05},counter:{wide:1.26,high:1.34,edge:.1},case:{wide:1.24,high:1.27,edge:.05},setting:{wide:1.45,high:.95,edge:.4},
  stool:{wide:.4,high:.77,edge:.2},foldtable:{wide:1.2,high:.95,edge:.1},booktable:{wide:1.2,high:1,edge:.1},gondola:{wide:1.2,high:1.5,edge:.05},menu:{wide:1.2,high:2.42,edge:.06},picture:{wide:1.2,high:2.4,edge:.6},
  bench:{wide:1.2,high:1.19},tree:{wide:.7,high:1.7},cooler:{wide:1.2,high:2.2,edge:.09},'wall-rail':{wide:1.2,high:2,edge:.05},
  'shelf-books-0':shelf,'shelf-books-1':shelf,'shelf-food-0':{...shelf,high:2.15},'shelf-food-1':{...shelf,high:2.15},'shelf-jars':shelf,'shelf-bottles':shelf,'shelf-boxes':{...shelf,high:2.3},
  'shelf-shoes':{...shelf,high:2.15},'shelf-folded':{...shelf,high:2.1},'shelf-plants':{...shelf,high:1.9},'shelf-frames':shelf,
}
/** Within so many metres a part has all its profiles. */
const FINE=11
/** Mouldings are all profile and cost next to nothing. With another shape for the far half, a ledge seems to change its colour on the way. */
const MOULDED=/^(course|classic|jugend|plinth)(-left|-right)?$/
/** Cloth in full folds and what stands on the board show from closer by than the window itself. */
const CLOTH=16,THINGS=26
/** Pictures in which models come in that arrive during a ride. */
const COMES=30
/** How much of the models shows in the next picture, after `now`. What stood for them must not go before the graphics card has once been
 * asked for them (`tried`) and lacks nothing, or a street would lose its shops for a moment. */
export const comesIn=(now:number,{tried,lacking,unseen}:{tried:boolean;lacking:boolean;unseen:boolean})=>
  unseen?1:tried&&!lacking?Math.min(1,now+1/COMES):now
/** How many of one part there is room for. A street corner has 1,100 windows within reach, but few of them so close that they
 * have all their profiles or show what stands on the board. */
const ROOM:Readonly<Record<Family,number>>={windows:1800,fronts:300,shops:300},NEAR=300
/** A street has more stones than anything else. */
const STONES=500
const ROOMS=-3,PANE=-1.6,PLUG=-1.2
/** The share of a window that the model of a blind covers. */
const BLIND=.45
const dyes=CLOTHS.map(rgb=>new Color(...rgb)),slate=new Color(.4,.41,.42),raise=new Matrix4()

/** The dice of the wall's shader: the red of the grain picture at whole numbers. */
export const dice=(x:number,y:number)=>{
  const {data,width,height}=grit.image as {data:Uint8Array;width:number;height:number}
  const at=(v:number,n:number)=>((Math.floor(v)%n)+n)%n
  return data[4*(at(y,height)*width+at(x,width))]/255
}

const creams=[new Color(.62,.54,.42),new Color(.6,.585,.54)],brown=new Color(.205,.105,.052),green=new Color(.085,.135,.105),grey=new Color(.4,.385,.35)
/** Lime that has stood in the street for years. Fresh white would outshine the wall by three. */
const pale=new Color(.72,.67,.58)

/** The colour of what is moulded in plaster on a wall of this paint. It is about as worn as the wall, or it flickers beside it as a tram goes by. */
export const moulded=(paint:number)=>limed(pale,new Color(paint))
const light=(c:Color)=>c.r*.2126+c.g*.7152+c.b*.0722
/** Some of the colour of lime in that of a wall, and at most a tenth lighter than it. */
export function limed(lime:Color,wall:Color){
  const out=lime.clone().lerp(wall,.72)
  return out.multiplyScalar(Math.min(.9,1.1*light(wall)/light(out)))
}
const oaks=[new Color(.16,.066,.026),new Color(.105,.045,.022),new Color(.03,.062,.042),new Color(.21,.1,.042),new Color(.06,.026,.02)]
/** The granite of a house, by the dice of the wall's shader: red, grey or nearly black. */
export function quarry(seed:number){
  const from=dice(seed,19)
  return from<.42?new Color(...RED).multiplyScalar(SAWN*1.1):new Color(...GREY).multiplyScalar(SAWN*(from<.8?1.25:.7))
}
/** The paint or varnish of the street doors. */
export const doorPaint=(seed:number)=>oaks[Math.floor(seed/7)%oaks.length]

export type Spot=readonly [x:number,y:number,z:number,dx:number,dz:number]
export interface Fit {
  reach?:number
  /** Metres in front of the wall, and how much deeper and wider than drawn. */
  out?:number;deep?:number;wide?:number
  coat?:number|Color;trim?:number|Color
  bay?:Unit['bay'];opening?:Unit['opening'];round?:boolean
  /** For a part of something wide that comes and goes as a whole: metres along the wall from the middle of that. */
  about?:number
  /** For what stands in a room behind the wall, how far along its own Z it is from there, and which way the wall of the shop looks. */
  away?:number;wall?:readonly [x:number,z:number];season?:Season
  /** How much it climbs for each metre along the wall. */
  rise?:number
}
/** Collects the parts of a tile. `pavement` tells how high the ground is. Without it all of them are near it. */
export function createFitter(pavement?:(x:number,y:number,z:number)=>number){
  const units:Unit[]=[],stands:Stand[]=[],crowds:Crowd[]=[]
  /** Puts a part on the wall, with its foot at `y`. What the caller draws into the list that it gets stands there while the part does not. */
  function fit(part:string,[x,y,z,dx,dz]:Spot,size:Unit['size'],{reach=30,out=0,deep=1,wide=1,coat=0xffffff,trim=0xffffff,bay=[0,0,0,0],opening,round=false,about=0,away=0,wall,season,rise=0}:Fit={}){
    const middle=new Vector3(x-dx*about+dz*away,y+size[1]/2,z-dz*about-dx*away),boxes:Instance[]=[],tint=(c:number|Color)=>c instanceof Color?c:new Color(c)
    const above=pavement?Math.max(0,y-pavement(x-dz*.25,y,z+dx*.25)):0
    units.push({part,matrix:new Matrix4().set(dx*wide,0,-dz*deep,x-dz*out,rise*wide,1,0,y,dz*wide,0,dx*deep,z+dx*out,0,0,0,1),middle,reach,size,bay:about||away?[bay[0],bay[1],away||bay[2],about]:bay,wall,season,coat:tint(coat),trim:tint(trim),above,opening})
    stands.push({boxes,round,middle,reach,above})
    return boxes
  }
  /** What `fill` fits is made when the camera is within `reach` of a part of it, and stays then. While `ready` says no there is nothing. */
  function crowd(middle:Vector3,size:number,reach:number,fill:(own:{fit:typeof fit})=>void,ready=()=>true){
    let made:readonly Unit[]|undefined
    crowds.push({middle,far:size+reach,make(){
      if(made)return made
      if(!ready())return []
      const own=createFitter(pavement)
      fill(own)
      return made=own.units
    }})
  }
  return {units,stands,crowds,fit,crowd}
}
export type Fitter=ReturnType<typeof createFitter>

/** For lists of faces with `stand`, the middle of the part they belong to and its reach, and `slide`, how far they move when it has a
 * model. Those with a negative reach move bit by bit, and the others vanish. `real` is how much of the model there is, and `kept`
 * says which points of the screen still belong to these faces. */
export function shifting(ready:Node<'float'>,eye:Node<'vec3'>){
  const stand=attribute<'vec4'>('stand','vec4'),moves=stand.w.lessThan(0),share=given(length(eye.sub(stand.xyz)),abs(stand.w).max(.01)).mul(ready).toVar()
  const real=varying(share),kept=taken(real).not()
  return {place:positionGeometry.add(attribute<'vec3'>('slide','vec3').mul(select(moves.or(share.greaterThanEqual(1)),share,0))),real,kept,moves:varying(select(moves,1,0)).greaterThan(.5)}
}

/** The simple shapes of a tile, each with the place by which it comes and goes. */
export function standing(shape:BufferGeometry,material:Material,stands:readonly Stand[]){
  const count=stands.reduce((sum,{boxes})=>sum+boxes.length,0)
  if(!count)return
  const mesh=new InstancedMesh(shape.clone(),material,count),place=new InstancedBufferAttribute(new Float32Array(4*count),4),high=new InstancedBufferAttribute(new Float32Array(count),1),color=new Color()
  let i=0
  for(const {boxes,round,middle:{x,y,z},reach,above} of stands)for(const [matrix,tint] of boxes){
    mesh.setMatrixAt(i,matrix)
    mesh.setColorAt(i,typeof tint==='number'?color.setHex(tint):tint)
    high.setX(i,above)
    place.setXYZW(i++,x,y,z,round?-reach:reach)
  }
  mesh.geometry.setAttribute('stand',place)
  mesh.geometry.setAttribute('above',high)
  mesh.castShadow=mesh.receiveShadow=true
  return mesh
}

/** The units for an opening, none for one of an odd size. They lean with the wall. An old window gets a bench under its sill if that is `free`. */
export function *unitsFor(wall:PaintedWall,{left,right,bottom,top,bay}:Opening,age:Age,arched:boolean,seed:number,{paint,office=false}:{paint:number;office?:boolean},free=false):Generator<Unit>{
  if(!bay)return
  const {dx,dz}=wall,h=top-bottom,old=age==='jugend'||age==='classic'||age==='timber',shade=seed%11,round=arched&&bay[2]<.07
  const coat=shade<5?creams[old?0:1]:shade<7?brown:shade<9?green:grey,trim=old?moulded(paint):new Color(paint)
  // A pair of casements has a pier of the wall between them.
  const middle=(left+right)/2,pier=.041*wall.pitch
  for(const [from,to] of bay[2]>.8?[[left,middle-pier],[middle+pier,right]]:[[left,right]]){
    const w=to-from,{x,z}=wall.at((from+to)/2,bottom),over=wall.at((from+to)/2,top),u=(over.x-x)/h,v=(over.z-z)/h
    if(w<.45||w>3.6||h<.55||h>4||Math.hypot(u,v)>.08)continue
    const unit:Unit={part:'window-'+age+(round?'-arched':''),matrix:new Matrix4().set(dx,u,-dz,x,0,1,0,bottom,dz,v,dx,z,0,0,0,1),middle:new Vector3(x+u*h/2,bottom+h/2,z+v*h/2),reach:REACH,size:[w,h],
      bay:[bay[0],bay[1],seed,wall.room],kind:{age,office},coat,trim,above:Math.max(0,bottom-wall.bottom),opening:round?'arched':'square'}
    yield unit
    if(free&&(age==='jugend'||age==='classic')&&unit.above>.9)yield {...unit,part:'bench-'+age,opening:undefined}
  }
}

const sheet=new PlaneGeometry().translate(0,.5,0),dim=new MeshBasicMaterial()
/** The panes of a tile for the rays of light alone, never drawn. Only the graphics card knows the shape of a window, and without these every one was a
 * hole through which the sky and the yard behind a house lit the street. */
export function panesOf(units:readonly Unit[]){
  const own=units.filter(({part})=>part.startsWith('window-'))
  if(!own.length)return
  const mesh=new InstancedMesh(sheet,dim,own.length),size=new Matrix4()
  own.forEach(({matrix,size:[w,h]},i)=>{mesh.setMatrixAt(i,size.makeScale(w,h,1).setPosition(0,0,-.05).premultiply(matrix))})
  mesh.name='Panes'
  mesh.layers.mask=0
  mesh.userData.rays=true
  return mesh
}

const FAMILIES=['windows','fronts','shops'] as const
type Family=typeof FAMILIES[number]
interface Pile {mesh:InstancedMesh;count:number;drawn:Drawn;room:number}
/** Beside each part: how many levels of detail it has, and whether it has panes. */
interface Made {levels:number;fine:number;glass:boolean;plug:string}

/** Whether the wall of a part turns its back to the camera, also a step further on. */
function behind({matrix:{elements:m},middle,wall}:Unit,at:Vector3){
  const [x,z]=wall??[m[8],m[10]]
  return x*(at.x-middle.x)+z*(at.z-middle.z)<-Math.hypot(x,z)
}

/** Parts of houses with a shape of their own, for the walls around the camera. One set serves the whole city. */
export function createUnits(u:SkyUniforms){
  const group=new Group(),tiles=new Map<string,readonly Unit[]>(),crowded=new Map<readonly Unit[],readonly Crowd[]>(),piles=new Map<string,Pile>(),made=new Map<string,Made>()
  /** How much of the models of a family shows: nothing until the graphics card can draw them, and then a little more in every picture. What
   * stands for them goes by the same number, so a house never lacks both. */
  const ready={windows:number(),fronts:number(),shops:number()},shows=(family:Family)=>family==='shops'?ready.shops.min(ready.fronts):ready[family]
  /** Where the camera stood when the parts were chosen. All that hides or shows for them goes by this place. */
  const eye=triple(0,-1e4,0),hours=createHours(),last=new Vector3(Infinity)
  const paints:Partial<Record<Family,ReturnType<typeof joinery>>>={},tried=new Set<Family>()
  let stale=false,left=false,when:Season='summer'
  group.name='Windows'

  function pile(into:Group,name:string,geometry:BufferGeometry,material:Material,order:number,drawn:Drawn,room:number,wide:number){
    const mesh=new InstancedMesh(lanes(geometry,room),material,room)
    mesh.name='Windows '+name
    mesh.count=0
    // It follows the camera, so there is nothing to gain from a look at its bounds.
    mesh.frustumCulled=false
    spreadOut(mesh,wide)
    mesh.renderOrder=order
    mesh.receiveShadow=order<=ROOMS
    // Windows and mouldings have simple shapes that cast their shadow. These few have none.
    mesh.castShadow=/^(cabinet|duct|bars|anchor|scraper|hatch) /.test(name)
    into.add(mesh)
    piles.set(name,{mesh,count:0,drawn,room})
  }
  async function build(family:Family,found:Model){
    const paint=joinery(u,grit,eye,found.materials,shows(family),family==='shops'?hours:undefined),{solid,pane,sheet,room,plug}=paint,own=new Group()
    // The shader stretches each part to its opening, and those of a shop are wide.
    const wide=family==='windows'?5:12
    own.visible=false
    group.add(own)
    for(const [name,levels] of found.parts){
      const glass=name.endsWith('-glass'),part=glass?name.slice(0,-6):name,arch=part==='plug-arched'
      if(!glass)made.set(part,{levels:levels.length,fine:MOULDED.test(part)?Infinity:FINE,glass:found.parts.has(part+'-glass'),plug:'plug '+family})
      levels.forEach((shape,level)=>{
        pile(own,name+' '+level,stretched(shape,DRAWN[part]),glass?pane:arch?sheet:solid,glass?PANE:arch?PLUG:-4,DRAWN[part]??window,levels.length>1&&!level||/^(plant|inside)/.test(part)?Math.min(NEAR,ROOM[family]):/^(block|hewn|ashlar)/.test(part)?STONES:ROOM[family],wide)
      })
    }
    if(family==='windows')pile(own,'room',new PlaneGeometry().translate(0,0,-.6),room,ROOMS,window,ROOM[family],wide)
    // The shell of a house comes at -1, its shops at -3 and -2.
    pile(own,'plug '+family,new PlaneGeometry(),plug,PLUG,window,ROOM[family],wide)
    // The simple shapes stand until the graphics card can draw all of these, or a street would lose its shops for a moment.
    await readied(own,true)
    own.visible=true
    paints[family]=paint
    stale=true
  }
  /** When all of them stand, or cannot be had. */
  const built=Promise.all(FAMILIES.map(family=>model(family,'ultra',true).then(async found=>{if(found&&!left)await build(family,family==='fronts'?await shaped(()=>carved(found),true):found)}).catch((error:unknown)=>console.warn('The fronts keep their simple shapes: '+family,error))))

  function put(name:string,{matrix,size:[w,h],bay:[column,row,seed,room],kind,coat,trim,above,reach}:Unit){
    const own=piles.get(name)
    if(!own||own.count>=own.room)return
    const i=own.count++,{mesh:{geometry},drawn}=own
    own.mesh.setMatrixAt(i,matrix)
    const rows={grow:[(w-drawn.wide)/2,h-drawn.high,w,h],bay:[column,row,kind?seed+SEEDS*(AGES.indexOf(kind.age)+1+(kind.office?8:0)):seed,room],coat:[coat.r,coat.g,coat.b,above],trim:[trim.r,trim.g,trim.b,reach]} as const
    for(const lane of LANES){
      const [a,b,c,d]=rows[lane]
      geometry.getAttribute(lane).setXYZW(i,a,b,c,d)
    }
  }

  /** What hangs and stands behind the panes, by the numbers with which the wall paints its curtains. */
  function furnish(unit:Unit,far:number){
    const [column,row,seed,extra]=unit.bay,x=column+seed+extra,y=row+seed+extra,{size:[w,h]}=unit
    const own=dice(x+27,y+27),tint=dice(x+53,y+53),glass=dice(x,y),coat=dyes[clothOf(glass)]
    const office=!!unit.kind?.office
    if(own<CURTAINS&&!office)put((tint>.5?'gathered':'curtain')+(far<CLOTH?' 0':' 1'),{...unit,coat:own<.14?dyes[0]:coat})
    else if(own>(office?OFFICE_BLINDS:BLINDS)){
      // It is let down as far as the wall paints it, and its model covers the upper BLIND of a window.
      const down=1-Math.min(.95,Math.max(0,tint-.3)*1.3),high=down*h/BLIND
      put('blind 0',{...unit,matrix:unit.matrix.clone().multiply(raise.makeTranslation(0,h-high,0)),size:[w,high],coat:glass>.8?slate:dyes[0]})
    }
    if(far>THINGS)return
    const thing=Math.floor(dice(x+11,y+31)*13)
    if(thing<(office?3:6))put((thing<3?'plant-'+thing:'inside-lamp')+' 0',{...unit,reach:THINGS})
  }

  function* nearby(at:Vector3){
    for(const units of tiles.values()){
      yield units
      for(const {middle,far,make} of crowded.get(units)??[])if(middle.distanceTo(at)<far)yield make()
    }
  }
  let lit=true,rolls=false
  /** Choose the parts around the camera. Nothing happens while it stands still. `lacking` says that the last picture left out what waits for
   * its shader, and `unseen` that nobody sees the next. */
  function step(at:Vector3,{lacking=false,unseen=false,season=when,day}:{lacking?:boolean;unseen?:boolean;season?:Season;day?:Day}={}){
    const lights=!day||lightsUp(day),rolled=furled.value>.5
    if(season!==when||lights!==lit||rolled!==rolls){when=season;lit=lights;rolls=rolled;stale=true}
    for(const family of FAMILIES)if(paints[family])ready[family].value=comesIn(ready[family].value,{tried:tried.has(family),lacking,unseen})
    if(!made.size||!stale&&last.distanceToSquared(at)<.25)return
    last.copy(at)
    eye.value.copy(at)
    stale=false
    for(const family of FAMILIES)if(paints[family])tried.add(family)
    for(const own of piles.values())own.count=0
    for(const units of nearby(at))for(const unit of units){
      const far=unit.middle.distanceTo(at),of=made.get(unit.part)
      if(!of||far>=unit.reach||unit.season&&unit.season!==when||!lit&&festive.has(unit.part)||behind(unit,at))continue
      const level=Math.min(of.levels-1,far<of.fine?0:1)
      put(`${unit.part} ${level}`,rolls&&unit.part==='awning'?rolledUp(unit):unit)
      if(of.glass)put(`${unit.part}-glass ${level}`,unit)
      if(!unit.opening)continue
      const window=unit.part.startsWith('window')
      put(unit.opening==='arched'?'plug-arched 0':window?'plug windows':of.plug,unit)
      if(!window)continue
      put('room',unit)
      furnish(unit,far)
    }
    for(const {mesh,count} of piles.values()){
      // Three prepares and sends a draw of nothing like any other, and most parts are of a house that is not here.
      mesh.visible=count>0
      mesh.count=count
      if(!count)continue
      const {instanceMatrix,geometry}=mesh,{data}=geometry.getAttribute(LANES[0]) as InterleavedBufferAttribute
      // There is room for all the windows of a crossing, and most parts have a few.
      for(const list of [instanceMatrix,data]){
        list.clearUpdateRanges()
        list.addUpdateRange(0,16*count)
        list.needsUpdate=true
      }
    }
  }
  return {group,ready,eye,step,built,
    /** All parts of the tiles around, also those too far off for a model. */
    *all():Generator<Unit>{for(const units of tiles.values())yield* units},
    /** What burns in the shops at this hour. */
    hours,
    /** The parts of a tile, until `drop`. */
    offer(key:string,units:readonly Unit[],crowds:readonly Crowd[]=[]){
      tiles.set(key,units)
      if(crowds.length)crowded.set(units,crowds)
      stale=true
    },
    drop(key:string,units:readonly Unit[]){crowded.delete(units);if(tiles.get(key)===units){tiles.delete(key);stale=true}},
    dispose(){
      left=true
      for(const {mesh} of piles.values()){mesh.geometry.dispose();mesh.dispose()}
      for(const paint of Object.values(paints))for(const material of Object.values(paint))material.dispose()
    }}
}

/** What hangs in a shop window from Advent until the day of Nuutti. */
const festive:ReadonlySet<string>=new Set(['stars','arch'])
const packs=new WeakMap<Unit,Unit>(),pressed=new Matrix4()
/** An awning against its wall. The model has the wall at .27 and the top at 0. */
function rolledUp(unit:Unit){
  let own=packs.get(unit)
  if(!own)packs.set(unit,own={...unit,matrix:unit.matrix.clone().multiply(pressed.makeScale(1,ROLL.high,ROLL.deep).setPosition(0,0,.27*(1-ROLL.deep)))})
  return own
}

/** `made`: how far each point moves for a metre of growth, two numbers that `madeOf` takes apart. Bars, rails and mouldings move as a whole. */
export function stretched(shape:Shape,drawn?:Drawn){
  const {position,normal,open,wear,material,index}=shape,count=position.length/3,by=new Int16Array(4*count)
  /** `at` is how far along a bar stands, from one side of the opening to the other. */
  const slide=(v:number,start:number,long:number,edge:number,at:number,from:number,to:number)=>{
    const low=start+edge,high=start+long-edge,post=start+long*at,line=(a:number,b:number,s:number,t:number)=>v<=a?s:v>=b?t:s+(t-s)*(v-a)/(b-a)
    if(!at)return line(low,high,from,to)
    const middle=from+(to-from)*at
    return v<post?line(low,post-BAR,from,middle):line(post+BAR,high,middle,to)
  }
  if(drawn)for(let i=0;i<count;i++){
    const {wide,high,edge=0,post=0,rail=0}=drawn
    by[4*i]=32767*slide(position[3*i],-wide/2,wide,edge,post,-1,1)
    by[4*i+1]=32767*slide(position[3*i+1],0,high,edge,rail,0,1)
  }
  for(let i=0;i<count;i++)by.set(packed(open[i],wear[i],material[i]),4*i+2)
  return new BufferGeometry().setAttribute('position',new Float32BufferAttribute(position,3)).setAttribute('normal',new Float32BufferAttribute(normal,3))
    .setAttribute('made',new Int16BufferAttribute(by,4,true)).setIndex(new BufferAttribute(index,1))
}
