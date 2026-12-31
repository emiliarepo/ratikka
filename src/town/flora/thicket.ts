import {sizes} from '../yards/sizes.js'
import {random} from '../../core/random.js'
import {localSurface,surfaceId,type Tile} from '../ground/spatial.js'
import {bedsOf} from '../yards/approach.js'
import type {Work} from '../../core/works.js'
import {riseAt,wildness,within} from './sward.js'
import {BLADE,DEAD,SHRUBS,shootOf,shrubSort,VARIANTS} from './foliage.js'

/** Metres along the side of the squares in which low plants are planted. */
const CELL=12
/** Metres between two points of a hedge. */
const STEP=1/3,ACROSS=CELL/STEP
/** Points beyond the edge of a cell that are looked at, so that neighbours agree about their hedges. */
const RIM=8,WIDE=ACROSS+1+2*RIM
const SHRUB=3,KERB=12
/** Shoots to a square metre of hedge, by kind: more of those with small leaves. */
const SHOOTS=[215,215,245,275,165,165]
/** Pavement, granite, setts, concrete and asphalt walks, by their numbers in a tile. */
const PAVED=new Set([6,10,11,19,23,24]),ROAD=new Set([7,22,25])
/** Metres between the middle of a track and the nearest shoot, between it and a weed, and between it and cow parsley, whose heads would brush the trams. */
const TRACK=2.3,VERGE=1.7,TALL=3.3

export const kinds=SHRUBS
/** What `sort` of a shoot adds to the number of its picture: one of a hedge that is kept ends where the shears went, and a long one stands exactly along its `way`. */
export const KEPT=32,LONG=64
/** Metres between two pieces of a long shoot, by kind. */
const PIECE=kinds.map((_,kind)=>shootOf(shrubSort(kind),0).long*BLADE[kind]*.62)
export const herbs=['dandelion','clover','plantain','tuft','clock','buttercup','yarrow','daisy','parsley','fallen'] as const
/** Cow parsley is as tall as a child and leans in the wind. */
const PARSLEY=herbs.indexOf('parsley'),FALLEN=herbs.indexOf('fallen')
/** Metres across a mass of shoots, and how far the skin of a bush and of a clipped hedge sinks between two of them. */
const MASS=.21,HOLLOW=.1,CLIPPED=.045
/** Where shoots stand and which way they look. `root` holds the place and the rank, from 0 for the last to go; `way` the
 * direction and how much sky there is; `sort` the picture of a shoot with `KEPT` or `LONG`, or the size of a weed. */
export interface Shoots {n:number;root:Float32Array<ArrayBuffer>;way:Float32Array<ArrayBuffer>;sort:Float32Array<ArrayBuffer>}
export interface Thicket {
  /** The dark inside of the hedges, in the world. `inside` holds the height above the ground, the share of the full height and the kind. */
  body?:{position:Float32Array<ArrayBuffer>;inside:Float32Array<ArrayBuffer>;index:number[]}
  shoots:Shoots
  weeds:readonly Shoots[]
}

/** A number from 0 to 1 that belongs to a place. */
export function lot(a:number,b:number,c=0){
  let h=Math.imul(0x9e3779b9^a,2654435761)>>>0
  h^=h>>>15
  h=Math.imul(h^b,2654435761)>>>0
  h^=h>>>15
  h=Math.imul(h^c,2654435761)>>>0
  return ((h^h>>>15)>>>0)/4294967296
}
const ease=(t:number)=>t*t*(3-2*t)
/** The same, but it changes gently from one whole number to the next. */
export function vary(x:number,z:number,c:number){
  const i=Math.floor(x),k=Math.floor(z),u=ease(x-i),v=ease(z-k)
  return (lot(i,k,c)*(1-u)+lot(i+1,k,c)*u)*(1-v)+(lot(i,k+1,c)*(1-u)+lot(i+1,k+1,c)*u)*v
}
/** How badly a street is swept. Weeds stand in one and hardly in the next. */
const unkempt=(x:number,z:number)=>Math.max(0,vary(x/42,z/42,5)*1.5-.5)

