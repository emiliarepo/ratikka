import type {Batch,Point} from '../stations/frame.js'
import type {HallBatches,TicketHall} from '../passage/hall.js'
import {KOIVUSAARI,LAUTTASAARI,RUOHOLAHTI} from './layout.js'

const sides=[-1,1]
const frame=0x253139,aluminium=0xb3c2c7,white=0xfaffff,led=0xfffaeb,hsl=0x007abc

// A curved glulam arch, pulled from the wall into the soffit over the walkway.
function arch(batch:Batch,s:number,W:number,H:number,high:boolean,sea:boolean){
  const timber=sea?0xfefdfa:0xe6b37b
  const n=high?28:16
  const p=(u:number,depth:number,d:number):Point=>[s+d,
    H-.08-depth-.98*Math.abs(u)**4,u*(W-.035)]
  for(let i=0;i<n;i++){
    const u=2*i/n-1,v=2*(i+1)/n-1
    for(const d of [-.085,.085])
      batch.quad(p(u,0,d),p(v,0,d),p(v,.24,d),p(u,.24,d),timber,[.42,.42,1.05,1.05])
    batch.quad(p(u,.24,-.085),p(v,.24,-.085),p(v,.24,.085),p(u,.24,.085),sea?0xd9d8d2:0xbe8a55)
    batch.quad(p(u,0,-.085),p(v,0,-.085),p(v,0,.085),p(u,0,.085),timber)
  }
}

// Lauttis echo of Lauttasaari's old water tower: the continuous bell-shaped capital
// and its light well share a centre with the collision footprint of the stem.
function trumpet(batch:Batch,x:number,z:number,high:boolean){
  const n=high?32:16
  const rim=(i:number,y:number,r:number):Point=>[x+r*Math.cos(i*2*Math.PI/n),y,z+r*Math.sin(i*2*Math.PI/n)]
  const levels=[[0,.5],[.18,.5],[.19,.47],[2.25,.47],[2.6,.53],[2.9,.7],[3.22,.96],[3.46,1.3],[3.71,1.78],[3.78,1.78],[3.91,1.98]]
  for(let i=0;i<n;i++)for(let j=1;j<levels.length;j++){
    const [y,r]=levels[j-1],[t,u]=levels[j]
    const lit=.8+.23*Math.cos(2*Math.PI*i/n+.8)
    batch.quad(rim(i,y,r),rim(i+1,y,r),rim(i+1,t,u),rim(i,t,u),
      j<3?aluminium:j===10?led:0xe9e9e2,[lit*.92,lit*.92,lit,lit])
  }
}

function steelPost(batch:Batch,s:number,z:number,H:number,high:boolean){
  const n=high?28:12
  const p=(j:number,y:number,r:number):Point=>[s+r*Math.cos(j*2*Math.PI/n),y,z+r*Math.sin(j*2*Math.PI/n)]
  for(let i=0;i<n;i++){
    const L=.47+.61*Math.cos(3.2*i*Math.PI/n)**4
    for(const [a,b,r] of [[0,H,.19],[0,.14,.21],[1.33,1.39,.197],[2.51,2.55,.197],[H-.22,H,.21]]){
      batch.quad(p(i,a,r),p(i+1,a,r),p(i+1,b,r),p(i,b,r),r>.19?aluminium:0x99a3ae,[L,L,L*.82,L*.82])
    }
  }
}

function roof(hall:TicketHall,batch:Batch,high:boolean){
  const {start:a,end:b,halfWidth:W,ceiling:H,stationId:id}=hall
  const box=batch.box.bind(batch)
  const span=b-a,x=(a+b)/2,harbour=id===RUOHOLAHTI,mall=id===LAUTTASAARI&&hall.activeExit==='B'
  batch.quad([a,H,-W],[b,H,-W],[b,H,W],[a,H,W],harbour?0x343d43:mall?0xe2e1da:0x493d32)
  if(harbour){
    const steps=Math.round(span/.62)
    for(let i=1;i<steps;i++){
      const s=a+i*span/steps
      box(s,H-.14,0,.043,.14,2*W,0x687379)
      if(i%5===0)box(s,H-.18,0,.106,.056,7.86,white)
    }
    for(let i=-8;i<=8;i++){
      const z=i*.65
      box(x,H-.1,z,span,.1,.047,0x677278)
      if(Math.abs(i)===6||i===0)box(x,H-.21,z,span,.054,.115,white)
    }
  }else if(mall){
    for(let i=1;i<10;i++)box(a+i*span/10,H-.04,0,.021,.04,W*2,0xa9a7a5)
    for(const side of sides)for(const d of [1.32,3.98]){
      const from=side>0?a+5.25:a+.45
      const u=side*d
      batch.quad([from,H-.07,u],[from,H-.07,u+.12],[b-.45,H-.07,u+.12],[b-.45,H-.07,u],white)
    }
  }else{
    const n=Math.round(span/(high?.155:.31))
    for(let i=0;i<n;i++){
      const s=a+i*span/n
      batch.quad([s,H-.04,-W],[s+span*.73/n,H-.04,-W],[s+span*.73/n,H-.04,W],[s,H-.04,W],
        id===KOIVUSAARI?0xffffff:i%3===0?0xaf7d4e:0xd9a36d,[.56,.57,.72,.68])
    }
    const bays=Math.ceil(span/2.2)
    for(let i=0;i<bays;i++)arch(batch,a+span*(i+.5)/bays,W,H,high,id===KOIVUSAARI)
    for(const side of sides){
      const d=side*1.48
      box(x,H-.49,d,span-.48,.08,.19,frame)
      batch.quad([a+.25,H-.498,d-.079],[b-.25,H-.498,d-.079],[b-.25,H-.498,d+.079],[a+.25,H-.498,d+.079],led)
    }
  }
}

