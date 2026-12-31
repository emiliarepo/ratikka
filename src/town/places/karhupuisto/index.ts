import {list,numbers} from '../../../core/rc.js'
import {localSurface,SIZE,type Tile} from '../../ground/spatial.js'
import {Batch,group,linePose,paint,xyz,type LinePose,type Point} from '../../../render/mesh.js'
import {packSurface} from '../../../render/packed.js'
import {bear} from './bear.js'
import {flowers,lawn,shrub,trough} from './planting.js'
import {initialLevel} from '../../../render/levels.js'
import {summer,type Spot} from '../../flora/beds.js'
import type {Season} from '../../flora/atlas.js'

const iron=0x304a46, oak=0xb48250, honey=0xc99761, night=0x293734
const stone=[0x978784,0xa69b92,0xb7ada2,0xa08c83,0x948783,0xa49089]
const kinds=['edge','fence','wall','post','bench','bear','seatbox','table','bloom','grass','shrub'] as const
type Kind=typeof kinds[number]
type Row=[Kind,string,[number,number][]]

function row(value:unknown):value is Row{
  if(!list(value)||value.length!==3)return false
  const [kind,key,points]=value
  if(!kinds.some(k=>k===kind)||typeof key!=='string'||!key||!list(points)||!points.length||points.length>1024)return false
  const count=kind==='post'?1:kind==='bear'?5:kind==='bench'||kind==='seatbox'||kind==='table'?2:0
  if(count&&points.length!==count)return false
  if((kind==='edge'||kind==='fence'||kind==='wall')&&points.length<2)return false
  for(const p of points)if(!numbers(p)||p.length!==2||p[0]<324||p[0]>392||p[1]<-1592||p[1]>-1524)return false
  return true
}

function span(a:Point,b:Point){
  const length=Math.hypot(b[2]-a[2],b[0]-a[0])
  if(length<.005||length>3.1)throw Error('Invalid Karhupuisto span')
  const p=linePose((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,Math.atan2(b[2]-a[2],b[0]-a[0]))
  return {p,length}
}

function boundary(m:Batch,kind:Kind,points:Point[],near:boolean){
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],{p,length}=span(a,b)
    const bar=(h:number,width:number,thickness:number,ink:number,extend=0)=>{
      const u=xyz(p,0,h+(a[1]-p.y),-length/2-extend)
      const v=xyz(p,0,h+(b[1]-p.y),length/2+extend)
      m.beam(u,v,width,thickness,ink)
    }
    const ink=stone[(Math.round(p.x*7-p.z*3)+i)%stone.length]
    if(kind==='fence'){
      // The preceding cell owns the terminal post where a fence is split.
      const start=i===1&&a[0]%SIZE!==0&&a[2]%SIZE!==0
      for(const v of start?[a,b]:[b]){
        const post=linePose(...v,Math.atan2(p.tz,p.tx))
        m.axis(post,0,.32,0,.103,.90,.103,iron)
        if(near)m.axis(post,0,.776,0,.123,.039,.123,0x91a297)
      }
      bar(.663,.08,.113,0x45665a)
      if(near)bar(.30,.067,.095,0x536e61)
    }else if(kind==='wall'){
      // Deep continuous backing into the bank, split ashlar, lighter coping.
      bar(.156,.241,.655,0x746966,.012)
      if(near){
        bar(.124,.264,.216,ink,-.006)
        bar(.359,.264,.222,stone[(i+2)%stone.length],-.006)
      }
      bar(.516,.305,.092,0xc0b3a5,.003)
    }else if(near){
      bar(.004,.124,.147,ink)
    }
  }
}

function bench(m:Batch,p:LinePose,len:number,near:boolean){
  for(const end of [-.74,.74]){
    m.axis(p,0,.177,end,.408,.535,.065,iron)
    m.beam(xyz(p,-.184,.366,end),xyz(p,-.26,.851,end),.047,.048,iron)
    if(near){
      m.axis(p,-.014,.613,end,.424,.04,.05,iron)
      m.axis(p,.178,.525,end,.044,.18,.05,iron)
    }
  }
  if(near){
    for(let i=0;i<5;i++)m.axis(p,-.183+i*.1,.445,0,.088,.05,len,i%2?oak:honey)
    for(let i=0;i<3;i++)m.axis(p,-.171-.021*i,.572+i*.11,0,.053,.092,len,i===1?oak:honey)
  }else{
    m.axis(p,0,.45,0,.496,.06,len,honey)
    m.axis(p,-.202,.68,0,.061,.32,len,oak)
  }
}

function planter(m:Batch,p:LinePose,len:number,near:boolean,colour:number){
  // Solid rear trough with a bench on the side facing the tram.
  m.axis(p,0,.133,0,1.32,.52,len-.08,night)
  m.axis(p,-.263,.427,0,.828,.358,len-.056,night)
  for(const side of [-1,1]){
    for(let i=0;i<4;i++)m.axis(p,side*.67,.073+i*.103,0,.048,.095,len,colour)
    m.axis(p,-.252,.529,side*(len/2-.025),.871,.226,.049,colour)
    m.axis(p,.39,.188,side*(len/2-.025),.556,.424,.049,colour)
  }
  m.axis(p,-.674,.529,0,.048,.225,len,colour)
  m.axis(p,.156,.53,0,.049,.223,len,colour)
  if(near)for(let i=0;i<5;i++)m.axis(p,.233+i*.103,.447,0,.094,.069,len,i%2?oak:honey)
  else m.axis(p,.437,.447,0,.52,.069,len,honey)
}

