import type {Vector3Tuple as Point} from 'three'
import type {Work} from '../../core/works.js'
import type {Batch} from '../artic/geometry.js'
import {metroGrid} from '../m300/room.js'
import {HELP,LINES,NEWS} from '../metro-screens/notices.js'
import {screenCase} from '../metro-screens/index.js'
import {stockGeometry,type ClassicStock} from '../metro-stock.js'
import type {Look} from '../saloon/daylit.js'
import type {Hall,Shape,Solid} from '../saloon/gather.js'
import type {Opening} from '../saloon/sunlight.js'
import {bar,bench,black,cup,inRoom,paper,run,solid,steel,windowWall,type Profile} from '../saloon/railparts.js'
import {LAMP,LINING,SHELL,STEEL,type Fit} from '../saloon/railroom.js'
import {classicRows} from './geometry.js'

/* The saloons of the two older Metro trains on Ultra. The M100 keeps its tan walls, its chrome window frames and a cover for each lamp. */

const sides=[-1,1],FLOOR=1.1,WALL=1.468,GLASS=1.546
export const fits:Record<ClassicStock,Fit>={
  M100:{seat:0xd23a12,wall:0xb4623a,ceiling:0x9c8171,lamp:0xf3f6fb,pitch:.73,power:1.5,lacquer:.5,gloss:1.15,groove:.024,aisle:.46,holes:1},
  M200:{seat:0xcf3c14,wall:0xd6d1c5,ceiling:0xcac3b7,lamp:0xfff2de,pitch:1.46,power:1.55,lacquer:.3,gloss:.8,groove:0,aisle:.46,holes:1},
}
interface Kind {wall:number;frame:number;cove:number;floor:number;shell:number;lamp:readonly [number,number]}
const kinds:Record<ClassicStock,Kind>={
  M100:{wall:0xa8623d,frame:0xc3c7c8,cove:0xd3c4b3,floor:0x3b3937,shell:0xd23a12,lamp:[1.0,.118]},
  M200:{wall:0xd6d1c5,frame:0x3a3a3a,cove:0xd9d4c8,floor:0x4c4a41,shell:0xcf3c14,lamp:[1.0,.128]},
}
const shape:Shape={half:1.45,floor:FLOOR,edge:3.0,top:3.255,raised:1.15}
const profile:Profile={
  front:[[-.226,1.05],[-.2,1.047],[-.186,1.015],[-.172,.9],[-.158,.72],[-.135,.59],[-.095,.53],[-.03,.506],[.08,.5],[.17,.505],[.222,.5],[.252,.47]],
  rear:[[-.226,1.05],[-.256,1.043],[-.274,1.01],[-.272,.9],[-.262,.7],[-.25,.52],[-.225,.43],[-.16,.408],[0,.405],[.14,.41],[.22,.428],[.252,.47]],
  grooves:[.79],
}

function seat(b:Batch,stock:ClassicStock,side:number,z:number,dir:number,railed:boolean){
  const {shell}=kinds[stock],x=side*.962,w=.93,at=(u:number,d:number,h:number):Point=>[x+u,FLOOR+h,z+dir*d]
  bench(b,shell,profile,w,2,at)
  // Ribs across the cushion keep people from sliding.
  b.surface(SHELL)
  for(let k=0;k<11;k++)for(const s of [-1,1])b.rod(shell,at(s*.055,-.02+k*.0185,.4985),at(s*.405,-.02+k*.0185,.4985),.0052,'paint',6)
  // A dark box carries it, with a plate of bare steel towards the aisle.
  b.surface(0)
  b.box(0x34363a,side*1.02,FLOOR+.2,z-dir*.01,.84,.4,.34)
  b.surface(STEEL)
  b.box(0xa2a5a5,side*.598,FLOOR+.2,z-dir*.01,.008,.39,.36)
  for(const u of [-.13,.13])for(const h of [.05,.35])b.rod(0x707474,[side*.594,FLOOR+h,z+u-dir*.01],[side*.591,FLOOR+h,z+u-dir*.01],.007,'paint',10)
  if(!railed)return
  const u=z-dir*.255,y=FLOOR+1.145,post=side*.535
  bar(b,[[side*1.42,y,u],[post,y,u],[post,3.25,u]],.0172,steel,.085)
  for(const k of [.72,1.33]){
    // A cast socket: a plate with two screws, a neck, and a sleeve around the rail.
    b.box(0xb9bdbd,side*k,FLOOR+1.056,u,.075,.012,.05)
    b.rod(0xb9bdbd,[side*k,FLOOR+1.05,u],[side*k,y,u],.0195,'paint',24)
    b.rod(0xb9bdbd,[side*(k-.034),y,u],[side*(k+.034),y,u],.0245,'paint',24)
  }
  b.rod(0xb9bdbd,[post,3.205,u],[post,3.25,u],.029,'paint',28)
}

