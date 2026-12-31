// Long-distance trains, seen from outside. Loaded once one is near.
import {complete,type Work} from '../../core/works.js'
import * as T from 'three'
import {keepDry} from '../../render/dry.js'
import {batch,type Batch,type Rect} from '../commuter/batch.js'
import {cabIn} from '../saloon/cab-glass.js'
import {rubber,slate,steel} from '../commuter/cab.js'
import {GLASS,SALOON,STRIP,finish} from '../commuter/finish.js'
import {bogie,pantograph} from '../commuter/gear.js'
import {panel} from '../commuter/panel.js'
import {curve,faces,front,paint,type Face} from './front.js'
import {curtains,cutlery,dining,numberOf,panes,paper} from './print.js'
import type {Vehicle} from './spec.js'

const {white,leaf,green,deep,grey,roof:cover,skirt,dark}=paint,under=0x33373b
type Half=readonly (readonly [x:number,y:number])[]
interface Look {
  /** The right half of the cross-section, from the lower edge to the middle of the roof. */
  shape:Half
  /** A colour for each strip of it. */
  inks:readonly number[]
  /** Where the wall ends and the roof begins to lean in. */
  edge:number
  bogies:readonly number[]
}
const section=(wide:number,low:number,sill:number,shoulder:number,edge:number,top:number):Half=>
  [[wide-.1,low],[wide,low+.2],[wide,sill],[wide,shoulder],[wide,edge],[wide*.93,edge+.3],[wide*.74,top-.14],[wide*.4,top-.02],[0,top]]
const deckShape=section(1.6,.38,1.2,2.98,4.35,5.22),deckInks=[skirt,skirt,white,grey,grey,cover,cover,cover]
const looks:Readonly<Record<string,Look>>={
  deck:{shape:deckShape,inks:deckInks,edge:4.35,bogies:[-9.9,9.9]},
  driving:{shape:deckShape,inks:deckInks,edge:4.35,bogies:[-9.9,9.9]},
  single:{shape:section(1.6,.62,1.12,3.05,3.35,4.3),inks:[skirt,skirt,white,grey,grey,cover,cover,cover],edge:3.35,bogies:[-9.2,9.2]},
  Sr1:{shape:section(1.5,.8,1.18,1.78,3.3,4.15),inks:[skirt,skirt,green,white,grey,cover,cover,cover],edge:3.3,bogies:[-5.1,5.1]},
  Sr2:{shape:section(1.5,.66,1.05,2.08,3.3,4.25),inks:[skirt,skirt,white,white,grey,cover,cover,cover],edge:3.3,bogies:[-5.5,5.5]},
  Sr3:{shape:section(1.5,.7,1.02,3.02,3.38,4.2),inks:[skirt,skirt,leaf,grey,grey,cover,cover,cover],edge:3.38,bogies:[-4.95,4.95]},
  Sm3:{shape:section(1.46,.56,.88,2.72,2.86,3.95),inks:[skirt,skirt,white,white,white,cover,cover,cover],edge:2.86,bogies:[-9.45,9.45]},
  Sm6:{shape:section(1.48,.56,.92,2.8,2.95,4.05),inks:[skirt,skirt,green,green,green,cover,cover,cover],edge:2.95,bogies:[-9.5,9.5]},
}
/** Which model shows a vehicle. The night trains also have single-deck cars. */
const lookOf=({kind,type}:Vehicle)=>kind==='loco'||kind==='low'?type:kind==='driving'?kind:type==='Rx'||type==='CEmt'?'single':'deck'
/** One leaf that slides out and to the side. */
const doorOf=(name:string)=>name==='deck'||name==='driving'?{y:.58,h:2.06,w:.96}:name==='single'?{y:.98,h:2.1,w:.92}:{y:.74,h:2.02,w:.94}
const LENGTH:Readonly<Record<string,number>>=Object.fromEntries(Object.entries(faces).map(([name,face])=>[name,Math.max(...face.profile.map(([,d])=>d))]))
/** Lamplight in different compartments. */
const lights=[0xffffff,0xf3e2bd,0xffe9c4,0xcfc3a6,0xfff6e2,0xe9d5a6]

