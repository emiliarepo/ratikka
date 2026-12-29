import {Color,Group,InstancedMesh,Matrix4,PlaneGeometry,Int16BufferAttribute,Vector3,type Material,type BufferGeometry} from 'three'
import {geometryOf,model,type Model,type Shape} from '../../../render/models.js'
import {number,triple} from '../../../render/gpu/nodes.js'
import {grit} from '../../../render/grit.js'
import type {SkyUniforms} from '../../../render/weather.js'
import type {Opening,PaintedWall} from '../index.js'
import {LANES,REACH,joinery,lanes} from './joinery.js'

export type Age='jugend'|'classic'|'functional'|'modern'|'timber'
/** A window that has a model as long as the camera is close. */
export interface Unit {
  /** Its name in the file. */
  part:string
  matrix:Matrix4
  /** The middle of its opening, and how close the camera must come to it. */
  middle:Vector3
  reach:number
  /** What each shader reads: its size, the bay it fills, its paint and the colour of the wall's trim. */
  size:readonly [w:number,h:number]
  bay:readonly [column:number,row:number,seed:number,room:number]
  coat:Color;trim:Color
  arched:boolean
}

/** The size at which the scripts draw a part, how much of its rim keeps its shape in another size, and where along it a post and
 * a rail stand that do so too. */
interface Drawn {wide:number;high:number;edge?:number;post?:number;rail?:number}
const window={wide:1.3,high:1.8,edge:.09},BAR=.04
const DRAWN:Readonly<Record<string,Drawn>>={
  'window-jugend':{...window,post:.5,rail:.66},'window-classic':{...window,post:.5},'window-functional':{...window,post:.745},'window-modern':{...window,post:.7},
  'window-timber':{...window,post:.5,rail:.68},
  // The wall gives an arch nearly the same share of every opening.
  'window-jugend-arched':{...window,post:.5,rail:1-.55/1.8},'window-classic-arched':{...window,post:.5,rail:1-.55/1.8},'plug-arched':{...window,post:.5,rail:1-.55/1.8},
  // Curtains and blinds hang from side to side. Plants and lamps have one size.
  curtain:{...window,edge:0},gathered:{...window,edge:0},blind:{...window,edge:0},
}
/** Nearer than this a window has all its profiles. */
const FINE=9
const ROOM=320

/** The dice of the wall's shader: the red of the grain picture at whole numbers. */
const dice=(x:number,y:number)=>{
  const {data,width,height}=grit.image as {data:Uint8Array;width:number;height:number}
  const at=(v:number,n:number)=>((Math.floor(v)%n)+n)%n
  return data[4*(at(y,height)*width+at(x,width))]/255
}

const creams=[new Color(.62,.54,.42),new Color(.6,.585,.54)],brown=new Color(.205,.105,.052),green=new Color(.085,.135,.105),grey=new Color(.4,.385,.35)
const pale=new Color(.94,.895,.807)

/** The age of a house as its joiner saw it. */
export function ageOf(kind:string,year?:number|null):Age|undefined{
  if(kind==='jugend')return 'jugend'
  if(kind==='classic'||kind==='civic')return 'classic'
  if(kind==='timber'||kind==='small'&&!!year&&year<1945)return 'timber'
  if(kind==='functional'||kind==='apartment'||kind==='small')return year&&year>=1985?'modern':'functional'
  if(kind==='waterfront'||kind==='modern'||kind==='campus')return 'modern'
}

/** The units for an opening. There are none where the wall has something of its own: a stair window or a pane without bars. */
export function *unitsFor(wall:PaintedWall,{left,right,bottom,top,bay}:Opening,age:Age,arched:boolean,seed:number,paint:number):Generator<Unit>{
  if(!bay||bay[2]>=(arched?.07:.25)&&bay[2]<=(arched?2:.8))return
  const {dx,dz}=wall,h=top-bottom,old=age==='jugend'||age==='classic'||age==='timber',shade=seed%11,face=new Color(paint)
  const coat=shade<5?creams[old?0:1]:shade<7?brown:shade<9?green:grey,trim=old?pale.clone().lerp(face,.43):face
  // A pair of casements has a pier of the wall between them.
  const middle=(left+right)/2,pier=.041*wall.pitch
  for(const [from,to] of bay[2]>.8?[[left,middle-pier],[middle+pier,right]]:[[left,right]]){
    const w=to-from,{x,z}=wall.at((from+to)/2,bottom)
    if(w<.55||w>3.3||h<.9||h>2.8)continue
    yield {part:'window-'+age+(arched?'-arched':''),matrix:new Matrix4().set(dx,0,-dz,x,0,1,0,bottom,dz,0,dx,z,0,0,0,1),middle:new Vector3(x,bottom+h/2,z),reach:REACH,size:[w,h],
      bay:[bay[0],bay[1],seed,wall.room],coat,trim,arched}
  }
}

interface Pile {mesh:InstancedMesh;count:number;drawn:Drawn}
/** Beside each part: how many levels of detail it has, and whether it has panes. */
interface Made {levels:number;glass:boolean}

