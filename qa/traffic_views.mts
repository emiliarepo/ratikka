// node qa/traffic_views.mjs web/city [--day=0] [--time=08:00] [--seconds=120] [Bulevardi ...]
// Count moving motor vehicles around a fixed camera once a second. Include side
// streets within 190 m, even where a building hides the car from the camera.
import {parseArgs} from 'node:util'
import {load} from './flow_sweep.mjs'
import {loadTiles,openRegion} from './region.mjs'
import {Session} from '../web/travel/session.js'

const places=new Map<string,readonly [number,number]>([
  ['Bulevardi',[-857,869]],['Tehtaankatu',[-222,1314]],['Fredrikinkatu',[-974,-69]],
  ['Kruunuvuorenkatu',[1132,403]],['Aleksanterinkatu',[478,84]],
  ['Kontula',[7626,-7347]],['Itäkeskus',[7341,-4472]],['Länsiväylä',[-3485,536]],
])
const {values,positionals:[city,...names]}=parseArgs({allowPositionals:true,options:{
  day:{type:'string',default:'0'},time:{type:'string',default:'08:00'},seconds:{type:'string',default:'120'}
}})
const [h,m]=values.time.split(':').map(Number),day=Number(values.day),seconds=Number(values.seconds)
if(!city||!Number.isInteger(day)||day<0||day>6||!Number.isInteger(seconds)||seconds<1||!/^([01]\d|2[0-3]):[0-5]\d$/.test(values.time))
  throw Error('Expected city, day 0 to 6, time HH:MM and a positive number of seconds')
const time=day*86400+h*3600+m*60
const {routes,table,ground,roads}=load(city),open=await openRegion(city,roads,ground,routes)
for(const name of names.length?names:places.keys()){
  const place=places.get(name)
  if(!place)throw Error('Unknown view '+name)
  const [x,z]=place,focus={x,z},game=new Session(routes,table,ground),streets=open()
  loadTiles(city,ground,x,z)
  game.roads={room:streets.room,begin:()=>streets.begin(),advance:(dt,trams,_,clock)=>streets.advance(dt,trams,focus,clock)}
  // Boarding would change the start time to the next service.
  game.start({mode:'drive',key:'12-0',index:0,time})
  let moving=0,standing=0,metres=0
  for(let i=0;i<seconds*10;i++){
    game.advance(.1)
    if(i%10)continue
    for(const a of streets.flow.visible(game.clock,x,z))if(Math.hypot(a.x-x,a.z-z)<190){
      if(a.speed>=.05)moving++
      else standing++
      metres+=a.speed
    }
  }
  const mean=(n:number)=>+(n/seconds).toFixed(2)
  console.log(JSON.stringify({name,day,time:values.time,seconds,moving:mean(moving),standing:mean(standing),metresPerSecond:mean(metres)}))
}
