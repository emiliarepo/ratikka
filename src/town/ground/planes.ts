import {contains} from '../../core/triangles.js'
import {list,numbers,record} from '../../core/rc.js'
import type {Building,Shift} from './spatial.js'

/** The ground between houses as a gardener or a paver leaves it: planes that meet in a crease. The survey has whole centimetres every metre and
 * swells between them like cloth. It also kept the heaps of sites where a house stands today. */
const SIZE=192,N=SIZE+1
/** What people laid flat: paving, gravel, sand and asphalt away from the road. */
const LAID:ReadonlySet<number>=new Set([5,6,9,10,11,19,23])
/** Bare ground, where heaps lay. */
const BARE:ReadonlySet<number>=new Set([5,9,15])
const ROCK=4
/** What gives way beside them. */
const SOFT:ReadonlySet<number>=new Set([0,1,2,3,14,15])
/** Metres of a wave that goes, for paving and for bare ground. */
const PAVED=5,OPEN=8
/** Metres that the ground may move, for the same two. */
const PAVED_MOST=.4,OPEN_MOST=.8

export interface Lot {x:number;z:number;factor:number;h:Int16Array;ground:Uint8Array;shift?:Shift;buildings:readonly Building[];steps?:unknown;retaining?:unknown;quays?:unknown}
/** The heights before, and how far each point went from there, in centimetres. */
export interface Laid {before:Int16Array;moved:Int16Array}

/** Changes `h` in place. The ground stays where it is around each line of `moorings`, five numbers each, along the tracks, four each, and
 * at the edges of train platforms, two each.
 * It also stays at the edge of the tile, because the next tile cannot know what happens here. */
