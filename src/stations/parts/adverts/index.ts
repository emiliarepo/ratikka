import {Group} from 'three'
import {Batch,touch,type Point} from '../platforms/frame.js'
import {batchArtwork} from '../platforms/finishes.js'
import type {Steps} from '../../../core/works.js'
import {arrange,hanging,type Poster} from './choice.js'

const WIDE=640,HIGH=960,COLUMNS=3,ROWS=2
/** Plain card under the posters, for the mounts. */
const CARD=16
const white=0xffffff,mount=0x23272a

interface Frame {a:Point;b:Point;h:number;light:readonly number[]}

const file=(name:Poster)=>new URL('../../../adverts/'+name+'.webp',import.meta.url)
async function picture(name:Poster,scale:number,signal:AbortSignal){
  const response=await fetch(file(name),{signal})
  if(!response.ok)throw Error('No poster '+name)
  return createImageBitmap(await response.blob(),{resizeWidth:WIDE*scale,resizeHeight:HIGH*scale,resizeQuality:'high'})
}

const between=(p:Point,q:Point,t:number):Point=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,p[2]+(q[2]-p[2])*t]
const distance=(p:Point,q:Point)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])
/** A number from 0 to 1 that belongs to a place. */
const chance=(p:Point)=>{
  const s=Math.sin(p[0]*12.9898+p[1]*4.1414+p[2]*78.233)*43758.5453
  return s-Math.floor(s)
}

/** The advertising frames of one station. They share one sheet, one mesh and one draw. The sheet
 * is fetched when the station is built and leaves with it. */
export function adverts(world:(p:Point)=>Point,station:string,now=Date.now()){
  const frames:Frame[]=[]
  /** A frame from its lower left to its lower right corner, as people see it. */
  function frame(a:Point,b:Point,h:number,light:readonly number[]=[.86,.89,1.17,1.07]){
    const n=distance(a,b)>1.2*h?2:1
    for(let i=0;i<n;i++)frames.push({a:between(a,b,i/n),b:between(a,b,(i+1)/n),h,light})
  }
  function* finishing(group:Group):Steps<()=>void>{
    if(!frames.length||typeof document==='undefined')return ()=>{}
    const names=hanging(station,now),scale=touch?.matches?.5:1
    const width=COLUMNS*WIDE,height=ROWS*HIGH+CARD
    const leaving=new AbortController()
    let pictures:ImageBitmap[]=[],shown=false,blank=false
    const load=async()=>{pictures=await Promise.all(names.map(name=>picture(name,scale,leaving.signal)))}
    const map=batchArtwork(width*scale,height*scale,function*(c){
      c.scale(scale,scale)
      c.fillStyle='#fff'
      c.fillRect(0,0,width,height)
      // The pictures went after the first upload. A lost graphics context asks for them again.
      if(!pictures.length&&shown&&!blank)load().then(()=>{map.needsUpdate=true},()=>{blank=true})
      for(const [i,image] of pictures.entries()){
        c.drawImage(image,i%COLUMNS*WIDE,Math.floor(i/COLUMNS)*HIGH,WIDE,HIGH)
        yield
      }
    })
    map.onUpdate=()=>{
      for(const image of pictures)image.close()
      pictures=[]
      shown=true
    }
    const batch=new Batch(p=>p,map)
    const chosen=arrange(frames.map(({a,b})=>world(between(a,b,.5))),names.length)
    for(const [i,{a,b,h,light}] of frames.entries()){
      const wide=distance(a,b),size=Math.min(wide*HIGH/WIDE,h)*.985
      const luck=chance(a),turn=luck<.07?(luck<.035?-1:1)*.014:0
      // Corners in the frame's own plane, from its middle.
      const at=(x:number,y:number):Point=>{const p=between(a,b,.5+x/wide);return world([p[0],p[1]+h/2+y,p[2]])}
      const x=size*WIDE/HIGH/2,y=size/2
      const inner=([[-x,-y],[x,-y],[x,y],[-x,y]] as const).map(([u,v])=>at(u-v*turn,v+u*turn))
      const outer=([[-wide/2,-h/2],[wide/2,-h/2],[wide/2,h/2],[-wide/2,h/2]] as const).map(([u,v])=>at(u,v))
      for(let k=0;k<4;k++){
        const j=(k+1)%4
        batch.quad(outer[k],outer[j],inner[j],inner[k],mount,[light[k],light[j],light[j],light[k]],.6,.4*CARD/height,.3*CARD/height,.4)
      }
      const cell=chosen[i],u=cell%COLUMNS/COLUMNS,v=1-(Math.floor(cell/COLUMNS)+1)*HIGH/height
      const edge=1.5
      // A few have hung in the light for longer than was paid for.
      const tint=luck>.93?0xfff0cc:white
      batch.quad(inner[0],inner[1],inner[2],inner[3],tint,[...light],
        u+(WIDE-edge)/width,(HIGH-2*edge)/height,v+edge/height,u+edge/width)
    }
    const paper=new Group()
    paper.name='adverts'
    const dispose=yield* batch.finishing(paper)
    const hang=()=>{if(!leaving.signal.aborted)group.add(paper)}
    // Without the pictures the frames hold white paper.
    if(typeof createImageBitmap!=='function')hang()
    else load().then(hang,()=>{blank=true;hang()})
    return ()=>{
      leaving.abort()
      for(const image of pictures)image.close()
      dispose()
      map.dispose()
    }
  }
  return {frame,finishing}
}
export type Adverts=ReturnType<typeof adverts>
