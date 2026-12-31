import type {Vector3Tuple as Point} from 'three'
import type {Work} from '../../core/works.js'
import type {Batch} from '../artic/geometry.js'
import {HELP,LINES,NEWS} from '../metro-screens/notices.js'
import {screenCase} from '../metro-screens/index.js'
import type {Look} from '../saloon/daylit.js'
import type {Grid,Hall,Shape,Solid} from '../saloon/gather.js'
import type {Opening} from '../saloon/sunlight.js'
import {bar,bench,black,cup,inRoom,paper,run,solid,steel,windowWall,type Profile} from '../saloon/railparts.js'
import {LAMP,LINING,STEEL,type Fit} from '../saloon/railroom.js'

/* The saloon of the M300 on Ultra, as photographs show it: red shells that hang from the wall, two unbroken lines of light with a black slot beside them,
 * a dark lacquered ceiling that mirrors all of it, and steel poles that bend into the seats. */

const red=0xcd3716,white=0xe3e1db,grey=0xb9b8b2,floor=0x5a5653
const sides=[-1,1]
export const FLOOR=1.1
/** The lamps from the middle of the car, and half as wide as they are. */
export const STRIP=[.715,.105] as const
export const fit:Fit={seat:red,wall:white,ceiling:0x84796f,lamp:0xfff8ec,pitch:1.52,power:1.6,lacquer:.62,gloss:.9,groove:0,aisle:.5,holes:0}
export const metroGrid:Grid={cell:[.27,.155,.27],foot:.98}
const shape:Shape={half:1.45,floor:FLOOR,edge:3.0,top:3.25,raised:1.12}
export const look:Look={half:1.47,ceiling:3.24,floor:FLOOR,artic:false,lamps:[STRIP,[1,0]],tubes:[1.52,0]}

const profile:Profile={
  front:[[-.232,1.052],[-.204,1.046],[-.192,1.01],[-.186,.9],[-.176,.72],[-.156,.6],[-.122,.535],[-.06,.508],[.04,.503],[.15,.514],[.205,.523],[.243,.511],[.257,.482]],
  rear:[[-.232,1.052],[-.262,1.04],[-.27,1.0],[-.262,.9],[-.247,.72],[-.24,.56],[-.225,.47],[-.17,.432],[-.02,.428],[.12,.436],[.2,.443],[.24,.456],[.257,.482]],
  grooves:[.735],
}
/** The coving over the windows, from the lamps down to the wall. */
const cove=(t:number):readonly [number,number]=>[1.075*(1-t)**2+2*1.40*t*(1-t)+1.463*t*t,3.165*(1-t)**2+2*3.13*t*(1-t)+2.845*t*t]
const coving=Array.from({length:13},(_,i)=>cove(i/12))