export function layPlanes(tile:Lot,moorings:Float32Array=new Float32Array(),tracks:Float32Array=new Float32Array(),platforms:Float32Array=new Float32Array()):Laid|undefined{
  const {h,ground,factor,shift}=tile,dim=SIZE*factor+2,size=N*N,before=h.slice(),filled=fillQuays(tile)
  const done=()=>{const moved=new Int16Array(size);for(let p=0;p<size;p++)moved[p]=h[p]-before[p];return {before,moved}}
  // What a point is: 0 stays, 1 soft, 2 paving, 3 bare, 4 below a house, 5 rock.
  const kind=new Uint8Array(size)
  const at=(i:number,k:number)=>ground[(Math.floor(k*factor)+1)*dim+Math.floor(i*factor)+1]
  for(let k=1;k<N-1;k++)for(let i=1;i<N-1;i++){
    let laid=0,bare=0,soft=0,rock=0,other=0
    for(const a of [-.7,-.2,.2,.7])for(const b of [-.7,-.2,.2,.7]){
      const id=at(i+a,k+b)
      if(BARE.has(id))bare++
      else if(LAID.has(id))laid++
      else if(SOFT.has(id))soft++
      else if(id===ROCK)rock++
      else other++
    }
    // Close to the sea a few centimetres decide what is wet.
    kind[k*N+i]=other||before[k*N+i]<60?0:rock>3?5:bare>7?3:laid?2:1
  }
  if(!kind.some(v=>v===2||v===3)&&!tile.buildings.length)return filled?done():undefined
  const owner=new Int32Array(size).fill(-1)
  tile.buildings.forEach(({rings,base},house)=>{for(const poly of rings){
    const xs=poly[0].map(p=>p[0]-tile.x),zs=poly[0].map(p=>p[1]-tile.z)
    for(let k=Math.max(1,Math.ceil(Math.min(...zs)));k<=Math.min(N-2,Math.max(...zs));k++)for(let i=Math.max(1,Math.ceil(Math.min(...xs)));i<=Math.min(N-2,Math.max(...xs));i++)
      if(kind[k*N+i]&&contains(i+tile.x,k+tile.z,poly[0])){
        kind[k*N+i]=4
        if(typeof base==='number')owner[k*N+i]=house
      }
  }})
  for(const p of shift?.points.keys()??[])for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++)kind[p+b*N+a]=0
  moorAll(tile,kind,moorings,tracks,platforms)
  // Grass goes along only as far as the paving beside it moves.
  const work=kind.slice()
  for(let p=0;p<size;p++)if(work[p]===1){
    let close=false
    for(let b=-3;b<=3&&!close;b++)for(let a=-3;a<=3;a++){const q=p+b*N+a;if(q>=0&&q<size&&kind[q]>1&&kind[q]<4){close=true;break}}
    if(!close)kind[p]=0
  }else if(work[p]===5)kind[p]=0
  const z=Float64Array.from(h,v=>v*.01),free:number[]=[]
  clearHeaps(work,z)
  digOut(tile.buildings,work,owner,z)
  const from=z.slice()
  for(let p=0;p<size;p++)if(work[p]&&Math.abs(z[p]-h[p]*.01)>.005)kind[p]=work[p]===5?0:work[p]
  for(let p=0;p<size;p++)if(kind[p]&&p%N>1&&p%N<N-2&&p>=2*N&&p<size-2*N)free.push(p)
  if(!free.length)return filled?done():undefined
  // A wall ends at the floor of its house, and nobody may look below it.
  const least=new Float64Array(size).fill(-1e3)
  for(let p=0;p<size;p++)if(owner[p]>=0)for(let b=-2;b<=2;b++)for(let a=-2;a<=2;a++){
    const q=p+b*N+a
    if(q>=0&&q<size)least[q]=Math.max(least[q],Math.min(h[q]*.01,Number(tile.buildings[owner[p]].base)))
  }
  const pull=[0,1/2.5**4,1/PAVED**4,1/OPEN**4,1/60**4],most=[0,.3,PAVED_MOST,OPEN_MOST,3]
  // Each bend costs by its size, not by its square, so a few sharp creases are cheaper than many soft waves.
  const bend=(a:number)=>1/Math.sqrt(1+(a/.012)**2)
  const wx=new Float64Array(size).fill(1),wz=new Float64Array(size).fill(1),wd=new Float64Array(size).fill(1)
  const stir=new Float64Array(size)
  for(let turn=0;turn<4;turn++){
    stir.fill(0)
    if(turn)for(const p of free)for(const q of [p,p-1,p+1,p-N,p+N]){
      wx[q]=bend(z[q-1]-2*z[q]+z[q+1])
      wz[q]=bend(z[q-N]-2*z[q]+z[q+N])
      wd[q]=bend(z[q]-z[q+1]-z[q+N]+z[q+N+1])
    }
    // Most of the ground lies still after a few passes.
    let busy=free
    for(let pass=0;pass<36&&busy.length;pass++){
      if(pass%6===0&&pass){
        busy=busy.filter(p=>stir[p]>3e-4||stir[p-1]>3e-4||stir[p+1]>3e-4||stir[p-N]>3e-4||stir[p+N]>3e-4)
        stir.fill(0)
      }
      for(let n=0;n<busy.length;n++){
        const p=busy[pass&1?busy.length-1-n:n],w=pull[kind[p]]
        let top=w*from[p],low=w
        // x: rows centred on p-1, p and p+1. The same for z.
        let c=wx[p-1];top+=c*(2*z[p-1]-z[p-2]);low+=c
        c=wx[p];top+=2*c*(z[p-1]+z[p+1]);low+=4*c
        c=wx[p+1];top+=c*(2*z[p+1]-z[p+2]);low+=c
        c=wz[p-N];top+=c*(2*z[p-N]-z[p-2*N]);low+=c
        c=wz[p];top+=2*c*(z[p-N]+z[p+N]);low+=4*c
        c=wz[p+N];top+=c*(2*z[p+N]-z[p+2*N]);low+=c
        // Twist counts twice.
        c=2*wd[p];top+=c*(z[p+1]+z[p+N]-z[p+N+1]);low+=c
        c=2*wd[p-1];top+=c*(z[p-1]+z[p+N]-z[p+N-1]);low+=c
        c=2*wd[p-N];top+=c*(z[p-N]+z[p+1]-z[p-N+1]);low+=c
        c=2*wd[p-N-1];top+=c*(z[p-1]+z[p-N]-z[p-N-1]);low+=c
        const goal=z[p]+(top/low-z[p])*1.45,reach=most[kind[p]]
        const to=Math.max(from[p]-reach,least[p],Math.min(from[p]+reach,goal))
        stir[p]=Math.max(stir[p],Math.abs(to-z[p]))
        z[p]=to
      }
    }
  }
  for(const p of free){
    h[p]=Math.round(z[p]*100)
  }
  return done()
}
/** Metres behind the edge of a quay where its stones begin to hide the ground, and as far as earth is filled in. Beyond that a pier stands
 * in open water. */
