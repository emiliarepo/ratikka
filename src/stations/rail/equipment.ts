import type {Group,Mesh} from 'three'
import {list,numbers,record} from '../../core/rc.js'
import {Batch,group,paint,type Point} from '../../render/mesh.js'

const steel=0x747f7c, cable=0x353c3b, concrete=0x9b9990
const contact=(z:number)=>z< -3020?5.518:5.98

type Shift=(x:number,z:number)=>readonly [number,number]

function gantry(m:Batch,[x,y,z,dx,dz,left,right,...drops]:number[],shift:Shift){
  const at=(r:number,h:number):Point=>[x+dx*r,y+h,z+dz*r]
  for(const r of [left,right]){
    m.beam(at(r,-.75),at(r,.48),.56,.56,concrete)
    m.beam(at(r,.48),at(r,8.75),.24,.25,steel)
    m.beam(at(r,6.8),at(r+(r===left?1.7:-1.7),8.1),.115,.115,steel)
  }
  for(const h of [8.1,8.68])m.beam(at(left-.32,h),at(right+.32,h),.15,.14,steel)
  const n=Math.ceil((right-left)/1.35),step=(right-left)/n
  for(let i=0;i<n;i++){
    const a=left+i*step
    m.beam(at(a,i%2?8.68:8.1),at(a+step,i%2?8.1:8.68),.065,.065,steel)
  }
  for(let i=0;i<drops.length;i+=2){
    const mapped=drops[i],[u,v]=shift(x+dx*mapped,z+dz*mapped),r=(u-x)*dx+(v-z)*dz,h=drops[i+1]+contact(z+dz*r)
    m.beam(at(r,h),at(r,8.1),.04,.04,steel)
    m.beam(at(r,7.76),at(r,8.1),.15,.15,0x353c35)
  }
}

function messenger(m:Batch,row:number[],shift:Shift){
  let previous:Point|undefined
  for(let i=0;i<row.length;i+=3){
    const [x,z]=shift(row[i],row[i+2]),h=row[i+1]+contact(z),u=i/18
    const top:Point=[x,h+1.24-1.6*u*(1-u),z]
    if(previous)m.wire(previous,top,.016,cable)
    if(i>0&&i<18)m.wire([x,h,z],top,.013,cable)
    previous=top
  }
}

// Dark lenses on both faces. No aspect is tied to train movement.
function signal(m:Batch,[x,y,z,tx,tz]:number[]){
  const at=(h:number,d=0):Point=>[x+tx*d,y+h,z+tz*d]
  m.beam(at(-.6),at(.32),.47,.47,concrete)
  m.beam(at(.32),at(3.55),.14,.14,steel)
  m.beam(at(3.4),at(4.86),.47,.47,0x22292a)
  for(const s of [-1,1])for(const h of [3.73,4.15,4.57]){
    m.beam(at(h,s*.17),at(h,s*.27),.22,.22,0x101715)
    m.beam(at(h+.13,s*.16),at(h+.13,s*.44),.27,.035,0x252928)
  }
}

type Tile={x:number,z:number,draw:((m:Batch)=>void)[],mesh?:Mesh|null}

export function equipment(value:unknown,root:Group,shift:Shift=(x,z)=>[x,z]):(x:number,z:number)=>void{
  if(value===undefined)return ()=>{}
  if(!record(value)||!list(value.gantries)||!list(value.wires)||!list(value.signals))
    throw Error('Bad railway equipment')
  const tiles=new Map<string,Tile>()
  function add(row:number[],draw:(m:Batch,row:number[],shift:Shift)=>void){
    const x=Math.floor(row[0]/160)*160+80,z=Math.floor(row[2]/160)*160+80,key=x+','+z
    let tile=tiles.get(key)
    if(!tile){
      tile={x,z,draw:[]}
      tiles.set(key,tile)
    }
    tile.draw.push(m=>draw(m,row,shift))
  }
  for(const row of value.gantries){
    if(!numbers(row)||row.length<9||row.length%2!==1||row[6]<=row[5]||row[6]-row[5]>42.01)
      throw Error('Bad railway gantry')
    add(row,gantry)
  }
  for(const row of value.wires){
    if(!numbers(row)||row.length!==21)throw Error('Bad messenger span')
    add(row,messenger)
  }
  for(const row of value.signals){
    if(!record(row)||typeof row.id!=='string'||!numbers(row.pose)||row.pose.length!==5)
      throw Error('Bad railway signal')
    add(row.pose,signal)
  }
  const layer=group('Railway fittings'),mat=paint(),dispose=layer.userData.dispose
  layer.userData.dispose=()=>{dispose();mat.dispose()}
  root.add(layer)
  return (x,z)=>{
    for(const tile of tiles.values()){
      const distance=Math.hypot(tile.x-x,tile.z-z)
      if(distance>660&&tile.mesh){
        layer.remove(tile.mesh)
        tile.mesh.geometry.dispose()
        tile.mesh=null
      }
      if(distance<480&&!tile.mesh){
        const m=new Batch()
        for(const draw of tile.draw)draw(m)
        tile.mesh=m.add(layer,mat,'Overhead lines and signals')
      }
      if(tile.mesh)tile.mesh.visible=distance<480
    }
  }
}
