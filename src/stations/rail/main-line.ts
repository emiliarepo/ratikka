import {cutAround,type Cut} from './ground-cuts.js'
import type {Group} from 'three'
import {xyz,lerp3,type Point,type Batch,type LinePose} from '../../render/mesh.js'
import {accessDeck} from './access.js'
import type {Canopy} from './canopy.js'
import {brick} from './hiekkaharju.js'
import {platformBoard} from './platform-boards.js'
import type {StationLift} from './station-lifts.js'
import {glowing,type StationBatch} from './station-batch.js'
import {tapanilaHouse,tapanilaStair} from './tapanila.js'

const park={x:5005,y:0,z:-11695.6,tx:.215,tz:-Math.sqrt(1-.215**2)}
const parkNorth={x:5063.823,y:0,z:-11963.769,tx:.224,tz:-Math.sqrt(1-.224**2)}
const sand={x:5742,y:0,z:-14905,tx:.224,tz:-Math.sqrt(1-.224**2)}
const moss={x:4593,y:0,z:-10337,tx:.51,tz:-Math.sqrt(1-.51**2)}
const steel=0x46525b,blue=0x244e8a,white=0xe0ded4,light=glowing
const along=(p:LinePose,x:number,z:number)=>(x-p.x)*p.tx+(z-p.z)*p.tz
const across=(p:LinePose,x:number,z:number)=>(z-p.z)*p.tx-(x-p.x)*p.tz
/** The openings of the two stairs west of the tracks at Puistola. */
const parkPits=[{r:-24.95,s:[-12.35,10.2]},{r:-47.4,s:[-12.35,5.3]}] as const
const at=(p:LinePose,r:number,h:number,s:number)=>{const [x,y,z]=xyz(p,r,h,s);return {x,y,z}}
const southSteps={r:-1.3,s:-108.5,w:3.1,l:20}
const southLift={r:-1.3,s:-136,w:2.1,l:2.48}
const openings=[southSteps,southLift]
const tik={x:5485.475,y:0,z:-13714.488,tx:.2240284,tz:-.9745826}
const south=[
  {id:'w91325252',r:-36.4,start:-118.1,end:-128.8,top:19.89},
  {id:'w666290383',r:-20,start:-119,end:-129.4,top:19.89},
  {id:'w666290382',r:-2.55,start:-118.18,end:-129.7,top:19.89},
  {id:'w666290755',r:13.6,start:-116.1,end:-129.33,top:19.77}
]
const north=[{id:'w91325250',r:-21.88},{id:'w91325242',r:-3.65}]
/** The stair south of track 1, from the underpass up to the path beside the railway. */
const pit={r:-36.3,start:-143.1,end:-133.4,top:18.97}
const southCars=[-19.93,-2.61]
/** Where a stair or a lift leaves an underpass, and how far its own walls stand from its middle. */
interface Port {r:number,half:number}
const wells=[
  ...south.map(({r,start,end})=>({r,s:(start+end)/2,w:2.6,l:start-end})),
  ...southCars.map(r=>({r,s:-133.65,w:2.1,l:2.48})),
  ...north.map(({r})=>({r,s:149.75,w:3.1,l:38.5}))
]
export function islandOpenings(ids:string[]){
  if(ids.some(id=>['w395613886','w91325243','w462157300','w479885611','w479885609'].includes(id)))
    return {pose:tik,holes:wells,colour:0xb4afa4}
  if(ids.includes('w462493915')||ids.includes('w30744222'))
    return {pose:sand,holes:openings,colour:brick}
}

type Box={x0:number,x1:number,z0:number,z1:number}
function around(points:readonly Point[]):Box{
  const box={x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity}
  for(const [x,,z] of points){
    if(x<box.x0)box.x0=x
    if(x>box.x1)box.x1=x
    if(z<box.z0)box.z0=z
    if(z>box.z1)box.z1=z
  }
  return box
}