const STONES=.7,FILL=9
/** The survey lets the ground drop to the seabed some metres before the wall of a quay. It is filled to the stones, so that nobody sees or
 * steps into water there. */
function fillQuays({x:left,z:top,h,ground,factor,quays}:Lot){
  if(!list(quays))return false
  const dim=SIZE*factor+2,was=h.slice()
  let filled=false
  for(const row of quays){
    if(!list(row)||!numbers(row[2])||!numbers(row[3])||row[2].length<5||row[3].length<5)continue
    const [ax,ay,az,nx,nz]=row[2],[bx,by,bz]=row[3],l=Math.hypot(bx-ax,bz-az),n=Math.hypot(nx,nz)||1,ux=(bx-ax)/l,uz=(bz-az)/l
    if(!(l>.01))continue
    const near=(x:number,z:number)=>{const i=Math.round(x-left),k=Math.round(z-top);return i<0||k<0||i>SIZE||k>SIZE?undefined:was[k*N+i]*.01}
    for(let k=Math.max(1,Math.floor(Math.min(az,bz)-FILL-top));k<=Math.min(SIZE-1,Math.max(az,bz)+FILL-top);k++)for(let i=Math.max(1,Math.floor(Math.min(ax,bx)-FILL-left));i<=Math.min(SIZE-1,Math.max(ax,bx)+FILL-left);i++){
      const u=i+left-ax,v=k+top-az,along=u*ux+v*uz,back=-(u*nx+v*nz)/n,p=k*N+i
      if(along<-.6||along>l+.6||back<STONES||back>FILL||ground[(Math.floor(k*factor)+1)*dim+Math.floor(i*factor)+1]>=254)continue
      const level=ay+(by-ay)*Math.max(0,Math.min(1,along/l))-.17
      if(was[p]*.01>=level-.25)continue
      for(let d=back+.5;d<=FILL;d+=.5){
        const y=near(ax+ux*along-nx/n*d,az+uz*along-nz/n*d)
        if(y===undefined)break
        if(y<level-.25||y<.3)continue
        const to=Math.round((level+(Math.min(y,level+.3)-level)*Math.max(0,back-1.6)/Math.max(.5,d-1.6))*100)
        if(to>h[p]){h[p]=to;filled=true}
        break
      }
    }
  }
  return filled
}
/** Metres around the edge of a train platform, as in `courts.ts`. */
const PLATFORM=6
function moorAll({x:left,z:top,steps,retaining}:Lot,kind:Uint8Array,moorings:Float32Array,tracks:Float32Array,platforms:Float32Array){
  const hold=(ax:number,az:number,bx:number,bz:number,r:number)=>{
    const dx=bx-ax,dz=bz-az,l=dx*dx+dz*dz||1
    for(let k=Math.max(0,Math.ceil(Math.min(az,bz)-r-top));k<=Math.min(SIZE,Math.max(az,bz)+r-top);k++)for(let i=Math.max(0,Math.ceil(Math.min(ax,bx)-r-left));i<=Math.min(SIZE,Math.max(ax,bx)+r-left);i++){
      const u=i+left-ax,v=k+top-az,t=Math.max(0,Math.min(1,(u*dx+v*dz)/l))
      if((u-t*dx)**2+(v-t*dz)**2<r*r)kind[k*N+i]=0
    }
  }
  for(let i=0;i+4<moorings.length;i+=5)hold(moorings[i],moorings[i+1],moorings[i+2],moorings[i+3],moorings[i+4])
  for(let i=0;i+3<tracks.length;i+=4)hold(tracks[i],tracks[i+1],tracks[i]+tracks[i+2],tracks[i+1]+tracks[i+3],3.5)
  for(let i=0;i+1<platforms.length;i+=2)hold(platforms[i],platforms[i+1],platforms[i],platforms[i+1],PLATFORM)
  if(list(steps))for(const row of steps)if(record(row)&&numbers(row.axis)&&row.axis.length>4)hold(row.axis[0],row.axis[1],row.axis[2],row.axis[3],row.axis[4]/2+2)
  // Each point of a retaining wall is x, z, foot and top.
  if(list(retaining))for(const row of retaining)if(list(row)&&numbers(row[1]))for(let i=0;i+7<row[1].length;i+=4)hold(row[1][i],row[1][i+1],row[1][i+4],row[1][i+5],2)
}

