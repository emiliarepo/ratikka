import {Color,Group,InstancedMesh,Matrix4,PlaneGeometry,Int16BufferAttribute,Vector3,type Material,type BufferGeometry} from 'three'
import {geometryOf,model,type Model,type Shape} from '../../../render/models.js'
import {number} from '../../../render/gpu/nodes.js'
import {grit} from '../../../render/grit.js'
import type {SkyUniforms} from '../../../render/weather.js'
import type {Opening,PaintedWall} from '../index.js'
import {LANES,REACH,joinery,lanes} from './joinery.js'

export type Age='jugend'|'classic'|'functional'|'modern'|'timber'
/** A window that has a model as long as the camera is close. */
export interface Unit {
  matrix:Matrix4
  /** The middle of its opening. */
  middle:Vector3
  age:Age
  /** What each shader reads: its size, the bay it fills, its paint and the colour of the wall's trim. */
  size:readonly [w:number,h:number]
  bay:readonly [column:number,row:number,seed:number,room:number]
  coat:Color;trim:Color
  arched:boolean
}

/** The size at which scripts/models/windows.py draws a window, and which of its bars keep their place in the whole. */
const WIDE=1.3,HIGH=1.8,EDGE=.09,BAR=.04
const SPLIT:Readonly<Record<Age,readonly [post:number,rail:number]>>={jugend:[.5,.66],classic:[.5,0],functional:[.745,0],modern:[.7,0],timber:[.5,.68]}
/** Where the arch of a window begins. The wall gives it nearly the same share of every opening. */
const SPRING=1-.55/HIGH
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
    yield {matrix:new Matrix4().set(dx,0,-dz,x,0,1,0,bottom,dz,0,dx,z,0,0,0,1),middle:new Vector3(x,bottom+h/2,z),age,size:[w,h],bay:[bay[0],bay[1],seed,wall.room],coat,trim,arched}
  }
}

interface Pile {mesh:InstancedMesh;count:number}

/** Windows with a shape of their own, for the walls around the camera. One set serves the whole city. */
export function createUnits(u:SkyUniforms){
  const group=new Group(),tiles=new Map<string,readonly Unit[]>(),piles=new Map<string,Pile>(),last=new Vector3(Infinity)
  /** 1 as soon as the models are there. Until then the surrounds of the painted windows stay. */
  const ready=number()
  let drawn:ReturnType<typeof joinery>|undefined,stale=false,left=false
  group.name='Windows'

  function pile(name:string,geometry:BufferGeometry,material:Material,order:number,room=ROOM){
    const mesh=new InstancedMesh(lanes(geometry,room),material,room)
    mesh.name='Windows '+name
    mesh.count=0
    // It follows the camera, so there is nothing to gain from a look at its bounds.
    mesh.frustumCulled=false
    mesh.renderOrder=order
    mesh.receiveShadow=order<=-4
    group.add(mesh)
    piles.set(name,{mesh,count:0})
  }
  function build(found:Model){
    const made=drawn=joinery(u,grit,found.materials)
    for(const [name,levels] of found.parts){
      const [,part,age,arch]=/^(window|plug)-?(jugend|classic|functional|modern|timber)?(-?arched)?/.exec(name)??[],glass=name.endsWith('-glass')
      if(!part&&!LOOSE.has(name))continue
      const [post,rail]=arch?[.5,SPRING]:age?SPLIT[age as Age]:[0,0]
      levels.forEach((shape,level)=>{
        // Curtains and blinds hang from side to side. Plants and lamps have one size.
        const rigid=name.startsWith('plant')||name.startsWith('inside')
        pile(name+' '+level,stretched(shape,rigid?undefined:{post,rail,edge:part?EDGE:0}),glass?made.pane:part==='plug'?made.sheet:made.solid,glass?-2:part==='plug'?-1:-4)
      })
    }
    const sheet=()=>new PlaneGeometry()
    pile('room',sheet().translate(0,0,-.6),made.room,-3)
    pile('plug',sheet(),made.plug,-1)
    stale=true
  }
  void model('windows').then(found=>{if(found&&!left)build(found)})

  function put(name:string,{matrix,size:[w,h],bay,coat,trim}:Unit,cloth:number){
    const own=piles.get(name)
    if(!own||own.count>=ROOM)return
    const i=own.count++,{geometry}=own.mesh
    own.mesh.setMatrixAt(i,matrix)
    const rows={grow:[(w-WIDE)/2,h-HIGH,w,h],bay,coat:[coat.r,coat.g,coat.b,cloth],trim:[trim.r,trim.g,trim.b,cloth*.96]} as const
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
    if(thing<3)put(`plant-${thing} 0`,unit,cloth)
    else if(thing===3)put('inside-lamp 0',unit,cloth)
  }

  /** Choose the windows around the eye. Nothing happens while it stands still. */
  function step(eye:Vector3){
    if(!drawn||!stale&&last.distanceToSquared(eye)<.25)return
    last.copy(eye)
    stale=false
    ready.value=1
    for(const own of piles.values())own.count=0
    for(const units of tiles.values())for(const unit of units){
      const far=unit.middle.distanceTo(eye)
      if(far>REACH+.6)continue
      const level=far<FINE?0:1
      const kind='window-'+unit.age+(unit.arched?'-arched':'')
      put(`${kind} ${level}`,unit,0)
      put(`${kind}-glass ${level}`,unit,0)
      put('room',unit,0)
      put(unit.arched?'plug-arched 0':'plug',unit,0)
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
  return {group,ready,step,
    /** The windows of a tile, until `drop`. */
    offer(key:string,units:readonly Unit[]){tiles.set(key,units);stale=true},
    drop(key:string,units:readonly Unit[]){if(tiles.get(key)===units){tiles.delete(key);stale=true}},
    dispose(){
      left=true
      for(const {mesh} of piles.values()){mesh.geometry.dispose();mesh.dispose()}
      if(drawn)for(const material of Object.values(drawn))material.dispose()
    }}
}
const LOOSE:ReadonlySet<string>=new Set(['curtain','gathered','blind','plant-0','plant-1','plant-2','inside-lamp'])

/** How far each point moves for a metre of growth. Bars, rails and mouldings move as a whole. */
function stretched(shape:Shape,joints?:{post:number;rail:number;edge:number}){
  const {position}=shape,count=position.length/3,by=new Int16Array(2*count)
  /** `at` is how far along a bar stands, from one side of the opening to the other. */
  const slide=(v:number,start:number,long:number,edge:number,at:number,from:number,to:number)=>{
    const low=start+edge,high=start+long-edge,post=start+long*at,line=(a:number,b:number,s:number,t:number)=>v<=a?s:v>=b?t:s+(t-s)*(v-a)/(b-a)
    if(!at)return line(low,high,from,to)
    const middle=from+(to-from)*at
    return v<post?line(low,post-BAR,from,middle):line(post+BAR,high,middle,to)
  }
  if(joints)for(let i=0;i<count;i++){
    const {post,rail,edge}=joints
    by[2*i]=32767*slide(position[3*i],-WIDE/2,WIDE,edge,post,-1,1)
    by[2*i+1]=32767*slide(position[3*i+1],0,HIGH,edge,rail,0,1)
  }
  const geometry=geometryOf(shape)
  geometry.setAttribute('stretch',new Int16BufferAttribute(by,2,true))
  return geometry
}
