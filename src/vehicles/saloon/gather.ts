import type {Work} from '../../core/works.js'
import type {Opening} from './sunlight.js'

type Three=readonly [number,number,number]
/** A box in metres of the car body, and how much light it throws back. */
export interface Solid {from:Three;to:Three;ink:Three}
/** An end that leads on into the next body, one with a window in it, a plain wall, or the black wall of a cab. */
export type End=boolean|'glass'|'wall'
/** What decides how daylight spreads in one car body: where its panes are, what stands in it, and its two ends. An end that is
 * `open` leads on into the next body, and the other one is the wall of a cab. */
export interface Hall {panes:readonly Opening[];solids:readonly Solid[];from:number;to:number;open:readonly [End,End];shape?:Shape;grid?:Grid
  /** The same things box by box, as close to their real shape as a hand is wide, for the shade where they meet. */
  close?:readonly Pick<Solid,'from'|'to'>[]}
/** Light for each point and each way that a face can look: RGB of the day, and how much the lamps give. */
export interface Spread {day:Float32Array;lamps:Float32Array}
/** The cross-section of a room: half its width, its lowest floor, the edge of the ceiling, and its middle, which is higher as far as `raised` from the middle of the car. */
export interface Shape {half:number;floor:number;edge:number;top:number;raised:number}

/** Points across the car and upwards. */
export const ACROSS=12,UP=16
/** Metres between two points across the car, upwards and along it, and the height where they begin. */
export interface Grid {cell:Three;foot:number}
export const TRAM:Grid={cell:[.18,.18,.18],foot:.27}
/** Numbers for each point: six ways in three colours by day, and six ways under the lamps. */
const WAYS=24
const leftOf=({cell}:Grid)=>-ACROSS*cell[0]/2
const ARTIC:Shape={half:1.09,floor:.36,edge:2.5,top:2.69,raised:.68}
/** As many things as this can stand in one car. */
const MOST=250
const RAYS=96,BOUNCES=3
const PANEL:Three=[.62,.64,.64],CEILING:Three=[.74,.74,.72],RUBBER:Three=[.13,.133,.136],BLACK:Three=[.02,.02,.022]
export const slices=({from,to,grid=TRAM}:Pick<Hall,'from'|'to'|'grid'>)=>Math.ceil((to-from)/grid.cell[2])+2

const rays=Array.from({length:RAYS},(_,i):Three=>{
  const y=1-2*(i+.5)/RAYS,r=Math.sqrt(1-y*y),a=i*2.399963
  return [Math.cos(a)*r,y,Math.sin(a)*r]
})
/** The six ways that a face can look: right, left, up, down, back and ahead. */
const facing=rays.map(([x,y,z])=>[x,-x,y,-y,z,-z].map(v=>Math.max(0,v)))
const whole=facing.reduce((sum,own)=>sum.map((v,i)=>v+own[i]),[0,0,0,0,0,0])
const BESIDE:readonly Three[]=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]
/** What a ray that leaves through a pane meets: the sky, the houses across the street below it, and the paving. 1 is the open sky. */
const outside=(y:number)=>y<0?.5:.62+.38*Math.min(1,Math.max(0,(y-.15)/.5))
/** The light behind the glass of a cab, and further down the car. */
const CAB=.2,BEYOND=.17
/** The lamps of the next body, seen through the joint, and how much a metre of lamp gives. */
const NEXT=.2,TUBE=1.35
/** How far a lamp still counts, and the metres between two points of it. */
const REACH=3.6,STEP=.4

/** Follow the light that comes in through the panes, on its way over floor, seats, walls and ceiling. Gives RGB for each point and each
 * way that a face can look, as a share of what the open sky would give. The six ways lie side by side across the car. The lamps, two rows
 * `lampAt` metres from the middle, spread in the same way. */
