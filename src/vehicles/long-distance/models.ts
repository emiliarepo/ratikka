// Long-distance trains, seen from outside. Loaded once one is near.
import * as T from 'three'
import {batch,type Batch,type Rect,type Vertex} from '../commuter/batch.js'
import {rubber,slate,steel} from '../commuter/cab.js'
import {GLASS,RED,SALOON,STRIP,WHITE,button,finish,pane,printSm5} from '../commuter/finish.js'
import {bogie,pantograph} from '../commuter/gear.js'
import {panel} from '../commuter/panel.js'
import type {Vehicle} from './spec.js'

const white=0xf1f3f1,green=0x12924c,deep=0x0b5f3a,grey=0x8d9497,under=0x24272a,pantry=0xd9dcd8
type Half=readonly (readonly [x:number,y:number])[]
interface Look {
  /** The right half of the cross-section, from the lower edge to the middle of the roof. */
  shape:Half
  /** A colour for each strip of it. */
  inks:readonly number[]
  /** How far the nose reaches, how low its tip is, and how much it narrows. */
  nose?:{length:number;tip:number;top:number;width:number;power:number;glass:readonly [low:number,high:number]}
  bogies:readonly number[]
}
const flat=(top:number,edge:number,low:number,band:number,skirt=1.5,wide=1.6):Half=>
  [[skirt,low],[wide,low+.22],[wide,band],[wide,edge],[wide*.93,edge+.3],[wide*.74,top-.14],[wide*.4,top-.02],[0,top]]
const body=(low:number,band:number)=>[low,low===green?green:deep,band,band,grey,grey,grey]
const looks:Readonly<Record<string,Look>>={
  deck:{shape:flat(5.22,4.35,.38,1.12),inks:body(green,white),bogies:[-9.9,9.9]},
  driving:{shape:flat(5.22,4.35,.38,1.12),inks:body(green,white),bogies:[-9.9,9.9],
    nose:{length:2.9,tip:1.35,top:4.55,width:.86,power:2.2,glass:[2.35,3.85]}},
  single:{shape:flat(4.3,3.3,.95,1.45),inks:body(green,white),bogies:[-9.2,9.2]},
  Sr1:{shape:flat(4.15,3.45,.85,1.5),inks:[green,green,white,green,grey,grey,grey],bogies:[-5.1,5.1],
    nose:{length:.75,tip:1.5,top:3.95,width:.95,power:2,glass:[2.25,3.3]}},
  Sr2:{shape:flat(4.25,3.3,.7,1.75),inks:[deep,green,white,white,grey,grey,grey],bogies:[-5.5,5.5],
    nose:{length:1.9,tip:1.2,top:4.05,width:.84,power:2.4,glass:[2.3,3.5]}},
  Sr3:{shape:flat(4.2,3.4,.75,1.75),inks:[deep,green,white,white,grey,grey,grey],bogies:[-4.95,4.95],
    nose:{length:1.25,tip:1.35,top:3.95,width:.9,power:2,glass:[2.2,3.4]}},
  Sm3:{shape:flat(3.95,2.75,.6,1.2,1.46),inks:body(green,white),bogies:[-9.45,9.45],
    nose:{length:4.6,tip:1.05,top:3.3,width:.62,power:1.9,glass:[2.05,3.15]}},
  Sm6:{shape:flat(4.05,2.85,.6,1.2,1.48),inks:body(green,white),bogies:[-9.5,9.5],
    nose:{length:4.2,tip:1.25,top:3.5,width:.7,power:2.3,glass:[2.1,3.3]}},
}
/** Which model shows a vehicle. The night trains also have single-deck cars. */
const lookOf=({kind,type}:Vehicle)=>kind==='loco'||kind==='low'?type:kind==='driving'?kind:type==='Rx'||type==='CEmt'?'single':'deck'