function tennis(m:Batch,p:LinePose,len:number,near:boolean){
  for(const side of [-1,1]){
    m.axis(p,0,.295,side*.87,1.23,.84,.107,iron)
    m.axis(p,0,.686,side*.87,1.436,.102,.164,0xe6a146)
  }
  m.axis(p,0,.719,0,1.525,.08,len,0x347880)
  m.axis(p,0,.837,0,1.765,.147,.024,0x354448)
  m.axis(p,0,.916,0,1.765,.015,.029,0xe8e5c7)
  if(near){
    for(const t of [-.744,0,.744])m.axis(p,t,.763,0,.021,.009,len,0xf5ebca)
    for(const s of [-1,1])m.axis(p,0,.763,s*(len/2-.02),1.46,.009,.021,0xf5ebca)
  }
}

function build(tile:Tile,[kind,key,coords]:Row,near:boolean,base:Batch,plants:Batch){
  if(!near&&(kind==='edge'||kind==='grass'))return
  // On Ultra the lawn grows blade by blade, and these tufts of four stiff leaves look like folded paper in it.
  if(initialLevel.passes===3&&kind==='grass')return
  // The beds of the city grow these leaf by leaf.
  if(!initialLevel.compact&&(kind==='bloom'||kind==='shrub'))return
  const points=coords.map(([x,z]):Point=>[x,localSurface(tile,x,z).y,z])
  if(kind==='grass'||kind==='bloom'||kind==='shrub'){
    for(let i=0;i<points.length;i++){
      const point=points[i]
      if(kind==='grass')lawn(plants,point)
      else if(kind==='shrub')shrub(plants,point,near)
      else if(near||i%2===0)flowers(plants,point,near)
    }
  }else if(kind==='bear')bear(base,points,near)
  else if(kind==='post'){
    const [x,y,z]=points[0],p=linePose(x,y,z,-.052)
    base.axis(p,0,.257,0,.283,.722,.283,0x96857d)
    if(near)base.axis(p,0,.632,0,.278,.032,.278,0xb5a798)
  }else if(kind==='wall'||kind==='edge'||kind==='fence')boundary(base,kind,points,near)
  else{
    const {p,length}=span(points[0],points[1])
    if(kind==='bench')bench(base,p,length,near)
    else if(kind==='table')tennis(base,p,length,near)
    else{
      planter(base,p,length,near,key.endsWith('/1')?0xdb6236:0xe6bb34)
      if(initialLevel.compact)trough(plants,p,near)
    }
  }
}

/** What stands here beside the bed, for the leaves and flowers of `beds.ts`: bushes on the lawn, and boxes on the square. */
export function planted(tile:Tile,season:Season):Spot[]{
  const spots:Spot[]=[]
  if(!list(tile.karhupuisto))return spots
  for(const detail of tile.karhupuisto){
    if(!row(detail))continue
    const [kind,,coords]=detail,points=coords.map(([x,z]):Point=>[x,localSurface(tile,x,z).y,z])
    if(kind==='shrub')for(const [x,y,z] of points)spots.push([x,y,z,'bush',1.1+.3*Math.sin(x*7+z*3)])
    else if(kind==='seatbox'&&season!=='winter'){
      const {p}=span(points[0],points[1])
      for(let i=0;i<22;i++){
        const [x,y,z]=xyz(p,-.27+(i%2?.17:-.17),.585,(i-10.5)*.122)
        spots.push([x,y,z,season==='spring'?i%3?'tulip':'daffodil':season==='autumn'?i%4?'heather':'cabbage':summer[(i*5+(i>>2))%summer.length],.85])
      }
    }
  }
  return spots
}

// Each RC cell owns at most two opaque meshes. The flower swatch follows the
// global season without reallocating scenery or compiling a separate shader.
export function createKarhupuisto(){
  const solid=paint(),leaves=paint()
  function makeTile(tile:Tile,level:number){
    if(level>1||tile.karhupuisto===undefined)return null
    if(!list(tile.karhupuisto)||tile.karhupuisto.length>64)throw Error('Invalid Karhupuisto tile')
    const m=new Batch(),plants=new Batch()
    for(const detail of tile.karhupuisto){
      if(!row(detail))throw Error('Invalid Karhupuisto feature')
      build(tile,detail,level===0,m,plants)
    }
    const root=group('Karhupuisto '+tile.key)
    for(const mesh of [m.mesh(solid,'Karhupuisto stone and wood',level===0),
      plants.mesh(leaves,'Karhupuisto planting')]){
      if(!mesh)continue
      packSurface(mesh.geometry)
      root.add(mesh)
    }
    return root
  }
  let previous=''
  function update({season}:{season:string}){
    if(previous===season)return
    previous=season
    leaves.visible=season!=='winter'
    leaves.color.setHex(season==='autumn'?0xffaf7b:season==='spring'?0xdff4aa:0xffffff)
  }
  return {makeTile,update,dispose(){solid.dispose();leaves.dispose()}}
}