/** Parts of houses with a shape of their own, for the walls around the camera. One set serves the whole city. */
export function createUnits(u:SkyUniforms){
  const group=new Group(),tiles=new Map<string,readonly Unit[]>(),piles=new Map<string,Pile>(),made=new Map<string,Made>()
  /** 1 as soon as the models are there. Until then the simple shapes stay. */
  const ready=number()
  /** Where the camera stood when the parts were chosen. All that hides or shows for them goes by this place. */
  const eye=triple(0,-1e4,0),last=new Vector3(Infinity)
  let stale=false,left=false,paint:ReturnType<typeof joinery>|undefined
  group.name='Windows'

  function pile(name:string,geometry:BufferGeometry,material:Material,order:number,drawn:Drawn){
    const mesh=new InstancedMesh(lanes(geometry,ROOM),material,ROOM)
    mesh.name='Windows '+name
    mesh.count=0
    // It follows the camera, so there is nothing to gain from a look at its bounds.
    mesh.frustumCulled=false
    mesh.renderOrder=order
    mesh.receiveShadow=order<=-4
    group.add(mesh)
    piles.set(name,{mesh,count:0,drawn})
  }
  function build(found:Model){
    const {solid,pane,sheet,room,plug}=paint=joinery(u,grit,eye,found.materials)
    for(const [name,levels] of found.parts){
      const glass=name.endsWith('-glass'),part=glass?name.slice(0,-6):name,arch=part==='plug-arched'
      if(!glass)made.set(part,{levels:levels.length,glass:found.parts.has(part+'-glass')})
      levels.forEach((shape,level)=>{
        pile(name+' '+level,stretched(shape,DRAWN[part]),glass?pane:arch?sheet:solid,glass?-2:arch?-1:-4,DRAWN[part]??window)
      })
    }
    pile('room',new PlaneGeometry().translate(0,0,-.6),room,-3,window)
    pile('plug',new PlaneGeometry(),plug,-1,window)
    stale=true
  }
  void model('windows').then(found=>{if(found&&!left)build(found)})

  function put(name:string,{matrix,size:[w,h],bay,coat,trim,reach}:Unit,cloth=0){
    const own=piles.get(name)
    if(!own||own.count>=ROOM)return
    const i=own.count++,{mesh:{geometry},drawn}=own
    own.mesh.setMatrixAt(i,matrix)
    const rows={grow:[(w-drawn.wide)/2,h-drawn.high,w,h],bay,coat:[coat.r,coat.g,coat.b,cloth],trim:[trim.r,trim.g,trim.b,reach]} as const
    for(const lane of LANES){
      const [a,b,c,d]=rows[lane]
      geometry.getAttribute(lane).setXYZW(i,a,b,c,d)
    }
  }

  /** What hangs and stands behind the panes, by the numbers with which the wall paints its curtains. */
  function furnish(unit:Unit){
    const [column,row,seed,extra]=unit.bay,x=column+seed+extra,y=row+seed+extra
    const own=dice(x+27,y+27),tint=dice(x+53,y+53),glass=dice(x,y),cloth=glass>.62?tint>.5?.24:.34:.62
    if(own>.14&&own<.46)put((tint>.5?'gathered':'curtain')+' 0',unit,cloth)
    else if(own>.7)put('blind 0',unit,.66)
    const thing=Math.floor(dice(x+11,y+31)*13)
    if(thing<3)put(`plant-${thing} 0`,unit)
    else if(thing===3)put('inside-lamp 0',unit)
  }

  /** Choose the parts around the camera. Nothing happens while it stands still. */
  function step(at:Vector3){
    if(!paint||!stale&&last.distanceToSquared(at)<.25)return
    last.copy(at)
    eye.value.copy(at)
    stale=false
    ready.value=1
    for(const own of piles.values())own.count=0
    for(const units of tiles.values())for(const unit of units){
      const far=unit.middle.distanceTo(at),of=made.get(unit.part)
      if(!of||far>=unit.reach)continue
      const level=Math.min(of.levels-1,far<FINE?0:1)
      put(`${unit.part} ${level}`,unit)
      if(of.glass)put(`${unit.part}-glass ${level}`,unit)
      put(unit.arched?'plug-arched 0':'plug',unit)
      put('room',unit)
      furnish(unit)
    }
    for(const {mesh,count} of piles.values()){
      if(!count&&!mesh.count)continue
      mesh.count=count
      mesh.visible=count>0
      mesh.instanceMatrix.needsUpdate=true
      mesh.geometry.getAttribute(LANES[0]).needsUpdate=true
    }
  }
  return {group,ready,eye,step,
    /** The parts of a tile, until `drop`. */
    offer(key:string,units:readonly Unit[]){tiles.set(key,units);stale=true},
    drop(key:string,units:readonly Unit[]){if(tiles.get(key)===units){tiles.delete(key);stale=true}},
    dispose(){
      left=true
      for(const {mesh} of piles.values()){mesh.geometry.dispose();mesh.dispose()}
      for(const material of Object.values(paint??{}))material.dispose()
    }}
}

/** How far each point moves for a metre of growth. Bars, rails and mouldings move as a whole. */
function stretched(shape:Shape,drawn?:Drawn){
  const {position}=shape,count=position.length/3,by=new Int16Array(2*count)
  /** `at` is how far along a bar stands, from one side of the opening to the other. */
  const slide=(v:number,start:number,long:number,edge:number,at:number,from:number,to:number)=>{
    const low=start+edge,high=start+long-edge,post=start+long*at,line=(a:number,b:number,s:number,t:number)=>v<=a?s:v>=b?t:s+(t-s)*(v-a)/(b-a)
    if(!at)return line(low,high,from,to)
    const middle=from+(to-from)*at
    return v<post?line(low,post-BAR,from,middle):line(post+BAR,high,middle,to)
  }
  if(drawn)for(let i=0;i<count;i++){
    const {wide,high,edge=0,post=0,rail=0}=drawn
    by[2*i]=32767*slide(position[3*i],-wide/2,wide,edge,post,-1,1)
    by[2*i+1]=32767*slide(position[3*i+1],0,high,edge,rail,0,1)
  }
  const geometry=geometryOf(shape)
  geometry.setAttribute('stretch',new Int16BufferAttribute(by,2,true))
  return geometry
}
