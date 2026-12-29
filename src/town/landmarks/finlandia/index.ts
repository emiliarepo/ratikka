import {cityGlass} from '../../buildings/glass.js'
import {Batch,group,lerp3,paint,type Point} from '../../../render/mesh.js'
import {auditorium,chamber,edge,granite,marble,slate,terrace,triangle,type Plan} from './roof.js'

export const replacedIds=['b739694']

// RATU 3034, local east/south metres about E 25496310 N 6673670.
// The plinth follows the compiled collision ring, including the congress wing.
const wall:Plan[]=[
  [-50.89,-39.81],[-23.21,-74.67],[-19.73,-72],[-.85,-95.57],[12.52,-56.79],
  [13.31,-57.2],[18.19,-40.34],[22.21,-15.69],[35.95,30.88],[37.73,37.08],
  [42.37,53.06],[45.06,52.26],[49.93,68.95],[53.98,88.95],[54.89,96.15],
  [26.94,94.7],[24.04,79.65],[20.74,66.13],[20.87,51.82],[15.8,43.34],
  [19.19,42.51],[15.73,36.84],[5.49,22.77],[2.3,24.56],[-2.01,17.39],
  [-8.33,21.11],[-13.76,14.51],[-17.66,16.8],[-40.11,-20.72],[-48.34,-35.54]
]

function face(a:Plan,b:Plan){
  const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz)
  const p=(u:number,y:number,d=0):Point=>[a[0]+u*dx+d*dz/length,y,a[1]+u*dz-d*dx/length]
  function panel(m:Batch,l:number,r:number,base:number,top:number,c:number,d=0){
    m.quad(p(l,base,d),p(r,base,d),p(r,top,d),p(l,top,d),c)
  }
  return {length,p,panel}
}
type Face=ReturnType<typeof face>
const glass=0x465964,shadow=0x292f35,porcelain=0xf0f0eb

// Each opening replaces part of the wall. The two outer strips are its jambs.
function ribbon(stone:Batch,light:Batch,f:Face,y:number,top:number,n:number,width:number,trim:number){
  for(let j=0;j<n;j++){
    const l=j/n,r=(j+1)/n,w=(1-width)/n/2
    f.panel(stone,l,l+w,y,top,trim)
    f.panel(j%5===1?stone:light,l+w,r-w,y,top,j%3===0?0x374852:glass)
    f.panel(stone,r-w,r,y,top,trim)
  }
}

function bay(stone:Batch,light:Batch,f:Face,top:number,detail:boolean){
  const n=Math.round(f.length/2.1)
  ribbon(stone,light,f,8.85,12.65,n,.53,marble)
  f.panel(stone,0,1,12.65,13.43,edge)
  ribbon(stone,light,f,13.43,top-1.6,n,.53,marble)
  f.panel(stone,0,1,top-1.6,top,marble)
  // Narrow stone fins throw real shadows between the tall window pairs.
  if(detail)for(let i=1;i<n;i++){
    const l=(i-.105)/n,r=(i+.105)/n
    f.panel(stone,l,r,8.85,top,porcelain,.32)
    for(const u of [l,r])stone.quad(f.p(u,8.85),f.p(u,top),f.p(u,top,.32),f.p(u,8.85,.32),edge)
    for(const y of [8.85,top])stone.quad(f.p(l,y),f.p(l,y,.32),f.p(r,y,.32),f.p(r,y),marble)
  }
}

// The projecting stair enclosure on the bay has two flights and a landing.
function stair(stone:Batch,f:Face){
  const run=[[0,13.65],[.15,13.65],[.47,10.82],[.59,10.82],[.78,8.8],[1,8.8]]
  for(let i=1;i<run.length;i++){
    const [l,y]=run[i-1],[r,z]=run[i]
    stone.quad(f.p(l,y,1.26),f.p(r,z,1.26),f.p(r,19.65,1.26),f.p(l,19.65,1.26),porcelain)
    stone.quad(f.p(l,y),f.p(l,y,1.26),f.p(r,z,1.26),f.p(r,z),granite)
  }
  for(const [u,y] of [run[0],run[run.length-1]])
    stone.quad(f.p(u,y),f.p(u,y,1.26),f.p(u,19.65,1.26),f.p(u,19.65),marble)
  stone.quad(f.p(0,19.65),f.p(1,19.65),f.p(1,19.65,1.26),f.p(0,19.65,1.26),slate)
  f.panel(stone,0,1,18.85,19.65,edge)
}

