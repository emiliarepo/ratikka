import type {Batch,Point} from '../stations/frame.js'
import type {HallBatches,TicketHall} from '../passage/hall.js'
import {KOIVUSAARI,LAUTTASAARI,RUOHOLAHTI} from './layout.js'
import type {WestPanels} from './panels.js'
import {harbourMouth,harbourWall} from './junction.js'
import {westRoof} from './ceiling.js'

const sides=[-1,1]
const frame=0x32353a,aluminium=0xb3b6b5,white=0xfaffff,hsl=0x007abc

// Rising bell-shaped cap of the Lauttis rotunda. Keep this asymmetric wing
// over the bank recessed from the rectangular shopping-centre ceiling.
function trumpet(batch:Batch,x:number,z:number,high:boolean,H:number){
  const n=high?36:20
  const rim=(i:number,y:number,r:number):Point=>[x+r*Math.cos(i*2*Math.PI/n),y,z+r*Math.sin(i*2*Math.PI/n)]
  const levels=[[0,.38],[.16,.38],[.17,.325],[2.67,.325],[2.93,.36],[3.16,.43],[3.42,.59],
    [3.62,.84],[3.79,1.21],[3.89,1.86],[3.97,2.4],[4.02,2.75],[H,2.75]]
  for(let i=0;i<n;i++)for(let j=1;j<levels.length;j++){
    const [y,r]=levels[j-1],[t,u]=levels[j]
    const lit=.72+.32*Math.cos(2*Math.PI*i/n+.8)
    batch.quad(rim(i,y,r),rim(i+1,y,r),rim(i+1,t,u),rim(i,t,u),
      j<3?aluminium:0xf2eee4,[lit*.93,lit*.93,lit,lit])
  }
}

function steelPost(batch:Batch,s:number,z:number,r:number,H:number,high:boolean){
  const n=high?24:12
  const p=(j:number,y:number,w:number):Point=>[s+w*Math.cos(j*2*Math.PI/n),y,z+w*Math.sin(j*2*Math.PI/n)]
  for(let i=0;i<n;i++){
    const lit=(k:number)=>.37+.7*Math.cos(4*k*Math.PI/n)**6+.12*Math.sin(2*k*Math.PI/n)
    const l=lit(i),m=lit(i+1)
    for(const [a,b,d] of [[0,H,r],[0,.069,r+.018],[H-.082,H,r+.008]]){
      batch.quad(p(i,a,d),p(i+1,a,d),p(i+1,b,d),p(i,b,d),d>r?aluminium:0xa09d9b,[l,m,m*.79,l*.79])
    }
    if(H>2&&high){
      // Soft vertical reflection of the six cross-lights and the pale floor.
      const tone=(k:number,j:number)=>.31+.46*lit(k)+
        .51*(Math.cos(2*k*Math.PI/n+j*.38)**8)*Math.cos(.54*j)**4
      for(let j=0;j<12;j++){
        const a=.069+(H-.15)*j/12,b=.069+(H-.15)*(j+1)/12
        batch.quad(p(i,a,r+.004),p(i+1,a,r+.004),p(i+1,b,r+.004),p(i,b,r+.004),
          0xaaa9ad,[tone(i,j),tone(i+1,j),tone(i+1,j+1),tone(i,j+1)])
      }
    }
    if(H>2)for(const y of [1.32,2.41]){
      batch.quad(p(i,y,r+.008),p(i+1,y,r+.008),p(i+1,y+.043,r+.008),p(i,y+.043,r+.008),0x6f6b6b)
    }
  }
}