/** The neighbours of a point that come before it and after it in the grid, with their distance in steps. */
const BEFORE=[[-1,0,1],[0,-1,1],[-1,-1,Math.SQRT2],[1,-1,Math.SQRT2]] as const,AFTER=[[1,0,1],[0,1,1],[1,1,Math.SQRT2],[-1,1,Math.SQRT2]] as const
const FEET=[[.45,0],[-.45,0],[0,.45],[0,-.45]] as const
const BESIDE=[[.2,0],[-.2,0],[0,.2],[0,-.2]] as const

function gather(rows:number[][],r:()=>number):Shoots {
  // In random order, so that the first of them are an even part of all.
  for(let i=rows.length-1;i>0;i--){
    const j=Math.floor(r()*(i+1));[rows[i],rows[j]]=[rows[j],rows[i]]
  }
  const n=rows.length,root=new Float32Array(n*4),way=new Float32Array(n*4),sort=new Float32Array(n)
  rows.forEach(([x,y,z,a,b,c,open,kind],i)=>{
    root.set([x,y,z,(i+.5)/n],i*4)
    way.set([a,b,c,open],i*4)
    sort[i]=kind
  })
  return {n,root,way,sort}
}

export type Ground=Pick<Tile,'key'|'h'|'ground'|'blocked'|'dim'|'factor'|'x'|'z'|'shift'|'walls'>&{props?:Tile['props'];buildings?:unknown}
/** What grows low in one cell: hedges and shrubs on their beds, and weeds in lawns, along kerbs and at the foot of walls. Tracks come as in
 * `sowSteps`. `taken` says whether something lies over a place or the ground is gone there. */