/** A lit compartment behind glass with cut corners. The picture keeps its shape in them. */
function pane(b:Batch,s:number,x:number,z:number,y:number,w:number,h:number,ink:number,[u,v,p,q]:Rect,r:number){
  const rows:readonly (readonly [at:number,half:number])[]=r?[[0,w/2-r],[r*.3,w/2-.29*r],[r,w/2],[h-r,w/2],[h-r*.3,w/2-.29*r],[h,w/2-r]]:[[0,w/2],[h,w/2]]
  for(let i=1;i<rows.length;i++){
    const [y0,a]=rows[i-1],[y1,c]=rows[i]
    // One rectangle of the picture and two corners beside it.
    const d=Math.min(a,c),band=(z0:number,z1:number,z2:number,z3:number)=>{
      const left=Math.min(z0,z3),wide=Math.max(z1,z2)-left
      b.quad([s*x,y+y0,z+s*z1],[s*x,y+y0,z+s*z0],[s*x,y+y1,z+s*z3],[s*x,y+y1,z+s*z2],ink,SALOON,
        [u+p*(.5+(left+wide)/w),v+q*(1-y1/h),-p*wide/w,q*(y1-y0)/h])
    }
    band(-d,d,d,-d)
    if(a!==c)for(const t of [-1,1]){
      const inner=t*d,low=t*a,top=t*c
      if(t<0)band(low,inner,inner,top)
      else band(inner,low,top,inner)
    }
  }
}

const faceOf=(v:Vehicle)=>v.kind==='loco'||v.cab?faces[lookOf(v)]??faces.Sr3:undefined
/** How far the front reaches past the body. Buffers are part of the length. */
const reachOf=(v:Vehicle,face:Face)=>(LENGTH[lookOf(v)]??1.2)+(face.buffers?.24:.05)
/** The cab that points along -z. */
export function cabOf(v:Vehicle){
  const face=faceOf(v)
  if(!face)return
  const [desk,top]=face.screen,y=desk+.55
  return {eye:{x:face.aside??0,y,z:reachOf(v,face)-v.length/2-curve(face.profile,y)+1.15},desk,top}
}