function floor(hall:TicketHall,{plain,tiles}:HallBatches,high:boolean){
  const {start:a,end:b,stationId:id,halfWidth:W}=hall
  const sea=id===KOIVUSAARI,harbour=id===RUOHOLAHTI
  const n=high?32:22,m=high?24:16
  // Tile joints remain continuous through pools of light. Contact shadows
  // follow the *collidable* machine, reader and shaft positions.
  const light=(s:number,d:number)=>{
    const rim=Math.min(1,Math.min(W-Math.abs(d),s-a+.22,b-s+.22)/1.22)
    const line=harbour?Math.sin(6*Math.PI*(s-a)/(b-a))**6:0
    const glaze=sea?Math.max(0,-d/W)*.42:harbour?-.09:.045
    let l=.43+rim*.45+glaze+.33*line+Math.max(0,1-(b-s)/3)*.14
    if(!harbour)l+=.24*Math.max(0,1-(d+W)/4)*Math.cos((s-a)*Math.PI*9/(b-a))**2
    for(const o of hall.obstacles){
      const dx=Math.abs(o.s-s)-o.halfS,dz=Math.abs(o.offset-d)-o.halfOffset
      l*=1-.56*Math.max(0,1-Math.hypot(Math.max(0,dx),Math.max(0,dz))/.87)
    }
    return l
  }
  const stops=Array.from({length:n+1},(_,i)=>a+(b-a)*i/n)
  if(harbour)stops.push(a+harbourMouth.corner)
  stops.sort((a,b)=>a-b)
  for(let i=0;i<stops.length-1;i++){
    const s=stops[i],t=stops[i+1]
    if(t-s<1e-8)continue
    const width=harbour?W+harbourWall(a,(s+t)/2,W):2*W
    for(let j=0;j<m;j++){
      const u=-W+width*j/m,v=-W+width*(j+1)/m
      tiles.quad([s,0,u],[s,0,v],[t,0,v],[t,0,u],hall.floorTint,
        [light(s,u),light(s,v),light(t,v),light(t,u)],.5,(t-s)/3.2,(s-a)/3.2)
    }
  }
  const gate=hall.fixtures.find(o=>o.kind==='reader')!.s
  const color=harbour?0xd4b36b:sea?0xd6c385:0x5d5c59
  for(const z of [-3.61,3.61]){
    const x=gate-.37
    plain.quad([x,.005,z],[b,.005,z],[b,.005,z+.124],[x,.005,z+.124],color)
  }
  plain.quad([gate-.37,.005,-3.61],[gate-.37,.005,3.73],[gate-.23,.005,3.73],[gate-.23,.005,-3.61],color)
}

