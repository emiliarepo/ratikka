// node qa/passage_counts.mjs web/city [A07 Lintulahti Bulevardi A05 B08]
// Fixed street sections, with unit vectors pointing towards the centre.
// Helsinki's autumn weekday counts, vehicles per hour inbound/outbound.
// See docs/sources.md for intervals and the two sites without hourly counts.
import {load} from './flow_sweep.mjs'
import {loadTiles,openRegion} from './region.mjs'
import {Session} from '../web/travel/session.js'

const sites=[
  {name:'A07',x:-912,z:-871,tx:.247,tz:.969,counts:[[556,396],[493,514],[496,644]]},
  {name:'Lintulahti',x:816,z:-1684,tx:-.459,tz:.889},
  {name:'Bulevardi',x:-772,z:812,tx:.822,tz:-.569},
  {name:'A05',x:-1314,z:-769,tx:-.159,tz:.987,counts:[[504,388],[382,421],[432,600]]},
  {name:'B08',x:-47,z:-3510,tx:-.13,tz:.992,counts:[[1420,900],[820,807],[1396,1348]]},
]
const [city,...names]=process.argv.slice(2)
if(!city||names.some(n=>!sites.some(s=>s.name===n)))throw Error('Expected city and optional count sites')
const {roads,ground,routes,table}=load(city),open=await openRegion(city,roads,ground,routes)
for(const {name,x,z,tx,tz,counts} of sites){
  if(names.length&&!names.includes(name))continue
  ground.tiles.clear()
  for(const [index,hour] of [8,12,16.5].entries()){
    const focus={x,z},game=new Session(routes,table,ground),streets=open()
    loadTiles(city,ground,x,z)
    game.roads={room:streets.room,begin:()=>streets.begin(),advance:(dt,trams,_,clock)=>streets.advance(dt,trams,focus,clock)}
    // Keep the player's tram away from the counter. Scheduled trams run as usual.
    game.start({mode:'drive',key:'15-0',index:0,time:hour*3600})
    const minutes=Array.from({length:10},()=>[0,0]),near:number[]=[]
    let previous=new Map<number,{s:number;t:number}>()
    for(let i=0;i<=6000;i++){
      if(i)game.advance(.1)
      if(i%5)continue
      const here=new Map<number,{s:number;t:number}>()
      let density=0
      for(const a of streets.flow.visible(game.clock,x,z,0,180)){
        const dx=a.x-x,dz=a.z-z,s=dx*tx+dz*tz,t=dx*tz-dz*tx
        if(Math.abs(t)>22)continue
        if(Math.abs(s)<100)density++
        if(Math.abs(s)>22)continue
        const last=previous.get(a.id)
        // Require motion across the section, excluding cross streets and jumps.
        if(last&&(s>=0)!==(last.s>=0)&&Math.abs(s-last.s)>Math.abs(t-last.t)&&Math.abs(s-last.s)<16)
          minutes[Math.ceil(i/600)-1][s<0?1:0]++
        here.set(a.id,{s,t})
      }
      previous=here
      if(i%100===0)near.push(density)
    }
    const hourly=[0,1].map(d=>6*minutes.reduce((sum,m)=>sum+m[d],0))
    console.log(JSON.stringify({name,hour,hourly,measured:counts?.[index]??null,start:near[0],after10:near[1],
      meanNearby:+(near.reduce((a,b)=>a+b)/near.length).toFixed(2),minutes}))
  }
}