/** Whether a point lies on another platform at the same height. */
function onPlatform({points}:Platform,{x0,x1,z0,z1}:Box,x:number,y:number,z:number){
  // Most platforms of a station are nowhere near, and their outlines are long.
  if(x<x0||x>x1||z<z0||z>z1)return false
  let inside=false
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [a,,b]=points[i],[c,,d]=points[j]
    if(b>z!==d>z&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside
  }
  return inside&&points.some(p=>Math.abs(p[1]-y)<.4&&Math.hypot(p[0]-x,p[2]-z)<60)
}

/** Edges where the next platform goes on within this distance have no kerb or warning stripe. */
const TOUCHING=.35
type Platform={ids:string[],points:Point[],seams?:number[],faces?:number[][]}
export function joinIslands(islands:Platform[]){
  const pairs=[['w166810743','w462170320'],['w462493915','w30744222'],['w167646258','w462148768']]
  const boxes=islands.map(({points})=>around(points))
  return islands.map(island=>{
    const pair=pairs.find(ids=>ids.some(id=>island.ids.includes(id)))
    const other=pair&&islands.find(row=>row!==island&&pair.some(id=>row.ids.includes(id)))
    const key=([x,,z]:Point)=>x+','+z
    const common=new Set(other?.points.map(key)),seams=new Set(island.seams)
    for(let i=1;i<island.points.length;i++){
      const a=island.points[i-1],b=island.points[i],length=Math.hypot(b[0]-a[0],b[2]-a[2])
      if(common.has(key(a))&&common.has(key(b))||length>.01&&[-1,1].some(side=>[.1,.5,.9].every(u=>{
        const [x,y,z]=lerp3(a,b,u),dx=side*TOUCHING*(b[2]-a[2])/length,dz=side*TOUCHING*(a[0]-b[0])/length
        return islands.some((row,k)=>row!==island&&onPlatform(row,boxes[k],x+dx,y,z+dz))
      })))seams.add(i-1)
    }
    return seams.size?{...island,seams:[...seams]}:island
  })
}

// Clip each packed triangle around the station's stairwells, ramps and lifts.
export function islandPaving(m:Batch,triangle:Point[],{pose:shared,holes,colour}:
  {pose:LinePose,holes:{pose?:LinePose,r:number,s:number,w:number,l:number}[],colour:number}){
  let pieces=[triangle]
  for(const {pose=shared,r,s,w,l} of holes){
    const outside:Point[][]=[]
    for(let poly of pieces){
      for(const [axis,sign,edge] of [[across,1,r-w/2],[across,-1,r+w/2],[along,1,s-l/2],[along,-1,s+l/2]] as const){
        const keep:Point[]=[],discard:Point[]=[]
        const distance=([x,,z]:Point)=>sign*(axis(pose,x,z)-edge)
        for(let i=0;i<poly.length;i++){
          const a=poly[i],b=poly[(i+1)%poly.length],u=distance(a),v=distance(b)
          ;(u<0?keep:discard).push(a)
          if((u<0)!==(v<0)){
            const cut=lerp3(a,b,u/(u-v))
            keep.push(cut)
            discard.push(cut)
          }
        }
        if(keep.length>=3)outside.push(keep)
        poly=discard
        if(poly.length<3)break
      }
    }
    pieces=outside
  }
  for(const poly of pieces){
    const start=m.p.length/3
    for(const v of poly)m.vertex(v,colour)
    for(let i=2;i<poly.length;i++)m.i.push(start,start+i-1,start+i)
  }
}

/** Canopies whose name signs are drawn here. */
export const mainCanopy=(c:Canopy)=>['w1458289084','w1458289085','w1029012030'].includes(c.id)

