import {platformFascia} from './fascia.js'
import {Batch,type Point} from './frame.js'
import {batchArtwork} from './finishes.js'
import {finnooPanels,finnooWaves} from './finnoo.js'
import type {PlatformInterior} from './interior.js'
import {kaitaaRoots} from './kaitaa.js'

type Room=Pick<PlatformInterior,'frame'|'solid'|'tiles'|'dots'|'boards'|'block'|'bench'>&{openFinnooWest?:boolean}
export type PesHall='finnoo'|'kaitaa'
const black=0x202126,white=0xfffdf5,steel=0x93989b

type KaitaaOpening={left:number;right:number;foot:number;shaftEnd:number;shaftRight:number}

export function* pesHall(theme:PesHall,room:Room&Pick<PlatformInterior,'group'>,tile:number,opening?:KaitaaOpening){
  const map=batchArtwork(2048,512,theme==='finnoo'?finnooPanels:kaitaaRoots)
  const art=new Batch(room.frame.world,map)
  pesInterior(theme,room,tile,art,opening)
  const release=yield* art.finishing(room.group)
  return ()=>{release();map.dispose()}
}

export function pesInterior(theme:PesHall,room:Room,tile:number,art:Batch,opening?:KaitaaOpening){
  const {frame,solid,tiles,dots,boards,block,bench}=room
  const {length,half}=frame
  const finnoo=theme==='finnoo',landing=finnoo?0:length
  const wall=(x:number)=>half(x)+4.7
  const shaft=finnoo?undefined:opening
  const mouth=shaft?length+shaft.foot:length
  function ceiling(a:number,b:number,left=-Infinity,right=Infinity){
    const l=(x:number):Point=>[x,6.6,Math.max(left,-wall(x))]
    const r=(x:number):Point=>[x,6.6,Math.min(right,wall(x))]
    solid.quad(l(a),l(b),r(b),r(a),0x111215)
  }
  ceiling(0,mouth)
  if(shaft){
    const end=length+shaft.shaftEnd
    ceiling(mouth,end,-Infinity,shaft.right)
    ceiling(mouth,end,shaft.shaftRight)
    ceiling(end,length)
  }
  if(finnoo)finnooWaves(frame,solid)
  for(const s of [-1,1]){
    const edge=(x:number,y:number,d:number):Point=>[x,y,s*(half(x)+d)]
    function band(d:number,y:number,h:number,color:number){
      solid.quad(edge(0,y,d),edge(length,y,d),edge(length,y+h,d),edge(0,y+h,d),color)
    }
    band(4.7,-1.7,8.3,0x151619)
    band(0,-1.55,1.55,0x777779)
    platformFascia(room,s,6.6,black,landing)
    if(!finnoo||s<0){
      art.quad(edge(0,3.06,-.30),edge(length,3.06,-.30),edge(length,6.52,-.30),edge(0,6.52,-.30),white,
        [1,1,.91,.91],finnoo?7:5)
    }

    const bands=[0,.43,.54,.87,2.34,2.87]
    for(let i=0;i<45;i++){
      const a=i*length/45,b=(i+1)*length/45
      const floor=(x:number,j:number):Point=>[x,0,j===bands.length?0:s*(half(x)-bands[j])]
      for(let j=1;j<=bands.length;j++){
        const color=j===2?0xffce26:j===3?0xeee9dd:j===5?0x55545a:tile
        const batch=j===3?dots:tiles
        const width=(bands[j]??half(a))-bands[j-1]
        batch.quad(floor(a,j-1),floor(b,j-1),floor(b,j),floor(a,j),color,
          [1,.93,.93,1],(b-a)/(j===3?.62:4),j===3?1:width/4,bands[j-1]/4)
      }
    }
    for(const fraction of [.16,.5,.84]){
      const x=length*fraction,z=s*(half(x)-1.4)
      solid.box(x,3.19,z,.19,.59,2.14,black)
      solid.box(x,3.78,z,.06,2.81,.06,steel)
      for(const d of [-1,1]){
        boards.face([x+d*.11,3.23,z+d],[x+d*.11,3.23,z-d],.51,d===(finnoo?1:-1)?boards.combined:boards.diagram)
      }
    }
  }
  for(const s of [-1,1])solid.box(mouth/2,6.18,s*.45,mouth,.19,.19,0x37383d)
  for(let i=0;i<24;i++){
    const x=(i+.5)*length/24
    if(shaft&&x+1.9>mouth&&x<length+shaft.shaftEnd+1)continue
    const z=half(x)-.7
    for(const s of [-1,1]){
      const p=(u:number,v:number):Point=>[x+u+(finnoo?0:v*.19),5.58,v*s]
      solid.quad(p(-.07,.2),p(.07,.2),p(.07,z),p(-.07,z),white,[2,2,2,2])
      solid.box(x+(finnoo?0:.45),5.58,s*2.37,.06,1.01,.06,steel)
      if(!finnoo){
        const rib=(u:number,v:number):Point=>[x+u+v*.19,5.83,v*s]
        solid.quad(rib(-.47,0),rib(.47,0),rib(.47,z),rib(-.47,z),0x48494f)
      }
    }
  }
  for(const fraction of [.17,.5,.83]){
    if(length*fraction+2.6>mouth)continue
    for(const s of [-1,1])for(const dx of [-1.52,1.52])bench(length*fraction+dx,.37*s,s)
  }
  for(const x of [length/3,2*length/3]){
    block(x,0,.72)
    solid.box(x,0,0,.32,2.32,1.34,black)
    for(const s of [-1,1])boards.face([x+s*.18,1.28,s*.64],[x+s*.18,1.28,-s*.64],.61,boards.diagram)
  }
  for(const x of [0,length]){
    const w=half(x),d=x===0?1:-1
    const panel=(z:number,y:number,width:number,h:number,inset:number,color:number)=>
      solid.quad([x+d*inset,y,z-width/2],[x+d*inset,y,z+width/2],
        [x+d*inset,y+h,z+width/2],[x+d*inset,y+h,z-width/2],color)
    panel(0,4.19,2*wall(x),2.41,0,0x414246)
    if(!finnoo&&x===landing&&opening){
      const {left,right}=opening
      for(const [a,b] of [[-w,left],[right,w]]){
        panel((a+b)/2,0,b-a,4.19,0,black)
        panel((a+b)/2,.12,b-a-.16,3.94,.04,0x485962)
      }
      continue
    }
    const open=finnoo&&x===0&&room.openFinnooWest
    if(open){
      panel(0,0,w*.07,4.19,0,0xaaa79f)
      for(const s of [-1,1])panel(s*w*.9025,0,w*.195,4.19,0,0xaaa79f)
    }else panel(0,0,2*w,4.19,0,0xaaa79f)
    if(x!==landing){
      panel(0,0,2.1,2.33,.04,steel)
      panel(0,0,.05,2.33,.07,black)
      continue
    }
    for(const s of [-1,1]){
      const z=s*w*.42
      if(open){
        panel(z,2.42,w*.77,3.10,.04,black)
        for(const side of [-1,1])panel(z+side*w*.305,0,w*.16,2.42,.04,black)
      }else panel(z,0,w*.77,5.52,.04,black)
      for(let j=-2;j<=2;j++){
        const centre=z+j*w*.15
        if(!open||Math.abs(j)===2)panel(centre,.07,w*.14,2.35,.07,0x485962)
        panel(centre,3.16,w*.14,2.27,.07,0x647580)
        if(!open||Math.abs(j)===2)panel(centre+w*.056,.81,.045,.84,.09,steel)
      }
      boards.face([x+d*.1,2.47,z+d*w*.37],[x+d*.1,2.47,z-d*w*.37],.64,0)
    }
  }
}
