import * as T from 'three'
import {mainsAt} from '../../../render/mains.js'
import {texture,positionWorld} from 'three/tsl'
import type {Node} from 'three/webgpu'
import {dress} from '../../../render/dress.js'
import {drawnPicture} from '../../../render/drawn.js'

const SIGNS='0123456789abcdefghijk ',CELL=64,WIDE=.115,HIGH=.2
export type Plate=readonly [x:number,y:number,z:number,dx:number,dz:number,number:string]
/** The number at the end of an address, such as 30a. */
export const houseNumber=(address:unknown)=>typeof address==='string'?/\s(\d{1,3})\s?([a-k])?$/i.exec(address)?.slice(1).join('').toLowerCase():undefined

/** The numbers of houses on the lit white boxes beside their doors. All tiles share one sheet of digits. */
export function houseNumbers(night:Node<'float'>){
  const map=drawnPicture(CELL*SIGNS.length,CELL*2,c=>{
    c.fillStyle='#efece2'
    c.fillRect(0,0,CELL*SIGNS.length,CELL*2)
    c.fillStyle='#17191a'
    c.textAlign='center'
    c.textBaseline='middle'
    c.font='bold 104px Arial, sans-serif'
    for(const [i,sign] of [...SIGNS].entries())c.fillText(sign,(i+.5)*CELL,CELL*1.06,CELL-6)
  })
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const material=dress(new T.MeshLambertMaterial({map}),{emissiveNode:(texture(map) as unknown as Node<'vec4'>).rgb.mul(night).mul(mainsAt(positionWorld.xz)).mul(.8)})
  function mesh(plates:readonly Plate[]){
    const at:number[]=[],uv:number[]=[],normal:number[]=[],index:number[]=[]
    for(const [x,y,z,dx,dz,number] of plates)for(const [i,sign] of [...` ${number} `].entries()){
      const mid=(i-(number.length+1)/2)*WIDE,cell=SIGNS.indexOf(sign),k=at.length/3
      for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
        const along=mid+(u-.5)*WIDE
        at.push(x+dx*along,y+(v-.5)*HIGH,z+dz*along)
        uv.push((cell+.04+u*.92)/SIGNS.length,v)
        normal.push(-dz,0,dx)
      }
      index.push(k,k+1,k+2,k,k+2,k+3)
    }
    const g=new T.BufferGeometry()
    for(const [name,data,size] of [['position',at,3],['normal',normal,3],['uv',uv,2]] as const)g.setAttribute(name,new T.Float32BufferAttribute(data,size))
    g.setIndex(index)
    return new T.Mesh(g,material)
  }
  return {mesh,dispose(){material.dispose();map.dispose()}}
}
/** How wide the box behind a number is. */
export const plateWidth=(number:string)=>(number.length+2)*WIDE
export const plateHeight=HIGH