function chair(b:Batch,side:number,z:number,dir:number){
  const x=side*1.01
  bench(b,red,profile,.9,2,(u,d,h)=>[x+u,FLOOR+h,z+dir*d])
  // An arm out of the wall carries it. Nothing stands on the floor.
  b.surface(0)
  b.box(0x2e3032,side*1.2,FLOOR+.4,z+dir*.02,.5,.055,.2)
  b.box(0x2e3032,side*1.44,FLOOR+.36,z+dir*.02,.05,.2,.26)
}
function pole(b:Batch,side:number,z:number,dir:number){
  const x=side*.532,back=z-dir*.232
  bar(b,[[x,3.25,back],[x,FLOOR+.6,back],[side*.585,FLOOR+.6,back]],.0175,steel,.05)
  bar(b,[[x,FLOOR+1.13,back],[side*.66,FLOOR+1.13,back]],.012)
  b.surface(STEEL)
  b.rod(steel,[x,3.225,back],[x,3.25,back],.032,'paint',28)
}
function doorway(b:Batch,side:number,z:number){
  for(const dir of sides){
    const p=z+dir*.87
    b.surface(LINING)
    b.box(grey,side*1.415,2.12,p,.15,2.01,.2)
    b.surface(STEEL)
    b.box(0xa3a6a6,side*1.414,FLOOR+.085,p,.156,.17,.208)
    b.surface(0)
    b.box(black,side*1.43,2.12,p-dir*.107,.12,2.0,.014)
    // A bent handle down the edge, two screws to each foot.
    const h=side*1.262
    bar(b,[[side*1.342,2.5,p],[h,2.5,p],[h,1.56,p],[side*1.342,1.56,p]],.0165,steel,.1)
    b.surface(STEEL)
    for(const y of [1.56,2.5])b.rod(steel,[side*1.342,y,p],[side*1.334,y,p],.033,'paint',28)
    b.rod(0x9da1a1,[side*1.342,2.09,p+dir*.052],[side*1.335,2.09,p+dir*.052],.036,'paint',28)
    b.surface(0)
    b.rod(0x1f2624,[side*1.336,2.09,p+dir*.052],[side*1.326,2.09,p+dir*.052],.024,'paint',28)
    b.rod(0x2f7a5c,[side*1.327,2.09,p+dir*.052],[side*1.3245,2.09,p+dir*.052],.013,'paint',20)
    if(dir*side>0){
      b.surface(3)
      b.box(0xc22320,side*1.33,2.82,p,.03,.13,.1)
      b.box(0xe9e6df,side*1.336,2.55,p+dir*.055,.004,.11,.07)
    }
  }
  // A grey box over the leaves holds their machine.
  b.surface(LINING)
  b.box(0xa9a8a3,side*1.43,3.085,z,.12,.11,1.54)
  b.surface(STEEL)
  b.box(0x8f9391,side*1.45,FLOOR+.004,z,.17,.01,1.3)
  for(let k=0;k<6;k++)b.box(0x5c605f,side*(1.385+k*.026),FLOOR+.0105,z,.007,.004,1.28)
  // The notice sits on the curve of the coving.
  const [u0,v0,u1,v1]=side>0?HELP:LINES,steps=8,row=(j:number)=>{
    const [x,y]=cove(.74-.52*j/steps)
    return [[side*(x-.006),y-.006,z-side*.8],[side*(x-.006),y-.006,z+side*.8]] as Point[]
  }
  for(let j=0;j<steps;j++)b.strip(0xffffff,row(j),row(j+1),'chart',[u0,v0+(v1-v0)*j/steps,u1,v0+(v1-v0)*(j+1)/steps])
  bar(b,[[side*.93,3.2,z-.86],[side*.9,2.97,z-.86],[side*.9,2.97,z+.86],[side*.93,3.2,z+.86]],.0175,steel,.11)
  screenCase(inRoom(b),'M300',side,z)
}
/** Red seats that fold down from the wall, for a stretch without room for benches. */
function folding(b:Batch,side:number,from:number,to:number){
  const n=Math.max(1,Math.round((to-from)/.5)),step=(to-from)/n
  for(let i=0;i<n;i++){
    const z=from+(i+.5)*step
    bench(b,red,profile,step-.02,1,(u,d,h)=>[side*(1.185-d),FLOOR+h,z+u])
  }
  b.surface(0)
  b.box(0x34373a,side*1.33,FLOOR+.24,(from+to)/2,.24,.42,to-from-.1)
}