export function* room(b:Batch,stock:ClassicStock,car:number,doors:readonly number[],end:number,panes:readonly Opening[]):Work<{hall:Hall;look:Look}>{
  const start=stockGeometry(stock).cab.partitionZ+.05,modern=stock==='M200',fit=fits[stock],{wall,frame,cove,floor,shell,lamp:[lamp,half]}=kinds[stock]
  const solids:Solid[]=[],middle=(start+end)/2,length=end-start,rows=classicRows(stock)
  b.surface(LINING)
  b.box(floor,0,FLOOR-.02,middle,2.98,.04,length)
  for(const z of doors){
    // Rubber studs lie across the car from door to door.
    b.surface(LINING)
    b.box(0x55524f,0,FLOOR+.0015,z,2.98,.003,1.46)
    b.surface(0)
    for(let k=-15;k<=15;k++)b.box(0x34322f,0,FLOOR+.0036,z+k*.047,2.94,.0012,.012)
  }
  for(const side of sides){
    yield
    b.surface(LINING)
    run(b,fit.ceiling,[[0,3.25],[lamp-half-.03,3.25]],start,end,side)
    // Every lamp has a cover of its own between pale ribs.
    run(b,0xb7aa9e,[[lamp-half-.03,3.25],[lamp-half-.022,3.215],[lamp-half,3.208]],start,end,side,false)
    run(b,0xb7aa9e,[[lamp+half,3.196],[lamp+half+.03,3.186]],start,end,side,false)
    const n=Math.round(length/fit.pitch),first=Math.ceil(start/fit.pitch)
    for(let k=0;k<n+1;k++){
      const from=Math.max(start,(first+k-1)*fit.pitch+.018),to=Math.min(end,(first+k)*fit.pitch-.018)
      if(to-from<.08)continue
      b.surface(LAMP)
      b.grid(0xffffff,2,7,(i,j)=>{const u=j/3-1;return [side*(lamp+u*half),3.202-u*.006-.012*(1-u**4),i?to:from]})
      b.surface(LINING)
      if(to<end-.02)b.box(0xb7aa9e,side*lamp,3.2,to+.018,half*2,.014,.036)
      b.surface(0)
      b.box(0x6f635a,side*(lamp-half-.03)/2,3.2492,to+.018,lamp-half-.03,.0016,.004)
    }
    // Sloping panels hold the timetables.
    b.surface(LINING)
    run(b,cove,[[lamp+half+.03,3.186],[1.2,3.165],[WALL-.02,2.93],[WALL,2.918]],start,end,side,false)
    const own=panes.filter(p=>p.side===side&&p.base>FLOOR+.7&&!doors.some(z=>Math.abs(z-(p.left+p.right)/2)<.7)).sort((p,q)=>p.left-q.left)
    const stops=[start,...[...doors].sort((p,q)=>p-q).flatMap(z=>[z-.665,z+.665]),end]
    for(let k=0;k<stops.length;k+=2){
      const from=stops[k],to=stops[k+1],row=own.filter(p=>p.left>from-.02&&p.right<to+.02)
      b.surface(LINING)
      if(!row.length)run(b,wall,[[WALL,FLOOR],[WALL,2.92]],from,to,side)
      for(const [n,pane] of row.entries()){
        const a=n?(row[n-1].right+pane.left)/2:from,c=n<row.length-1?(pane.right+row[n+1].left)/2:to
        windowWall(b,pane,a,c,FLOOR,2.92,WALL,GLASS,wall,frame,modern?.05:.085,.026,modern?LINING:STEEL)
        b.surface(0)
        if(n)b.box(modern?0x8f8b80:0x6b3a22,side*(WALL-.0005),2.05,a,.002,1.7,.004)
        b.surface(STEEL)
        if(!modern)for(const z of [n?a:undefined])if(z!==undefined)b.box(0xb9bdbd,side*(WALL-.002),2.05,z,.005,1.72,.024)
        for(let k=0;k<4;k++)b.rod(0x9da1a1,[side*WALL,2.965+0*k,a+.12+k*(c-a-.24)/3],[side*(WALL-.03),2.96,a+.12+k*(c-a-.24)/3],.008,'paint',10)
        bar(b,[[side*WALL,1.86,a+.1],[side*(WALL-.055),1.86,a+.12],[side*(WALL-.055),1.86,a+.29],[side*WALL,1.86,a+.31]],.0105,steel,.03)
      }
      b.surface(STEEL)
      b.box(0x8f9292,side*(WALL-.006),FLOOR+.075,(from+to)/2,.012,.15,to-from)
      b.box(0xaeb2b2,side*(WALL-.004),2.922,(from+to)/2,.012,.02,to-from)
    }
    for(const z of doors){
      b.surface(LINING)
      b.box(cove,side*1.42,3.09,z,.2,.16,1.6)
      b.strip(cove,[[side*1.2,3.166,z-.8],[side*1.2,3.166,z+.8]],[[side*1.33,3.012,z-.8],[side*1.33,3.012,z+.8]])
      const [u0,v0,u1,v1]=side>0?HELP:LINES,at=(t:number)=>[[side*(1.2+.13*t-.004),3.166-.154*t-.003,z-side*.44],[side*(1.2+.13*t-.004),3.166-.154*t-.003,z+side*.44]] as Point[]
      b.strip(0xffffff,at(1),at(0),'chart',[u0,v0,u1,v1])
      for(const dir of sides){
        const p=z+dir*.735
        b.surface(modern?LINING:STEEL)
        b.box(modern?0xc9c5ba:0xb9bdbd,side*1.44,2.06,p,.06,1.92,.05)
        b.surface(0)
        b.box(black,side*1.5,2.06,z+dir*.672,.07,1.95,.018)
        bar(b,[[side*1.41,2.35,p],[side*1.345,2.35,p],[side*1.345,1.55,p],[side*1.41,1.55,p]],.0155,steel,.06)
        if(dir*side>0){
          b.surface(SHELL)
          b.box(0xb9231c,side*1.4,2.62,p,.045,.17,.11)
          b.surface(0)
          b.box(0xe4e0d6,side*1.4,2.48,p,.03,.07,.09)
        }
        solids.push(solid(side*1.42,2.06,p,.1,1.92,.07,modern?0xc9c5ba:0x9a9d9d))
      }
      screenCase(inRoom(b),stock,side,z)
    }
    yield
    for(const [j,{z,dir}] of rows.entries()){
      seat(b,stock,side,z,dir,!(j>0&&dir>0&&j!==2&&j!==8))
      solids.push(solid(side*.96,FLOOR+.46,z,.93,.1,.46,shell),solid(side*.96,FLOOR+.76,z-dir*.225,.93,.56,.08,shell),solid(side*1.02,FLOOR+.2,z-dir*.01,.84,.4,.34,0x34363a))
    }
    if(modern){
      for(const z of [8.892,9.392,9.892])bench(b,shell,profile,.467,1,(u,d,h)=>[side*(1.2-d),FLOOR+h,z+u])
      bar(b,[[side*.9,FLOOR,10.268],[side*.9,3.25,10.268]],.0175)
      solids.push(solid(side*1.25,FLOOR+.45,9.39,.46,.1,1.45,shell),solid(side*1.42,FLOOR+.76,9.39,.07,.56,1.45,shell))
    }
  }
  yield
  if(!modern){
    // One long seat closes the end of the car.
    bench(b,shell,profile,2.72,3,(u,d,h)=>[u,FLOOR+h,end-.275-d])
    b.surface(0)
    b.box(0x34363a,0,FLOOR+.2,end-.27,2.72,.4,.44)
    for(const s of sides)bar(b,[[s*1.333,1.58,end-.6],[s*1.333,3.2,end-.6]],.019)
    solids.push(solid(0,FLOOR+.45,end-.29,2.72,.1,.46,shell),solid(0,FLOOR+.76,end-.05,2.72,.56,.08,shell))
  }
  b.surface(LINING)
  const inner=modern?.771:0
  for(const s of sides)b.box(modern?wall:0xd9cfc2,s*(inner+1.5)/2,2.17,end-.004,1.5-inner,2.16,.008)
  if(modern)b.box(wall,0,3.2,end-.004,1.56,.11,.008)
  b.box(modern?wall:0xd9cfc2,0,3.16,start+.09,2.96,.19,.1)
  b.surface(0)
  b.box(0x1d1b1c,0,3.1,-8.486,1.367,.18,.123)
  b.strip(0xffffff,[[-.642,3.018,-8.42],[.642,3.018,-8.42]],[[-.642,3.181,-8.42],[.642,3.181,-8.42]],'print',[0,.25,1,.50])
  const row=rows[car%2?4:7]
  paper(b,[car%2?-1.16:1.14,FLOOR+.507,row.z+row.dir*.05],car%2?.3:-2.8,NEWS,car)
  cup(b,[car%2?1.41:-1.41,FLOOR,rows[5].z+rows[5].dir*.28])
  return {hall:{panes:[...panes],solids,from:start,to:end,open:['wall',modern?true:'wall'],shape,grid:metroGrid},
    look:{half:1.47,ceiling:3.245,floor:FLOOR,artic:false,lamps:[[lamp,half],[1,0]],tubes:[fit.pitch,0]}}
}

/** The inside of one leaf of a door, bare steel below the pane. */
export function leaf(b:Batch,stock:ClassicStock,side:number,z:number,wide:number,glass:Opening){
  const x=side*1.517,{wall}=kinds[stock],{left,right,base,top}=glass
  b.surface(LINING)
  b.box(wall,x,(top+3.12)/2,z,.01,3.12-top,wide)
  for(const [a,c] of [[z-wide/2,left],[right,z+wide/2]])b.box(wall,x,(base+top)/2,(a+c)/2,.01,top-base,c-a)
  const low=stock==='M100'?STEEL:LINING
  b.surface(low)
  b.box(low===STEEL?0xa9adad:wall,x,(FLOOR+base)/2,z,.01,base-FLOOR,wide)
  b.surface(0)
  for(const y of [base,top])b.box(black,x-side*.002,y,z,.012,.02,right-left+.02)
  for(const v of [left,right])b.box(black,x-side*.002,(base+top)/2,v,.012,top-base,.02)
}