function* build(v:Vehicle,high:boolean,which:number):Work<T.BufferGeometry>{
  const b=batch(),name=lookOf(v),look=looks[name]??looks.Sr3,{shape,inks,edge}=look,{kind,type}=v
  const loco=kind==='loco',half=v.length/2,gap=.2
  // A cab points along -z. Trains that have one the other way are turned round.
  const face=faceOf(v),reach=face?reachOf(v,face):gap,ahead=reach,behind=loco?reach:gap
  const from=-half+ahead,to=half-behind,W=shape[1][0],roof=shape[shape.length-1][1]
  const widths=shape.map(([x,h])=>[h,x] as const),wide=(y:number)=>curve(widths,y)
  for(let i=1;i<shape.length;i++)for(const s of [-1,1]){
    const [x,y]=shape[i-1],[u,w]=shape[i]
    b.quad([s*x,y,from],[s*x,y,to],[s*u,w,to],[s*u,w,from],inks[i-1])
  }
  const low=shape[0][1]
  b.box(0,low-.02,(from+to)/2,2.8,.1,to-from,0x24272a)
  if(high&&!loco)for(const [z,l] of kind==='low'?[[-4.6,3.4],[.2,4.2],[5,3]]:name==='single'?[[-4,3],[1,3.6],[5,2]]:[])b.box(0,low-.12,z,2.55,.36,l,under)
  if(loco)b.box(0,.66,0,2.5,.5,3.6,under)
  for(const [z,at] of [[from,-1],[to,1]] as const)
    if(at>0?!loco:!face){
      // The end wall, the door in it and the folds of the bellows.
      b.quad([-W+.06,low,z],[W-.06,low,z],[W*.86,roof-.3,z],[-W*.86,roof-.3,z],slate)
      const top=name==='deck'||name==='driving'?3.05:roof-1
      if(high)for(let k=0;k<4;k++){
        const c=z+at*gap*(k+.5)/4,w=k%2?1.02:.94
        b.box(0,(low+.35+top)/2,c,2*w,top-low-.35,gap/4,k%2?0x1b1d1f:0x2a2d30)
      }else b.box(0,(low+.35+top)/2,z+at*gap/2,1.95,top-low-.35,gap,rubber)
      if(high)for(const s of [-1,1])b.rod([s*.82,1.02,z],[s*.82,1.02,z+at*.17],.13,0x33373b,8)
    }
  if(face){
    yield
    front(b,face,wide,from,-1,high)
    yield
    if(loco)front(b,face,wide,to,1,high)
  }
  for(const z of look.bogies)bogie(b,z,loco||kind==='low',high)
  // Layers on the wall, further apart where the model is seen from far away.
  const on=(n:number)=>W+n*(high?.0035:.02)
  for(const s of [-1,1]){
    yield
    const flat=panel(b,s,high),text=high
    /** A leaning block of colour. */
    const slant=(z0:number,z1:number,y0:number,y1:number,lean:number,ink:number,layer=1)=>{
      const at=(y:number,z:number)=>[s*on(layer),y,Math.max(from,Math.min(to,z))] as const
      b.quad(at(y0,z0),at(y0,z1),at(y1,z1+lean),at(y1,z0+lean),ink)
    }
    const stripe=(z0:number,z1:number,y0:number,y1:number,ink:number)=>flat(on(1),(z0+z1)/2,y0,Math.abs(z1-z0),y1-y0,ink)
    let count=which*3+(s>0?1:0)
    const window=(z:number,y:number,w:number,h:number,r=.13,map:Rect=panes[(count*5+(count>>2))%8])=>{
      if(z-w/2<from+.3||z+w/2>to-.3)return
      const light=lights[(count*7+which)%6]
      // Take as much of the picture as fits, so that nobody is squeezed.
      const [u,q,full,tall]=map,part=Math.min(full,tall*w/h),shown:Rect=[u+(count%2?full-part:0),q,w>3?full:part,tall]
      count++
      flat(on(4),z,y,w,h,dark,0,undefined,r)
      pane(b,s,on(5),z,y+.05,w-.1,h-.1,light,shown,high?r*.8:0)
    }
    const print=(z:number,y:number,w:number,h:number,map:Rect,ink=0xffffff)=>{if(text)flat(on(3),z,y,w,h,ink,0,map)}
    const label=(z:number,y:number,ink=white)=>{print(z,y,1.05,.21,numberOf(type,which),ink)}
    /** A closed leaf with its seal, window and handle. */
    const door=(z:number,ink:number)=>{
      const {y,h,w}=doorOf(name)
      flat(on(4),z,y-.03,w+.1,h+.07,dark,0,undefined,.08)
      flat(on(5),z,y,w,h,ink,0,undefined,.06)
      flat(on(6),z,y+h*.42,.4,h*.46,dark,0,undefined,.18)
      flat(on(7),z,y+h*.42+.05,.31,h*.46-.1,0x1b2a33,GLASS,undefined,.14)
      if(!high)return
      b.rod([s*(W+.05),y+.62,z+w*.36],[s*(W+.05),y+1.24,z+w*.36],.018,steel,5)
      flat(on(6),z,y,w,.05,0xffca53)
      // The button beside it.
      flat(on(4),z-w/2-.2,y+.92,.14,.3,0x2b3135,0,undefined,.04)
      flat(on(5),z-w/2-.2,y+1.05,.08,.08,0x58c46a,0,undefined,.03)
    }
    if(loco){
      locoSide(name,{flat,slant,stripe,on,text,label})
      continue
    }
    if(name==='deck'||name==='driving'){
      const sleeper=kind==='sleeper',diner=kind==='diner',panels=v.doors.length?v.doors:[-7.55,7.55]
      stripe(-5.6,5.6,2.42,2.8,leaf)
      if(!face)stripe(from,-9.3,1.46,1.86,leaf)
      else stripe(from,-9.3,1.45,1.85,leaf)
      stripe(9.3,to,1.46,1.86,leaf)
      for(const z of panels){
        // The green field round the entrance leans towards the end of the car.
        const lean=Math.sign(z)*.95
        slant(z-1.75,z+1.6,1.2,4.32,lean,leaf,2)
        slant(z-1.75+(z>0?2.7:0),z-1.1+(z>0?2.7:0),1.2,4.32,lean,deep,3)
      }
      if(diner){
        slant(-7.2,7.2,1.2,4.32,0,leaf,2)
        print(0,2.38,3.6,.5,dining)
        for(const z of [-11.25,11.25])print(z,2,.72,.9,cutlery,white)
        door(7.55,white)
      }
      for(const z of v.doors)door(z,white)
      if(sleeper){
        for(const z of [-5,-2.5,0,2.5,5])window(z,1.36,.86,.8,.13,curtains[count*3%5?1:0])
        for(let z=-8.6;z<8.7;z+=1.72)window(z,3.14,.62,.9,.15,curtains[count*3%7<3?0:1])
      }else if(high){
        for(let z=-5.19;z<5.3;z+=1.73)window(z,1.33,1.36,.82)
        for(let z=-8.7;z<8.8;z+=1.74)window(z,3.14,1.4,.86)
      }else{
        window(0,1.33,12,.82,0)
        window(0,3.14,18.8,.86,0)
      }
      for(const z of [-10.15,10.15])if(z>from+1.2)window(z,2.02,.62,.86,.18)
      label(10.9,1.225)
      if(high)for(const z of [-10.9,10.9])if(z>from+.8){
        flat(on(4),z,3.3,1.3,.62,0x4a4f53,0,undefined,.03)
        for(let k=0;k<5;k++)flat(on(5),z,3.35+k*.115,1.22,.05,0x23272a)
      }
    }else if(kind==='low'){
      const [z0]=v.doors,plus=name==='Sm6',start=face?from+.2:from
      if(plus){
        // White in the middle, running out into thin lines.
        flat(on(1),1,.92,9,1.9,white)
        if(high)for(let k=0;k<11;k++)for(const d of [-1,1])flat(on(1),1+d*(4.5+(1+k*.22)/2),.96+k*.172,1+k*.22,.07,white)
      }else{
        stripe(start,to,1.12,1.5,leaf)
        slant(z0-1.7,z0+1.6,.88,2.86,z0<0?-.5:.5,leaf,2)
        slant(z0+(z0<0?1.05:-1.7),z0+(z0<0?1.6:-1.15),.88,2.86,z0<0?-.5:.5,deep,3)
      }
      for(const z of v.doors)door(z,white)
      if(face&&high){
        // The driver's own door.
        const z=from+.75
        if(Math.abs(z-z0)>1.4){
          for(const [y,h] of [[.95,.025],[2.72,.025]])flat(on(4),z,y,.72,h,0x59605f)
          for(const d of [-.36,.36])flat(on(4),z+d,.95,.025,1.79,0x59605f)
          b.rod([s*(W+.04),1.3,z+.28],[s*(W+.04),2,z+.28],.015,steel,5)
        }
      }
      if(high)for(let z=from+(face?2.7:1.3);z<to-1.1;z+=1.72){
        if(v.doors.every(d=>Math.abs(d-z)>1.32))window(z,1.66,1.24,.74,.17)
      }else for(const [a,c] of z0<0?[[z0+.8,to-.6]]:[[from+(face?1.9:.8),z0-.8]])window((a+c)/2,1.66,c-a,.74,0)
      label(z0<0?6.8:-6.8,.97,plus?0x7ed29b:white)
    }else{
      stripe(from,to,1.32,1.58,leaf)
      for(const z of [-5.6,5.6])slant(z-1.3,z+1.3,1.12,3.33,z<0?-.8:.8,leaf,2)
      for(const z of v.doors)door(z,green)
      if(kind==='diner'){print(0,1.72,2.6,.36,dining);print(-9.3,2,.7,.9,cutlery)}
      for(let z=-9;z<9.1;z+=2)if(kind!=='diner'||Math.abs(z)>1.5&&z>-9)window(z,2.02,kind==='sleeper'?1.05:1.56,.92,.1,kind==='sleeper'?curtains[count%3?1:0]:undefined)
      label(8.2,1.14)
    }
  }
  yield
  roofs(b,name,v,from,to,roof,edge,high)
  yield
  return b.build()

  function locoSide(name:string,{flat,slant,stripe,on,label}:{flat:ReturnType<typeof panel>;on(n:number):number
    slant(z0:number,z1:number,y0:number,y1:number,lean:number,ink:number,layer?:number):void
    stripe(z0:number,z1:number,y0:number,y1:number,ink:number):void;text:boolean;label(z:number,y:number,ink?:number):void}){
    const cab=(z:number,ink:number,h=2.05)=>{
      // The door to the cab, with its rail.
      flat(on(4),z,1.12,.78,h,0x4b5155,0,undefined,.04)
      flat(on(5),z,1.15,.72,h-.06,ink,0,undefined,.04)
      flat(on(6),z,2.28,.46,.7,dark,0,undefined,.1)
      flat(on(7),z,2.33,.36,.6,0x1b2a33,GLASS,undefined,.08)
    }
    const grille=(z:number,y:number,w:number,h:number)=>{
      flat(on(4),z,y,w,h,0x596064,0,undefined,.02)
      if(high)for(let q=.06;q<h-.03;q+=.11)flat(on(5),z,y+q,w-.08,.045,0x2b3033)
    }
    const a=from+.85,c=to-.85
    if(name==='Sr3'){
      stripe(from,to,1.55,1.82,white)
      slant(-2.6,-.7,1.02,3,1,white,2)
      cab(a+.35,leaf);cab(c-.35,leaf)
      for(let z=-5;z<5.1;z+=2)grille(z,3.06,1.7,.28)
      label(4.6,1.2,leaf)
    }else if(name==='Sr2'){
      stripe(from,to,1.72,2.08,green)
      slant(-3.6,-.4,1.05,3.05,.9,green,2)
      // The pressed ribs of the side walls.
      if(high)for(let y=1.2;y<3;y+=.17)flat(on(3),.3,y,9.6,.025,y>1.7&&y<2.1?0x12803f:0xc9cdcb)
      cab(a,white);cab(c,white)
      grille(0,3.08,12.6,.22)
      label(4.8,1.28)
    }else{
      cab(a,white);cab(c,white)
      for(const z of [-3.4,0,3.4]){
        flat(on(4),z,2.35,.62,.62,0x4b5155,0,undefined,.31)
        flat(on(5),z,2.41,.5,.5,0x1b2a33,GLASS,undefined,.25)
      }
      for(const z of [-1.7,1.7])for(const y of [2.02,2.62])grille(z,y,1.35,.5)
      slant(4,4.7,1.18,3.28,.6,green,2)
      label(-5.3,1.34,green)
    }
  }
}