/** Furnish one car from `start` to `end`. A wall of a cab stands at the end where no other car follows. */
export function* room(b:Batch,car:number,doors:readonly number[],start:number,end:number,cabEnd:number,panes:readonly Opening[]):Work<{hall:Hall;look:Look}>{
  const solids:Solid[]=[]
  b.surface(LINING)
  b.box(floor,0,FLOOR-.02,(start+end)/2,2.98,.04,end-start)
  // The joints of the floor lie along the edges of the aisle.
  b.surface(0)
  for(const s of sides)b.box(0x2c2a29,s*.515,FLOOR+.0006,(start+end)/2,.005,.001,end-start)
  for(const side of sides){
    yield
    b.surface(LINING)
    run(b,fit.ceiling,[[0,3.25],[.56,3.25]],start,end,side)
    b.surface(0)
    run(b,black,[[.56,3.25],[.562,3.285],[.602,3.285],[.604,3.236]],start,end,side,false)
    b.surface(LAMP)
    run(b,0xffffff,[[.608,3.24],[.62,3.224],[.665,3.217],[.715,3.214],[.765,3.211],[.81,3.21],[.822,3.216]],start,end,side)
    b.surface(LINING)
    run(b,0x9c9a95,[[.822,3.225],[.835,3.206],[1.05,3.172]],start,end,side,false)
    b.surface(LINING)
    run(b,white,[[1.05,3.172],...coving],start,end,side)
    b.surface(0)
    run(b,0x55524e,[[1.05,3.175],[1.054,3.168]],start,end,side)
    run(b,0x55524e,[[1.4655,2.848],[1.461,2.8425]],start,end,side)
    // The heater lies along the foot of the wall in a brown trough.
    const own=panes.filter(p=>p.side===side&&p.base>FLOOR+.7).sort((p,q)=>p.left-q.left)
    const stops=[start,...[...doors].sort((p,q)=>p-q).flatMap(z=>[z-.77,z+.77]),end]
    for(let k=0;k<stops.length;k+=2){
      const from=stops[k],to=stops[k+1],row=own.filter(p=>p.right>from&&p.left<to&&p.left>from-.05&&p.right<to+.05)
      b.surface(STEEL)
      run(b,0x8a7a70,[[1.3,FLOOR],[1.302,FLOOR+.09],[1.33,FLOOR+.15],[1.38,FLOOR+.18],[1.465,FLOOR+.185]],from,to,side)
      b.surface(LINING)
      if(!row.length)run(b,white,[[1.463,FLOOR+.18],[1.463,2.845]],from,to,side)
      for(const [n,pane] of row.entries()){
        const a=n?(row[n-1].right+pane.left)/2:from,c=n<row.length-1?(pane.right+row[n+1].left)/2:to
        windowWall(b,pane,a,c,FLOOR+.18,2.845,1.463,1.531,white,0xe2dfd8)
        b.surface(0)
        if(n)b.box(0x7d7a75,side*1.4635,2.07,a,.002,1.55,.004)
        b.box(0x7d7a75,side*1.4635,1.755,(a+c)/2,.002,.0035,c-a)
        // Wing screws along the panel.
        b.surface(STEEL)
        for(const z of [a+.09,c-.09])b.rod(steel,[side*1.4635,1.70,z],[side*1.459,1.70,z],.0075,'paint',12)
        bar(b,[[side*1.463,1.66,a+.1],[side*1.4,1.66,a+.12],[side*1.4,1.66,a+.3],[side*1.463,1.66,a+.32]],.0115,steel,.035)
      }
      // Round loudspeakers and a camera in the coving.
      const [x,y]=cove(.42)
      b.surface(0)
      const z=(from+to)/2
      for(let k=0;k<19;k++){
        const r=k?k<7?.017:.034:0,a=k*Math.PI/(k<7?3:6)
        b.rod(0x37383a,[side*(x-.002+r*Math.sin(a)*.62),y-.002-r*Math.sin(a)*.78,z+r*Math.cos(a)],[side*(x-.005+r*Math.sin(a)*.62),y-.006-r*Math.sin(a)*.78,z+r*Math.cos(a)],.0042,'paint',8)
      }
    }
    for(const z of doors){
      doorway(b,side,z)
      for(const dir of sides)solids.push(solid(side*1.41,2.12,z+dir*.87,.17,2.02,.2,grey))
    }
    yield
    for(const z of [doors[1]-3.5,doors[1]+3.5])for(const dir of sides)for(const [n,offset] of [.42,1.25,2.08].entries()){
      const seat=z+dir*offset
      chair(b,side,seat,-dir)
      if(dir>0||n===2)pole(b,side,seat,-dir)
      solids.push(solid(side*1.01,FLOOR+.47,seat-dir*.03,.9,.1,.46,red),solid(side*1.01,FLOOR+.77,seat+dir*.225,.9,.56,.075,red))
    }
    yield
    for(const dir of sides){
      const wall=dir===1?end:start,gap=Math.abs(wall-(dir===1?doors[0]:doors[2]))
      if(gap<2.5)continue
      // A white locker with a long handle stands where the car narrows to the gangway.
      const z=wall-dir*.36
      b.surface(LINING)
      b.box(white,side*1.1,2.07,z,.75,1.94,.68)
      b.surface(0)
      b.box(0x3b3b3b,side*1.1,FLOOR+.05,z,.756,.1,.686)
      b.box(0x6d6a66,side*1.1,2.3,wall-dir*.7012,.6,1.28,.0012)
      b.surface(LINING)
      b.box(0xe0ddd5,side*1.1,2.3,wall-dir*.702,.594,1.274,.004)
      bar(b,[[side*.85,2.55,wall-dir*.703],[side*.85,2.55,wall-dir*.77],[side*.85,1.8,wall-dir*.77],[side*.85,1.8,wall-dir*.703]],.0165,steel,.05)
      solids.push(solid(side*1.1,2.07,z,.75,1.94,.68,white))
      if(gap<3&&side!==dir)continue
      const span=gap-1.73,centre=wall-dir*(.756+span/2)
      folding(b,side,centre-span/2,centre+span/2)
      solids.push(solid(side*1.25,FLOOR+.45,centre,.46,.12,span,red),solid(side*1.42,FLOOR+.76,centre,.07,.56,span,red))
    }
  }
  yield
  for(const dir of sides){
    if(dir===cabEnd)continue
    // Two round grey columns stand on both sides of the way into the next car.
    const wall=dir===1?end:start,z=wall-dir*.03
    for(const s of sides){
      b.surface(LINING)
      b.box(white,s*1.17,2.17,z,.6,2.16,.06)
      b.grid(0x8e8f8c,25,2,(i,j)=>{
        const a=i/24*Math.PI
        return [s*(.83+.1*Math.cos(a)),j?3.25:FLOOR,wall-dir*(.02+.13*Math.sin(a))]
      })
      bar(b,[[s*.79,2.42,wall-dir*.14],[s*.77,2.42,wall-dir*.2],[s*.77,1.62,wall-dir*.2],[s*.79,1.62,wall-dir*.14]],.0155,steel,.05)
    }
    b.surface(LINING)
    b.box(white,0,3.2,z,1.6,.12,.05)
    const at=wall-dir*.24
    b.surface(0)
    b.box(black,0,3.148,at,.74,.15,.06)
    const line=(y:number)=>[[dir*.338,y,at-dir*.0312],[-dir*.338,y,at-dir*.0312]] as Point[]
    b.strip(0xffffff,line(3.092),line(3.204),'print',[0,128/512,1,255/512])
  }
  // What people leave behind: a paper in every other car, and a cup in some.
  const spot=doors[1]+(car%2?3.5:-3.5)
  if(car%2)paper(b,[-1.2,FLOOR+.507,spot+.42],.35,NEWS,car)
  else paper(b,[.86,FLOOR+.507,spot-1.25],-2.7,NEWS,car)
  cup(b,car%2?[1.36,FLOOR,spot-1.62]:[-1.38,FLOOR,spot+1.66])
  return {hall:{panes:panes.map(p=>({...p})),solids,from:start,to:end,open:[cabEnd===-1?'wall':true,cabEnd===1?'wall':true],shape,grid:metroGrid},look}
}