// The west clerestory bows inward above the trees. Each chord supplies both
// the upper roof edge and the narrow strip of exposed terrace at its foot.
function congress(stone:Batch,light:Batch,detail:boolean){
  const rim:Point[]=[]
  const eaves=[19.4,19.4,19.4,19.4,19.4,19.4,21.85,21.74,21.76,21.41]
  for(let i=9;i<=18;i++){
    const k=i===18?9:i+1,f=face(wall[i],wall[k])
    const curved=i>=15&&i<=17,n=curved?2:1,steps=curved?(detail?6:3):1
    const cap=(u:number,d:number)=>f.p(u,eaves[i-9]*(1-u)+eaves[k-9]*u,d)
    for(let j=0;j<n*steps;j++){
      const u=j/(n*steps),v=(j+1)/(n*steps)
      const depth=(s:number)=>s%steps ? -1.6*Math.sin(Math.PI*(s%steps)/steps) : 0
      const l=depth(j),r=depth(j+1),a=cap(u,l),b=cap(v,r)
      const x=f.p(u,16.86,l),z=f.p(v,16.86,r)
      if(curved){
        const w=lerp3(x,z,.13),t=lerp3(a,b,.13)
        stone.quad(x,w,t,a,porcelain)
        light.quad(w,z,b,t,glass)
        if(l)triangle(stone,x,f.p(u,16.86),f.p(v,16.86),slate)
        if(r)triangle(stone,x,f.p(v,16.86),z,slate)
      }else stone.quad(x,z,b,a,marble)
      rim.push(a)
    }
  }
  terrace(stone,rim)
}

function exterior(stone:Batch,light:Batch,detail:boolean){
  for(const [i,a] of wall.entries()){
    const f=face(a,wall[(i+1)%wall.length]),{panel,length}=f
    const top=i<7||i>=28?18.85:16.86
    const n=Math.max(1,Math.round(length/(detail?2.45:4.7)))
    const east=i===3||i===5||i===6||i===7,doors=i===27||i===21
    const sill=east?5.8:doors?6.34:7.25
    panel(stone,0,1,1,sill,granite)
    if(east)ribbon(stone,light,f,sill,7.23,n,.91,shadow)
    if(east)panel(stone,0,1,7.23,8.85,marble)
    else if(doors)ribbon(stone,light,f,sill,8.85,n*2,.87,shadow)
    else panel(stone,0,1,sill,8.85,granite)
    if(east){
      bay(stone,light,f,top,detail&&i!==6)
      if(i===6)stair(stone,f)
    }else if(i===27||i===28||i===0||i===2){
      panel(stone,0,1,8.85,10.23,marble)
      ribbon(stone,light,f,10.23,11.51,n,.93,shadow)
      panel(stone,0,1,11.51,13.23,marble)
      ribbon(stone,light,f,13.23,14.64,n,.93,shadow)
      panel(stone,0,1,14.64,top,marble)
    }else if(length>6){
      panel(stone,0,1,8.85,11.32,marble)
      ribbon(stone,light,f,11.32,12.9,n,i>=14 ? .85 : .5,i>=14?shadow:marble)
      panel(stone,0,1,12.9,top,marble)
    }else panel(stone,0,1,8.85,top,marble)
  }
  face(wall[7],wall[28]).panel(stone,0,1,16.86,18.85,marble)
  auditorium(stone,[...wall.slice(0,8),...wall.slice(28)],detail)
  chamber(stone,[...wall.slice(7,10),...wall.slice(18,29)],detail)
  congress(stone,light,detail)
}

export function createFinlandia(quality=1){
  const root=group('Finlandia-talo'),stone=new Batch(),light=new Batch()
  root.position.set(-690,0,-670)
  exterior(stone,light,quality>0)
  const walls=paint(),windows=cityGlass(paint())
  stone.add(root,walls,'Finlandia · marmori',true)
  light.add(root,windows,'Finlandia · lämpiö')
  function update(night:number){
    walls.emissive.setHex(0xe5edff).multiplyScalar(.055*night)
    windows.emissive.setHex(0xffbd79).multiplyScalar(.48*night)
  }
  function dispose(){
    root.removeFromParent()
    root.userData.dispose()
    walls.dispose();windows.dispose()
  }
  return {group:root,update,dispose}
}