/** An entrance while it is open: the vestibule, and the leaf beside it. */
function opened(v:Vehicle,s:1|-1){
  const b=batch(),name=lookOf(v),flat=panel(b,s,true),W=looks[name].shape[1][0],{y,h,w}=doorOf(name)
  for(const z of v.doors){
    // Through the vestibule to the door on the other side.
    flat(W+.03,z,y,w,h,0x827862,STRIP)
    flat(W+.033,z,y+.16,w*.6,h*.78,0xd9d8d0)
    flat(W+.036,z,y+h*.44,.32,h*.36,0x2a373e,0,undefined,.12)
    flat(W+.036,z,y+h-.12,w*.8,.05,0xfff3d0,STRIP)
    flat(W+.034,z,y,w,.07,0xffca53)
    // The step comes out under it.
    b.box(s*(W+.09),y-.06,z,.24,.05,w,0x6d7478)
    const side=z<0?1:-1,at=z+side*(w+.03),ink=name==='single'?green:white
    flat(W+.085,at,y,w,h,ink,0,undefined,.06)
    b.quad([s*(W+.03),y,at-side*w/2],[s*(W+.085),y,at-side*w/2],[s*(W+.085),y+h,at-side*w/2],[s*(W+.03),y+h,at-side*w/2],0xb9bdba)
    flat(W+.09,at,y+h*.42,.4,h*.46,dark,0,undefined,.18)
    flat(W+.094,at,y+h*.42+.05,.31,h*.46-.1,0x1b2a33,GLASS,undefined,.14)
  }
  return b.build()
}

