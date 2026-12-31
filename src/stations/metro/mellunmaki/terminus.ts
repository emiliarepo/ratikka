import {tube} from '../vuosaari/glass-roof.js'
import type {Batch,Point} from '../../parts/platforms/frame.js'

/* The walls and lamps of Mellunmäki: a low wall of brown steel, windows in a white frame with braces, ribbed panels between them,
 * and one long housing with tubes over each edge of the platform. */

const frame=0xaeb3b3
const luck=(i:number,k:number)=>{const s=Math.sin(i*127.1+k*311.7)*43758.5453;return s-Math.floor(s)}
/** The height of the brown wall, where dust gathers. */
export const sill=.9,sillDepth=.2

/** A printed panel of radishes. */
function radishes(solid:Batch,l:number,r:number,y:number,top:number,z:number,side:number){
  const at=(u:number,v:number,o:number):Point=>[u,v,z-side*o]
  solid.quad(at(l,y,0),at(r,y,0),at(r,top,0),at(l,top,0),0xc9c1a6,[.8,.8,1,1])
  const across=Math.max(2,Math.round((r-l)/.42)),step=(r-l)/across
  for(let i=0;i<across;i++)for(let j=0;j<2;j++){
    const u=l+(i+.5)*step,v=y+(j+.36)*(top-y)/2+(i%2)*.05
    for(let n=0;n<8;n++){
      const p=(m:number):Point=>at(u+Math.sin(m*Math.PI/4)*.052,v+Math.cos(m*Math.PI/4)*.062,.004)
      solid.quad(at(u,v,.004),p(n),p(n+1),p(n+1),0xc4604c,[1,.9,.9,.9])
    }
    solid.quad(at(u-.008,v-.05,.004),at(u+.008,v-.05,.004),at(u+.002,v-.13,.004),at(u-.002,v-.13,.004),0xc4604c)
    for(const lean of [-.09,0,.09])solid.quad(at(u,v+.05,.004),at(u+lean*.5+.035,v+.13,.004),at(u+lean,v+.22,.004),at(u+lean*.5-.035,v+.13,.004),0x4d7043,[.8,1,1,1])
  }
}

/** Every fifteen metres or so a ribbed panel carries the name of the station, below the upper edge of the train windows. */
export const named=(x:number)=>[7,10].includes((Math.round(x/2.5)+36)%12)

/** One bay of the wall from `x` on, `w` wide. */
export function wallBay(solid:Batch,glass:Batch,x:number,w:number,top:number,at:number,side:number){
  const i=Math.round(x/2.5),kind=[8,9].includes((i+36)%12)||top<2.2?'steel':named(x)?'ribbed':'window'
  const z=side*at,face=side*(at-sillDepth/2),end=x+w,height=kind==='steel'?top:sill
  // Brown steel, in sheets that have not all rusted alike.
  for(let k=0;k<2;k++){
    const l=x+k*w/2+.006,r=x+(k+1)*w/2-.006,tone=.85+luck(i*2+k,side)*.3
    solid.quad([l,-1,face],[r,-1,face],[r,height,face],[l,height,face],0x5a3521,[tone*.42,tone*.42,tone,tone*.95])
    // Water has run down from the edge here and there.
    if(luck(i*2+k,side+5)>.72){
      const u=l+luck(i,k+9)*(r-l)*.8,wide=.03+luck(i,k+13)*.07,low=height-.35-luck(i,k+17)*.8
      solid.quad([u,low,face-side*.004],[u+wide*.5,low,face-side*.004],[u+wide,height,face-side*.004],[u,height,face-side*.004],0x35201a,[.75,.75,.8,.8])
    }
  }
  solid.box((x+end)/2,-1,z+side*.02,w,height+1,sillDepth-.05,0x4a2c1c)
  if(kind==='steel'){
    if(top>3)radishes(solid,x+.05,end-.05,1.25,2.15,face-side*.012,side)
    return
  }
  solid.quad([x,sill,face],[end,sill,face],[end,sill,z+side*.1],[x,sill,z+side*.1],0x6b4b38)
  const mid=(x+end)/2
  if(kind==='ribbed'){
    const n=20,step=w/n
    for(let k=0;k<n;k++){
      const l=x+k*step,out=(m:number)=>z-side*(m%2?.045:.005),s=k%2?.62:1.02
      solid.quad([l,sill,out(k)],[l+step,sill,out(k+1)],[l+step,top,out(k+1)],[l,top,out(k)],0x9fa5a9,[s*.8,s*.8,s,s])
    }
    solid.box(mid,1.95,z-side*.06,w,.05,.03,frame)
  }else{
    glass.box(mid,sill,z,w,top-sill,.04,0xb4d2d6)
    for(const u of [x+w/4,mid,x+w*.75])solid.box(u,sill,z-side*.02,.045,top-sill,.05,frame)
    for(const y of [1.65,2.5,3.3])if(y<top-.2)solid.box(mid,y,z-side*.02,w,.045,.05,frame)
    // The braces stand behind the panes.
    const y=Math.min(top-.1,3.6),lean=i%2===0
    tube(solid,[lean?x:end,sill+.05,z+side*.22],[lean?end:x,y,z+side*.22],.035,frame,5)
  }
  solid.box(x,sill,z-side*.03,.1,top-sill,.14,frame)
  solid.box(mid,sill,z-side*.03,w,.07,.12,frame)
}

/** A silver housing over the edge of the platform. One tube of the whole station was replaced by a warmer one. */
export function lampRow(solid:Batch,length:number,z:number,y:number){
  const side=Math.sign(z),mid=length/2,silver=0x9c9fa0
  for(const s of [-1,1])solid.quad([0,y,z+s*.24],[length,y,z+s*.24],[length,y+.42,z+s*.2],[0,y+.42,z+s*.2],silver,[1.05,1.05,.55,.55])
  solid.quad([0,y,z-.24],[length,y,z-.24],[length,y,z+.24],[0,y,z+.24],silver,[.8,.8,.8,.8])
  const pitch=1.56,count=Math.floor(length/pitch)
  for(let i=0;i<count;i++){
    const l=mid+(i-count/2)*pitch+.05,r=l+pitch-.1,warm=side>0&&i===Math.round(count*.27)
    solid.quad([l,y-.004,z-.065],[r,y-.004,z-.065],[r,y-.004,z+.065],[l,y-.004,z+.065],warm?0xffd9a4:0xfffaf0,warm?[1.6,1.6,1.6,1.6]:[2,2,2,2])
  }
}