export function* gather({panes,solids,from:start,to:end,open,grid=TRAM,shape:{half:HALF,floor:FLOOR,edge:EDGE,top:TOP,raised:RAISED}=ARTIC}:Hall,lampAt=.565):Work<Spread>{
  const {cell:[CX,CY,CZ],foot:FOOT}=grid,LEFT=leftOf(grid),above=FLOOR-ARTIC.floor
  const deep=slices({from:start,to:end,grid}),first=start-CZ,count=ACROSS*UP*deep,light=new Float32Array(count*WAYS)
  const cellAt=(x:number,y:number,z:number)=>{
    const i=Math.min(ACROSS-1,Math.max(0,Math.floor((x-LEFT)/CX))),j=Math.min(UP-1,Math.max(0,Math.floor((y-FOOT)/CY)))
    return (Math.min(deep-1,Math.max(0,Math.floor((z-first)/CZ)))*UP+j)*ACROSS+i
  }
  const through=(u:number,y:number,z:number)=>{
    for(const p of panes)if(p.side*u>0&&z>p.left&&z<p.right&&y>p.base&&y<p.top)return true
    return false
  }
  const free=new Uint8Array(count),known=new Float32Array(count*WAYS)
  if(solids.length>MOST)throw Error('Too much stands in this car')
  // Every ray that ends on something remembers the point before it, the way that face looks, and its colour.
  const met=new Int32Array(count*RAYS).fill(-1),inks=[PANEL,CEILING,RUBBER,BLACK,...solids.map(s=>s.ink)]
  /** What the lamps give this point past all that stands in the way. */
  const underTubes=(x:number,y:number,z:number,cell:number)=>{
    const top=(lampAt<RAISED?TOP:EDGE)-.03,up=top-y
    if(up<.04)return
    for(const side of [-1,1])for(let at=Math.max(start+STEP/2,z-REACH+((start-z)%STEP+STEP)%STEP);at<Math.min(end,z+REACH);at+=STEP){
      const u=side*lampAt-x,w=at-z,far=Math.hypot(u,up,w)
      let free=true
      for(let s=0,o=0;free&&s<solids.length;s++,o+=6){
        let from=0,to=1
        for(let axis=0;axis<3&&from<to;axis++){
          const way=axis===0?u:axis===1?up:w,own=axis===0?x:axis===1?y:z,a=(box[o+axis]-own)/(way||1e-9),b=(box[o+3+axis]-own)/(way||1e-9)
          from=Math.max(from,Math.min(a,b))
          to=Math.min(to,Math.max(a,b))
        }
        free=from>=to
      }
      if(!free)continue
      const share=TUBE*STEP/Math.PI*up/far/Math.max(far*far,.09)
      known[cell*WAYS+18+(u>0?0:1)]+=share*Math.abs(u)/far
      known[cell*WAYS+20]+=share*up/far
      known[cell*WAYS+18+(w>0?4:5)]+=share*Math.abs(w)/far
    }
  }
  const box=Float64Array.from(solids.flatMap(({from,to})=>[...from,...to]))
  for(let k=0;k<deep;k++){
    for(let j=0;j<UP;j++)for(let i=0;i<ACROSS;i++){
      const x=LEFT+(i+.5)*CX,y=FOOT+(j+.5)*CY,z=first+(k+.5)*CZ,cell=(k*UP+j)*ACROSS+i
      if(Math.abs(x)>HALF||y<FLOOR||y>(Math.abs(x)<RAISED?TOP:EDGE)||z<start||z>end||solids.some(({from:a,to:b})=>x>a[0]&&x<b[0]&&y>a[1]&&y<b[1]&&z>a[2]&&z<b[2]))continue
      free[cell]=1
      underTubes(x,y,z,cell)
      for(let r=0;r<RAYS;r++){
        const ray=rays[r],u=ray[0],v=ray[1],w=ray[2],a=1/u,b=1/v,c=1/w
        let far=(u>0?HALF-x:-HALF-x)/u,face=u>0?1:0,ink=0
        const up=v>0?(TOP-y)/v:(FLOOR-y)/v,along=((w>0?end:start)-z)/w
        if(up<far){far=up;face=v>0?3:2;ink=v>0?1:2}
        if(v>0){
          // The ceiling comes down towards the windows.
          const edge=Math.max(0,(EDGE-y)/v)
          if(edge<far&&Math.abs(x+u*edge)>RAISED){far=edge;face=3;ink=1}
        }
        if(along<far){far=along;face=w>0?5:4;ink=0}
        for(let s=0,o=0;s<solids.length;s++,o+=6){
          // Most boxes stand in another row.
          let near=((w>0?box[o+2]:box[o+5])-z)*c,last=((w>0?box[o+5]:box[o+2])-z)*c,side=w>0?5:4
          if(near>=far||last<=0)continue
          const nx=((u>0?box[o]:box[o+3])-x)*a
          if(nx>near){near=nx;side=u>0?1:0}
          last=Math.min(last,((u>0?box[o+3]:box[o])-x)*a)
          if(near>=last)continue
          const ny=((v>0?box[o+1]:box[o+4])-y)*b
          if(ny>near){near=ny;side=v>0?3:2}
          if(near<=0||near>=far||near>=last||near>=((v>0?box[o+4]:box[o+1])-y)*b)continue
          far=near
          ink=4+s
          face=side
        }
        const hx=x+u*far,hy=y+v*far,hz=z+w*far
        let glow=-1,next=0
        if(ink===0&&face<2&&through(u,hy,hz))glow=outside(v)
        else if(ink===0&&face>3){
          const end=open[w>0?1:0]
          if(end==='glass')glow=hy>1.46+above?outside(v):-1
          else if(end===true){
            glow=Math.abs(hx)<.83&&hy<2.38+above?BEYOND:-1
            next=NEXT
          }
          else if(end===false){
            if(hy>1.36+above&&hy<2.55+above)glow=CAB
            ink=3
          }
        }
        if(glow>=0){
          for(let d=0;d<6;d++){
            const share=glow*facing[r][d]/whole[d]
            for(let c=0;c<3;c++)known[cell*WAYS+d*3+c]+=share
            known[cell*WAYS+18+d]+=next*facing[r][d]/whole[d]
          }
        }else{
          const off=(face%2?-.5:.5)*grid.cell[face>>1]
          met[cell*RAYS+r]=(cellAt(hx+(face<2?off:0),hy+(face>>1===1?off:0),hz+(face>3?off:0))*6+face)*256+ink
        }
      }
    }
    if(k%4===3||solids.length>50)yield
  }
  /** Points inside a seat or a wall take the light of those beside them, or it would leak out dark. */
  const spread=()=>{
    const done=free.slice()
    for(let turn=0;turn<3;turn++){
      const before=done.slice()
      for(let k=0;k<deep;k++)for(let j=0;j<UP;j++)for(let i=0;i<ACROSS;i++){
        const cell=(k*UP+j)*ACROSS+i
        if(before[cell])continue
        let n=0
        for(const [a,b,c] of BESIDE){
          const x=i+a,y=j+b,z=k+c,from=(z*UP+y)*ACROSS+x
          if(x<0||y<0||z<0||x>=ACROSS||y>=UP||z>=deep||!before[from])continue
          for(let v=0;v<WAYS;v++)light[cell*WAYS+v]=(light[cell*WAYS+v]*n+light[from*WAYS+v])/(n+1)
          n++
        }
        if(n)done[cell]=1
      }
    }
  }
  light.set(known)
  for(let turn=0;turn<BOUNCES;turn++){
    spread()
    const next=known.slice()
    for(let cell=0;cell<count;cell++){
      if(cell%3000===2999)yield
      if(free[cell])for(let r=0;r<RAYS;r++){
      const hit=met[cell*RAYS+r]
      if(hit<0)continue
      const ink=inks[hit&255],own=facing[r],face=(hit>>8)%6,from=((hit>>8)-face)/6*WAYS,o=from+face*3,pale=(ink[0]+ink[1])/2
      for(let d=0;d<6;d++)if(own[d]){
        for(let c=0;c<3;c++)next[cell*WAYS+d*3+c]+=light[o+c]*ink[c]*own[d]/whole[d]
        next[cell*WAYS+18+d]+=light[from+18+face]*pale*own[d]/whole[d]
      }
    }
    }
    light.set(next)
    yield
  }
  spread()
  const day=new Float32Array(count*18),lamps=new Float32Array(count*6)
  for(let cell=0;cell<count;cell++){
    day.set(light.subarray(cell*WAYS,cell*WAYS+18),cell*18)
    lamps.set(light.subarray(cell*WAYS+18,cell*WAYS+WAYS),cell*6)
  }
  return {day,lamps}
}