function roofs(b:Batch,name:string,v:Vehicle,from:number,to:number,roof:number,edge:number,high:boolean){
  if(v.kind==='loco'){
    pantograph(b,-1,true,-11.6)
    pantograph(b,1,false,-11.6)
    for(const z of [-.9,1.1])b.box(0,roof+.12,z,1.5,.26,1.3,slate)
    if(!high)return
    // The bus bar along the roof on its insulators.
    b.rod([.5,roof+.34,-3.4],[.5,roof+.34,3.4],.02,0xa86a46,5)
    for(const z of [-3,-1.9,1.9,3])b.rod([.5,roof-.02,z],[.5,roof+.33,z],.05,0x7a3f32,6)
    if(name==='Sr1')for(const z of [-2.6,2.6])b.box(-.5,roof+.1,z,.5,.24,1,0x6d7376)
    return
  }
  if(name==='Sm3'||name==='Sm6'){
    // Fairings along both edges, with the coolers between them.
    const a=v.cab?from+2.4:from+.5,c=to-.5
    for(const s of [-1,1]){
      b.box(s*.98,edge+.62,(a+c)/2,.34,.42,c-a,name==='Sm6'?grey:0xaeb3b4)
      if(high)for(let z=a+1.2;z<c-1;z+=2.6)b.box(s*1.155,edge+.62,z,.02,.24,1.9,0x4a4f53)
    }
    if(!v.cab)for(const z of [-6.5,5.2])b.box(0,roof+.05,z,1.5,.22,3.4,cover)
    return
  }
  if(high)for(const z of [-8.2,0,8.2]){
    b.box(0,roof+.02,z,1.5,.09,2.6,0x8a9093)
    for(let k=0;k<4;k++)b.box(0,roof+.07,z-.9+k*.6,1.2,.02,.3,0x565c60)
  }
  if(high)for(const z of [-11.8,11.8])if(z>from)b.rod([.9,roof-.12,z],[.9,roof+.08,z],.05,steel)
}

