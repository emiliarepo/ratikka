import {Group} from 'three'
import {Batch} from '../../parts/platforms/frame.js'
import {alignment} from '../../tunnel/alignment.js'
import type {TrainSpace} from '../../tunnel/train-space.js'
import type {MetroDirection} from '../../../travel/metro/data.js'

const covered=new Set([37087931,37087913,37087918,35473292,6269231,35465570,6269232,179138088])
const shoulder=new Set([27125835,35465573,35361698,35361697])
const bridges=new Set([27125834,35465574,19854816,35323562])

/** `taken` is where trains run. Nothing of a tunnel is built there. */
export function createMellunmakiStructures(directions:readonly MetroDirection[],taken:TrainSpace=()=>false){
  const group=new Group(),clean:(()=>void)[]=[]
  for(const d of directions){
    const {world}=alignment({id:d.id,points:d.points,stops:[]},[])
    for(const {way,fromS,toS} of d.corridorSections??[]){
      if(!way||!covered.has(way)&&!bridges.has(way)&&!shoulder.has(way))continue
      const bridge=bridges.has(way),solid=new Batch(world)
      const n=Math.ceil((toS-fromS)/3),step=(toS-fromS)/n
      for(let j=0;j<n;j++){
        const s=fromS+step*(j+.5)
        if(shoulder.has(way)){
          solid.box(s,-.65,0,step,.2,4.35,0x64615c)
          continue
        }
        if(bridge){
          solid.box(s,-1.23,0,step,.83,5.5,0xa0a09c)
          solid.box(s,-.4,2.64,step,1.42,.19,0xc0c0bc)
          solid.box(s,1.02,2.64,step,.08,.08,0x555a5c)
          if(n>10&&j%10===5&&!d.stops.some(stop=>stop.station==='1000114'&&Math.abs(stop.s-s)<123))solid.box(s,-8,0,1.8,6.8,2.25,0x9c9b95)
          continue
        }
        // Where two lines part or cross, the slab and the walls of one tunnel would stand in the way of the other.
        const clear=(z:number,up:readonly number[],draw:(at:number,long:number)=>void)=>{
          const blocked=(at:number)=>up.some(h=>taken(world([at,h,z])))
          const cuts=Array.from({length:6},(_,i)=>s+step*((i+.5)/6-.5)),open=cuts.filter(at=>!blocked(at))
          if(open.length===cuts.length)draw(s,step)
          else for(const at of open)draw(at,step/6)
        }
        const slab=[-2.4,-1.2,0,1.2,2.4].some(z=>taken(world([s,-.46,z])))
        if(!slab)solid.box(s,-.7,0,step,.24,5.55,0x565654)
        if(d.stops.some(stop=>stop.station!=='1000111'&&Math.abs(stop.s-s)<82))continue
        solid.box(s,4.7,0,step,.32,5.7,0x4d5153)
        for(const z of [-2.72,2.72]){
          clear(z,[0,1,2,3,4],(at,long)=>{
            solid.box(at,-.5,z,long,5.2,.23,0x656361)
            solid.box(at,.55,z*.94,long,.14,.12,0x92908a)
          })
          if(j%6===2&&!taken(world([s,3.6,z*.94])))solid.box(s,3.55,z*.94,1.6,.12,.1,0xfff8d7)
        }
      }
      clean.push(solid.finish(group))
    }
  }
  return {group,dispose(){group.removeFromParent();for(const fn of clean)fn();group.clear()}}
}