/** How far from each point the nearest thing is: so many points in one of those cells, and the distance that counts as far away. */
export const FINE=3,AWAY=.3
/** The distance from every fine point of a room to its walls and to what stands in it, from 0 to 255. */
export function* distances({solids,close,from:start,to:end,grid=TRAM,shape:{half,floor,edge,top,raised}=ARTIC}:Hall):Work<Uint8Array>{
  // Boxes that only stand for the light are a little larger than what they stand for.
  const less=close?0:.03,size=grid.cell.map(v=>v/FINE),LEFT=leftOf(grid),FOOT=grid.foot,corner=[LEFT,FOOT,start-grid.cell[2]],deep=slices({from:start,to:end,grid})*FINE,wide=ACROSS*FINE,high=UP*FINE,out=new Uint8Array(wide*high*deep).fill(255)
  const at=(i:number,j:number,k:number)=>(k*high+j)*wide+i
  for(let j=0;j<high;j++)for(let i=0;i<wide;i++){
    const x=Math.abs(LEFT+(i+.5)*size[0]),y=FOOT+(j+.5)*size[1]
    // Below the windows the wall stands further in than the glass.
    const off=Math.max(0,Math.min(AWAY,(y>floor+.78?half+.04:half-.017)-x,y-floor,(x<raised?top:edge)-y))/AWAY*255
    for(let k=0;k<deep;k++)out[at(i,j,k)]=off
  }
  yield
  for(const [n,{from,to}] of (close??solids).entries()){
    const a=from.map(v=>v+less),b=to.map(v=>v-less)
    const range=(axis:number,most:number)=>[Math.max(0,Math.floor((a[axis]-AWAY-corner[axis])/size[axis])),Math.min(most-1,Math.ceil((b[axis]+AWAY-corner[axis])/size[axis]))]
    const [[i0,i1],[j0,j1],[k0,k1]]=[range(0,wide),range(1,high),range(2,deep)]
    const off=(axis:number,n:number)=>{const v=corner[axis]+(n+.5)*size[axis];return Math.max(a[axis]-v,v-b[axis],0)}
    for(let k=k0;k<=k1;k++)for(let j=j0;j<=j1;j++){
      const across=off(2,k)**2+off(1,j)**2
      if(across<AWAY*AWAY)for(let i=i0;i<=i1;i++){
        const here=at(i,j,k),own=Math.sqrt(across+off(0,i)**2)/AWAY*255
        if(own<out[here])out[here]=own
      }
    }
    if(n%12===11)yield
  }
  return out
}

/** Where a point of the car lies in that grid, in cells from its corner. */
export const cellOf=(x:number,y:number,z:number,start:number,grid=TRAM):Three=>[(x-leftOf(grid))/grid.cell[0],(y-grid.foot)/grid.cell[1],(z-start)/grid.cell[2]+1]