/** The insides of the leaves of a door: a white frame, two panes with a bar between them, and the black edge where they meet. */
export function leaf(b:Batch,side:number,centre:number,dir:number){
  const z=centre+dir*.326,x=side*1.523
  b.surface(LINING)
  for(const [y,h] of [[1.3,.38],[3.0,.25]])b.box(white,x,y,z,.012,h,.62)
  for(const k of sides)b.box(white,x,2.18,z+k*.245,.012,1.4,.13)
  b.box(white,x,1.84,z,.013,.05,.38)
  b.surface(0)
  for(const [from,to] of [[1.503,1.812],[1.868,2.862]]){
    for(const k of sides)b.box(black,x,(from+to)/2,z+k*.174,.0135,to-from,.016)
    for(const y of [from,to])b.box(black,x,y,z,.0135,.016,.36)
  }
  b.surface(STEEL)
  b.box(0x9da1a1,x,FLOOR+.1,z,.0125,.17,.6)
}

/** The joint between two cars: an aluminium plate with slats, folds of dark rubber on both sides, and a low ceiling. */
export function gangway(b:Batch){
  b.surface(LINING)
  b.box(0x4a4746,0,1.06,0,1.5,.07,.97)
  b.surface(STEEL)
  b.box(0x9ea3a3,0,1.098,0,1.36,.008,.7)
  for(let i=-22;i<=22;i++)b.box(0xc3c7c7,i*.03,1.1045,0,.011,.006,.68)
  b.surface(LINING)
  b.box(0x54524f,0,3.19,0,1.7,.05,.98)
  for(const s of sides){
    b.surface(0)
    b.grid(0x3a3c3e,49,2,(i,j)=>[s*(.79+.045*Math.cos(i/48*Math.PI*10)),j?3.18:1.08,(i/48-.5)*.98])
  }
}