export function* thicketSteps(tile:Ground,i:number,k:number,near:readonly number[],taken:(x:number,z:number)=>boolean):Work<Thicket>{
  const x0=i*CELL,z0=k*CELL,r=random(Math.imul(i,73856093)^Math.imul(k,19349663)^0x51ed)
  const inside=(x:number,z:number)=>x>=tile.x&&z>=tile.z&&x<tile.x+192&&z<tile.z+192
  function track(x:number,z:number,apart:number){
    for(let s=0;s<near.length;s+=5){
      const ax=near[s],az=near[s+1],dx=near[s+2]-ax,dz=near[s+3]-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)))
      if((x-ax-t*dx)**2+(z-az-t*dz)**2<apart*apart)return true
    }
    return false
  }

  // How far each point lies inside its bed, in steps.
  const deep=new Float32Array(WIDE*WIDE),place=(n:number)=>[x0+(n%WIDE-RIM)*STEP,z0+(Math.floor(n/WIDE)-RIM)*STEP] as const
  let any=false
  // A planted hedge is on no map. It is a narrow bed of its own.
  const hedges=(tile.props??[]).filter(([kind,x,,z])=>kind==='hedge'&&x>x0-4&&z>z0-4&&x<x0+CELL+4&&z<z0+CELL+4).map(([,x,,z,yaw])=>[x,z,Math.cos(yaw),Math.sin(yaw)])
    .concat(bedsOf(tile).filter(([x,z])=>x>x0-4&&z>z0-4&&x<x0+CELL+4&&z<z0+CELL+4).map(([x,z,tx,tz])=>[x,z,tx,tz]))
  const planted=(x:number,z:number)=>hedges.some(([a,b,c,s])=>Math.abs((x-a)*c+(z-b)*s)<sizes.hedge[0]+.1&&Math.abs((z-b)*c-(x-a)*s)<sizes.hedge[1])
  for(let n=0;n<deep.length;n++){
    const [x,z]=place(n)
    if(surfaceId(tile,x,z)!==SHRUB&&!planted(x,z))continue
    any=true
    deep[n]=RIM
  }
  let body:Thicket['body']
  const shoots:number[][]=[],fallen:[x:number,z:number][]=[]
  if(any){
    yield
    for(let n=0;n<deep.length;n++)if(deep[n]&&(track(...place(n),TRACK)||taken(...place(n))))deep[n]=0
    yield
    // Twice over the grid, forth and back, gives every point its distance from the edge.
    const look=(n:number,a:number,b:number,far:number)=>{
      if(!deep[n])return
      const u=n%WIDE+a,v=Math.floor(n/WIDE)+b
      if(u>=0&&v>=0&&u<WIDE&&v<WIDE)deep[n]=Math.min(deep[n],deep[v*WIDE+u]+far)
    }
    for(let n=0;n<deep.length;n++)for(const [a,b,far] of BEFORE)look(n,a,b,far)
    for(let n=deep.length-1;n>=0;n--)for(const [a,b,far] of AFTER)look(n,a,b,far)
    const at=(a:number,b:number)=>deep[(b+RIM)*WIDE+a+RIM]
    const position:number[]=[],parts:number[]=[],index:number[]=[],number=new Int32Array((ACROSS+1)**2).fill(-1),kept:boolean[]=[]
    const point=(a:number,b:number)=>{
      const n=b*(ACROSS+1)+a
      if(number[n]>=0)return number[n]
      const d=at(a,b),x=x0+a*STEP,z=z0+b*STEP,y=inside(x,z)?localSurface(tile,x,z).y:localSurface(tile,Math.min(tile.x+191.9,Math.max(tile.x,x)),Math.min(tile.z+191.9,Math.max(tile.z,z))).y
      let widest=0
      for(let v=-4;v<=4;v++)for(let u=-4;u<=4;u++)widest=Math.max(widest,at(a+u,b+v))
      // A narrow bed is a clipped hedge. A wide one holds shrubs of several kinds, each a round bush of its own.
      const narrow=widest*STEP<1.1,patch=narrow?[Math.floor(x/60),Math.floor(z/60)]:[Math.floor(x/4.6+vary(x/2.3,z/2.3,2)*.8),Math.floor(z/4.6+vary(x/2.3,z/2.3,3)*.8)]
      const kind=Math.floor(lot(patch[0],patch[1],narrow?11:12)*kinds.length)
      const full=narrow?.72+.5*lot(patch[0],patch[1],4)+.05*vary(x*1.7,z*1.7,6):(.38+.3*lot(patch[0],patch[1],7)+.5*vary(x/.85,z/.85,8))*Math.min(1,.5+d*STEP*.55)
      const tall=d?full:-.06
      // The sides stand on the edge of the bed, between its last point and the first one outside.
      let east=0,south=0
      if(!d){
        for(const [u,v] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]])if(at(a+u,b+v)){east+=u;south+=v}
        const long=Math.hypot(east,south)||1
        east*=STEP*.45/long;south*=STEP*.45/long
      }
      position.push(x+east,y+tall,z+south)
      parts.push(Math.max(0,tall),d?1:.12,kind)
      kept.push(narrow)
      return number[n]=parts.length/3-1
    }
    for(let b=0;b<ACROSS;b++){
      if(b%4===3)yield
      for(let a=0;a<ACROSS;a++){
        if(!at(a,b)&&!at(a+1,b)&&!at(a,b+1)&&!at(a+1,b+1))continue
        const p=point(a,b),q=point(a+1,b),s=point(a,b+1),t=point(a+1,b+1)
        for(const [c,d,e] of (a+b)%2?[[p,s,q],[q,s,t]]:[[p,s,t],[p,t,q]]){
          index.push(c,d,e)
          const v=(n:number,j:number)=>position[n*3+j],ux=v(d,0)-v(c,0),uy=v(d,1)-v(c,1),uz=v(d,2)-v(c,2),wx=v(e,0)-v(c,0),wy=v(e,1)-v(c,1),wz=v(e,2)-v(c,2)
          const nx=uy*wz-uz*wy,ny=uz*wx-ux*wz,nz=ux*wy-uy*wx,twice=Math.hypot(nx,ny,nz)
          if(!(parts[c*3]+parts[d*3]+parts[e*3]))continue
          for(let left=twice*.5*SHOOTS[parts[c*3+2]]*(kept[c]?2.2:1);left>r();left--){
            let f=r(),g=r()
            if(f+g>1){f=1-f;g=1-g}
            const mix=(j:number)=>v(c,j)+(v(d,j)-v(c,j))*f+(v(e,j)-v(c,j))*g,open=parts[c*3+1]*(1-f-g)+parts[d*3+1]*f+parts[e*3+1]*g
            // Every kind keeps to its bush, with a ragged line between two.
            const at=f>g?f+g>.5?d:c:f+g>.5?e:c,kind=parts[at*3+2],cut=kept[at],lot=r(),low=ny/twice<.6&&open<.3
            // A hedge is bare at its foot, where it gets no light, and wood dies there and inside.
            if(low&&lot<.35)continue
            const x=mix(0),y=mix(1),z=mix(2),dead=r()<(low?.3:.06)
            // Shoots crowd into masses. Between them the skin sinks, and what stands there sees little of the sky. Some have stayed short in the shade of the others.
            const sunk=Math.max(0,1-1.9*vary((x+y*.63)/MASS,(z-y*.71)/MASS,51)),short=r()<.22?.55+.45*r():0,hollow=Math.max(sunk,short),into=(cut?CLIPPED:HOLLOW)*hollow/twice
            if(low&&r()<.06)fallen.push([x+nx/twice*.3*(r()-.35),z+nz/twice*.3*(r()-.35)])
            shoots.push([x-nx*into,y-ny*into,z-nz*into,nx/twice,ny/twice,nz/twice,(cut?Math.min(1,.68+open*.45)*(1-.5*hollow):open*(1-.72*hollow)),(dead?DEAD:kind*VARIANTS+(r()<.5?1:0))+(cut?KEPT:0)])
            // A few shoots have grown out since the hedge was cut. A bush that nobody cuts has more of them, and they hang over.
            if(dead||ny/twice<.6||r()>(cut?.008:.028))continue
            let a=(r()-.5)*(cut?.5:1.1),b=(r()-.5)*(cut?.5:1.1),px=x-nx*into,py=y-ny*into,pz=z-nz*into
            for(let piece=cut?1+Math.floor(r()*3):2+Math.floor(r()*3);piece>0;piece--){
              const l=Math.hypot(a,1,b),far=PIECE[kind]
              shoots.push([px,py,pz,a/l,1/l,b/l,1,kind*VARIANTS+(piece%2)+LONG])
              px+=a/l*far;py+=far/l;pz+=b/l*far
              a*=1.35;b*=1.35
            }
          }
        }
      }
    }
    if(index.length)body={position:new Float32Array(position),inside:new Float32Array(parts),index}
  }
  yield

  const weeds=herbs.map(():number[][]=>[])
  const stand=(herb:number,x:number,z:number,size:number)=>weeds[herb].push([x,localSurface(tile,x,z).y,z,0,1,0,1,size])
  // What a hedge has dropped lies at its foot.
  for(const [x,z] of fallen)if(inside(x,z)&&!taken(x,z))stand(FALLEN,x,z,.7+.6*r())
  const free=(x:number,z:number,herb=0)=>inside(x,z)&&!track(x,z,herb===PARSLEY?TALL:VERGE)&&!taken(x,z)
  for(let n=0;n<1500;n++){
    if(n%300===299)yield
    const x=x0+r()*CELL,z=z0+r()*CELL,pick=r(),size=r(),mapped=surfaceId(tile,x,z),rise=riseAt(tile,x,z),id=PAVED.has(mapped)&&rise>.5?0:mapped
    if(id===1||id===0){
      if(rise<1.7&&pick>.3&&wildness(tile,id,x,z,rise)>.5){
        // The flowers of June in grass that nobody has mown. Cow parsley likes the foot of a bank and the shade of a hedge.
        const herb=pick<.55?vary(x/2.4,z/2.4,33)*.5+vary(x/13,z/13,34)*.5>.53?7:-1:pick<.68?vary(x/3.1,z/3.1,35)*.6+vary(x/19,z/19,36)*.4>.55?8:-1:pick<.8?vary(x/2.6,z/2.6,27)>.5?5:-1:pick<.86?6:-1
        if(herb>=0&&free(x,z,herb))stand(herb,x,z,.8+.6*size)
        continue
      }
      // Every herb keeps company with its own kind: clover in mats, plantain where feet press the earth, buttercups in the moist
      // places and yarrow in the dry ones. By late June most dandelions have gone to seed.
      const herb=pick<.42?vary(x/2.1,z/2.1,21)*.6+vary(x/9,z/9,22)*.4>.62&&size<.7?1:-1:
        pick<.52?vary(x/1.7,z/1.7,23)*.45+vary(x/17,z/17,24)*.55>.6?size<.3?0:4:-1:
        pick<.62?vary(x/2.6,z/2.6,27)*.5+vary(x/31,z/31,28)*.5>.63?5:-1:
        pick<.69?vary(x/1.9,z/1.9,29)*.5+vary(x/23,z/23,30)*.5>.66?6:-1:
        pick<.92&&FEET.some(([a,b])=>PAVED.has(surfaceId(tile,x+a,z+b)))&&vary(x/1.1,z/1.1,32)>.52?2:-1
      if(herb>=0&&free(x,z))stand(herb,x,z,.65+.75*size)
    }else if(id===KERB||PAVED.has(id)){
      // Weeds come up where the kerb meets the paving or the gutter.
      if(pick>unkempt(x,z))continue
      const kerb=BESIDE.map(([a,b])=>surfaceId(tile,x+a,z+b)),joint=id===KERB?kerb.some(v=>PAVED.has(v)||ROAD.has(v)):kerb.includes(KERB)
      if(joint&&pick<unkempt(x,z)*vary(x/1.3,z/1.3,25)&&free(x,z))stand(size<.35?2:size<.43?0:3,x,z,.3+.5*r())
    }
  }
  yield
  // The foot of a wall catches earth and rain, and nobody walks there.
  for(const [,poly] of tile.walls??[])for(const ring of poly){
    let [a,b]=ring[ring.length-1]
    for(const [c,d] of ring){
      const ax=a,az=b,long=Math.hypot(c-a,d-b)
      a=c;b=d
      if(Math.max(ax,c)<x0||Math.min(ax,c)>x0+CELL||Math.max(az,d)<z0||Math.min(az,d)>z0+CELL||long<.4)continue
      const u=(c-ax)/long,v=(d-az)/long
      for(let s=.1;s<long;s+=.22){
        const x=ax+u*s,z=az+v*s
        if(x<x0||z<z0||x>=x0+CELL||z>=z0+CELL||lot(Math.round(x*50),Math.round(z*50),31)>.9*unkempt(x,z)*vary(x/1.6,z/1.6,26))continue
        const side=within(poly,x-v*.08,z+u*.08)?1:-1,px=x+v*side*.045,pz=z-u*side*.045
        if(PAVED.has(surfaceId(tile,x+v*side*.3,z-u*side*.3))&&free(px,pz))stand(r()<.72?3:r()<.6?2:0,px,pz,.4+.6*r())
      }
    }
  }
  return {body,shoots:gather(shoots,r),weeds:weeds.map(rows=>gather(rows,r))}
}