function walls(hall:TicketHall,plain:Batch,skin:WestPanels){
  const {start:a,end:b,halfWidth:W,ceiling:H,stationId:id}=hall
  const sea=id===KOIVUSAARI,harbour=id===RUOHOLAHTI,mall=id===LAUTTASAARI&&hall.activeExit==='B'
  const box=plain.box.bind(plain),span=b-a,n=Math.round(span/1.49)
  for(const side of sides){
    const glazed=side===-1&&(harbour||sea||mall)
    const stops=Array.from({length:n+1},(_,i)=>a+i*span/n)
    const low=a+harbourMouth.centre-harbourMouth.half,high=a+harbourMouth.centre+harbourMouth.half
    if(harbour&&side>0)stops.push(low,high,a+harbourMouth.corner)
    stops.sort((a,b)=>a-b)
    for(let i=0;i<stops.length-1;i++){
      const s=stops[i],t=stops[i+1],m=(s+t)/2
      if(t-s<1e-8)continue
      const d=side>0&&harbour?harbourWall(a,m,W):side*W
      if(harbour&&side>0&&m>low&&m<high){
        // Do not span the B vestibule: its floor and jamb are shared by
        // players coming from either street. Overhead return stays solid.
        const h=harbourMouth.height
        plain.quad([s,h,d],[t,h,d],[t,H,d],[s,H,d],0x383c42)
        continue
      }
      const pane=glazed&&(harbour||!mall||i>2)
      const h=sea?4.7:harbour?H-.26:H-.1
      if(pane){
        // The curb, transom and rectangular top panes are individual pieces;
        // the horizon continues across them even around the rotunda return.
        const u=(i-(mall?3:0))/(n-(mall?3:0)),v=(i+1-(mall?3:0))/(n-(mall?3:0))
        const key=harbour?'glass':'view',tint=harbour?0xb7afac:sea?0xf1f6fc:0xf2f7f9
        skin.panel(key,[s,.18,d],[t,.18,d],[t,h,d],[s,h,d],tint,
          harbour?[.43,.42,.67,.64]:[.86,.75,1.1,1.1],[u,v,0,1])
        for(const y of [.14,harbour?2.16:2.86,h-.08])
          box((s+t)/2,y,d+.041,t-s,.074,.115,harbour?0x46494f:aluminium)
        box(s,.07,d+.038,.073,h-.06,.127,harbour?0x46494f:aluminium)
        box((s+t)/2,0,d+.014,t-s,.182,.123,steelFoot)
        plain.quad([s,h,d],[t,h,d],[t,H,d],[s,H,d],harbour?frame:white)
      }else{
        box((s+t)/2,.001,d-side*.017,t-s,.111,.063,steelFoot)
        const key=sea?'slate':'tile'
        const face=(x:number,y:number):Point=>[x,y,d]
        for(let j=0;j<2;j++){
          const l=.11+j*(H-.11)/2,r=.11+(j+1)*(H-.11)/2
          const glow=sea||!harbour?1.14:.96
          skin.panel(key,face(s,l),face(t,l),face(t,r),face(s,r),sea?0xd4d8df:white,
            j?[glow,glow,.76,.73]:[.68,.74,glow,glow],[0,.5,0,1])
        }
        if(!harbour&&!sea)box(s,.115,d-side*.01,.012,H-.12,.016,0x93989b)
      }
    }
    if(harbour&&side>0){
      const corner=a+harbourMouth.corner,z=W-.026,span=b-corner
      const d=harbourMouth.side,h=harbourMouth.height
      skin.panel('tile',[corner,0,d],[corner,0,W],[corner,H,W],[corner,H,d],0xf3f1eb)
      for(const s of [low,high]){
        box(s,0,d,.12,h,.16,0x44484c)
        box(s+.031,.026,d-.046,.047,h-.14,.035,aluminium)
      }
      box((low+high)/2,h,d,high-low+.12,.14,.15,0x3c4047)
      box((corner+b)/2,2.54,z,span,.22,.034,0xe5211d)
      box((corner+b)/2,2.34,z,span,.2,.034,0xfffcf6)
      for(let j=0;j<2;j++){
        const s=corner+.19+(span-.38)*j/2,t=s+(span-.38)/2
        skin.panel('blade',[t,2.347,z-.022],[s,2.347,z-.022],[s,2.75,z-.022],[t,2.75,z-.022])
      }
    }
  }
  // Returns do not span the public opening. The upper end of a new bank
  // inherits the ceiling of its hall, rather than punching a second lintel.
  for(const s of [a,b]){
    const wide=s===b||id===LAUTTASAARI&&!mall
    const l=wide?-3.8:-1.8,r=wide?2.16:1.8
    for(const [u,v] of [[-W,l],[r,harbour&&s===a?harbourMouth.side:W]]){
      const key=s===a&&(harbour||mall||sea)?'glass':sea?'slate':'tile'
      skin.panel(key,[s,0,u],[s,0,v],[s,H,v],[s,H,u],0xffffff,[.42,.66,1,.76])
      if(s===a&&key==='glass'){
        for(let j=0;j<4;j++)box(s+.04,.03,u+(v-u)*j/4,.077,H-.03,.068,frame)
        box(s+.05,.072,(u+v)/2,.073,.147,v-u,aluminium)
        box(s+.05,2.42,(u+v)/2,.073,.081,v-u,frame)
      }
    }
    const opening=s===a||!sea&&!harbour&&!mall?3.88:H-(sea?.15:0)
    const corners=wide?[[l,opening],[r,opening]]:[[l,2.95],[-1.21,3.54],[1.21,3.54],[r,2.95]]
    for(let i=1;i<corners.length;i++){
      const [u,y]=corners[i-1],[v,t]=corners[i]
      if(y!==H||t!==H)plain.quad([s,y,u],[s,H,u],[s,H,v],[s,t,v],frame)
    }
  }
}
const steelFoot=0x66696d