function walls(hall:TicketHall,{plain,tiles,lining}:HallBatches){
  const {start:a,end:b,halfWidth:W,ceiling:H,stationId:id,wallTint}=hall
  const sea=id===KOIVUSAARI,harbour=id===RUOHOLAHTI
  const box=plain.box.bind(plain)
  const span=b-a,n=Math.round(span/1.26),glazing=hall.activeExit==='B'&&id===LAUTTASAARI
  for(let i=0;i<n;i++){
    const s=a+i*span/n,t=a+(i+1)*span/n
    // Cross-axis stone joints; dark bands in Ruoholahti continue to the escalator comb.
    for(const [u,v] of [[-W,-1.7],[-1.7,1.7],[1.7,W]]){
      const l=Math.abs(u)>2?.62:1.04,r=Math.abs(v)>2?.62:1.04
      tiles.quad([s,0,u],[s,0,v],[t,0,v],[t,0,u],hall.floorTint,[l,r,r,l],(v-u)/2.4,(t-s)/2.4,s/2.4)
    }
    if(harbour&&i%3===1)plain.quad([s,.004,-W],[s,.004,W],[s+.13,.004,W],[s+.13,.004,-W],0x71757c)
    for(const side of sides){
      const d=side*W
      const pane=side===-1&&i>3&&i<n-1
      const h=pane?3.18:.21
      if(pane){
        plain.quad([s,0,d],[s,h,d],[t,h,d],[t,0,d],glazing?0x9cbacf:harbour?0x6a8b90:sea?0x90b5c2:0x769fa8,[.27,1.3,1.04,.24])
        plain.quad([s+.06,.74,d-side*.02],[s+.28,.74,d-side*.02],[t-.03,2.7,d-side*.02],[t-.27,2.7,d-side*.02],0xb8cdda,[.28,.3,.85,.82])
        box((s+t)/2,2.68,d-side*.071,t-s,.058,.06,led)
        box((s+t)/2,.95,d-side*.06,t-s,.052,.045,aluminium)
        box(s,.05,d-side*.043,.073,3,.09,frame)
      }else{
        plain.quad([s,0,d],[s,h,d],[t,h,d],[t,0,d],frame)
      }
      lining.quad([s,h,d],[s,H,d],[t,H,d],[t,h,d],wallTint,[.75,.97,.99,.78],(H-h)/2,(t-s)/2,s/2)
      if(!pane)box(s,h,d-side*.008,.018,H-h,.017,sea?0x643a36:0x919ca2)
      if(sea){
        const z=side*(W-.024)
        for(const y of [.94,1.16,2.74])if(y>h)
          plain.quad([s,y,z],[t,y,z],[t,y+.105,z],[s,y+.105,z],0x725552)
      }
    }
  }
  for(const side of sides){
    const z=side*1.52
    plain.quad([a,.006,z],[b,.006,z],[b,.006,z+side*.126],[a,.006,z+side*.126],sea?0x784138:0x626666)
  }
  // Match the asymmetric 3-lane bank. A return corridor instead of a bank at
  // Koivusaari's hall end leads round the elbow to the long, straight descent.
  for(const s of [a,b]){
    const wide=s===b?!sea:id===LAUTTASAARI&&hall.activeExit==='A'
    const l=wide?-3.8:-1.8,r=wide?2.16:1.8
    for(const [u,v] of [[-W,l],[r,W]]){
      lining.quad([s,0,u],[s,H,u],[s,H,v],[s,0,v],wallTint,[.52,.88,.92,.6],2,(v-u)/2)
    }
    // Close the entire chamfer, not just the top edge of the adjoining tunnel.
    const corners=wide?[[l,3.88],[r,3.88]]:[[l,2.95],[-1.21,3.54],[1.21,3.54],[r,2.95]]
    for(let i=1;i<corners.length;i++){
      const [u,y]=corners[i-1],[v,t]=corners[i]
      plain.quad([s,y,u],[s,H,u],[s,H,v],[s,t,v],frame)
    }
  }
}

