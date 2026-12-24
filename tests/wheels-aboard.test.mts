import test from 'node:test'
import assert from 'node:assert/strict'
import {Route} from '../web/core/route.js'
import {Ground,type Platform} from '../web/town/ground/spatial.js'
import {x34Sections} from '../web/vehicles/x34/spec.js'
import {foldedUp} from '../web/vehicles/valmet/interior.js'
import {valmetSections} from '../web/vehicles/valmet/spec.js'
import {createExchange,valmet,x34,x54,type Layout,type Rolling} from '../web/life/walkers/exchange.js'

const s=70
const p:Platform&{code:string;s:number;side:1}={track:'13-0',code:'H0001',s,width:3,side:1,start:45,end:95,
  points:Array.from({length:17},(_,i)=>[45+i*50/16,5,0,1,0])}
const ground=new Ground({cells:[]},{bridges:[],platforms:[p]})
const line=new Route(p.track,{length:140,first:0,last:140,line:'13',stops:[p],
  points:Array.from({length:141},(_,x)=>[x,5,0]),speed:Array(141).fill(25)})
const sections=(layout:Layout)=>layout===x34?x34Sections(line,s):layout===valmet?valmetSections(line,s):line.sections(s,layout.lengths)

interface Seen {id:number;x:number;y:number;z:number;yaw:number;speed:number;aboard:boolean;rolling:Rolling}
const numbers=Array.from({length:42},(_,i)=>71+i),roomy=numbers.find(foldedUp)!,taken=numbers.find(n=>!foldedUp(n))!
/** One stop, with doors that open after a second and close after `open` more. */
function visit(layout:Layout,aid:'pram'|'chair',fps:number,open=30,before=1,number=roomy){
  // Everybody draws the same lot, so there is always one on board and one who waits.
  const lot=aid==='pram'?.1:.16
  const exchange=createExchange({[p.track]:line},[p],ground,()=>lot)
  exchange.begin(line.pose(s),1,layout)
  const frames:Seen[][]=[],parts=sections(layout)
  for(let i=0;i<=(open+8)*fps;i++){
    const t=i/fps,seen:Seen[]=[]
    const submit:Parameters<typeof exchange.platform>[0]=(id,q,yaw,speed,aboard,_hand,_grip,_sill,rolling)=>{
      if(rolling)seen.push({...q,id,yaw,speed,aboard,rolling})
    }
    exchange.vehicle('tram',{s,number,key:p.track,doors:t>1&&t<1+open?1:0,doorSide:t<.5?before:1,speed:0,until:Math.max(0,1+open-t)},parts,layout,i?1/fps:0,submit)
    exchange.platform(submit,i?1/fps:0)
    frames.push(seen)
  }
  return frames
}
const pieces=({x,z,yaw,rolling}:Seen)=>{
  // Corners of the pram or the chair, in the world.
  const {aid,hold}=rolling,[a,b,w]=aid==='pram'?[-.5,-1.42,.29]:[.28,-.62,.31]
  return [a,b].flatMap(v=>[-w,w].map(u=>{
    const turn=(m:number,n:number,r:number)=>[Math.cos(r)*m+Math.sin(r)*n,Math.cos(r)*n-Math.sin(r)*m] as const
    const [m,n]=turn(u,v,hold?.yaw??0),[q,r]=turn(m+(hold?.x??0),n+(hold?.z??0),yaw)
    return {x:x+q,out:z+r}
  }))
}

for(const [name,layout,before] of [['Artic',x54,1],['X34',x34,1],['Valmet',valmet,1],['Artic with the bay on this side',x54,-1]] as const)for(const aid of ['pram','chair'] as const)
test(`${name}: one ${aid} gets off, another gets on, and both fit through the door`,()=>{
  const frames=visit(layout,aid,30,30,before),part=sections(layout)[layout.bay!.section]
  const door=layout.doors.find(d=>d.side===1&&d.section===layout.bay!.section)!
  const middle=part.x+Math.sin(part.yaw)*(door.z-layout.centres[door.section])
  const [first]=frames,last=frames.at(-1)!
  assert.equal(first.length,2)
  const rider=first.find(q=>q.aboard)!,waiting=first.find(q=>!q.aboard)!
  assert.ok(rider&&waiting&&rider.rolling.aid===aid&&waiting.rolling.aid===aid)
  assert.equal(last.find(q=>q.id===rider.id)?.aboard,false,'the rider got off')
  assert.equal(last.find(q=>q.id===waiting.id)?.aboard,true,'the waiting person got on')
  const done=frames.findIndex(f=>f.find(q=>q.id===waiting.id)?.speed===0&&f.find(q=>q.id===waiting.id)?.aboard)
  assert.ok(done>0&&done/30<22,`${done/30} s`)
  for(const [i,frame] of frames.entries()){
    assert.equal(frame.length,2,`everybody is drawn in frame ${i}`)
    for(const q of frame){
      const before=i?frames[i-1].find(o=>o.id===q.id)!:q
      assert.ok(Math.hypot(q.x-before.x,q.z-before.z)<.05&&Math.abs(q.y-before.y)<.04,'nobody jumps')
      for(const c of pieces(q)){
        if(c.out>.95&&c.out<1.4)assert.ok(Math.abs(c.x-middle)<door.width/2,`through the jamb: ${c.x-middle} at ${i}`)
        assert.ok(c.out>(layout===valmet?-.83:-1.12)&&(!q.aboard||Math.abs(c.x-middle)<2.6),`through the far wall: ${c.out}`)
      }
    }
  }
})

test('people with wheels end in the same place at 15 and 60 Hz',()=>{
  for(const layout of [x54,x34,valmet])for(const aid of ['pram','chair'] as const){
    const [a,b]=[15,60].map(fps=>visit(layout,aid,fps).at(-1)!)
    for(const [i,q] of a.entries())assert.ok(Math.hypot(q.x-b[i].x,q.z-b[i].z)<.02&&Math.abs(q.yaw-b[i].yaw)<.02)
  }
})

test('nobody starts over the sill when the tram is about to leave',()=>{
  for(const aid of ['pram','chair'] as const){
    const frames=visit(x54,aid,30,6)
    assert.ok(frames.at(-1)!.every((q,i)=>q.aboard===frames[0][i].aboard))
  }
})

test('a Valmet with somebody on the folding seats takes no wheels',()=>{
  for(const aid of ['pram','chair'] as const){
    const frames=visit(valmet,aid,30,30,1,taken)
    assert.ok(frames.every(f=>f.length===1&&!f[0].aboard&&f[0].speed===0),'one waits, and nobody is on board')
  }
})