export function mainLineRoofs(canopies:Canopy[]){
  const roofs:string[]=[]
  if(canopies.some(c=>c.id==='w58530742'))roofs.push('bw192994318')
  const relevant=canopies.filter(mainCanopy)
  // Open roofs over the stairs, which the map draws as houses.
  if(canopies.some(c=>c.id==='w58530742'))roofs.push('bw58530729','bw58530735')
  if(relevant.some(c=>c.name==='Hiekkaharju'))roofs.push('bw1458289075','bw1458289082','bw1458289088','bw1458289089')
  if(relevant.some(c=>c.name==='Tapanila'))roofs.push('bw607249799','bw1029012029','bw1029012027','bw1029012028')
  return roofs
}

export function mainLine(canopies:Canopy[],m:StationBatch,root:Group,hasDixi:boolean,westStair=false){
  const lifts:StationLift[]=[]
  const paths:ReturnType<typeof accessDeck>[]=[]
  const cuts:Cut[]=[]
  const relevant=canopies.filter(mainCanopy)
  let house:ReturnType<typeof tapanilaHouse>|undefined
  const hasPark=canopies.some(c=>c.id==='w58530742')
  const hasSand=relevant.some(c=>c.name==='Hiekkaharju')
  function path(p:LinePose,id:string,width:number,steps:number,...points:Point[]){
    const deck=accessDeck({id,width,steps,covered:false,points:points.map(([r,y,s])=>xyz(p,r,y,s))},m)
    if(steps)paths.unshift(deck)
    else paths.push(deck)
  }
  function lift(p:LinePose,id:string,r:number,s:number,top:number,bottom:number,end:number){
    const [x,,z]=xyz(p,r,0,s)
    lifts.push({id,center:[x,z],direction:[end*p.tx,end*p.tz],levels:[top,bottom],
      destinations:p===park?['Raiteet 3–4','Alikulku']:p===tik?[r< -10?'Raiteet 2–3':'Raiteet 4–5','Alikulku']:p===sand?['Raiteet 3–4','Alikulku']:['Ylikulku','Raiteet 3–4']})
    m.axis(p,r,top+2.68,s,2.64,.24,3.08,steel)
    for(const side of [-1,1]){
      m.axis(p,r+side*1.11,(top+bottom)/2+1.26,s,.15,top-bottom+2.62,2.7,p===sand?white:blue)
      for(const edge of [-1,1])m.axis(p,r+side*1.13,(top+bottom)/2+1.26,s+edge*1.31,.2,top-bottom+2.62,.17,steel)
    }
  }
  function pavilion(p:LinePose,r:number,a:number,b:number,h:number,w:number){
    const colour=p===sand?white:blue,n=Math.ceil((b-a)/3)
    m.axis(p,r,h+3.46,(a+b)/2,w+.42,.21,b-a,colour)
    for(const side of [-1,1]){
      m.axis(p,r+side*(w/2-.23),h+3.33,(a+b)/2,.1,.06,b-a,light)
      for(let j=0;j<=n;j++){
        const s=a+(b-a)*j/n
        m.axis(p,r+side*w/2,h+1.6,s,.15,3.6,.15,colour)
        m.axis(p,r+side*w/2,h+.21,s,.23,.49,.23,steel)
      }
    }
    for(let j=0;j<=n;j++)m.axis(p,r,h+3.29,a+(b-a)*j/n,w,.13,.14,steel)
  }
  function stairWalls(p:LinePose,r:number,start:number,end:number,top:number,bottom:number,width:number){
    for(const side of [-1,1]){
      const x=r+side*width/2
      m.axis(p,x,(top+bottom)/2,(start+end)/2,.16,top-bottom,Math.abs(end-start),0xaba9a4)
      m.axis(p,x,top+.55,(start+end)/2,.08,1.1,Math.abs(end-start),p===sand?white:blue)
      m.axis(p,x,top+1.12,(start+end)/2,.15,.07,Math.abs(end-start),steel)
    }
  }
  /** A long low roof on slim posts, open to the pavement and with glass beside the stair. */
  function streetRoof(p:LinePose,street:number,[a,b]:[number,number],[from,to]:[number,number]){
    const h=street+2.8,mid=(from+to)/2,n=Math.round((to-from)/4),dark=0x3d444b
    m.axis(p,(a+b)/2,h,mid,b-a,.14,to-from,0x6f767c)
    for(const r of [a,b])m.axis(p,r,h-.02,mid,.12,.36,to-from,dark)
    for(const s of [from,to])m.axis(p,(a+b)/2,h-.02,s,b-a,.36,.12,dark)
    for(let i=0;i<=n;i++){
      const s=from+.3+(to-from-.6)*i/n
      for(const r of [a+.35,b-.35]){
        m.axis(p,r,street+1.3,s,.1,2.9,.1,dark)
        if(i<n)m.axis(p,r,street+.87,s+(to-from-.6)/n/2,.05,.06,(to-from-.6)/n,steel)
      }
      m.axis(p,(a+b)/2,h-.17,s,b-a-.7,.2,.1,dark)
      if(i<n&&i%2===0)m.axis(p,(a+b)/2,h-.12,s+2,.14,.06,2,light)
    }
  }
  function subway(p:LinePose,s:number,h:number,west:number,east:number){
    path(p,'Alikulku',5,0,[west,h,s],[east,h,s])
    cuts.push(cutAround(p,(east+west)/2,s,east-west,5))
    const center=p===moss?-4.5:s<0?-1.3:1.3
    for(const side of [-1,1]){
      const intervals=p===moss&&side===1?[[-16,16]]:[[-16,center-1.6],[center+1.6,16]]
      for(const [a,b] of intervals){
        const r=(a+b)/2
        m.axis(p,r,h+1.72,s+side*2.52,b-a,3.48,.24,0xb9b5ab)
        m.axis(p,r,h+1,s+side*2.38,b-a,.28,.05,p===sand?0x9f4e3a:blue)
      }
    }
    m.axis(p,0,h+3.47,s,32,.23,5.3,0x8c8d89)
    for(let r=-14;r<=14;r+=4)m.axis(p,r,h+3.31,s,.14,.07,2.8,light)
  }
  if(hasPark){
    // Southern island head. OSM 4575743330/1 are adjacent through cars.
    // Spread their centres slightly to accommodate the shared cabin profile.
    for(const [id,r] of [['4575743331',-1.17],['4575743330',1.17]] as const){
      lift(park,id,r,0,18.98,13.65,1)
      path(park,id+' landing',2.3,0,[r,18.98,1.24],[r,18.98,12.4])
    }
    path(park,'w25682058',2.47,30,[-3.63,18.98,9.3],[-3.63,13.65,.3])
    path(park,'Puistola south landing',2.47,0,[-3.63,18.98,9.3],[-3.63,18.98,13])
    path(park,'w25681934',2.47,0,[-3.63,13.65,.3],[-3.63,13.65,-14.8])
    path(park,'w462171910',4.72,0,[0,13.65,-1.24],[0,13.65,-14.8])
    path(park,'w25681883',4.9,0,[-50,13.8,-14.8],[0,13.65,-14.8],[12,13.45,-14.8],[15.6,13.44,-14.8])
    // West of the tracks a long stair and a steeper one lead up to both sides of Tapulikaupungintie.
    path(park,'w36881102',2.6,0,[-47.4,13.8,-14.8],[-47.4,13.8,-8.8])
    path(park,'w36881101',2.6,25,[-47.4,13.8,-8.8],[-47.4,17.76,5.3])
    path(park,'w25682056',2.6,23,[-24.95,13.74,-12.35],[-24.95,17.8,10.2])
    for(const {r,s:[a,b]} of parkPits){
      stairWalls(park,r,a,b,17.8,13.74,2.72)
      m.axis(park,r,17.72,a,2.72,2.4,.16,0xaba9a4)
      cuts.push({p:park,s:[a,b+.1],r:[r-1.36,r+1.36]})
    }
    streetRoof(park,17.75,[-28,-22.3],[-21.8,10.2])
    streetRoof(park,17.75,[-50.5,-45.4],[-12,16.8])
    platformBoard(root,m,{...park,...at(park,-45.3,20.95,11),tx:-park.tz,tz:park.tx},0,0,0,'J','Puistolan asema','Parkstads station')
    // Replace the solid extrusion of the station building with the open
    // platform end and a clad service wing above the subway.
    pavilion(park,-1.2,-22.6,11.9,18.98,7.44)
    m.axis(park,-1.2,20.11,-12.1,7.39,4.29,20.9,0x985442)
    for(const side of [-1,1]){
      const r=-1.2+side*3.71
      for(let j=0;j<10;j++){
        const s=-21.45+j*2.08
        m.axis(park,r,20.9,s,.09,1.53,1.98,0x486573)
        m.axis(park,r,20.9,s,.12,1.54,.06,steel)
      }
      m.axis(park,r,20.1,-12.1,.19,.09,20.9,white)
      m.axis(park,r,19.28,5.08,.14,1.16,13.21,blue)
    }
    for(const side of [-1,1])platformBoard(root,m,park,-1.2+side*1.95,21.73,11.55,side<0?'3':'4','Puistola','Parkstad')
    stairWalls(park,-3.63,9.3,.3,18.98,13.65,2.52)
    // The grass and the street above the tunnel stay.
    cuts.push(cutAround(park,-1.24,-1.55,7.6,22.3),{...cutAround(park,-17.2,-14.8,65.6,5),below:17.2})
    for(const r of [-4.94,2.43])m.axis(park,r,15.87,-6.8,.14,4.7,11.2,0xbab5a8)
    m.axis(park,-1.25,17.52,-6.8,7.5,.32,11.2,steel)
    for(const side of [-1,1]){
      const ranges=side<0?[[-50,10]]:[[-50,-48.75],[-46.05,-26.3],[-23.6,-5],[2.43,10]]
      for(const [a,b] of ranges){
        m.axis(park,(a+b)/2,15.36,-14.8+side*2.52,b-a,3.72,.2,0xbcbab1)
        m.axis(park,(a+b)/2,14.58,-14.8+side*2.4,b-a,.28,.05,blue)
      }
    }
    m.axis(park,-50.1,15.36,-14.8,.2,3.72,5.1,0xbcbab1)
    m.axis(park,-20,17.32,-14.8,60,.3,5.1,steel)
    for(let r=-49;r<10;r+=4)m.axis(park,r,17.13,-14.8,.15,.08,3.8,light)
    for(let s=-11;s<-1;s+=3)m.axis(park,-1.24,17.31,s,5,.08,.14,light)
    // The north pedestrian way passes beneath the railway at 13.17 m.
    path(parkNorth,'w25682064',2.14,36,[.12,18.98,0],[.12,13.17,19.5])
    path(parkNorth,'north turn',2.4,0,[.12,13.17,19.5],[-2.35,13.17,19.5])
    path(parkNorth,'w87706977',2.25,0,[-2.35,13.17,19.5],[-2.35,13.17,1.2])
    path(parkNorth,'w45110469',4,0,[-30,14.1,6],[-2.35,13.17,1.2],[21,13.98,-3.2])
    cuts.push(cutAround(parkNorth,-1.15,10,4.96,21.5))
    stairWalls(parkNorth,.12,0,19.5,18.98,13.17,2.18)
    pavilion(parkNorth,.12,0,19.5,18.98,2.6)
  }
  if(hasDixi){
    function tunnel(id:string,s:number,h:number,west:number,east:number,doors:{south:readonly Port[],north:readonly Port[]},northWest=west){
      path(tik,id,5,0,[west,h,s],[east,h,s])
      cuts.push(cutAround(tik,(west+east)/2,s,east-west,5))
      m.axis(tik,(west+east)/2,h+3.48,s,east-west,.28,5.4,steel)
      for(let r=west+2;r<east;r+=5)m.axis(tik,r,h+3.3,s,.19,.06,3.8,light)
      // A wall opens only where a stair, a ramp or a lift leaves on its side, and reaches the walls of that one.
      for(const [side,ports] of [[-1,doors.south],[1,doors.north]] as const){
        let start=side<0?west:northWest
        for(const {r:port,half} of [...ports,{r:east,half:0}]){
          const edge=port-half,r=(start+edge)/2
          m.axis(tik,r,h+1.65,s+side*2.6,edge-start,3.4,.2,white)
          m.axis(tik,r,h+1.1,s+side*2.48,edge-start,.3,.06,blue)
          start=port+half
        }
      }
    }
    tunnel('w30620090',-130.8,15.15,-52,18,{south:[{r:pit.r,half:1.3},...southCars.map(r=>({r,half:1.11}))],north:south.map(({r})=>({r,half:1.35}))})
    path(tik,'w30620090',5,0,[-52,15.15,-130.8],[-80.2,15.5,-129.4])
    path(tik,'w804932996',2.4,23,[-79.8,15.6,-126.9],[-80,18.8,-114.7])
    cuts.push(cutAround(tik,-65.3,-130.1,26.6,6.4))
    path(tik,'Maalipolku',5,0,[18,15.15,-130.8],[20,15.15,-130.8])
    for(const {id,r,start,end,top} of south){
      path(tik,id,2.6,28,[r,top,start],[r,15.15,end])
      path(tik,id,2.6,0,[r,15.15,end],[r,15.15,-130.8])
      stairWalls(tik,r,start,end,top,15.15,2.7)
    }
    path(tik,'w666290387',2.4,23,[pit.r,pit.top,pit.start],[pit.r,15.15,pit.end])
    path(tik,'w666290385',2.4,0,[pit.r,15.15,pit.end],[pit.r,15.15,-130.8])
    stairWalls(tik,pit.r,pit.start,pit.end,pit.top,15.15,2.6)
    cuts.push(cutAround(tik,pit.r,(pit.start+pit.end)/2,2.5,pit.end-pit.start))
    for(const r of southCars){
      lift(tik,'Tikkurila '+(r< -10?'2–3':'4–5'),r,-133.65,19.84,15.15,-1)
      path(tik,'Eteläinen alikulku',2.4,0,[r,15.15,-132.41],[r,15.15,-130.8])
    }
    // The ramp w920020750 leaves to the north at the west end.
    tunnel('w30619677',191.55,15.1,-52,13,{south:[{r:-46.45,half:1.65},...north.map(({r})=>({r,half:1.6}))],north:[]},-50)
    if(westStair){
      path(tik,'w30619579',2.2,23,[-83.5,19.12,200.2],[-83.5,15.1,194])
      stairWalls(tik,-83.5,200.2,194,19.12,15.1,2.4)
      cuts.push(cutAround(tik,-83.5,197.1,2.4,6.2))
    }
    path(tik,'w30619558',5,0,[13,15.1,191.55],[20,14.95,191.68])
    path(tik,'w1109220410',3,0,[-46.5,15.1,191.55],[-46.44,15.1,181.51])
    path(tik,'w30619580',3,25,[-46.44,15.1,181.51],[-46.26,19.75,168.42])
    cuts.push(cutAround(tik,-46.4,180,3.3,23.2))
    // A short passage leads to this stair, under the street beside Dixi.
    stairWalls(tik,-46.35,168.42,181.51,19.75,15.1,3.2)
    m.axis(tik,-46.45,18.58,185.3,3.5,.28,7.6,steel)
    m.axis(tik,-46.45,18.4,185.3,.19,.06,3.8,light)
    for(const side of [-1,1])m.axis(tik,-46.45+side*1.65,16.75,185.25,.2,3.4,7.5,white)
    for(const {id,r} of north){
      path(tik,id,3.1,0,[r,20.4,130.5],[r,15.1,191.55])
      stairWalls(tik,r,130.5,189,20.4,15.1,3.2)
      cuts.push(cutAround(tik,r,161,3.1,61.1))
      for(const side of [-1,1])m.beam(xyz(tik,r+side*1.48,21.4,130.5),xyz(tik,r+side*1.48,16.1,189),.09,.1,steel)
    }
    for(const o of wells)if(o.s<0)cuts.push(cutAround(tik,o.r,o.s,o.w,o.l))
  }
  if(hasSand){
    path(sand,'w94999683',3.1,36,[-1.3,25.99,-98.5],[-1.3,19.74,-118.5])
    stairWalls(sand,-1.3,-98.5,-118.5,26,19.74,3.2)
    stairWalls(sand,.8,111.1,127,26.64,20.61,3.35)
    path(sand,'Eteläinen alikulku',3.2,0,[-1.3,19.74,-118.5],[-1.3,19.74,-134.76])
    subway(sand,-125,19.74,-24,13)
    path(sand,'Urheilutie',4.8,0,[-35,20,-128.6],[-24,19.74,-125])
    path(sand,'Hiekkaharjuntie',4.8,0,[13,19.74,-125],[20,20.3,-125])
    path(sand,'w31568588',2.6,30,[-23.2,19.74,-128.81],[-23.21,24.94,-143.06])
    streetRoof(sand,24.9,[-25.25,-21.15],[-143.2,-130.9])
    path(sand,'w309594332',2.6,34,[-23.65,19.74,-117.09],[-23.37,25.57,-98.53])
    path(sand,'w31568587',3,0,[-23.2,19.74,-128.81],[-23.65,19.74,-117.09])
    cuts.push(cutAround(sand,-23.4,-121,3.3,44.5))
    lift(sand,'Hiekkaharju etelä',-1.3,-136,25.73,19.74,-1)
    pavilion(sand,-1.3,-141,-98.5,25.85,4.35)
    path(sand,'w388709928',3.2,35,[.8,26.64,111.1],[.8,20.61,127])
    path(sand,'w1458289086',3,0,[.8,20.61,127],[1.75,20.61,136.76])
    subway(sand,132,20.61,-22,19)
    path(sand,'w31568589',5,0,[-22,20.61,132],[-39.73,21.32,132.26])
    path(sand,'w10795518',5,0,[19,20.61,132],[26.8,21.25,135.62])
    lift(sand,'w1458289088',1.75,138,26.6,20.61,1)
    path(sand,'w1458289090',3,0,[1.75,26.6,139.24],[1.75,26.6,141.5],[-2.8,26.6,141.5])
    pavilion(sand,.8,111,127,26.64,3.9)
    cuts.push(cutAround(sand,.8,121,3.2,20),cutAround(sand,1.75,135,3,7))
    m.axis(sand,1.05,25.96,131.8,4.7,.76,9.6,0x948f88)
    m.axis(sand,-1.05,26.06,137.6,.36,.95,6.1,steel)
    for(const o of openings)cuts.push(cutAround(sand,o.r,o.s,o.w,o.l))
    cuts.push(cutAround(sand,-1.3,-126.5,3.2,16.5))
  }
  if(relevant.some(c=>c.name==='Tapanila')){
    const {low,high,foot,head,street}=tapanilaStair
    path(moss,'w16087076',2.24,32,[-1.04,low,foot],[-1.04,high,head])
    path(moss,'w462150404',2.04,0,[1.25,low,foot],[1.25,low,head+1.24])
    lift(moss,'Tapanila',1.25,head,high,low,-1)
    // The street bridge of the map goes on from here. Its railing opens for the hall.
    path(moss,'w462150405',2.24,0,[-1.04,high,head],[-1.04,high,street])
    path(moss,'Ylikulku',2.24,0,[1.25,high,head-1.24],[1.25,high,street-.1])
    path(moss,'w1104113843',3.2,0,[-29.6,19.9,88],[-30.2,19.78,100],[-31.3,19.68,112],[-32,19.55,120],[-32.5,19.2,130],[-32.8,18.85,140],[-32.6,18.25,148.2],[-32.4,18.2,151])
    // The inner corner of the turn.
    path(moss,'w1104113843',3.2,0,[-31,18.2,147.3],[-28.3,17.98,147.3])
    // Just under both parts, where grass showed between them.
    path(moss,'w1104113843',2,0,[-31.9,18.56,143.6],[-29.6,18.06,147])
    // A kerb holds the grass back along the ramp and round the corner.
    const kerb=([[-30.4,19.55,120],[-30.9,19.2,130],[-31.2,18.85,140],[-31.05,18.6,143],[-29.3,18.3,145.65],[-28.25,18.1,145.65],[-28.25,18.05,148.4]] as const).map(([r,y,s])=>xyz(moss,r,y-.18,s))
    for(let i=1;i<kerb.length;i++)m.beam(kerb[i-1],kerb[i],.2,.62,0xb4b1a9)
    path(moss,'w167641348',2.72,0,[-.8,21.58,85.6],[-4.5,17.42,150.8])
    subway(moss,151,17.42,-20,26)
    path(moss,'Pohjoinen alikulku',5,0,[-20,17.42,151],[-35,18.36,151])
    cuts.push(cutAround(moss,-27.5,151,15,5))
    const [x,,z]=xyz(moss,-.8,0,85.6),[ex,,ez]=xyz(moss,-4.5,0,150.8)
    const length=Math.hypot(ex-x,ez-z)
    const ramp={x,y:0,z,tx:(ex-x)/length,tz:(ez-z)/length}
    cuts.push(cutAround(ramp,0,length/2,2.72,length))
    house=tapanilaHouse(moss,ramp,length,m,root)
    for(const side of [-1,1]){
      m.beam(xyz(moss,-35,18.9,151+side*2.47),xyz(moss,-16,17.97,151+side*2.47),.18,1.3,steel)
    }
    path(moss,'w1076492880',3.4,0,[22,17.42,151],[22.03,17.5,128.31])
    pavilion(moss,22,135,149,17.42,4.25)
  }
  function surface(x:number,z:number,y:number){
    if(!Number.isFinite(y)||(Math.abs(x-sand.x)>90||Math.abs(z-sand.z)>180)&&
      (Math.abs(x-moss.x)>130||Math.abs(z-moss.z)>180)&&
      (!hasPark||Math.abs(x-park.x)>105||Math.abs(z-park.z)>320)&&
      (!hasDixi||Math.abs(x-tik.x)>130||Math.abs(z-tik.z)>220))return null
    if(house?.(across(moss,x,z),along(moss,x,z),y))return {x,z,y,blocked:true,kind:'steps',id:'Tapanila'}
    for(const path of paths){
      const hit=path(x,z,y)
      if(hit)return hit
    }
    if(hasPark&&y>16.4&&parkPits.some(o=>Math.abs(across(park,x,z)-o.r)<1.4&&along(park,x,z)>o.s[0]&&along(park,x,z)<o.s[1]))
      return {x,z,y,blocked:true,kind:'steps',id:'Puistola'}
    if(hasDixi&&y>17.6&&Math.abs(across(tik,x,z)-pit.r)<1.3&&along(tik,x,z)>pit.start&&along(tik,x,z)<pit.end)
      return {x,z,y,blocked:true,kind:'steps',id:'Tikkurila'}
    if(hasDixi&&y>19&&wells.some(o=>Math.abs(across(tik,x,z)-o.r)<o.w/2&&Math.abs(along(tik,x,z)-o.s)<o.l/2))
      return {x,z,y,blocked:true,kind:'steps',id:'Tikkurila'}
    if(hasSand&&y>24&&openings.some(o=>Math.abs(across(sand,x,z)-o.r)<o.w/2&&Math.abs(along(sand,x,z)-o.s)<o.l/2))
      return {x,z,y,blocked:true,kind:'steps',id:'Hiekkaharju'}
    return null
  }
  return {surface,cuts,lifts}
}