/** The part of a flat shape above (1) or below (-1) a height. */
function cut(shape:readonly Vertex[],height:number,side:1|-1){
  const out:Vertex[]=[]
  for(const [i,p] of shape.entries()){
    const q=shape[(i+1)%shape.length],a=(p[1]-height)*side,b=(q[1]-height)*side
    if(a>=0)out.push(p)
    if(a>0&&b<0||a<0&&b>0)out.push([0,1,2].map(k=>p[k]+(q[k]-p[k])*a/(a-b)) as unknown as Vertex)
  }
  return out
}
function fan(b:Batch,[first,...rest]:readonly Vertex[],ink:number,kind=0){
  for(let i=1;i<rest.length;i++)b.quad(first,rest[i-1],rest[i],rest[i],ink,kind)
}

/** A smooth front that leans back. z is where it joins the straight body, and dir the way it points. */
function front(b:Batch,look:Look,z:number,dir:1|-1,high:boolean){
  const nose=look.nose!,{shape,inks}=look,steps=high?9:4
  const ring=(j:number)=>{
    const u=j/steps,d=nose.length*Math.sin(u*Math.PI/2),k=1-Math.cos(u*Math.PI/2)
    const roof=shape[shape.length-1][1],top=roof+(nose.tip+.42-roof)*k**(nose.power/2),wide=1-(1-nose.width)*u**2-.12*k**3
    const base=shape[0][1]
    return shape.map(([x,y]):Vertex=>[x*wide,base+(y-base)*(top-base)/(roof-base),z+dir*d])
  }
  let last=ring(0)
  for(let j=1;j<=steps;j++){
    const next=ring(j)
    for(let i=1;i<shape.length;i++)for(const s of [-1,1]){
      const strip=[last[i-1],last[i],next[i],next[i-1]].map(([x,y,c]):Vertex=>[s*x,y,c])
      if(i<4){fan(b,strip,inks[i-1]);continue}
      // The windscreen is cut out of the part that leans, with a pillar behind it.
      const [low,top]=j>steps*.3?nose.glass:[99,99]
      fan(b,cut(strip,low,-1),white)
      fan(b,cut(cut(strip,low,1),top,-1),0x17222a,GLASS)
      fan(b,cut(strip,top,1),white)
    }
    last=next
  }
  for(let i=1;i<last.length;i++)
    b.quad([-last[i-1][0],last[i-1][1],last[i-1][2]],[last[i-1][0],last[i-1][1],last[i-1][2]],[last[i][0],last[i][1],last[i][2]],[-last[i][0],last[i][1],last[i][2]],i<3?deep:white)
  // Lamps sit just ahead of the tip. The sign says which way they look.
  const tip=last[0][2]+dir*.03,low=last[1][1]+.12,w=last[1][0]
  for(const s of [-1,1]){
    b.box(s*w*.72,low+.2,tip,.3,.17,.06,0xe8ecec,-dir*WHITE)
    b.box(s*w*.72,low+.02,tip,.26,.09,.06,0x8a1414,-dir*RED)
  }
  b.rod([0,.95,tip-dir*.2],[0,.95,tip+dir*.3],.12,rubber,high?8:5)
}

