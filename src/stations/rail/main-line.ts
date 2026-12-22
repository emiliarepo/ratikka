import {cutAround,type Cut} from './ground-cuts.js'
import type {Group} from 'three'
import {xyz,lerp3,type Point,type Batch,type LinePose} from '../../render/mesh.js'
import {accessDeck} from './access.js'
import type {Canopy} from './canopy.js'
import {platformBoard} from './platform-boards.js'
import type {StationLift} from './station-lifts.js'
import {glowing} from './station-batch.js'

const ilmala={x:-1383.35,y:0,z:-4221.3,tx:.695,tz:Math.sqrt(1-.695**2)}
const park={x:5005,y:0,z:-11695.6,tx:.215,tz:-Math.sqrt(1-.215**2)}
const parkNorth={x:5063.823,y:0,z:-11963.769,tx:.224,tz:-Math.sqrt(1-.224**2)}
const sand={x:5742,y:0,z:-14905,tx:.224,tz:-Math.sqrt(1-.224**2)}
const moss={x:4593,y:0,z:-10337,tx:.51,tz:-Math.sqrt(1-.51**2)}
const steel=0x46525b,blue=0x244e8a,white=0xe0ded4,light=glowing
const along=(p:LinePose,x:number,z:number)=>(x-p.x)*p.tx+(z-p.z)*p.tz
const across=(p:LinePose,x:number,z:number)=>(z-p.z)*p.tx-(x-p.x)*p.tz
const southSteps={r:-1.3,s:-108.5,w:3.1,l:20}
const southLift={r:-1.3,s:-136,w:2.1,l:2.48}
const openings=[southSteps,southLift]
const tik={x:5485.475,y:0,z:-13714.488,tx:.2240284,tz:-.9745826}
const south=[
  {id:'w91325252',r:-36.4,start:-118.1,end:-128.8,top:19.89},
  {id:'w666290383',r:-20,start:-119,end:-129.4,top:19.89},
  {id:'w666290382',r:-2.55,start:-118.18,end:-129.7,top:19.89},
  {id:'w666290755',r:13.6,start:-116.1,end:-129.33,top:19.47}
]
const north=[{id:'w91325250',r:-21.88},{id:'w91325242',r:-3.65}]
const southCars=[-19.93,-2.61]
const wells=[
  ...south.map(({r,start,end})=>({r,s:(start+end)/2,w:2.6,l:start-end})),
  ...southCars.map(r=>({r,s:-133.65,w:2.1,l:2.48})),
  ...north.map(({r})=>({r,s:149.75,w:3.1,l:38.5}))
]
export function islandOpenings(ids:string[]){
  if(ids.some(id=>['w395613886','w91325243','w462157300','w479885611','w479885609'].includes(id)))
    return {pose:tik,holes:wells,colour:0xb4afa4}
  if(ids.includes('w462493915')||ids.includes('w30744222'))
    return {pose:sand,holes:openings,colour:0xb58d7c}
}

