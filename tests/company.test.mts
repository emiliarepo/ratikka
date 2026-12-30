import test from 'node:test'
import assert from 'node:assert/strict'
import {Ground} from '../web/town/ground/spatial.js'
import {Solids} from '../web/town/ground/solids.js'
import {createWalkers} from '../web/life/walkers/index.js'
import {Gait} from '../web/core/gait.js'

interface Post {x:number;y:number;z:number;r:number}
const angle=(a:number,b:number)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))
/** People on straight pavements along x, what the body of each does from one frame to the next, and how close they come to the posts. */
function watch({hz,player,posts=[]}:{hz:number;player?:(t:number)=>{x:number;y:number;z:number};posts?:readonly Post[]}){
  const ground=new Ground({cells:[]},{bridges:[],platforms:[]})
  ground.surface=(x,z)=>({x,y:0,z,blocked:false,kind:'pavement',tile:'fixture'})
  const solids=new Solids(ground),loops=Array.from({length:7},(_,i)=>({hot:true,points:[[-70,i*5-15,i,0,0],[70,i*5-15,i+40,0,0],[70,i*5-12.5,i+80,0,0],[-70,i*5-12.5,i+120,0,0]] as const}))
  solids.stand(posts)
  const sim=createWalkers({version:1,loops},ground,{},{platforms:[]}),bodies=new Map<number,{gait:Gait;x:number;z:number;yaw:number;walked:number}>()
  const worst={side:0,off:0,turn:0,hips:0,post:9},passed={company:0,alone:0}
  for(let i=0;i<40*hz;i++){
    const time=i/hz,at=player?.(time)??{x:0,y:0,z:0}
    for(const p of sim.update({clock:9*3600+time,focus:at,walker:player&&at,season:'summer',weather:'clear',limit:60,
      aside:(p,y,dx,dz)=>solids.aside(p,y,dx,dz),upright:(p,dx,dz)=>solids.ahead(p,dx,dz)})){
      // The path turns back on itself at its ends.
      if(p.aid||Math.abs(p.x)>62){bodies.delete(p.id);continue}
      let own=bodies.get(p.id)
      if(!own)bodies.set(p.id,own={gait:new Gait({long:.86}),x:p.x,z:p.z,yaw:p.yaw,walked:0})
      own.walked+=Math.hypot(p.x-own.x,p.z-own.z)
      own.gait.follow(p,{walked:own.walked,time,speed:p.speed,run:0,chance:0})
      if(time>4&&Math.abs(p.x)<50){
        // Everybody walks along x here.
        worst.side=Math.max(worst.side,Math.abs(p.z-own.z)*hz)
        if(p.speed>.3)worst.off=Math.max(worst.off,Math.min(angle(p.yaw,Math.PI/2),angle(p.yaw,-Math.PI/2)))
        worst.turn=Math.max(worst.turn,angle(p.yaw,own.yaw)*hz)
        worst.hips=Math.max(worst.hips,-own.gait.rise)
        for(const q of posts){
          worst.post=Math.min(worst.post,Math.hypot(p.x-q.x,p.z-q.z)-q.r)
          if((p.x-q.x)*(own.x-q.x)<0&&Math.abs(p.z-q.z)<1.5)passed[p.leader===undefined?'alone':'company']++
        }
      }
      own.x=p.x;own.z=p.z;own.yaw=p.yaw
    }
  }
  sim.dispose()
  return {worst,passed}
}

const players={'nobody near':undefined,'a player who stands':()=>({x:0,y:0,z:-13}),'a player who comes towards them':(t:number)=>({x:-44+2.2*t,y:0,z:-13.4})}
for(const [who,player] of Object.entries(players))test(`people change places with calm steps to the side, with ${who}`,()=>{
  for(const hz of [15,60]){
    const {side,off,turn,hips}=watch({hz,player}).worst
    assert.ok(side<=.51,`${side.toFixed(2)} m/s to the side at ${hz} Hz`)
    assert.ok(off<=.45,`somebody faces ${off.toFixed(2)} rad off their way at ${hz} Hz`)
    assert.ok(turn<=2.5,`somebody turns by ${turn.toFixed(1)} rad/s at ${hz} Hz`)
    assert.ok(hips<=.09,`the hips drop by ${hips.toFixed(2)} m at ${hz} Hz`)
  }
})
test('nobody walks through a post, whether alone or in company',()=>{
  // Posts, a wide sign and a cabinet on every pavement, where people walk.
  const posts=Array.from({length:7},(_,i)=>[[-36,0,.09],[-12,.5,.3],[10,-.6,.09],[30,.8,.5]].map(([x,z,r])=>({x:x+i,y:0,z:i*5-15+z,r}))).flat()
  for(const hz of [15,60]){
    const {worst:{side,off,turn,hips,post},passed}=watch({hz,posts})
    assert.ok(passed.alone>30&&passed.company>8,`${passed.alone} alone and ${passed.company} in company passed a post`)
    assert.ok(post>.3,`somebody came within ${post.toFixed(2)} m of a post at ${hz} Hz`)
    assert.ok(side<=.65&&off<=.45&&turn<=2.5&&hips<=.1,`${side.toFixed(2)} m/s aside, ${off.toFixed(2)} rad off, ${turn.toFixed(1)} rad/s and ${hips.toFixed(2)} m at ${hz} Hz`)
  }
})
