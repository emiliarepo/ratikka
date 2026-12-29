import {polishedStone,roofLight} from './hall-light.js'
import {stationPrint} from './slabs.js'
import {initialLevel} from '../../render/levels.js'
import {Mesh,MeshBasicMaterial,DoubleSide,BufferAttribute,type Group} from 'three'
import {Batch,group,paint,type Ink,type LinePose,type Point} from '../../render/mesh.js'
import {DrawnSolids} from '../../town/ground/drawn-solids.js'
import type {Berth} from './berths.js'
import {HALL_HIGH as HIGH,HALL_WIDE as WIDE,ROW,drawDial,drawHallBoard,type Departure,type Departures} from './departures.js'
import type {Work} from './ground-cuts.js'
import {shopRooms} from '../parts/passage/shops.js'
import {Batch as Panels} from '../parts/platforms/frame.js'
import {roomLight} from '../../render/room-light.js'
import {eveningOf,hangingSigns} from './pasila-evening.js'
import {moving,type Walker} from './moving-stair.js'
import {besideWells,KIOSK_ROUND,PASILA_BALCONY as UP,PASILA_CEILING as TOP,PASILA_DOORS,PASILA_FIFTH as FIFTH,PASILA_FRONT as FRONT,PASILA_ROW as ROWS,pasilaArms,pasilaBalcony,pasilaBelts,PASILA_SOUTH,pasilaSouth,
  pasilaBenches,pasilaBins,pasilaPlants,pasilaPosters,PLANT,POSTER,pasilaColumns,pasilaCorridor,pasilaHallRoom,pasilaIslands,pasilaKiosks,pasilaClosed,pasilaRooms,pasilaSides,pasilaStreet,pasilaTickets,sideRoom,type Room} from './pasila-plan.js'
import {pasilaShops} from './pasila-shops.js'
import {SHAPE,wideShow} from '../../town/adverts/wide-show.js'
import {adverts} from '../parts/adverts/index.js'
import {glowing,type StationBatch} from './station-batch.js'

type Place=(u:number,v:number,h:number)=>Point
type Face='east'|'west'|'south'|'north'
const [WEST,EAST,,SOUTH]=pasilaHallRoom
/** The walls stand this far in from the towers, whose pillars reach through the edge of the hall. */
const INNER=.38
const pale=0xd9d6ce,white=0xf0eee8,rib=0xaaa59b,black=0x1d2022,dark=0x505256,gold=0xa9793a,cream=0xf2e6cf,steel=0x9da2a4,glass=0x7f98a1

// Long narrow planks of stone lie along the tracks, in broad diagonal bands. One picture covers this much.
const ACROSS=4.8,ALONG=9.6
function repeating(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void){
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const c=canvas.getContext('2d')
  if(!c)throw Error('The floor of Pasila requires a 2D canvas context')
  draw(c)
  return stationPrint(canvas,true)
}
const stone=()=>repeating(512,1024,c=>{
  let seed=7
  const random=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32
  const bands=[88,88,88,116,116,112,92,118]
  for(let i=0;i<16;i++)for(let j=0;j<8;j++){
    const n=bands[j]+random()*9-4.5,y=(j*128+i*64)%1024
    for(const at of y>896?[y,y-1024]:[y]){
      c.fillStyle=`rgb(${Math.round(n*.9)},${Math.round(n*.85)},${Math.round(n*.79)})`
      c.fillRect(i*32,at,32,128)
      c.fillStyle=`rgb(${Math.round(n)},${Math.round(n*.945)},${Math.round(n*.875)})`
      c.fillRect(i*32,at,31,127)
    }
  }
})
/** The fine metal grid under the dark ceilings, a metre square. */
const mesh=()=>repeating(128,128,c=>{
  c.fillStyle='#212426';c.fillRect(0,0,128,128)
  c.fillStyle='#3d4144'
  for(let k=0;k<128;k+=16){c.fillRect(k,0,5,128);c.fillRect(0,k,128,5)}
})

// What the fronts upstairs sell. The real names are trademarks.
const words:[string,string][]=[
  ['KAHVILA · KAFÉ','#e9c77c'],['LEIPOMO · BAGERI','#f2dfb8'],['KUKAT · BLOMMOR','#a9d98f'],
  ['LEHDET · TIDNINGAR','#f5d24a'],['LOUNAS · LUNCH','#ff9d72'],['KIRJAT · BÖCKER','#9cc7ea'],
  ['KENGÄT · SKOR','#e4b4d4'],['MATKALIPUT · BILJETTER','#ffffff']
]
const NAMES=48

/** The shop names and the large departure board share one picture. */
function writing(){
  const canvas=document.createElement('canvas')
  canvas.width=WIDE;canvas.height=HIGH+NAMES*4+ROW
  const c=canvas.getContext('2d')
  if(!c)throw Error('The Pasila board requires a 2D canvas context')
  words.forEach(([name,colour],i)=>{
    const x=i%2*WIDE/2,y=HIGH+Math.floor(i/2)*NAMES
    c.fillStyle='#17191b';c.fillRect(x,y,WIDE/2,NAMES)
    c.fillStyle=colour;c.font='700 34px Arial';c.textAlign='center'
    c.fillText(name,x+WIDE/4,y+36,WIDE/2-24)
  })
  const map=stationPrint(canvas)
  return {map,height:canvas.height,draw(trains:readonly Departure[],clock:number){
    drawDial(c,0,HIGH+NAMES*4,clock)
    drawHallBoard(c,trains)
    map.needsUpdate=true
  }}
}