export function buildWesternHall(hall:TicketHall,batches:HallBatches,high:boolean){
  const {plain,hallSigns}=batches
  const {start:a,end:b,halfWidth:W,ceiling:H}=hall
  const box=plain.box.bind(plain)
  function sign(p:Point,q:Point,h:number,row:number){
    hallSigns.quad(p,q,[q[0],q[1]+h,q[2]],[p[0],p[1]+h,p[2]],0xffffff,undefined,1,.196,1-(row+1)/5+.002)
  }
  walls(hall,batches)
  roof(hall,plain,high)
  const hanger=b-1.6
  const d=hall.stationId===RUOHOLAHTI?1.67:0
  box(hanger,2.57,d,.14,.76,3.9,frame)
  sign([hanger-.08,2.59,d-1.9],[hanger-.08,2.59,d+1.9],.71,1)
  sign([hanger+.08,2.59,d+1.9],[hanger+.08,2.59,d-1.9],.71,0)
  for(const side of sides)box(hanger,3.33,d+side*1.23,.04,H-3.33,.04,aluminium)
  const side=hall.stationId===KOIVUSAARI?-1:1
  sign([a+4.4-side*1.38,2.15,side*(-W+.14)],[a+4.4+side*1.38,2.15,side*(-W+.14)],.52,2)
  sign([b-5.3+side*1.77,2.49,side*(W-.23)],[b-5.3-side*1.77,2.49,side*(W-.23)],.53,3)
  // Recessed information cabinets with HSL maps beside the reader line.
  const info=b-2.26
  box(info,1.06,side*(W-.05),3.04,1.13,.098,frame)
  sign([info+side*1.47,1.11,side*(W-.107)],[info-side*1.47,1.11,side*(W-.107)],1.03,4)
  for(const side of sides){
    const z=side*2.08
    plain.quad([b-2.62,.007,z-.29],[b-1.83,.007,z-.29],[b-1.83,.007,z+.29],[b-2.62,.007,z+.29],
      hall.floorTint,[.58,.85,.85,.58])
  }
  for(const fx of hall.fixtures){
    const {s,offset:z}=fx
    if(fx.kind==='pillar'){
      if(hall.stationId===RUOHOLAHTI)steelPost(plain,s,z,H,high)
      else trumpet(plain,s,z,high)
    }
    const face=fx.facing
    if(fx.kind==='lift'){
      box(s,0,z,1.74,2.45,.14,frame)
      for(const side of sides){
        const x=s+side*.391
        box(x,.02,z+face*.09,.746,2.31,.064,aluminium)
        box(x,.62,z+face*.131,.61,1.6,.04,0x436075)
        box(x,1.04,z+face*.154,.61,.09,.015,0xa6c0c6)
        box(x,.15,z+face*.127,.7,.25,.01,0x687980)
      }
      box(s+.81,.99,z+face*.08,.09,.22,.07,0xf5c24d)
    }
    if(fx.kind==='machine'){
      box(s,0,z,.91,1.89,.63,frame)
      box(s,1.52,z,.92,.38,.65,hsl)
      box(s,1.07,z+face*.32,.53,.35,.024,0x96def4)
      box(s,.83,z+face*.324,.4,.055,.064,aluminium)
      box(s+.35,1.23,z+face*.34,.09,.078,.073,0xf5c24d)
      box(s,.08,z+face*.32,.83,.5,.031,0x4d565d)
    }
    if(fx.kind==='reader'){
      box(s,0,z,.29,.08,.31,aluminium)
      box(s,.08,z,.19,1.23,.17,0x1476ae)
      box(s,.098,z,.194,.3,.18,0x587584)
      box(s-.064,1.07,z,.17,.41,.275,hsl)
      box(s-.166,1.14,z,.057,.28,.219,frame)
      box(s-.201,1.24,z,.021,.134,.167,0x99deff)
      box(s-.203,1.155,z,.022,.045,.089,0xffd21c)
      box(s+.035,1.04,z,.2,.043,.27,aluminium)
    }
  }
}