/** Whether a point lies on another platform at the same height. */
function onPlatform({points}:Platform,x:number,y:number,z:number){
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
  return islands.map(island=>{
    const pair=pairs.find(ids=>ids.some(id=>island.ids.includes(id)))
    const other=pair&&islands.find(row=>row!==island&&pair.some(id=>row.ids.includes(id)))
    const key=([x,,z]:Point)=>x+','+z
    const common=new Set(other?.points.map(key)),seams=new Set(island.seams)
    for(let i=1;i<island.points.length;i++){
      const a=island.points[i-1],b=island.points[i],length=Math.hypot(b[0]-a[0],b[2]-a[2])
      if(common.has(key(a))&&common.has(key(b))||length>.01&&[-1,1].some(side=>[.1,.5,.9].every(u=>{
        const [x,y,z]=lerp3(a,b,u),dx=side*TOUCHING*(b[2]-a[2])/length,dz=side*TOUCHING*(a[0]-b[0])/length
        return islands.some(row=>row!==island&&onPlatform(row,x+dx,y,z+dz))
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

function trim({axis:[a,b],name,width}:Canopy,m:Batch,root:Group){
  const [x,y,z]=a,len=Math.hypot(b[0]-x,b[2]-z)
  const p={x,y,z,tx:(b[0]-x)/len,tz:(b[2]-z)/len}
  const tapanila=name==='Tapanila',colour=tapanila?blue:white
  const bays=Math.round((len-6)/8.5)
  for(let i=0;i<=bays;i++){
    const s=3+(len-6)*i/bays
    m.axis(p,0,1.56,s,.44,3.54,.23,colour)
    m.axis(p,0,.26,s,.46,.48,.25,0x939698)
    for(const side of [-1,1]){
      m.axis(p,side*width*.25,3.29,s,width*.5,.17,.22,colour)
      if(tapanila)for(let j=0;j<6;j++){
        const arch=(k:number)=>xyz(p,side*(.21+1.6*(1-Math.cos(k*Math.PI/12))),1.82+1.46*Math.sin(k*Math.PI/12),s)
        m.beam(arch(j),arch(j+1),.23,.14,blue)
      }
      if(i===1||i===bays-1){
        const track=(side*p.tz>0)?'3':'4'
        platformBoard(root,m,p,side*1.94,2.77,s,track,name,tapanila?'Mosabacka':'Sandkulla')
        for(const offset of [-.9,.9])m.axis(p,side*1.94+offset,3.21,s,.05,.35,.05,steel)
      }
    }
  }
  for(const side of [-1,1]){
    m.axis(p,side*width/2,3.56,len/2,.14,.33,len,colour)
    m.axis(p,side*1.3,3.4,len/2,.12,.1,len,colour)
  }
}

/** Canopies whose name signs are drawn here. */
export const mainCanopy=(c:Canopy)=>['w1458289084','w1458289085','w1029012030'].includes(c.id)

export function mainLineRoofs(canopies:Canopy[]){
  const roofs:string[]=[]
  if(canopies.some(c=>c.id==='w58530742'))roofs.push('bw192994318')
  const relevant=canopies.filter(mainCanopy)
  if(relevant.some(c=>c.name==='Hiekkaharju'))roofs.push('bw1458289082','bw1458289088','bw1458289089')
  if(relevant.some(c=>c.name==='Tapanila'))roofs.push('bw607249799','bw1029012029','bw1029012027')
  return roofs
}

export function mainLine(canopies:Canopy[],m:Batch,root:Group,hasDixi:boolean){
  const lifts:StationLift[]=[]
  const paths:ReturnType<typeof accessDeck>[]=[]
  const cuts:Cut[]=[]
  const relevant=canopies.filter(mainCanopy)
  for(const canopy of relevant)trim(canopy,m,root)
  const hasIlmala=canopies.some(c=>c.id==='w1555932130')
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
  if(hasIlmala){
    const p=ilmala,top=35.05,island=25.53,bottom=19.96
    // Hakamäentie and Ilmalanrinne open northwest, tracks 3–4 southeast.
    lifts.push({id:'4609883451',center:[p.x,p.z],direction:[-p.tx,-p.tz],levels:[top,bottom],
      destinations:['Hakamäentie','Ilmalanrinne'],sameSide:true,
      intermediate:{y:island,names:['Hakamäentie','Ilmalanrinne','tracks 3–4']}})
    for(const side of [-1,1]){
      m.axis(p,side*1.12,28.87,0,.2,17.92,2.77,steel)
      for(let y=21;y<37;y+=2)m.axis(p,side*1.24,y,0,.09,.08,2.77,white)
    }
    m.axis(p,0,37.9,0,2.66,.25,3,steel)
    path(p,'w466101184',2.52,0,[0,top,-1.24],[0,top,-3.3],[-3,top,-5.7])
    path(p,'Ilmalanrinne',5.56,0,[-1.37,bottom,-12.8],[-1.37,bottom,-1.24])
    path(p,'Ilmala middle landing',2.5,0,[0,island,1.24],[0,island,3.55])
    path(p,'Ilmala lateral landing',6,0,[-3.4,island,2.64],[3.4,island,2.64])
    // Rantaradan varsiraitti spans the railway between the two surveyed banks.
    path(p,'w28520540',2.82,61,[-2.38,25.13,125.3],[-2.19,32.14,152.05])
    path(p,'w1190817224',3,0,[-2.19,32.14,152.05],[-2.18,32.14,155.37])
    path(p,'w1443966365',4.4,0,[-32.14,30.71,153.73],[-2.18,32.14,155.37],[9.77,31.07,155.5])
    cuts.push(cutAround(p,-2.2,144,4,37))
    for(const side of [-1,1]){
      const r=-2.3+side*1.41
      m.beam(xyz(p,r,24.94,125.3),xyz(p,r,31.95,152.05),.18,.54,steel)
      for(const [a,b,y,z,start,end] of [[-32.14,-2.18,30.71,32.14,153.73,155.37],[-2.18,9.77,32.14,31.07,155.37,155.5]]){
        const edge=(f:number,h:number)=>xyz(p,a+(b-a)*f,y+(z-y)*f+h,start+(end-start)*f+side*2.12)
        for(let i=0;i<20;i++){
          const mid=a+(b-a)*(i+.5)/20
          if(side<0&&Math.abs(mid+2.18)<1.9)continue
          for(const h of [.4,.74,1.12])m.beam(edge(i/20,h),edge((i+1)/20,h),.058,.058,steel)
          m.post(edge(i/20,0),.04,1.14,steel)
        }
        m.beam(edge(0,-.31),edge(1,-.31),.2,.6,steel)
      }
    }
    platformBoard(root,m,p,-.3,28.09,35.65,'↑','Hakamäentie','Hakamäentie')
    // The lower flight sits directly below the flight to the road bridge.
    path(p,'w724036619',2.8,33,[-.3,bottom,5],[-.3,25.58,25.8])
    path(p,'Ilmala lower landing',2.93,0,[-2.68,bottom,-1.24],[-2.68,bottom,5])
    path(p,'Ilmala stair landing',2.59,0,[.08,bottom,1.24],[.08,bottom,5])
    m.axis(p,-1.35,22.53,4.92,5.6,.18,.18,steel)
    m.axis(p,-2.98,22.56,4.94,2.38,5.32,.2,steel)
    m.axis(p,0,22.56,1.28,2.45,5.32,.1,steel)
    cuts.push(cutAround(p,-1.38,-3.9,5.7,17.8))
    for(const r of [-4.16,1.43]){
      m.axis(p,r,22.64,-3.94,.18,5.55,17.92,0xb6b8b4)
      m.axis(p,r,20.18,-3.94,.24,.44,17.92,steel)
      for(let s=-12;s<5;s+=2)m.axis(p,r,21.7,s,.196,3.58,.04,steel)
    }
    m.axis(p,-1.35,23.48,-7.12,5.65,.18,11.1,steel)
    for(const r of [-2.7,.3])m.axis(p,r,23.35,-7.12,.14,.08,10.96,light)
    path(p,'w1374748985',2.8,0,[-3.65,25.58,26],[3.5,25.58,26])
    path(p,'w160401171',2.96,53,[-.3,25.6,35.6],[-.3,top,5.3])
    path(p,'w466101182',2.9,0,[-.3,top,5.3],[-2.8,top,2.3],[-3,top,-5.7])
    cuts.push(cutAround(p,-.25,10.4,3.1,31.2))
    for(const side of [-1,1]){
      const r=-.3+side*1.56
      m.axis(p,r,22.64,14.4,.15,5.8,23.1,steel)
      for(let j=0;j<=10;j++){
        const s=5.3+3.03*j,h=top-.945*j
        m.axis(p,r,h+1.35,s,.12,3,.12,steel)
        if(side===1){
          m.axis(p,-.3,h+2.9,s,3.35,.13,.14,steel)
          if(j<10)m.beam(xyz(p,-.3,h+2.99,s),xyz(p,-.3,h+2.045,s+3.03),3.38,.1,0x9bafb4)
        }
      }
      m.beam(xyz(p,r,top+.12,5.3),xyz(p,r,25.72,35.6),.17,.54,steel)
      m.beam(xyz(p,r,top+2.9,5.3),xyz(p,r,28.5,35.6),.18,.19,steel)
    }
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
    path(park,'w25681883',4.9,0,[-27,13.74,-14.8],[0,13.65,-14.8],[12,13.45,-14.8])
    path(park,'w25682056',2.65,23,[-27,13.74,-14.8],[-27,17.78,10.6])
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
    cuts.push(cutAround(park,-1.24,-1.55,7.6,22.3),cutAround(park,-7.5,-14.8,39,5),
      cutAround(park,-27,-2.1,2.72,25.4))
    for(const r of [-4.94,2.43])m.axis(park,r,15.87,-6.8,.14,4.7,11.2,0xbab5a8)
    m.axis(park,-1.25,17.52,-6.8,7.5,.32,11.2,steel)
    for(const side of [-1,1]){
      const ranges=side<0?[[-27,10]]:[[-25.55,-5],[2.43,10]]
      for(const [a,b] of ranges){
        m.axis(park,(a+b)/2,15.56,-14.8+side*2.52,b-a,4.12,.2,0xbcbab1)
        m.axis(park,(a+b)/2,14.58,-14.8+side*2.4,b-a,.28,.05,blue)
      }
    }
    m.axis(park,-8.5,17.52,-14.8,37,.32,5.1,steel)
    for(let r=-25;r<10;r+=4)m.axis(park,r,17.31,-14.8,.15,.08,3.8,light)
    for(let s=-11;s<-1;s+=3)m.axis(park,-1.24,17.31,s,5,.08,.14,light)
    // The north pedestrian way passes beneath the railway at 13.17 m.
    path(parkNorth,'w25682064',2.14,36,[.12,18.98,0],[.12,13.17,19.5])
    path(parkNorth,'north turn',2.4,0,[.12,13.17,19.5],[-2.35,13.17,19.5])
    path(parkNorth,'w87706977',2.25,0,[-2.35,13.17,19.5],[-2.35,13.17,1.2])
    path(parkNorth,'w45110469',4,0,[-30,14.1,6],[-2.35,13.17,1.2],[21,13.6,-3.2])
    cuts.push(cutAround(parkNorth,-1.15,10,4.96,21.5))
    stairWalls(parkNorth,.12,0,19.5,18.98,13.17,2.18)
    pavilion(parkNorth,.12,0,19.5,18.98,2.6)
  }
  if(hasDixi){
    function tunnel(id:string,s:number,h:number,west:number,east:number,ports:number[]){
      path(tik,id,5,0,[west,h,s],[east,h,s])
      cuts.push(cutAround(tik,(west+east)/2,s,east-west,5))
      m.axis(tik,(west+east)/2,h+3.48,s,east-west,.28,5.4,steel)
      for(let r=west+2;r<east;r+=5)m.axis(tik,r,h+3.3,s,.19,.06,3.8,light)
      for(const side of [-1,1]){
        let start=west
        for(const edge of [...ports.map(r=>r-1.7),east]){
          const r=(start+edge)/2
          m.axis(tik,r,h+1.65,s+side*2.6,edge-start,3.4,.2,white)
          m.axis(tik,r,h+1.1,s+side*2.48,edge-start,.3,.06,blue)
          start=edge+3.4
        }
      }
    }
    tunnel('w30620090',-130.8,15.15,-52,18,south.map(f=>f.r))
    path(tik,'w30620090',5,0,[-52,15.15,-130.8],[-78.58,18.09,-129.4])
    cuts.push(cutAround(tik,-65.3,-130.1,26.6,6.4))
    path(tik,'Maalipolku',5,0,[18,15.15,-130.8],[20,15.15,-130.8])
    for(const {id,r,start,end,top} of south){
      path(tik,id,2.6,28,[r,top,start],[r,15.15,end])
      path(tik,id,2.6,0,[r,15.15,end],[r,15.15,-130.8])
      stairWalls(tik,r,start,end,top,15.15,2.7)
    }
    for(const r of southCars){
      lift(tik,'Tikkurila '+(r< -10?'2–3':'4–5'),r,-133.65,19.84,15.15,-1)
      path(tik,'Eteläinen alikulku',2.4,0,[r,15.15,-132.41],[r,15.15,-130.8])
    }
    tunnel('w30619677',191.55,15.1,-52,13,[-46.5,...north.map(f=>f.r)])
    path(tik,'w30619558',5,0,[13,15.1,191.55],[20,14.95,191.68])
    path(tik,'w1109220410',3,0,[-46.5,15.1,191.55],[-46.44,15.1,181.51])
    path(tik,'w30619580',3,25,[-46.44,15.1,181.51],[-46.26,19.3,168.42])
    cuts.push(cutAround(tik,-46.4,180,3.3,23.2))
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
    path(moss,'w16087076',2.24,32,[-1.04,21.73,-61],[-1.04,27.15,-87.3])
    path(moss,'w462150404',2.04,0,[1.25,21.73,-61],[1.25,21.73,-86.06])
    lift(moss,'Tapanila',1.25,-87.3,27.15,21.73,-1)
    path(moss,'w462150405',2.24,0,[-1.04,27.15,-87.3],[-1.04,27.15,-94])
    path(moss,'Ylikulku',2.24,0,[1.25,27.15,-88.54],[1.25,27.15,-94])
    path(moss,'w43759154',4.3,0,[0,27.15,-92],[-18,27.15,-92],[-36,26.39,-94])
    path(moss,'w32760503',3.4,0,[-36,26.39,-94],[-41.37,26.22,-94.61])
    pavilion(moss,0,-94,-62,27.15,4.9)
    for(const side of [-1,1]){
      const r=side*2.45
      for(let j=0;j<=11;j++){
        const s=-94+32*j/11
        m.axis(moss,r,24.34,s,.15,5.65,.15,blue)
      }
      for(const h of [21.72,24.43,27.15])m.axis(moss,r,h,-78,.15,.15,32,blue)
      m.beam(xyz(moss,r,21.73,-62),xyz(moss,r,27.15,-87.3),.15,.15,blue)
    }
    for(const side of [-1,1]){
      const edge=side*2.1
      m.beam(xyz(moss,-2.5,28.2,-92+edge),xyz(moss,-18,28.2,-92+edge),.09,.1,blue)
      m.beam(xyz(moss,-18,28.2,-92+edge),xyz(moss,-36,27.44,-94+edge),.09,.1,blue)
      for(let i=0;i<17;i++){
        const r=-3-i*2,t=Math.max(0,(-r-18)/18)
        m.axis(moss,r,27.64-.76*t,-92+edge-2*t,.08,1.1,.08,steel)
      }
    }
    path(moss,'w167641348',2.72,0,[-.8,21.58,83],[-4.5,17.42,150.8])
    subway(moss,151,17.42,-20,26)
    path(moss,'Pohjoinen alikulku',5,0,[-20,17.42,151],[-35,18.36,151])
    cuts.push(cutAround(moss,-27.5,151,15,5))
    const [x,,z]=xyz(moss,-.8,0,83),[ex,,ez]=xyz(moss,-4.5,0,150.8)
    const length=Math.hypot(ex-x,ez-z)
    const ramp={x,y:0,z,tx:(ex-x)/length,tz:(ez-z)/length}
    cuts.push(cutAround(ramp,0,length/2,2.72,length))
    for(const side of [-1,1]){
      const r=side*1.48
      m.beam(xyz(moss,-.8+r,22.94,83),xyz(moss,-4.5+r,18.78,148.5),.2,3.35,0xa9a8a4)
      m.beam(xyz(moss,-.8+r,22.49,83),xyz(moss,-4.5+r,18.33,148.5),.29,.1,blue)
    }
    m.beam(xyz(moss,-.8,24.71,83),xyz(moss,-4.5,20.55,148.5),3.22,.21,steel)
    m.beam(xyz(moss,-.8,24.54,83),xyz(moss,-4.5,20.38,148.5),.16,.06,light)
    for(const side of [-1,1]){
      m.beam(xyz(moss,-35,18.9,151+side*2.47),xyz(moss,-16,17.97,151+side*2.47),.18,1.3,steel)
    }
    path(moss,'w1076492880',3.4,0,[22,17.42,151],[22.03,17.5,128.31])
    pavilion(moss,22,135,149,17.42,4.25)
  }
  function surface(x:number,z:number,y:number){
    if(!Number.isFinite(y)||(Math.abs(x-sand.x)>90||Math.abs(z-sand.z)>180)&&
      (Math.abs(x-moss.x)>130||Math.abs(z-moss.z)>180)&&
      (!hasIlmala||Math.abs(x-ilmala.x)>145||Math.abs(z-ilmala.z)>145)&&
      (!hasPark||Math.abs(x-park.x)>105||Math.abs(z-park.z)>320)&&
      (!hasDixi||Math.abs(x-tik.x)>130||Math.abs(z-tik.z)>220))return null
    for(const path of paths){
      const hit=path(x,z,y)
      if(hit)return hit
    }
    if(hasDixi&&y>19&&wells.some(o=>Math.abs(across(tik,x,z)-o.r)<o.w/2&&Math.abs(along(tik,x,z)-o.s)<o.l/2))
      return {x,z,y,blocked:true,kind:'steps',id:'Tikkurila'}
    if(hasSand&&y>24&&openings.some(o=>Math.abs(across(sand,x,z)-o.r)<o.w/2&&Math.abs(along(sand,x,z)-o.s)<o.l/2))
      return {x,z,y,blocked:true,kind:'steps',id:'Hiekkaharju'}
    return null
  }
  return {surface,cuts,lifts}
}