export interface Coach {group:T.Group;pose(p:{x:number;y:number;z:number;yaw:number;pitch:number}):void;shadow(on:boolean):void;doors(side:1|-1,open:boolean):void}

/** All trains share these shapes and three paints, for a vehicle whose cab leads, one whose cab trails, and none. */
export function createStock(){
  const shapes=new Map<string,T.BufferGeometry>()
  const paints=([1,-1,0] as const).map(way=>{
    const made=finish(paper,'','',0)
    made.state.value.set(0,way)
    return made
  })
  const [first]=paints
  for(const {material} of paints.slice(1)){
    material.map?.dispose()
    material.map=first.material.map
  }
  /** Shapes that will soon be wanted. */
  const makings=new Map<string,{steps:Work<T.BufferGeometry>;dist:number}>()
  function kindOf(v:Vehicle,high:boolean,place:number){
    const which=place%3
    // A Pendolino's doors are on the half of the car that its cab side decides.
    const turned=v.cab<0||v.kind==='low'&&!v.cab&&v.doors[0]>0
    const plain:Vehicle=turned?{...v,cab:v.cab<0?1:0,doors:v.doors.map(z=>-z)}:v
    return {which,turned,plain,key:[v.type,plain.cab,plain.doors.join(),v.length,high,which].join('/')}
  }
  return {
    /** Begin the shape of a vehicle that comes nearer. */
    soon(v:Vehicle,high:boolean,place:number,dist:number){
      const {which,plain,key}=kindOf(v,high,place)
      if(shapes.has(key))return
      const making=makings.get(key)
      if(making)making.dist=dist
      else makings.set(key,{steps:build(plain,high,which),dist})
    },
    /** Carry on with them for some milliseconds of a frame, nearest first. */
    work(pace:number){
      const start=performance.now()
      for(const [key,{steps}] of [...makings].sort(([,a],[,b])=>a.dist-b.dist))for(;;){
        const step=steps.next()
        if(step.done){shapes.set(key,step.value);makings.delete(key)}
        if(performance.now()-start>=pace)return
        if(step.done)break
      }
    },
    night(night:number){for(const {state} of paints)state.value.x=night},
    /** end: this vehicle is at the front (1) or the rear (-1) of the train, so its lamps burn. */
    vehicle(v:Vehicle,high:boolean,end:-1|0|1,place=0){
      const {which,turned,plain,key}=kindOf(v,high,place)
      const saved=(id:string,make:()=>T.BufferGeometry)=>{
        const known=shapes.get(id)??make()
        shapes.set(id,known)
        return known
      }
      const shape=saved(key,()=>complete(makings.get(key)?.steps??build(plain,high,which)))
      makings.delete(key)
      const way=!end?0:v.kind==='loco'?1:v.cab
      const mesh=new T.Mesh(shape,paints[way===1?0:way===-1?1:2].material),group=new T.Group(),open:Partial<Record<1|-1,T.Mesh>>={}
      mesh.receiveShadow=true
      if(turned)mesh.rotation.y=Math.PI
      group.add(mesh)
      const cab=cabOf(plain)
      if(cab)cabIn(group,{...cab,crew:Math.round(v.length*10)+place},end===1)
      group.rotation.order='YXZ'
      keepDry(group,v.length,3.2,5.2)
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
              open[s].receiveShadow=true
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
      for(const {material} of paints)material.dispose()
    }
  }
}
export type FarStock=ReturnType<typeof createStock>