function liftPair(hall:TicketHall,batch:Batch,skin:WestPanels){
  const {end:b,stationId:id}=hall,sea=id===KOIVUSAARI
  const lifts=hall.fixtures.filter(o=>o.kind==='lift')
  const z=(lifts[0].offset+lifts[1].offset)/2
  const x=b-.82,box=batch.box.bind(batch)
  // Two recessed lift doors in a projecting metal surround.
  box(b-.415,0,z,.81,3.09,3.34,0xaaa9a5)
  box(x-.089,2.49,z,.33,.525,3.33,frame)
  skin.panel('blade',[x-.26,2.56,z-1.6],[x-.26,2.56,z+1.6],[x-.26,2.89,z+1.6],[x-.26,2.89,z-1.6])
  for(const fx of lifts){
    const d=fx.offset
    box(x,.008,d,.063,2.456,1.51,0x363739)
    for(const side of sides){
      const m=d+side*.336
      skin.panel('steel',[x-.04,.015,m-.332],[x-.04,.015,m+.332],[x-.04,2.39,m+.332],[x-.04,2.39,m-.332],sea?0xafb3b4:0xd9d8d6)
      box(x-.043,.41,m,.031,1.68,.41,frame)
      skin.panel('glass',[x-.065,.46,m-.18],[x-.065,.46,m+.18],[x-.065,2.04,m+.18],[x-.065,2.04,m-.18],0x758384,undefined,[.25,.44,0,1])
      box(x-.072,1.12,m,.018,.042,.41,0xf4f5f4)
    }
    for(const h of [.88,1.27]){
      box(x-.073,h,d-.736,.063,.17,.082,steelFoot)
      box(x-.117,h+.041,d-.736,.033,.072,.062,0xffe5b3)
    }
    box(x-.11,2.467,d,.195,.026,1.36,0xfffce9)
  }
}


// The striking difference at Sotkatie is not a colour: the lift sits beside
// the bank, while service rooms tuck under the opposite haunch. A low
// freestanding cabin separates the queue from the daylight on the left.
function sotkatieRooms(hall:TicketHall,plain:Batch,skin:WestPanels){
  const {start:a,end:b,halfWidth:W}=hall
  const box=plain.box.bind(plain),u=b-7.22,z=2.67
  const h=4.97
  for(let i=0;i<3;i++){
    const l=u+7.22*i/3,r=u+7.22*(i+1)/3
    for(let j=0;j<2;j++){
      const y=j*h/2,t=y+h/2
      skin.panel('slate',[l,y,z],[r,y,z],[r,t,z],[l,t,z],0xf3eeeb,
        j?[1.23,.99,.71,.76]:[.75,.65,.99,1.23])
    }
    box((l+r)/2,4.55,z-.036,.19,.23,.13,frame)
    box((l+r)/2,4.69,z-.125,.106,.112,.12,white)
  }
  for(const d of [z,(z+W)/2]){
    const e=d+(W-z)/2
    for(let j=0;j<2;j++){
      const y=j*h/2,t=y+h/2
      skin.panel('slate',[u,y,d],[u,y,e],[u,t,e],[u,t,d],0xefe9e5,[.9,.84,.97,1.15])
    }
  }
  box((u+b)/2,h,(W+z)/2,b-u,.22,W-z,0x76706d)
  const x=a+5.33,m=-W+1.05
  box(x,0,m,4.78,2.33,2.08,0xbeb9b0)
  for(let i=0;i<4;i++){
    const p=x-2.37+i*1.185
    box(p+.591,.104,m+1.051,1.174,1.89,.062,i===0?0x4c4946:0xd9d8d1)
    box(p+.591,2.009,m+1.051,1.174,.304,.062,frame)
    if(i===0)box(p+.147,1.045,m+1.105,.043,.19,.069,aluminium)
  }
  box(x,2.33,m,4.84,.14,2.21,0xe6eee9)
  for(const side of [-1,1]){
    const s=x+side*2.39
    plain.quad([s,2.47,m+1.091],[s,2.47,m-1.09],[s,2.93,m-.54],[s,2.93,m+.54],0xd7e3dd)
    plain.quad([x-2.39,2.47,m+side*1.091],[x+2.39,2.47,m+side*1.091],
      [x+2.39,2.93,m+side*.54],[x-2.39,2.93,m+side*.54],0xd5e0dc,[.87,.97,1.29,1.23])
  }
  box(x,2.92,m,4.79,.037,1.11,white)
}

