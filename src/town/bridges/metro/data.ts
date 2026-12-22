import {finite,list,numbers,record} from '../../../core/rc.js'
import type {LinePose} from '../../../render/mesh.js'

export type Section = LinePose & {
  half:number
  south:number
  left:number
  right:number
  side:number
  crest:number
  rise:number
}
export type Pier = {station:number,offset:number,radius:number,foot:number}
export type Approach = {west:boolean,rows:Section[],landing:number,piers:Pier[]}

function invalid():never{
  throw Error('Invalid Kalasatama metro geometry')
}

function readRow(row:unknown,west:boolean):Section{
  if(!numbers(row)||row.length!==(west?12:9))return invalid()
  const [x,z,tx,tz,half,y,south,left,right,side=0,crest=0,rise=0]=row
  if(x<1100||x>2700||z< -2200||z> -1750||tx<.8||Math.abs(Math.hypot(tx,tz)-1)>.00001||
      half<1.65||half>6||y<2||y>16||south<2||south>16||
      left< -12||left> -half-2||right<half+2||right>12||side<0||side>9||crest<0||crest>14||rise<0||rise>12)return invalid()
  return {x,z,tx,tz,half,y,south,left,right,side,crest,rise}
}

function readApproach(raw:unknown,west:boolean):Approach{
  if(!record(raw)||raw.way!==(west?'w1069674561':'w731943690')||!list(raw.rows)||
      raw.rows.length<3||raw.rows.length>512||!list(raw.piers)||raw.piers.length>40)return invalid()
  const rows=Array.from(raw.rows,row=>readRow(row,west)),landing=raw.landing
  if(!finite(landing)||!Number.isInteger(landing)||landing<1||landing>=rows.length-1)return invalid()
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i]
    if(b.x<=a.x||Math.hypot(b.x-a.x,b.z-a.z)>6)return invalid()
  }
  const piers=Array.from(raw.piers,(pier):Pier=>{
    if(!list(pier)||pier.length!==5||typeof pier[0]!=='string')return invalid()
    const [station,offset,radius,foot]=pier.slice(1)
    if(!finite(station)||!Number.isInteger(station)||station<=0||station>=rows.length-1||
        (west?station<=landing:station>=landing)||!finite(offset)||Math.abs(offset)>1.4||
        !finite(radius)||radius<.5||radius>1.3||!finite(foot)||foot< -4||foot>rows[station].y-3)return invalid()
    return {station,offset,radius,foot}
  })
  return {west,rows,landing,piers}
}

export function readMetro(data:unknown):Approach[]{
  if(!list(data)||data.length!==2)return invalid()
  return [readApproach(data[0],true),readApproach(data[1],false)]
}