function build(v:Vehicle,high:boolean){
  const b=batch(),name=lookOf(v),look=looks[name]??looks.Sr3,{shape,inks}=look,{kind}=v
  const loco=kind==='loco',half=v.length/2,gap=.2
  // A cab points along -z. Trains that have one the other way are turned round.
  const ahead=look.nose&&(loco||v.cab)?look.nose.length+gap:gap,behind=loco?ahead:gap
  const from=-half+ahead,to=half-behind
  for(let i=1;i<shape.length;i++)for(const s of [-1,1]){
    const [x,y]=shape[i-1],[u,w]=shape[i]
    b.quad([s*x,y,from],[s*x,y,to],[s*u,w,to],[s*u,w,from],inks[i-1])
  }
  const [low]=shape,roof=shape[shape.length-1][1],edge=shape[3][1]
  b.box(0,low[1]-.02,(from+to)/2,2.9,.12,to-from,under)
  for(const [z,at] of [[from,-1],[to,1]] as const)
    if(at>0&&!loco||at<0&&!(loco||v.cab)){
      // The end wall and the bellows.
      b.quad([-1.55,low[1],z],[1.55,low[1],z],[1.3,roof-.25,z],[-1.3,roof-.25,z],slate)
      b.box(0,2.35,z+at*gap/2,2.3,3,gap,rubber)
    }
  if(ahead>gap)front(b,look,from,-1,high)
  if(behind>gap)front(b,look,to,1,high)
  for(const z of look.bogies)bogie(b,z,loco||kind==='low',high)
  const inside=(z:number,w:number,room=.35)=>z-w/2>from+room&&z+w/2<to-room
  for(const s of [-1,1]){
    const face=panel(b,s,high)
    const window=(z:number,y:number,w:number,h:number,r=.1)=>{
      if(!inside(z,w))return
      face(1.606,z,y,w,h,rubber,0,undefined,r)
      face(1.61,z,y+.04,w-.08,h-.08,white,SALOON,pane as Rect,r*.8)
    }
    if(loco){
      // Grilles, a cab door and its window.
      for(const z of [-3.2,-1.1,1.1,3.2])face(1.606,z,edge-.62,1.5,.42,slate)
      for(const d of [-1,1]){
        const z=d*(half-ahead-.55)
        face(1.604,z,1.2,.72,1.95,pantry)
        face(1.608,z,2.3,.5,.62,0x1b2a33,GLASS,undefined,.08)
      }
      continue
    }
    const upper=name==='deck'||name==='driving',sleeper=kind==='sleeper'&&upper
    for(const z of v.doors){
      // Closed leaves, a little proud of the wall so that the edge shows.
      const y=upper?.58:shape[0][1]+.1,h=upper?2.05:edge-y-.05,w=upper?1.4:.95
      face(1.604,z,y,w+.12,h+.08,rubber,0,undefined,.06)
      for(const d of upper?[-.5,.5]:[0])face(1.608,z+d*w*.5,y+.03,(upper?w/2:w)-.03,h,green,0,undefined,.04)
      for(const d of upper?[-.5,.5]:[0])face(1.612,z+d*w*.5,y+.95,(upper?w/2:w)*.6,h-1.15,0x1b2a33,GLASS,undefined,.07)
    }
    if(upper){
      // Two decks between the bogies, and one level over them.
      if(high||sleeper)for(let z=-5.4;z<5.5;z+=1.8)window(z,1.32,sleeper?.95:1.5,.78)
      else window(0,1.32,12.3,.78,0)
      for(const z of [-11.4,-9.7,9.7,11.4])window(z,2.05,1.15,.78)
      if(high||sleeper)for(let z=-10.8;z<10.9;z+=1.8)window(z,3.28,sleeper?.95:1.5,.8)
      else window(kind==='driving'?1:0,3.28,kind==='driving'?20.5:22.6,.8,0)
    }else if(kind==='low'){
      const z0=from+(v.cab?1.4:.8)
      if(high)for(let z=z0+.8;z<to-1.2;z+=1.72){
        if(v.doors.every(d=>Math.abs(d-z)>1.35))window(z,1.62,1.45,.78,.12)
      }else for(const [a,c] of v.doors[0]<0?[[v.doors[0]+.8,to-.6]]:[[z0,v.doors[0]-.8]])window((a+c)/2,1.62,c-a,.78,0)
      face(1.604,(from+to)/2,1.2,to-from,.09,green)
    }else for(let z=-10;z<10.1;z+=2)window(z,2.05,1.35,.88)
  }
  roofs(b,name,v,roof,high)
  return b.build()
}

/** The entrances on one side while they are open: a lit doorway, and the leaves beside it. */
function opened(v:Vehicle,s:1|-1){
  const b=batch(),name=lookOf(v),upper=name==='deck'||name==='driving',face=panel(b,s,true),{shape}=looks[name]
  const y=upper?.61:shape[0][1]+.13,h=(upper?2.05:shape[3][1]-shape[0][1]-.15)-.06,w=upper?1.4:.95
  for(const z of v.doors){
    // Through the vestibule to the door on the other side.
    face(1.616,z,y,w-.04,h,0x6d675c,STRIP)
    face(1.618,z,y+.14,w*.56,h*.82,deep)
    face(1.62,z,y+h*.42,w*.32,h*.4,0x2a373e)
    face(1.618,z,y,w-.04,.07,0xffca53)
    for(const d of upper?[-1,1]:[1]){
      const leaf=upper?w/2:w
      face(1.655,z+d*(w+leaf)/2,y,leaf-.03,h,green,0,undefined,.04)
      face(1.66,z+d*(w+leaf)/2,y+.92,leaf*.6,h-1.12,0x1b2a33,GLASS,undefined,.07)
    }
  }
  return b.build()
}

