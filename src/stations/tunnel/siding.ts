import {Group,type DataTexture} from 'three'
import {Batch,type Point} from '../parts/platforms/frame.js'
import type {TapiolaPocket} from '../../travel/metro/tapiola-service.js'
import {pocketRails,type alignment} from './alignment.js'
import {pocketPoints} from './points.js'

type Track=ReturnType<typeof alignment>
type Axis={pose:Track['pose'];start:number;end:number}

function atX(axis:Axis,x:number){
  let a=axis.start,b=axis.end
  if(axis.pose(a).x>axis.pose(b).x)[a,b]=[b,a]
  for(let n=0;n<19;n++){
    const m=(a+b)/2
    if(axis.pose(m).x<x)a=m
    else b=m
  }
  const p=axis.pose(a),q=axis.pose(a+.5)
  return {x,y:p.y,z:p.z+(q.z-p.z)*(x-p.x)/(q.x-p.x)}
}

type Centre=ReturnType<typeof atX>
const numberOfRibs=6
const radius=3
const approachToPoints=100
const overrun=96
function shell(batch:Batch,a:Centre,b:Centre,left:Centre|undefined,right:Centre|undefined,
    side:number,power:number,endPower:number){
  function arc(p:Centre,neighbour?:Centre):Point[]{
    const gap=neighbour?Math.abs(p.z-neighbour.z):Infinity
    const width=Math.min(radius,gap/2)
    const points:Point[]=[]
    for(let i=0;i<=numberOfRibs;i++){
      const t=i*Math.PI/(numberOfRibs*2)
      const r=width*Math.sin(t)
      const y=p.y+5.68-(1-Math.cos(t))*Math.min(1,Math.max(0,(gap-4.9)/1.1))*2.4
      points.push([p.x,y,p.z+side*r])
    }
    const edge=p.z+side*width
    if(neighbour&&gap<2*radius){
      points[points.length-1][1]+=(neighbour.y-p.y)/2
      points.push(points.at(-1)!)
    }else points.push([p.x,p.y-.41,edge])
    return points
  }
  const start=arc(a,left),end=arc(b,right)
  const lit=[power,endPower,endPower,power]
  for(let i=1;i<start.length;i++){
    batch.quad(start[i-1],end[i-1],end[i],start[i],0xa9a39c,lit,.44,i===start.length-1?.93:.25)
  }
  const foot=(p:Centre,n?:Centre):Point=>n&&Math.abs(n.z-p.z)<2*radius?
    [p.x,(p.y+n.y)/2-.415,(p.z+n.z)/2]:[p.x,p.y-.415,p.z+side*radius]
  batch.quad([a.x,a.y-.415,a.z],[b.x,b.y-.415,b.z],foot(b,right),foot(a,left),0x6a6966,lit,.6,1.3)
}

export function sidingBore(pocket:TapiolaPocket,east:Track,west:Track,map:DataTexture){
  const {approach,departure,sharedTail}=pocketRails(pocket)
  const group=new Group(),stone=new Batch(p=>p,map),fixtures=new Batch(p=>p)
  group.name='Tapiola · kääntöraide'
  const first=east.halls.find(h=>h.station==='2000103')!.entry.s
  const last=west.halls.find(h=>h.station==='2000103')!.exit.s
  const p0=approach.pose(approach.end)
  const xStart=Math.ceil(Math.max(east.pose(first-approachToPoints).x,west.pose(last+approachToPoints).x))+7
  const xEnd=Math.floor(p0.x)-overrun
  // Only the straight approach beside the pocket is monotone in X.
  const span=approach.end+overrun+100
  const inMain={pose:west.pose,start:last,end:Math.min(west.end,last+span)}
  const outMain={pose:east.pose,start:Math.max(0,first-span),end:first}
  const through=[inMain,outMain]
  const limits=through.map(ax=>Math.floor(Math.min(ax.pose(ax.start).x,ax.pose(ax.end).x)))
  const toe=Math.floor(p0.x+sharedTail+1)
  function cross(x:number){
    const row:Centre[]=[]
    if(x>=limits[0])row.push(atX(inMain,x))
    row.push(atX(approach,x))
    if(x>toe)row.push(atX(departure,x))
    if(x>=limits[1])row.push(atX(outMain,x))
    return row
  }
  const glow=(x:number)=>.14+.52*Math.exp(-((x-16*Math.round(x/16))**2)/18)
  for(let x=xStart;x>xEnd;x--){
    const a=cross(x),b=cross(x-1)
    if(x===limits[0])a.shift()
    if(x===limits[1])a.pop()
    if(x===toe+1){
      // The pocket merges into the approach, between the two running tracks.
      const approachIndex=x-1>=limits[0]?1:0
      b.splice(approachIndex,0,b[approachIndex])
    }
    for(const [i,p] of a.entries()){
      const q=b[i]
      for(const side of [-1,1]){
        const n=a[i+side],m=b[i+side]
        shell(stone,p,q,n,m,side,glow(x),glow(x-1))
        if(n&&Math.abs(p.z-n.z)<6.65)continue
        const base=(c:Centre,h:number,r:number):Point=>[c.x,c.y+h,c.z+r*side]
        function strip(y:number,r:number,d:number,h:number,colour:number){
          fixtures.quad(base(p,y,r),base(q,y,r),base(q,h,d),base(p,h,d),colour)
        }
        strip(.33,2.1,2.94,.33,0x646564)
        strip(.33,2.1,2.1,-.41,0x3e3d39)
        strip(.34,2.12,2.18,.34,0xd7b16d)
        for(const y of [.8,.96,1.12,2.9])strip(y,2.78,2.78,y+.054,0x322f2d)
        if(x%16===0){
          fixtures.box(x-.5,p.y+2.42,p.z+side*2.7,1.26,.28,.21,0x4c4946)
          fixtures.box(x-.5,p.y+2.46,p.z+side*2.57,1.16,.135,.08,0xfff4dd)
        }
      }
    }
  }
  const buffer=atX(approach,xEnd)
  fixtures.box(xEnd,buffer.y-.45,buffer.z,.22,6.6,6.16,0x2d2b2c)
  fixtures.box(xEnd+4,buffer.y+.4,buffer.z,.4,.7,2.54,0xc5492f)
  for(const z of [-.76,.76]){
    fixtures.box(xEnd+4,buffer.y,buffer.z+z,.4,1.42,.19,0x4c4844)
    fixtures.box(xEnd+4.4,buffer.y+1.35,buffer.z+z,.07,.17,.17,0xfd3219)
  }
  const points=pocketPoints({east,west,first,last,approach,departure,sharedTail})
  const dispose=[stone.finish(group),fixtures.finish(group)]
  if(points)dispose.push(points.draw(group,x=>.12+.47*Math.exp(-((x-16*Math.round(x/16))**2)/14)))
  return {group,approach,departure,switches:points?.tracks,
    rails:[
      {track:approach,from:points?.leaves??149,to:approach.end+overrun-5},
      {track:departure,from:sharedTail,to:points?.joins??departure.end-pocket.eastRelease},
    ],
    inJunction:(track:Track,s:number)=>
      (track===west?s>=last+approachToPoints&&s<=inMain.end:
        track===east&&s<=first-approachToPoints&&s>=outMain.start)&&track.pose(s).x>=xEnd+2,
    visible:(x:number,y:number)=>x<xStart+200&&x>xEnd-200&&Math.abs(y-p0.y)<17,
    dispose:()=>{for(const free of dispose)free()},
  }
}