/**
 * The hall of Pasila above the tracks, from the photographs in docs/ring-stations.md: a high room with a balcony on
 * all sides, shops and lobbies between it and the street, a low passage under it to the trains, and corridors to the outer platforms.
 * `u` runs across the tracks and `v` along them; `top` is the floor.
 */
export function* pasilaHall(root:Group,lights:StationBatch,frame:LinePose,point:Place,top:number,berths:readonly Berth[]):Work<{
  solid:DrawnSolids
  surface:(x:number,z:number,y:number)=>ReturnType<ReturnType<typeof moving>['surface']>,ride:(p:Walker,dt:number)=>void
  reflected:Group['children']
  show:(on:boolean)=>void,update:(clock:number,departures?:Departures)=>void,dispose:()=>void
}>{
  const details=group('Pasilan asemahalli'),m=new Batch(),floor=new Batch(),print=new Batch(),uv:number[]=[]
  const text=writing(),solid=new DrawnSolids(m)
  function box(u:number,v:number,h:number,w:number,d:number,t:number,colour:Ink){
    (colour===glowing?lights.glow:m).axis(frame,u,h,-v,w,t,d,colour)
  }
  /** A box between two heights, over a room or a part of it. */
  const fill=([u0,u1,v0,v1]:Room,h0:number,h1:number,colour:Ink)=>box((u0+u1)/2,(v0+v1)/2,(h0+h1)/2,u1-u0,v1-v0,h1-h0,colour)
  // Seen from below.
  const disc=(u:number,v:number,h:number,r:number,colour:Ink)=>
    (colour===glowing?lights.glow:m).post(point(u,v,h),.01,.01,colour,r,28)
  /** A flat picture facing along the hall or across it. */
  function picture(u:number,v:number,h:number,w:number,t:number,face:Face,[x,y,width,height]:readonly number[]){
    const across=face==='south'?1:face==='north'?-1:0,along=face==='west'?1:face==='east'?-1:0
    const at=(s:number,k:number)=>point(u+across*s*w/2,v+along*s*w/2,h+k*t/2)
    print.quad(at(-1,-1),at(1,-1),at(1,1),at(-1,1),0xffffff)
    const l=x/WIDE,r=(x+width)/WIDE,high=1-y/text.height,low=1-(y+height)/text.height
    uv.push(l,low,r,low,r,high,l,high)
  }
  const name=(u:number,v:number,h:number,w:number,face:Face,trade:number,n=trade%words.length)=>picture(u,v,h,w,w*NAMES*2/WIDE,face,[n%2*WIDE/2,HIGH+Math.floor(n/2)*NAMES,WIDE/2,NAMES])
  /** A pane between posts, with a rail on top. */
  function balustrade(u0:number,v0:number,u1:number,v1:number,h:number){
    const l=Math.hypot(u1-u0,v1-v0),n=Math.max(1,Math.round(l/1.5)),across=Math.abs(u1-u0)>Math.abs(v1-v0)
    box((u0+u1)/2,(v0+v1)/2,h+.07,across?l:.07,across?.07:l,.14,steel)
    box((u0+u1)/2,(v0+v1)/2,h+1.1,across?l:.06,across?.06:l,.05,steel)
    for(let i=0;i<=n;i++)box(u0+(u1-u0)*i/n,v0+(v1-v0)*i/n,h+.55,.035,.035,1.1,steel)
    panes.quad(point(u0,v0,h+.14),point(u1,v1,h+.14),point(u1,v1,h+1.08),point(u0,v0,h+1.08),0x9fb6bc)
  }
  const panes=new Batch(),daylight=new Batch(),grid=new Batch(),screens=new Batch(),weave:number[]=[],film:number[]=[]
  const evening=eveningOf(point,top),guide=hangingSigns()
  /** A dark ceiling of fine metal grid. */
  function ceiling([u0,u1,v0,v1]:Room,h:number){
    grid.quad(point(u0,v0,h),point(u1,v0,h),point(u1,v1,h),point(u0,v1,h),0xffffff)
    weave.push(u0,v0,u1,v0,u1,v1,u0,v1)
  }
  /** A wide lit screen with our own adverts, in a black frame. */
  function screen(u:number,v:number,h:number,w:number,face:Face){
    const t=w*SHAPE,x=face==='west'?-1:face==='east'?1:0,y=face==='south'?1:0
    box(u,v,h,x?.14:w+.16,x?w+.16:.14,t+.16,black)
    const at=(s:number,k:number)=>point(u+x*.08+y*s*w/2,v+y*.08-x*s*w/2,h+k*t/2)
    screens.quad(at(-1,-1),at(1,-1),at(1,1),at(-1,1),0xffffff)
    film.push(0,0,1,0,1,1,0,1)
    lights.lamp(point(u+x*1.2,v+y*1.2,h),7,30)
  }

  // Stone floor of the hall and its arms.
  const paving:number[]=[]
  for(const [u0,u1,v0,v1] of pasilaRooms.flatMap(besideWells)){
    floor.quad(point(u0,v1,top),point(u1,v1,top),point(u1,v0,top),point(u0,v0,top),0xffffff)
    for(const [u,v] of [[u0,v1],[u1,v1],[u1,v0],[u0,v0]])paving.push(u/ACROSS,v/ALONG)
  }
  yield
  // The low rooms: a dark grid for a ceiling, and pale walls.
  const low=37,arms=Object.values(pasilaArms)
  for(const [u0,u1,v0,v1] of arms){
    ceiling([u0,u1,v0,v1],low-.04)
  }
  const lining=(u:number,v0:number,v1:number)=>box(u,(v0+v1)/2,(top+low)/2,.05,v1-v0,low-top,pale)
  const across=(u0:number,u1:number,v:number)=>box((u0+u1)/2,v,(top+low)/2,u1-u0,.05,low-top,pale)
  const {west,east,westWay,eastWay}=pasilaArms
  lining(west[0]+.03,west[2],west[3])
  lining(west[1]-.03,west[2],west[3])
  lining(east[0]+.03,east[2],east[3])
  lining(east[1]-.03,east[2],eastWay[3])
  lining(westWay[0]+.03,westWay[2],westWay[3])
  across(west[0],westWay[0],FRONT-.03)
  // The ways to the outer platforms have a wall in the south, open at the stairs behind it.
  for(const [way,{u}] of [[westWay,pasilaSouth[0]],[eastWay,pasilaSouth[4]]] as const){
    across(way[0],u-1.3,way[3]-.03)
    across(u+1.3,way[1],way[3]-.03)
    box(u,way[3]-.03,(top+2.6+low)/2,2.6,.05,low-top-2.6,pale)
    for(const side of [-1,1])solid.axis(frame,u+side*1.34,(top+low)/2,-(way[3]+PASILA_SOUTH.open)/2,.05,low-top,PASILA_SOUTH.open-way[3]+.8,pale)
    box(u,PASILA_SOUTH.open+.4,(top-2+low)/2,2.7,.05,low-top+2,pale)
  }
  for(const room of pasilaCorridor)fill(room,top,low,pale)
  yield
  // Lifts of the offices and doors stand in the west wall of the corridor, lockers in the other.
  for(const [v,w,colour] of [[-113.6,1.5,steel],[-117.8,1.5,steel],[-123.4,1.1,white],[-129,1.1,white]] as const){
    box(-23.97,v,top+1.12,.08,w,2.24,colour)
    box(-23.9,v,top+2.32,.12,w+.24,.16,dark)
    for(const e of [-1,1])box(-23.9,v+e*(w/2+.06),top+1.12,.12,.12,2.4,dark)
    if(colour===steel)box(-23.91,v,top+1.12,.03,.02,2.2,dark)
  }
  // Each column of lockers has doors of two sizes, with a lock and a small lamp.
  for(const [u,v0,n] of [[-14.88,-113.2,20],[67.6,-112.6,9]])for(let i=0;i<n;i++){
    const v=v0-i*1.02
    solid.axis(frame,u,top+1.06,-v,.56,2.12,1.02,0x141618)
    for(const e of [-.255,.255]){
      let low=.1
      for(const t of (i+(e>0?1:0))%3?[.62,.62,.7]:[.98,.48,.48]){
        box(u-.285,v+e,top+low+t/2,.02,.475,t-.03,0x3b4045)
        box(u-.3,v+e-.17,top+low+t/2,.02,.05,.13,steel)
        box(u-.3,v+e-.17,top+low+t/2+.11,.015,.03,.03,(i*5+t*50|0)%4?0x54c07a:0xd0503c)
        low+=t+.005
      }
    }
    if(i%5===4)yield
  }
  // Screens with the next trains hang over the lockers.
  for(const [u,v] of [[-14.72,-116.5],[-14.72,-119.6],[67.72,-125],[67.72,-116.6]]){
    box(u+.03,v,top+3.35,.1,2.8,2.8*HIGH/WIDE+.1,black)
    picture(u-.04,v,top+3.35,2.7,2.7*HIGH/WIDE,'west',[0,0,WIDE,HIGH])
  }
  // Two lines of light lead to the window at the end of each corridor.
  for(const u of [-22.6,-16,61,66.2])lights.glow.axis(frame,u,low-.17,125,.12,.05,31,glowing)
  for(const u of [-19.3,63.6])for(const v of [-111,-122,-133])lights.lamp(point(u,v,low-.4),11,60)
  // The ways to Tripla and to the bridge are closed doors between two shops.
  for(const side of [-1,1]){
    const [v0,v1]=pasilaClosed,u=side<0?WEST+INNER:EAST-INNER,middle=(v0+v1)/2
    box(u,middle,top+1.5,.08,v1-v0,3,glass)
    for(let i=0;i<=6;i++)box(u-side*.05,v0+(v1-v0)*i/6,top+1.5,.12,.09,3,black)
    for(const h of [.08,1.05,2.4,3])box(u-side*.05,middle,top+h,.1,v1-v0,.1,black)
    box(u,middle,(top+3+UP)/2,.1,v1-v0,UP-top-3,pale)
  }
  yield

  // The balcony runs round the hall. Its underside is the ceiling of the passage to the trains.
  const under=UP-.62
  for(const room of pasilaBalcony){
    const [u0,u1,v0,v1]=room
    fill(room,under+.06,UP-.01,white)
    floor.quad(point(u0,v1,UP),point(u1,v1,UP),point(u1,v0,UP),point(u0,v0,UP),0xffffff)
    for(const [u,v] of [[u0,v1],[u1,v1],[u1,v0],[u0,v0]])paving.push(u/ACROSS,v/ALONG)
    ceiling(room,under)
    yield
  }
  for(const u of [-6,15,25.2,34.2,44.6,54.2])lights.glow.axis(frame,u,under-.12,108.6,.12,.05,13,glowing)
  for(const u of [-6,8,21,34,46,57])lights.lamp(point(u,-108.4,under-.3),10,55)
  yield
  const [[landW0,landW1],[landE0,landE1]]=[pasilaBalcony[3],pasilaBalcony[4]],edge=-101+.05,inner=[pasilaBalcony[1][1]-.05,pasilaBalcony[2][0]+.05]
  for(const [a,b] of [[inner[0],landW0],[landW1,landE0],[landE1,inner[1]]])balustrade(a,edge,b,edge,UP)
  for(const u of inner)balustrade(u,-101,u,-75.05,UP)
  balustrade(inner[0],-74.95,inner[1],-74.95,UP)
  for(const u of [landW0+.05,landW1-.05,landE0+.05,landE1-.05])balustrade(u,-101,u,-97,UP)
  yield
  // Beside the belts the landing ends in a balustrade.
  const {lanes,foot,head}=pasilaBelts
  for(const [a,b,first,last] of [[landW0,landW1,lanes[0].u,lanes[1].u],[landE0,landE1,lanes[2].u,lanes[3].u]]){
    if(first-.76>a)balustrade(a,-97.05,first-.76,-97.05,UP)
    if(last+.76<b)balustrade(last+.76,-97.05,b,-97.05,UP)
  }
  const belts=lanes.map(({u,up},i)=>moving({id:'pasila-parvi-'+i,up},point(u,foot,top),point(u,head,UP),details))
  yield
  // White casings under and beside the belts, cut in slanting faces.
  for(const [a,b] of [[lanes[0].u-.78,lanes[1].u+.78],[lanes[2].u-.78,lanes[3].u+.78]]){
    for(const side of [a,b]){
      m.quad(point(side,foot,top),point(side,head,top),point(side,head,UP-.1),point(side,foot,top+.1),white)
      m.quad(point(side,foot-1.2,top+.4),point(side,head,UP-.35),point(side,head,UP+.1),point(side,foot-1.2,top+.95),0xdedcd6)
    }
    m.quad(point(a,head,top),point(b,head,top),point(b,head,UP-.3),point(a,head,UP-.3),0xe4e2dc)
    // The next flight climbs back over the hall to floor 5, which has no public rooms here.
    const west=a<20,far=west?a-1.9:b+1.9,near=west?a-.1:b+.1,back=-85.6,l=Math.min(far,near),r=Math.max(far,near)
    const climb=(v:number,d=0)=>UP+(v-head)/(back-head)*(FIFTH-UP)+d
    m.quad(point(l,head,climb(head,-1)),point(r,head,climb(head,-1)),point(r,back,climb(back,-1.15)),point(l,back,climb(back,-1.15)),0xdad8d1)
    for(const u of [l,r]){
      m.quad(point(u,head,climb(head,-1)),point(u,back,climb(back,-1.15)),point(u,back,climb(back,1.05)),point(u,head,climb(head,1.05)),white)
      const lean=u===l?-.5:.5
      m.quad(point(u,-91.3,climb(-91.3,-1.07)),point(u,back,climb(back,-1.15)),point(u+lean,back+1.4,FIFTH+.2),point(u,-91.3,climb(-91.3,1.05)),0xe6e4de)
    }
    m.quad(point(l,head,climb(head,-1)),point(r,head,climb(head,-1)),point(r,head,UP+1.05),point(l,head,UP+1.05),white)
    const wall=west?WEST:EAST,bridge:Room=[Math.min(wall,near),Math.max(wall,near),back,-82.6]
    fill(bridge,FIFTH-.5,FIFTH,white)
    for(const v of [bridge[2],bridge[3]])balustrade(west?bridge[0]:r,v,west?l:bridge[1],v,FIFTH)
    balustrade(near,bridge[2],near,bridge[3],FIFTH)
    yield
  }

  // Floor 5 behind its own balustrade: lit fronts with golden panels. Nobody walks there.
  const fifth:readonly Room[]=[[WEST,EAST,FRONT,-107],[WEST,WEST+2.2,-107,ROWS],[EAST-2.2,EAST,-107,ROWS],[WEST+2.2,EAST-2.2,ROWS-2.2,ROWS]]
  for(const room of fifth)fill(room,FIFTH-.5,FIFTH,white)
  balustrade(WEST+2.2,-107,EAST-2.2,-107,FIFTH)
  for(const u of [WEST+2.2,EAST-2.2])balustrade(u,-107,u,ROWS-2.2,FIFTH)
  balustrade(WEST+2.2,ROWS-2.2,EAST-2.2,ROWS-2.2,FIFTH)
  yield
  const facade=(at:(s:number,out:number)=>readonly [number,number],face:Face,length:number,h0:number,h1:number,first:number)=>{
    const flat=face==='south'||face==='north',n=Math.round(length/4.4),step=length/n
    for(let i=0;i<n;i++){
      const s=(i+.5)*step,[u,v]=at(s,0),shop=i%3!==1,[x,y]=at(s,.03)
      box(u,v,(h0+h1)/2,flat?step-.08:.06,flat?.06:step-.08,h1-h0,shop?0x5d5140:i%2?gold:0xb98a48)
      if(!shop){
        // Ribs on the golden panels.
        for(let k=-3;k<=3;k++){
          const [a,b]=at(s+k*step/7.4,.05)
          box(a,b,(h0+h1)/2,.05,.05,h1-h0,0x7c5524)
        }
        continue
      }
      // Lamps under the ceiling light the room behind the glass. Shelves and guests stand dark before it.
      const glow=[[0xb8925e,0xddb47a,0xffecc4],[0xc09a5e,0xecc888,0xfff4d6],[0xa87c50,0xd09a62,0xffdca4]][(first+i)%3]
      for(const [k,[low,high]] of [[.2,1],[1,2.1],[2.1,2.7]].entries())
        evening.lit.axis(frame,x,h0+(low+high)/2,-y,flat?step-.5:.05,high-low,flat?.05:step-.5,glow[k])
      for(let k=0;k<4;k++){
        const j=(first+i)*4+k,[a,b]=at(s+(k-1.5)*(step-.6)/4+.12*(j%3-1),.06),wide=.36+.17*(j*7%4),tall=.65+.24*(j*5%5)
        box(a,b,h0+.2+tall/2,flat?wide:.03,flat?.03:wide,tall,[0x6d4a2c,0x4d3a2c,0x7c5a36][j%3])
      }
      for(const d of [-.5,0,.5]){const [a,b]=at(s+d*(step-.5),.07);box(a,b,h0+1.45,.06,.06,2.6,black)}
      const [a,b]=at(s,.1)
      name(a,b,h0+3.05,Math.min(3.6,step-.6),face,(first+i)%8)
    }
  }
  facade((s,out)=>[WEST+s,-111+out],'south',EAST-WEST,FIFTH,TOP,0)
  yield
  for(const [u,side,face] of [[WEST+INNER+.06,1,'east'],[EAST-INNER-.06,-1,'west']] as const){
    facade((s,out)=>[u+side*out,-111+s],face,ROWS+111,FIFTH,TOP,side>0?3:5)
    yield
    facade((s,out)=>[u+side*out,-101+s],face,ROWS+101,UP,FIFTH-.5,side>0?1:6)
    // The corridors to the outer platforms begin in the north.
    const wall=(side>0?WEST:EAST)+side*(INNER-.1),way=westWay[3]
    box(wall,(FRONT+ROWS)/2,(low+TOP)/2,.03,ROWS-FRONT,TOP-low,pale)
    box(wall,(way+SOUTH)/2,(top+low)/2,.03,SOUTH-way,low-top,pale)
    for(const v of [-104,-92,-80]){
      lights.glow.axis(frame,u+side*1.1,FIFTH-.55,-v,.12,.05,6,glowing)
      lights.lamp(point(u+side*2,v,FIFTH-1),10,50)
    }
    yield
  }
  facade((s,out)=>[WEST+s,-112.2+out],'south',EAST-WEST,UP,FIFTH-.5,2)
  yield
  for(const [h0,h1,first] of [[UP,FIFTH-.5,4],[FIFTH,TOP,1]])facade((s,out)=>[EAST-s,ROWS-out],'north',EAST-WEST,h0,h1,first)
  // The lobbies and shops below have the same dark ceiling as the passage.
  ceiling([WEST,EAST,ROWS,SOUTH],under)
  for(const door of PASILA_DOORS)for(const v of [-69.4,-64.6])lights.lamp(point(door,v,under-.3),9,46)
  for(const door of PASILA_DOORS)for(const e of [-1.9,1.9])lights.glow.axis(frame,door+e,under-.12,66.6,.12,.05,7,glowing)
  yield

  // The dark ceiling with scattered lines of light, round a skylight in a white well.
  const well:Room=[12.5,36.5,-96,-77]
  for(const room of [[WEST,EAST,FRONT,well[2]],[WEST,EAST,well[3],ROWS],[WEST,well[0],well[2],well[3]],[well[1],EAST,well[2],well[3]]] as const)ceiling(room,TOP)
  yield
  for(const [u,v,w,d] of [[well[0],-86.5,.2,19],[well[1],-86.5,.2,19],[24.5,well[2],24,.2],[24.5,well[3],24,.2]])box(u,v,TOP+1.1,w,d,2.6,white)
  daylight.axis(frame,24.5,TOP+2.45,86.5,23.8,.05,18.8,0xffffff)
  for(const u of [18.5,24.5,30.5])box(u,-86.5,TOP+2.3,.12,18.8,.14,white)
  for(const v of [-91.5,-86.5,-81.5])box(24.5,v,TOP+2.3,23.8,.12,.14,white)
  for(const u of [18,31])for(const v of [-91,-82])lights.lamp(point(u,v,TOP+.4),18,130)
  yield
  for(let j=0;j<6;j++)for(let i=0;i<6;i++){
    const u=-5+i*11.6+(j%2)*4,v=-74.4-j*6.4,turn=(i*2+j)%3-1
    if(u>well[0]-3&&u<well[1]+3&&v<well[3]+3||Math.abs(u-24.2)>33)continue
    lights.glow.beam(point(u-turn*1.8,v-2.6,TOP-.16),point(u+turn*1.8,v+2.6,TOP-.16),.12,.05,glowing)
    if(j%2)lights.lamp(point(u,v,TOP-.5),15,110)
  }
  yield
  // A glass wall high over the balcony, seen from inside.
  {
    const v=FRONT+.3,h0=UP
    daylight.axis(frame,(WEST+EAST)/2,(h0+TOP)/2,-v,EAST-WEST,TOP-h0,.05,0xb4c4c9)
    for(let i=0;i<=17;i++)box(WEST+(EAST-WEST)*i/17,v+.12,(h0+TOP)/2,.12,.22,TOP-h0,dark)
    for(const h of [h0+.1,h0+3.6])box((WEST+EAST)/2,v+.1,h,EAST-WEST,.18,.16,dark)
  }
  yield
  // Columns rise past the balcony.
  for(const [u,v] of pasilaColumns){
    m.post(point(u,v,top),.36,TOP-top,pale,.36,18)
    m.post(point(u,v,top),.4,.16,steel,.4,18)
  }

  // Shops. Lit rooms stand behind glass, under a name.
  const art=new Panels(q=>q),shops=shopRooms(top,under-top,!initialLevel.compact,2.5)
  const plan=([u,v]:readonly [number,number]):[number,number]=>{const [x,,z]=point(u,v,0);return [x,z]}
  for(const room of pasilaShops){
    shops.add({...room,front:room.front.map(plan),back:room.back.map(plan)})
    room.front.slice(1).forEach(([u1,v1],i)=>{
      const [u0,v0]=room.front[i],across=v0===v1,l=Math.hypot(u1-u0,v1-v0)
      box((u0+u1)/2,(v0+v1)/2,(top+3+under)/2,across?l+.1:.1,across?.1:l+.1,under-top-3,black)
      lights.lamp(point((u0+u1)/2,(v0+v1)/2,top+3),7,l>8?40:16)
      if(across)evening.spill((u0+u1)/2,(v0+v1)/2+(v0<ROWS?1.1:-1.1),l*.62,2.3)
    })
  }
  for(const shop of pasilaSides){
    const [u0,u1,v0,v1]=sideRoom(shop),{side}=shop,front=side<0?u1:u0
    // Stone columns with upright ribs stand at both ends.
    for(const e of [v0,v1]){
      const u=front-side*.05
      solid.axis(frame,u,(top+under)/2,-e,.5,under-top,.6,pale)
      for(const d of [-.18,0,.18])box(u-side*.26,e+d,(top+under)/2,.03,.08,under-top,rib)
    }
    if(v1>ROWS)for(const v of [v0,v1])box((u0+u1)/2,v,(top+under)/2,u1-u0,.08,under-top,pale)
  }
  // Ribbed stone between the shops towards the street, and walls to the lobbies at both ends.
  for(const [u0,u1,v0,v1] of pasilaStreet){
    for(const u of u1>50?[u0,u1]:[u0]){
      box(u,v0+.06,(top+under)/2,.5,.42,under-top,pale)
      for(const d of [-.16,0,.16])box(u+d,v0-.16,(top+under)/2,.07,.03,under-top,rib)
    }
    for(const u of [u0,u1])if(u<3||u>50)box(u,(v0+v1)/2,(top+under)/2,.12,v1-v0,under-top,pale)
  }
  yield
  // Round kiosks under wide dishes on one leg.
  for(const [i,[u,v]] of pasilaKiosks.entries()){
    const cloth=[0x3d9c94,0xd9d2c4][i]
    m.post(point(u,v,top),KIOSK_ROUND-.05,1.05,cloth,KIOSK_ROUND-.05,28)
    if(!i)for(let k=0;k<44;k++){
      // Lit slanting stripes round the counter.
      const at=(j:number,h:number)=>point(u+KIOSK_ROUND*Math.sin(j*Math.PI/22),v+KIOSK_ROUND*Math.cos(j*Math.PI/22),top+h)
      evening.lit.quad(at(k,.3),at(k+1,.3),at(k+1.7,.98),at(k+.7,.98),k%2?0x5fd3dc:0xe6feff)
    }
    evening.spill(u,v,7.4,7.4)
    m.post(point(u,v,top+1.05),KIOSK_ROUND+.15,.04,cream,1.7,28)
    m.post(point(u,v,top+1.1),.42,2.5,white,.5,18)
    // Lamps light the dish from below, most of all near its leg.
    for(const [low,high,r,far,colour] of [[3,3.18,.9,1.6,0xffedc4],[3.18,3.35,1.6,2.4,0xfae0ac],[3.35,3.56,2.4,3.3,0xefcf97],[3.56,3.77,3.3,4.2,0xe0bc82]] as const)
      evening.lit.post(point(u,v,top+low),r,high-low,colour,far,32)
    m.post(point(u,v,top+3.77),4.2,.14,0xe9e6dd,4.2,32)
    m.post(point(u,v,top+3.9),4.1,.02,0x59684a,.2,24)
    // Plants grow on the dish, as the balcony sees it.
    for(let k=0;k<16;k++){
      const a=k*2.4,r=.8+(k*7%11)/11*2.9
      const x=u+r*Math.cos(a),y=v+r*Math.sin(a),green=[0x4d6b3c,0x668a4c,0x3f5c38][k%3],wide=.3+.09*(k%4),tall=.16+.07*(k%3)
      m.post(point(x,y,top+3.9),wide*.7,tall,green,wide,8)
      m.post(point(x,y,top+3.9+tall),wide,tall*1.3,green,wide*.35,8)
    }
    // A band of light runs round the counter.
    lights.glow.post(point(u,v,top+.16),KIOSK_ROUND-.02,.08,glowing,KIOSK_ROUND-.02,28)
    lights.glow.post(point(u,v,top+2.92),1.2,.04,glowing,1.2,28)
    lights.lamp(point(u,v,top+2.8),10,60)
    for(let k=0;k<9;k++){
      const a=k*Math.PI*2/9
      m.post(point(u+1.95*Math.cos(a),v+1.95*Math.sin(a),top+1.12),.13,.2+.1*(k%3),[0xc25b45,0xd9b04c,0x7aa06a][k%3],.1,8)
    }
    yield
  }
  // The large departure board with its clock hangs before the balcony.
  const bu=24.2,bv=-100.6,bh=top+6.1,bw=8.6,bt=bw*HIGH/WIDE
  box(bu,bv,bh,bw+2.9,.3,bt+.24,black)
  for(const u of [-1,1])box(bu+u*(bw/2+.7),bv,(bh+bt/2+TOP)/2,.07,.07,TOP-bh-bt/2,black)
  picture(bu-1.25,bv+.16,bh,bw,bt,'south',[0,0,WIDE,HIGH])
  picture(bu+bw/2+.05,bv+.16,bh,1.7,1.7,'south',[0,HIGH+NAMES*4,ROW,ROW])
  yield
  // The guiding strips run from the street through the two wide ways.
  for(const [u,door] of [[14.4,PASILA_DOORS[0]],[35,PASILA_DOORS[1]]]){
    box(door,-70.5,top+.012,.2,15,.024,steel)
    box((door+u)/2,-78,top+.016,Math.abs(u-door)+.2,.2,.024,steel)
    box(u,-93.3,top+.012,.2,30.2,.024,steel)
  }
  // Long dark benches, and ticket machines beside the way to the street.
  for(const [u,v] of pasilaBenches){
    box(u,v,top+.24,.66,4.6,.36,dark)
    box(u,v,top+.45,.76,4.8,.09,0x6a6c70)
  }
  for(const [from,,,front] of pasilaTickets)for(let i=0;i<4;i++){
    const u=from+.55+i*1.17
    box(u,front-.4,top+1,.86,.62,2,0x2f7d56)
    // A lit screen with its heading and three choices, and a lit band over it.
    evening.lit.axis(frame,u,top+1.4,-(front-.07),.6,.46,.05,0xd3eef2)
    evening.lit.axis(frame,u,top+1.58,-(front-.04),.56,.07,.01,0x1f8a5c)
    for(const h of [1.47,1.36,1.25])evening.lit.axis(frame,u,top+h,-(front-.04),.46,.07,.01,0x7fb8c4)
    evening.lit.axis(frame,u,top+1.83,-(front-.08),.74,.16,.02,0x5fd39a)
    box(u,front-.07,top+.86,.5,.05,.16,0x15382a)
    box(u,front-.4,top+2.02,.9,.66,.05,white)
  }
  for(const [u,v] of pasilaPlants){
    m.post(point(u,v,top),PLANT-.12,.62,0x4a4d50,PLANT,20)
    m.post(point(u,v,top+.6),PLANT-.06,.03,0x3a2f26,.1,20)
    // Long leaves bend out from the middle. The outer ones hang lower.
    for(let k=0;k<34;k++){
      const a=k*2.4,far=k/34,c=Math.cos(a),d=Math.sin(a),reach=.18+.62*far,tall=1.55-.75*far+.12*(k%3),green=[0x4d6b3c,0x5f8145,0x3f5c38,0x71945a][k%4]
      const at=(t:number,wide:number)=>{
        const r=.05+reach*t*t,h=top+.62+tall*(t-.38*t*t*t*(1+far))
        return point(u+c*r-d*wide,v+d*r+c*wide,h)
      }
      const wide=[.012,.055,.075,.05,.004]
      for(let i=0;i<4;i++){
        const [p,q,r,o]=[at(i/4,-wide[i]),at(i/4,wide[i]),at((i+1)/4,wide[i+1]),at((i+1)/4,-wide[i+1])]
        m.quad(p,q,r,o,green)
        m.quad(o,r,q,p,green)
      }
    }
  }
  for(const [u,v] of pasilaBins){
    m.post(point(u,v,top),.23,.92,0x8c9194,.23,16)
    m.post(point(u,v,top+.92),.24,.05,black,.2,16)
  }
  yield
  // Posters stand back to back in lit cases on the floor.
  const posters=adverts(q=>q,'1'),wide=POSTER.wide-.12,high=wide*1.5
  for(const [u,v] of pasilaPosters){
    box(u,v,top+.14,POSTER.wide-.2,POSTER.deep-.06,.28,black)
    box(u,v,top+.28+(high+.16)/2,POSTER.wide,POSTER.deep,high+.16,0x24282b)
    for(const way of [-1,1]){
      const y=v+way*(POSTER.deep/2+.012)
      posters.frame(point(u-way*wide/2,y,top+.36),point(u+way*wide/2,y,top+.36),high)
      lights.lamp(point(u,v+way*.8,top+1.4),4,14)
    }
  }
  // Wide screens hang over the shops: small ones on the way to the trains, large ones before floor 5.
  for(const [u0,u1,,v] of pasilaIslands)screen((u0+u1)/2,v+.06,top+3.44,Math.min(u1-u0-.3,3.1),'south')
  for(const side of [-1,1])screen(side<0?WEST+2.3:EAST-2.3,-77.6,FIFTH+.35,8.8,side<0?'east':'west')
  yield
  for(const u of [7.4,41]){
    const h=top+5.6
    box(u,-80.2,h,guide.width+.12,.12,guide.height+.12,black)
    for(const side of [-2.2,2.2])box(u+side,-80.2,(h+guide.height/2+TOP)/2,.06,.06,TOP-h-guide.height/2,dark)
    guide.add(point,u,-80.2,h)
  }
  // The wall to the street is glass on a low base.
  const half=2.8,[doorW,doorE]=PASILA_DOORS
  for(const [a,b] of [[WEST,doorW-half],[doorW+half,2.4],[doorE+half,EAST]]){
    const w=b-a,n=Math.round(w/2.6)
    box((a+b)/2,-62.12,top+.4,w,.24,.8,pale)
    daylight.axis(frame,(a+b)/2,(top+.8+37.6)/2,62.1,w,36.8-top,.05,0x9fb0b6)
    for(let i=0;i<=n;i++)box(a+w*i/n,-62.2,(top+37.6)/2,.1,.2,37.6-top,dark)
    for(const h of [35.3,37.5])box((a+b)/2,-62.2,h,w,.18,.14,dark)
  }
  for(const u of PASILA_DOORS)box(u,-62.1,(36.2+37.6)/2,5.6,.2,1.4,pale)
  // Copper surrounds at the two street doors, in a wall of glass and stone.
  for(const u of PASILA_DOORS){
    for(const e of [-1,1])box(u+e*2.35,-62.6,top+1.9,.9,.5,3.8,gold)
    box(u,-62.6,top+4.05,5.6,.5,.55,gold)
  }
  yield
  const sky=new MeshBasicMaterial({vertexColors:true}),tiles=stone()
  const [x,,z]=point((well[0]+well[1])/2,(well[2]+well[3])/2,TOP)
  const daylightFromRoof=initialLevel.stations==='high'?roofLight([-frame.tz,frame.tx],[x,z],TOP,well,sky.color):undefined
  const plain=roomLight(paint(),48,.52,3,.2,daylightFromRoof)
  const tiled=roomLight(paint({map:tiles}),48,.52,3,.2,daylightFromRoof?light=>{
    daylightFromRoof(light)
    light.directSpecular.addAssign(polishedStone(tiles,top))
  }:undefined)
  const clear=roomLight(paint({transparent:true,opacity:.2,depthWrite:false}),48),ink=new MeshBasicMaterial({map:text.map})
  m.add(details,plain,'Pasilan halli')
  const pavement=floor.add(details,tiled,'Pasilan lattia')
  pavement?.geometry.setAttribute('uv',new BufferAttribute(new Float32Array(paving),2))
  yield
  panes.add(details,clear,'Pasilan lasit')
  daylight.add(details,sky,'Pasilan taivas')
  print.add(details,ink,'Pasilan kyltit')?.geometry.setAttribute('uv',new BufferAttribute(new Float32Array(uv),2))
  const mats={grid:mesh(),film:wideShow()},ceilings=new MeshBasicMaterial({map:mats.grid,vertexColors:true,side:DoubleSide})
  grid.add(details,ceilings,'Pasilan alakatto')?.geometry.setAttribute('uv',new BufferAttribute(new Float32Array(weave),2))
  screens.add(details,mats.film.material,'Pasilan näytöt')?.geometry.setAttribute('uv',new BufferAttribute(new Float32Array(film),2))
  yield
  const paper=posters.finishing(details)
  let hung=paper.next()
  for(;!hung.done;hung=paper.next())yield
  const release=[hung.value]
  release.push(shops.solid(art,details),art.finish(details))
  yield
  const rooms=details.children.length
  const lit=shops.finishing(details)
  let behind=lit.next()
  for(;!behind.done;behind=lit.next())yield
  release.push(behind.value)
  evening.follow([plain,tiled],details.children.slice(rooms).flatMap(o=>o instanceof Mesh&&o.material instanceof MeshBasicMaterial?[o.material]:[]))
  evening.finish(details)
  guide.finish(details)
  root.add(details)
  let minute=-1,source:Departures|undefined
  return {
    solid,reflected:details.children.filter(child=>child!==pavement),
    surface(x,z,y){
      for(const belt of belts){
        const hit=belt.surface(x,z,y)
        if(hit)return hit
      }
      return undefined
    },
    ride(p,dt){for(const belt of belts)belt.ride(p,dt)},
    show(on){details.visible=on},
    update(clock,departures){
      if(details.visible)mats.film.update(clock,0)
      for(const belt of belts)belt.bank.update(clock)
      // Bright by day, deep blue in the evening.
      const day=Math.max(0,Math.min(1,(5.5-Math.abs((clock/3600+24)%24-12.8)+3)/3))
      evening.update(day)
      ceilings.color.setScalar(.8+.2*day)
      sky.color.setRGB(.022+.748*day,.036+.804*day,.095+.785*day)
      const now=Math.floor(clock/60)
      if(now===minute&&departures===source)return
      minute=now;source=departures
      text.draw(berths.flatMap(berth=>departures?.(berth,clock,3)??[]).sort((a,b)=>a.scheduled-b.scheduled),clock)
    },
    dispose(){
      for(const belt of belts)belt.bank.dispose()
      for(const free of release)free()
      mats.film.dispose()
      evening.dispose()
      guide.dispose()
      for(const item of [mats.grid,ceilings,sky,plain,tiled,tiles,clear,ink,text.map])item.dispose()
    }}
}
