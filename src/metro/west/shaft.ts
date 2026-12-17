import type {Batch,Point} from '../stations/frame.js'
import type {TicketHall} from '../passage/hall.js'
import type {WestPanels} from './panels.js'
import {lightwell} from './ceiling.js'
import {KOIVUSAARI,LAUTTASAARI} from './layout.js'

// Travel towards the platform is +s. Third lane lies on the left of the
// existing pair; the hall mouth and the glass/flanking walls follow that bank.
export function westernShaft(id:string,batch:Batch,start:number,end:number,high:boolean,sample:(s:number)=>{y:number},
  hall:TicketHall,skin:WestPanels){
  const sea=id===KOIVUSAARI,ice=id===LAUTTASAARI
  const l=-3.8,r=2.16,H=3.88
  const count=Math.ceil((end-start)/(high?.42:.62))
  const upper=start===hall.end&&(!ice||hall.activeExit==='B')?lightwell(hall,batch,skin,sample,count,end):undefined
  const steps=upper?.steps??0
  if(upper&&!sea&&!ice){
    const top=upper.roof
    // Level grey grid above the upper comb, then a tiled return into the
    // descending soffit. Stylised blue meander, not a tracing of the artwork.
    const s=start+steps*(end-start)/count
    const turns=[
      '......###########.....######.',
      '#####.#.........#.###.#....#.',
      '....#.#.#######.#.#.#.#.##.#.',
      '###.#.#.#.....#.#.#.#.#.#..#.',
      '..#.#.#.#.###.#...#.#...#.##.',
      '#.#...#.#.#...#####.#####....',
      '#.#####.#.#.............####.',
      '#.......#.#.#####.#####....#.',
      '#########.#.#...#.#...####.#.',
      '..........#.#.#.#.#.#....#.#.',
      '.##########.#.#.#...####.#.#.',
      '.#..........#.#.####...#...#.',
      '.#.##########.#......#.#####.',
    ]
    const rows=turns.length,cols=turns[0].length
    const d=(r-l)/cols,h=(top(s)-H)/rows
    // Fine-grain glazed ceramic joints follow the staggered blue/white line.
    batch.quad([s+.006,H,l],[s+.006,H,r],[s+.006,top(s),r],[s+.006,top(s),l],0x777777)
    for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
      const x=l+d*j,y=top(s)-h*i
      const gloss=.9+.085*Math.cos(j*.53+i*.06)
      batch.quad([s,y,x],[s,y,x+d-.004],[s,y-h+.004,x+d-.004],[s,y-h+.004,x],
        turns[i][j]==='#'?0x0d2752:0xf9f6ec,[gloss+.07,gloss+.05,gloss,gloss])
    }
  }
  const steel=0x9caab3,ink=0x222a37
  const a0=(s:number)=>.35*Math.sin(.82*s)+.21*Math.sin(.26*s)
  for(let i=0;i<count;i++){
    const a=start+(end-start)*i/count,b=start+(end-start)*(i+1)/count
    batch.quad([a,-.29,l],[a,-.29,r],[b,-.29,r],[b,-.29,l],ink)
    if(i<steps)continue
    const h=H,t=H
    batch.quad([a,h,l],[a,h,r],[b,t,r],[b,t,l],ice?0x223041:sea?0x303337:0x323d48)
    if(i%3===0)batch.quad([a,h-.012,l],[a,h-.012,r],[a+.044,h-.012,r],[a+.044,h-.012,l],0x627181)
    for(const z of [l,r]){
      const k=z<0?1:-1
      const p=(s:number,h:number,inset=0):Point=>[s,h,z+k*inset]
      const panel=(y:number,h:number,c:number,d=0)=>{
        batch.quad(p(a,y,d),p(a,h,d),p(b,h,d),p(b,y,d),c,[.62,1.3,1.24,.68])
      }
      panel(-.29,.35,steel)
      panel(.35,3.54,sea?0xc6d4e5:ice?0xbad7df:0xe6e5e0)
      batch.quad(p(a,3.54),p(a,h),p(b,t),p(b,3.54),ink)
      if(sea&&k>0){
        // Deep-water caustics on the long glass lining. Waves join continuously.
        const track=(s:number,j:number)=>p(s,.47+j*.33+(.35+.5*Math.sin(j*.38))*a0(s+j*.31),.019)
        for(let j=0;j<9;j++){
          const tint=.93+.11*Math.cos(i*.32+j*.72)
          batch.quad(track(a,j),track(b,j),track(b,j+1),track(a,j+1),
            [0xe2e9f1,0xdee6ef,0xd3e0ee,0xbed0ef,0xb5c8e3,0xb0c3dc,0xc0cef1,0xd8dfeb,0xe3f0f3][j],
            [.88*tint,.98*tint,1.15*tint,1.21*tint])
        }
      }else if(sea){
        // Helin & Co specify red Mäntsälä granite opposite the sea-glass wall.
        const h0=(i%2?.18:0)+((a-start)%.88)/.88*.45
        skin.panel('slate',p(a,.35,.017),p(b,.35,.017),p(b,3.54,.017),p(a,3.54,.017),
          0xf3cbbe,[.47,.54,.88,.84],[h0,h0+.28,.02,.98])
      }else if(ice&&k>0){
        panel(.35,3.54,0xdcdcde,.016)
        for(const y of [.42,1.36,2.37,3.39])panel(y,y+.018,0xb9bebe,.026)
        if(i%3===0)batch.quad(p(a,.35,.052),p(a,3.54,.052),p(a+.03,3.54,.052),p(a+.03,.35,.052),0xb9bebe)
      }else if(ice){
        // White glass broken into irregular slabs of pack ice.
        const joint=(j:number)=>1.87+Math.sin(j*.43)*.67+.46*Math.cos(j*.85)
        const m=joint(i),n=joint(i+1)
        batch.quad(p(a,.35,.017),p(b,.35,.017),p(b,n,.017),p(a,m,.017),0x74c9da,[.68,.7,.98,1.12])
        batch.quad(p(a,m+.043,.017),p(b,n+.043,.017),p(b,3.54,.017),p(a,3.54,.017),0xdefaff,[1.1,.86,.97,1.14])
        if(i%4===0)batch.quad(p(a,m,.032),p(b,3.51,.032),p(b,3.39,.032),p(a,m-.09,.032),0x92b5c7)
      }else{
        for(let j=0;j<5;j++){
          const y=.53+j*.36
          panel(y,y+.178,(j+i)%2?0x0d5194:0x699ec7,.027)
        }
      }
      if(i%3===0&&(!sea||k>0))batch.quad(p(a,.35,.046),p(a,3.54,.046),p(a+.029,3.54,.046),p(a+.029,.35,.046),steel)
      for(const inset of sea||ice?[.22]:[.7,1.9]){
        batch.quad(p(a,h-.065,inset),p(b,t-.065,inset),p(b,t-.065,inset+.092),p(a,h-.065,inset+.092),0xfffce9)
      }
    }
  }
  if(upper&&(sea||ice)){
    const {s,lip}=upper
    batch.quad([s,lip,l],[s,lip,r],[s,H,r],[s,H,l],ink)
  }
  for(const s of [start,end]){
    if(Math.abs(s-hall.start)<1e-6||Math.abs(s-hall.end)<1e-6)continue
    for(const [u,v] of [[l,-1.8],[1.8,r]])
      batch.quad([s,-.29,u],[s,H,u],[s,H,v],[s,-.29,v],0x87919b)
    const points=[[-1.8,2.95],[-1.21,3.54],[1.21,3.54],[1.8,2.95]]
    for(let i=1;i<points.length;i++){
      const [u,h]=points[i-1],[v,t]=points[i]
      batch.quad([s,h,u],[s,H,u],[s,H,v],[s,t,v],ink)
    }
  }
}