/** Metres of a summit that is a heap, and of its foot. */
const HEAP=.7,FOOT=.2
/** Bare ground takes the level of what lies around it where a site left a heap. From a heap the way goes down on every side before it goes
 * higher, but a slope beside a house climbs on. The rim may be grass by now, and the wall of a house that came later cuts the heap. */
function clearHeaps(kind:Uint8Array,z:Float64Array){
  if(!kind.includes(3))return
  // The highest level that every point can keep to on its way to higher ground, or to the edge of the tile.
  const way=z.map((v,p)=>kind[p]===4?-1e3:p%N===0||p%N===N-1||p<N||p>=N*N-N?v:-1e3),over=z.map((v,p)=>kind[p]===4?-1e3:v)
  const near=[1,-1,N,-N]
  for(let turn=0,busy=true;busy&&turn<24;turn++){
    busy=false
    for(let n=0;n<way.length;n++){
      const p=turn&1?way.length-1-n:n,i=p%N
      if(i===0||i===N-1||p<N||p>=N*N-N)continue
      let best=way[p]
      for(const by of near)if(way[p+by]>best)best=way[p+by]
      best=Math.min(best,over[p])
      if(best>way[p]+1e-4){way[p]=best;busy=true}
    }
  }
  const open=new Uint8Array(N*N),seen=new Uint8Array(N*N)
  let found=false
  for(let start=0;start<z.length;start++){
    if(seen[start]||kind[start]===4||over[start]-way[start]<=FOOT)continue
    const heap=[start]
    seen[start]=1
    let top=0,bare=0,held=false
    for(const p of heap){
      top=Math.max(top,over[p]-way[p])
      if(kind[p]===3)bare++
      if(!kind[p])held=true
      for(const by of near){const q=p+by;if(!seen[q]&&kind[q]!==4&&over[q]-way[q]>FOOT){seen[q]=1;heap.push(q)}}
    }
    if(top<HEAP||bare<heap.length*.4)continue
    found=true
    for(const p of heap)if(!held||kind[p])open[p]=1
  }
  if(!found)return
  const sheet=z.slice(),skin=open.map((v,p)=>v||kind[p]===4?1:0)
  spread(sheet,skin)
  for(let p=0;p<open.length;p++)if(open[p]){
    z[p]=Math.min(z[p],sheet[p])
    // The ground goes on for a metre below a wall.
    for(const q of [p-1,p+1,p-N,p+N,p-N-1,p-N+1,p+N-1,p+N+1])if(kind[q]===4)z[q]=Math.min(z[q],sheet[q])
  }
}
/** Metres that the ground stands above the floor of a house where a slope meets it, and how steep the bank is that goes up from there. */
const SUNK=1.5,BANK=.75,CUT=1.3
/** A house stands on one level. Where a hill would bury its wall, the builders took the hill away as far as a bank needs, or blasted the rock. */
function digOut(buildings:readonly Building[],kind:Uint8Array,owner:Int32Array,z:Float64Array){
  // The lowest ground at the walls. The floor of a cellar says nothing about the ground.
  const low=new Map<number,number>()
  for(let p=N;p<z.length-N;p++)if(owner[p]>=0)for(const q of [p-1,p+1,p-N,p+N])if(kind[q]!==4)low.set(owner[p],Math.min(low.get(owner[p])??Infinity,z[q]))
  const roof=new Float64Array(N*N).fill(1e3),floor=new Float64Array(N*N).fill(-1e3)
  let deep=false
  for(let p=0;p<z.length;p++){
    const level=owner[p]<0?undefined:low.get(owner[p])
    if(level!==undefined){roof[p]=Math.max(Number(buildings[owner[p]].base),level)+SUNK;if(z[p]>roof[p])deep=true}
    // A paved yard on the high side leads to a door there.
    if(!kind[p]||kind[p]===2||p%N<2||p%N>N-3||p<2*N||p>=z.length-2*N)floor[p]=z[p]
  }
  if(!deep)return
  const near=[[-1,1],[-N,1],[-N-1,Math.SQRT2],[-N+1,Math.SQRT2]] as const
  for(let turn=0;turn<4;turn++)for(let n=0;n<z.length;n++){
    const back=turn&1,p=back?z.length-1-n:n
    for(const [by,d] of near){
      const q=back?p-by:p+by
      if(q<0||q>=z.length||Math.abs(q%N-p%N)>1)continue
      roof[p]=Math.min(roof[p],roof[q]+d*BANK)
      floor[p]=Math.max(floor[p],floor[q]-d*CUT)
    }
  }
  for(let p=0;p<z.length;p++)if(kind[p])z[p]=Math.min(z[p],Math.max(roof[p],floor[p]))
}
/** Stretches a skin over the open points from those that stay: first in large squares, then finer. */
function spread(z:Float64Array,open:Uint8Array){
  for(let step=32;step>=1;step/=2){
    const at=(v:number)=>Math.min(N-1,v)
    if(step>1){
      const m=Math.ceil(N/step),sum=new Float64Array(m*m),count=new Uint32Array(m*m)
      for(let p=0;p<z.length;p++)if(!open[p]){const c=Math.floor(p/N/step)*m+Math.floor(p%N/step);sum[c]+=z[p];count[c]++}
      if(step===32){for(let turn=0;turn<m;turn++)for(let c=0;c<m*m;c++)if(!count[c]){
        let s=0,n=0;for(const [q,ok] of [[c-1,c%m>0],[c+1,c%m<m-1],[c-m,c>=m],[c+m,c<m*m-m]] as const)if(ok&&count[q]){s+=sum[q]/count[q];n++}
        if(n){sum[c]=s/n;count[c]=1}
      }}
      for(let p=0;p<z.length;p++)if(open[p]){const c=Math.floor(p/N/step)*m+Math.floor(p%N/step);if(count[c])z[p]=sum[c]/count[c]}
    }
    for(let pass=0;pass<24;pass++)for(let k=1;k<N-1;k++)for(let i=1;i<N-1;i++){
      const p=k*N+i
      if(!open[p])continue
      const goal=(z[k*N+at(i+step)]+z[k*N+Math.max(0,i-step)]+z[at(k+step)*N+i]+z[Math.max(0,k-step)*N+i])/4
      z[p]=goal
    }
  }
}
