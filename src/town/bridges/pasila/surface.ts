import {list,numbers,record} from '../../../core/rc.js'

export const angle=.233
const c=Math.cos(angle),s=Math.sin(angle)
const ids=[6,8,7,16,13,13,13,16,7,6,8,6]

// The same diagonal as the two triangles of each drawn quad.
export function sample(rows:readonly number[][],u:number,v:number){
  const d=u-rows[0][0]
  if(d<0||d>rows.length-1)return null
  const i=Math.min(Math.floor(d),rows.length-2),t=d-i,a=rows[i],b=rows[i+1]
  const at=(k:number)=>a[k]+t*(b[k]-a[k])
  if(v<at(1)||v>at(13))return null
  let k=0
  while(k<11&&v>at(k+2))k++
  // The western apron continues across the station square at the same
  // grade. Keep the barrier only where the deck has a free northern edge.
  const northEdge=u> -175&&v<at(1)+.26
  if(k===0&&v<at(27))return {y:at(14),id:6,blocked:northEdge}
  const start=k===0?27:k+1
  const diagonal=a[start]*(1-t)+b[k+2]*t
  const row=v>diagonal?a:b
  const y=a[k+14]*(1-t)+b[k+15]*t+
    (v-diagonal)*(row[k+15]-row[k+14])/(row[k+2]-row[start])
  return {y,id:ids[k],blocked:v>at(13)-.32||northEdge}
}

export function local(x:number,z:number){
  const dx=x+700,dz=z+3133
  if(dx< -240||dx>90||dz< -120||dz>90)return
  return {u:dx*c-dz*s,v:dx*s+dz*c}
}

// Traffic needs the deck before the station scenery is built.
export function pasilaDeck(paths:unknown){
  if(!record(paths)||!record(paths.pasila))return
  const {rows}=paths.pasila
  if(!list(rows)||rows.length<2||!rows.every((r):r is number[]=>numbers(r)&&r.length>=28))return
  return (x:number,z:number)=>{
    const p=local(x,z)
    return p&&sample(rows,p.u,p.v)?.y
  }
}