function roofs(b:Batch,name:string,v:Vehicle,roof:number,high:boolean){
  if(v.kind==='loco'||name==='Sm3'||name==='Sm6'){
    // One unit or locomotive raises the collector that is further back.
    const out=v.kind==='loco'?-11.6:-14
    if(v.kind==='loco'){
      pantograph(b,-1,true,out)
      pantograph(b,1,false,out)
      for(const z of [-.9,1.1])b.box(0,roof+.12,z,1.5,.26,1.3,slate)
    }else if(!v.cab)for(const z of [-6.5,5.2])b.box(0,roof+.08,z,1.9,.22,3.4,grey)
    return
  }
  if(high)for(const z of [-8.2,0,8.2])b.box(0,roof+.02,z,1.5,.09,2.6,0x7b8286)
  if(high)for(const z of [-11.8,11.8])b.rod([.9,roof-.12,z],[.9,roof+.08,z],.05,steel)
}

export interface Coach {group:T.Group;pose(p:{x:number;y:number;z:number;yaw:number;pitch:number}):void;shadow(on:boolean):void;doors(side:1|-1,open:boolean):void}

/** All trains share these shapes and three paints, for a vehicle whose cab leads, one whose cab trails, and none. */
export function createStock(){
  const shapes=new Map<string,T.BufferGeometry>()
  const paint=([1,-1,0] as const).map(way=>{
    const made=finish({button,paint:printSm5},'','',0)
    made.state.value.set(0,way)
    return made
  })
  const [first]=paint
  for(const {material} of paint.slice(1)){
    material.map?.dispose()
    material.map=first.material.map
  }
  return {
    night(night:number){for(const {state} of paint)state.value.x=night},
    /** end: this vehicle is at the front (1) or the rear (-1) of the train, so its lamps burn. */
    vehicle(v:Vehicle,high:boolean,end:-1|0|1){
      // A Pendolino's doors are on the half of the car that its cab side decides.
      const turned=v.cab<0||v.kind==='low'&&!v.cab&&v.doors[0]>0
      const plain:Vehicle=turned?{...v,cab:v.cab<0?1:0,doors:v.doors.map(z=>-z)}:v
      const key=[v.type,plain.cab,plain.doors.join(),v.length,high].join('/')
      const saved=(id:string,make:()=>T.BufferGeometry)=>{
        const known=shapes.get(id)??make()
        shapes.set(id,known)
        return known
      }
      const shape=saved(key,()=>build(plain,high))
      const way=!end?0:v.kind==='loco'?1:v.cab
      const mesh=new T.Mesh(shape,paint[way===1?0:way===-1?1:2].material),group=new T.Group(),open:Partial<Record<1|-1,T.Mesh>>={}
      mesh.receiveShadow=true
      if(turned)mesh.rotation.y=Math.PI
      group.add(mesh)
      group.rotation.order='YXZ'
      return {group,pose,shadow(on:boolean){mesh.castShadow=on},
        /** side: right (1) or left (-1) of the way it goes. */
        doors(side:1|-1,on:boolean){
          for(const s of [1,-1] as const){
            const want=on&&s===side&&plain.doors.length>0
            if(!want&&!open[s])continue
            const x=turned?-s as 1|-1:s
            if(!open[s]){
              open[s]=new T.Mesh(saved(key+'/open'+x,()=>opened(plain,x)),mesh.material)
              open[s].rotation.y=mesh.rotation.y
              group.add(open[s])
            }
            open[s].visible=want
          }
        }} satisfies Coach
      function pose({x,y,z,yaw,pitch}:Parameters<Coach['pose']>[0]){
        group.position.set(x,y,z)
        group.rotation.set(pitch,yaw,0)
      }
    },
    dispose(){
      for(const shape of shapes.values())shape.dispose()
      first.material.map?.dispose()
      for(const {material} of paint)material.dispose()
    }
  }
}
export type FarStock=ReturnType<typeof createStock>
