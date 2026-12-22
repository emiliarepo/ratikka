import type {Group} from 'three'
import {Batch} from '../parts/platforms/frame.js'
import {xyz,type Point} from '../../render/mesh.js'
import {plainRail} from '../rail/switch-rails.js'
import {crowded,fittings,follow,joinAt,sleeperAt,type Joint,type Track} from '../rail/turnouts.js'
import type {alignment} from './alignment.js'

type Bore=Pick<ReturnType<typeof alignment>,'pose'|'end'>
const APART=.002
// Half the ballast, and the place and clearance of the third rail.
const BED=2.82,THIRD=1.4,CLEAR=1.55

function line(bore:Bore,from:number,to:number):Track{
  const p:Point[]=[],s:number[]=[]
  for(let u=Math.max(0,from);u<=Math.min(bore.end,to);u++){
    const {x,y,z}=bore.pose(u)
    p.push([x,y,z])
    s.push(u)
  }
  return {p,s,source:[],joints:[],lead:0,layer:0}
}

/**
 * The three switches of the turnback pocket. It leaves the westbound track, forks behind the waiting
 * train and joins the eastbound track. The same rule draws the switches of the railway.
 */
export function pocketPoints({east,west,first,last,approach,departure,sharedTail}:{
  east:Bore,west:Bore,first:number,last:number,approach:Bore,departure:Bore,sharedTail:number}){
  // The pocket tracks begin at the stopping marks inside the station.
  const out=line(east,first-330,first+130),into=line(west,last-130,last+330)
  /** How far each metre of a pocket track lies to the right of its neighbour. */
  function beside(bore:Bore,neighbour:Track,start:number,step:1|-1){
    const on=follow(neighbour,start),rows:number[]=[]
    for(let s=step>0?0:Math.floor(bore.end);s>=0&&s<=bore.end;s+=step){
      const {x,z}=bore.pose(s),{y,beyond}=on(x,z)
      if(beyond&&Math.abs(y)>APART||Math.abs(y)>2*BED)break
      rows[s]=y
    }
    return rows
  }
  const inward=beside(approach,into,last,1),outward=beside(departure,out,first,-1)
  const leaves=inward.findIndex(y=>Math.abs(y)>APART)-1,joins=outward.findLastIndex(y=>Math.abs(y)>APART)+1
  if(leaves<0||joins<=0||joins>departure.end)return
  const pocket=line(approach,leaves,approach.end),back=line(departure,sharedTail,joins)
  const fork=beside({pose:s=>departure.pose(s+sharedTail),end:120},pocket,approach.end-sharedTail,1)
  const joints:Joint[]=[]
  const place=(main:Track,bore:Bore,s:number)=>{
    const {x,z}=bore.pose(s)
    return follow(main,main===into?last+s:main===out?first-(departure.end-s):approach.end-s)(x,z).s
  }
  joints.push(joinAt(into,pocket,place(into,approach,leaves)),joinAt(pocket,back,place(pocket,departure,sharedTail)),
    joinAt(out,back,place(out,departure,joins)))
  /** The neighbour in the frame of a pocket track. The fork runs against the way in. */
  const near=(track:Track,s:number)=>{
    const i=Math.round(s)
    if(track===pocket)return inward[i]===undefined?undefined:-inward[i]
    if(track===back)return fork[i-Math.round(sharedTail)]??(outward[i]===undefined?undefined:-outward[i])
  }
  const reach=(track:Track)=>{
    const rows=track.joints.flatMap(({main,shape})=>shape.samples.map(row=>track===main?row.main:row.branch))
    return [Math.min(...rows),Math.max(...rows)]
  }
  const tracks=new Map<Bore,ReturnType<typeof view>>()
  function view(track:Track){
    const [from,to]=reach(track),{joints}=track
    return {
      rail:(a:number,b:number,side:number)=>b<from||a>to?[[0,1]]:plainRail(track,joints,a,b-a,side),
      /** The reach of a sleeper to both sides, or null where the other track carries this one. */
      sleeper:(s:number)=>s<from||s>to?undefined:sleeperAt(track,s,joints),
      /** Both edges of the ballast. The bed of the neighbour goes on from there. */
      bed(s:number){
        const o=near(track,s)
        return o===undefined?[-BED,BED]:o>0||Math.abs(o)<=APART?[-BED,Math.max(-BED,Math.min(BED,o-BED))]:[Math.min(BED,Math.max(-BED,o+BED)),BED]
      },
      third:(s:number)=>Math.abs((near(track,s)??-BED)-THIRD)>=CLEAR,
    }
  }
  for(const [bore,track] of [[west,into],[east,out],[approach,pocket],[departure,back]] as const)tracks.set(bore,view(track))
  return {tracks,joints,leaves,joins,
    draw(group:Group,glow:(x:number)=>number){
      const m=new Batch(p=>p)
      for(const joint of joints)for(const {a,b,l,r,l1,r1,dull,guard} of fittings(joint).strips){
        if(guard&&crowded(joint,guard))continue
        const u=glow(a.x),v=glow(b.x),lit=(k:number)=>[u*k,u*k,v*k,v*k]
        m.quad(xyz(a,l),xyz(a,r),xyz(b,r1),xyz(b,l1),dull?0x949695:0xe3eef4,lit(dull?1.2:2.2))
        for(const [p,q] of dull?[[l,l1],[r,r1]]:[[l,l1]])
          m.quad(xyz(a,p),xyz(a,p,-.16),xyz(b,q,-.16),xyz(b,q),0x805239,lit(1))
      }
      return m.finish(group)
    }}
}