function harbourReturn(hall:TicketHall,plain:Batch,skin:WestPanels){
  const box=plain.box.bind(plain),W=hall.halfWidth
  const p=hall.end-2.59
  // Flush grey service leaf with its distinctive round light and pull bar;
  // no invented passenger destination or extra passage.
  box(p,.06,W-.044,1.29,2.26,.084,0x44484a)
  skin.panel('steel',[p+.605,.087,W-.089],[p-.605,.087,W-.089],[p-.605,2.284,W-.089],[p+.605,2.284,W-.089],
    0xb9b8b5,[.62,.65,1.13,1.17],[.66,.794,0,1])
  const point=(i:number,r:number):Point=>[p+r*Math.cos(i*Math.PI/12),1.534+r*Math.sin(i*Math.PI/12),W-.099]
  for(let i=0;i<24;i++){
    plain.quad(point(i,0),point(i,.152),point(i+1,.152),point(i+1,0),0x363b3e,[.7,.7,1.39,1.21])
    plain.quad(point(i,.152),point(i,.192),point(i+1,.192),point(i+1,.152),0xc0beba)
  }
  box(p-.46,.838,W-.161,.038,.367,.042,aluminium)
  for(const y of [.838,1.18])box(p-.46,y,W-.128,.038,.036,.089,aluminium)
  // Tiled returns along the street windows.
  for(const x of [hall.start+5.25,hall.start+9.52]){
    box(x,.02,-W+.154,.42,hall.ceiling-.06,.34,frame)
    skin.panel('tile',[x+.212,.06,-W+.332],[x-.212,.06,-W+.332],[x-.212,hall.ceiling,-W+.332],[x+.212,hall.ceiling,-W+.332],
      0xdfddda,[.68,.74,.91,.89],[0,.145,0,1])
  }
}

function rails(hall:TicketHall,plain:Batch,high:boolean){
  const gate=hall.fixtures.find(o=>o.kind==='reader')!.s
  const x=gate+.38,y=hall.end-.38
  for(const d of [-3.71,2.38]){
    for(const s of [x,(x+y)/2,y])steelPost(plain,s,d,.029,.937,high)
    for(const h of [.56,.925]){
      plain.box((x+y)/2,h,d,y-x,.033,.036,aluminium)
      plain.box((x+y)/2,h+.033,d,y-x,.009,.021,white)
    }
  }
}

function icePanels(hall:TicketHall,plain:Batch,skin:WestPanels){
  const {start:a,end:b,halfWidth:W,ceiling:H,activeExit:door}=hall
  if(door==='B'){
    // Recessed strip of the shopping centre, with fascia and glazing
    // above a continuous base. Don't duplicate the public door.
    const n=6
    for(let i=0;i<n;i++){
      const x=a+1.28*i,u=x+1.28
      skin.panel('glass',[x,.16,W-.037],[u,.16,W-.037],[u,2.89,W-.037],[x,2.89,W-.037],
        0xdcd5c7,[.92,.88,1.13,.97],[i/n,(i+1)/n,0,.73])
      plain.box(x,.12,W-.035,.066,2.79,.13,frame)
      plain.box((x+u)/2,.093,W-.048,u-x,.15,.13,frame)
      plain.box((x+u)/2,2.9,W-.119,u-x,.43,.24,frame)
      plain.box((x+u)/2,2.886,W-.12,1.02,.022,.13,0xfffcf4)
    }
    return
  }
  // Gyldénintie: carry the paler turquoise glass lining up to the
  // intermediate hall and terminate it in the dark acoustic screen.
  const n=10
  for(let i=0;i<n;i++){
    const x=a+(b-a)*i/n,u=a+(b-a)*(i+1)/n
    const l=1.05+.28*Math.sin(i*.82),r=1.05+.28*Math.sin((i+1)*.82)
    const z=W-.043
    plain.quad([x,.11,z],[u,.11,z],[u,r,z],[x,l,z],0x86c8d1,[1.34,1.22,.81,.65])
    plain.quad([x,l,z],[u,r,z],[u,2.74,z],[x,2.74,z],0xcce9ee,[.81,.94,1.15,1.05])
    plain.box(x,.112,z,.021,2.63,.036,0xe1e7e7)
    plain.box((x+u)/2,.109,z-.042,u-x,.024,.083,white)
    plain.box((x+u)/2,2.74,z-.038,u-x,.033,.052,0xfefdfa)
    skin.panel('grid',[x,2.78,z],[u,2.78,z],[u,H,z],[x,H,z],0xe8ecf1,undefined,[0,.36,0,.43])
  }
}

export function buildWesternHall(hall:TicketHall,batches:HallBatches,high:boolean,skin:WestPanels){
  const {plain,hallSigns}=batches
  const {start:a,end:b,halfWidth:W,ceiling:H,stationId:id}=hall
  const harbour=id===RUOHOLAHTI,sea=id===KOIVUSAARI
  const box=plain.box.bind(plain)
  function sign(p:Point,q:Point,h:number,row:number){
    hallSigns.quad(p,q,[q[0],q[1]+h,q[2]],[p[0],p[1]+h,p[2]],0xffffff,undefined,1,.196,1-(row+1)/5+.002)
  }
  floor(hall,batches,high)
  walls(hall,plain,skin)
  westRoof(hall,plain,skin,high)
  liftPair(hall,plain,skin)
  rails(hall,plain,high)
  if(sea)sotkatieRooms(hall,plain,skin)
  if(harbour)harbourReturn(hall,plain,skin)
  if(id===LAUTTASAARI)icePanels(hall,plain,skin)
  // Exit blade facing arriving passengers, mounted over the actual return.
  const exit=a+.41
  box(exit,2.592,0,.12,.58,2.941,frame)
  sign([exit+.065,2.61,1.42],[exit+.065,2.61,-1.42],.541,0)
  sign([exit-.065,2.61,-1.42],[exit-.065,2.61,1.42],.541,1)
  for(const s of sides)box(exit,3.17,s*1,.025,H-3.17,.027,steelFoot)
  const side=harbour||sea?1:-1
  const info=a+(harbour?6.16:3.46)
  box(info,2.01,side*(W-.15),2.48,.479,.125,frame)
  sign([info+side*1.22,2.02,side*(W-.218)],[info-side*1.22,2.02,side*(W-.218)],.454,2)
  const map=sea?b-7.274:b-5.01
  if(!sea)box(map,.99,side*(W-.09),1.85,1.25,.126,frame)
  else box(map,.99,4.8,.126,1.25,1.85,frame)
  const at=(x:number,y:number):Point=>sea?[map-.068,y,4.8-x]:[map+side*x,y,side*(W-.162)]
  skin.panel('map',at(.88,1.03),at(-.88,1.03),at(-.88,2.2),at(.88,2.2))
  for(const fx of hall.fixtures){
    const {s,offset:z}=fx
    if(fx.kind==='pillar'){
      if(harbour)steelPost(plain,s,z,.203,H,high)
      else trumpet(plain,s,z,high,H)
    }
    const face=fx.facing
    if(fx.kind==='machine'){
      box(s,0,z,.91,1.89,.63,frame)
      box(s,1.52,z,.92,.38,.65,hsl)
      box(s,1.07,z+face*.32,.53,.35,.024,0x96def4)
      box(s,.83,z+face*.324,.4,.055,.064,aluminium)
      box(s+.35,1.23,z+face*.34,.09,.078,.073,0xf5c24d)
      box(s,.08,z+face*.32,.83,.5,.031,0x4d565d)
    }
    if(fx.kind==='reader'){
      steelPost(plain,s,z,.071,1.046,high)
      box(s,.97,z,.174,.275,.198,hsl)
      box(s-.092,1.01,z,.021,.201,.154,0x152732)
      box(s-.106,1.072,z,.009,.105,.127,0x80e0ff)
      box(s-.11,1.014,z,.013,.028,.056,0xffd21c)
      box(s,.934,z,.173,.045,.211,aluminium)
    }
  }
}
